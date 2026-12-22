#!/usr/bin/env python3
"""Build one offline bilingual HTML file from Quarto Reveal.js outputs."""

from __future__ import annotations

import argparse
import base64
import html
import json
import re
import sys
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Sequence
from urllib.parse import unquote

from askr_build import (
    MATHJAX_VERSION,
    NEWCM_DYNAMIC_SHA256,
    NEWCM_FONT_SHA256,
    NEWCM_VERSION,
    NPM_PACKAGES,
    PINNED_ASSETS,
    PLOTLY_VERSION,
    QUARTO_VERSION,
    REVEAL_VERSION,
    data_uri,
    file_sha256,
)


LICENSE_INPUTS = {
    f"MathJax {MATHJAX_VERSION}": (
        "mathjax-apache-2.0.txt",
        "Apache-2.0",
        "https://github.com/mathjax/MathJax",
    ),
    f"MathJax NewCM fonts {NEWCM_VERSION}": (
        "newcm-apache-2.0.txt",
        "Apache-2.0",
        "https://github.com/mathjax/MathJax-fonts",
    ),
    f"Reveal.js {REVEAL_VERSION}": (
        "reveal-mit.txt",
        "MIT",
        "https://github.com/hakimel/reveal.js",
    ),
    f"Plotly.js {PLOTLY_VERSION}": (
        "plotly-mit.txt",
        "MIT",
        "https://github.com/plotly/plotly.js",
    ),
    f"Quarto CLI {QUARTO_VERSION} (build tool)": (
        "quarto-mit.txt",
        "MIT",
        "https://github.com/quarto-dev/quarto-cli",
    ),
    "Askr theme and extension": (
        "askr-mit.txt",
        "MIT",
        "https://github.com/arfiligol/askr",
    ),
    "Source Sans fonts": (
        "source-sans-ofl.txt",
        "OFL-1.1",
        "https://github.com/adobe-fonts/source-sans",
    ),
    "IBM Plex fonts": ("ibm-plex-ofl.txt", "OFL-1.1", "https://github.com/IBM/plex"),
    "Schibsted Grotesk fonts": (
        "schibsted-grotesk-ofl.txt",
        "OFL-1.1",
        "https://github.com/Schibsted/Schibsted-Grotesk",
    ),
    "Lucide and Feather icons": (
        "lucide-isc-feather-mit.txt",
        "ISC and MIT",
        "https://github.com/lucide-icons/lucide",
    ),
    "Quartz-derived design references": (
        "quartz-mit.txt",
        "MIT",
        "https://github.com/jackyzha0/quartz",
    ),
}
ASSET_SOURCES = {
    "mathjax/boldsymbol.js": f"https://cdn.jsdelivr.net/npm/mathjax@{MATHJAX_VERSION}/input/tex/extensions/boldsymbol.js",
    "mathjax/html.js": f"https://cdn.jsdelivr.net/npm/mathjax@{MATHJAX_VERSION}/input/tex/extensions/html.js",
    "mathjax/speech-worker.js": f"https://cdn.jsdelivr.net/npm/mathjax@{MATHJAX_VERSION}/sre/speech-worker.js",
    "mathjax/mathmaps/base.json": f"https://cdn.jsdelivr.net/npm/mathjax@{MATHJAX_VERSION}/sre/mathmaps/base.json",
    "mathjax/mathmaps/en.json": f"https://cdn.jsdelivr.net/npm/mathjax@{MATHJAX_VERSION}/sre/mathmaps/en.json",
    "mathjax/mathmaps/nemeth.json": f"https://cdn.jsdelivr.net/npm/mathjax@{MATHJAX_VERSION}/sre/mathmaps/nemeth.json",
}
ASSET_SOURCES.update(
    {
        f"newcm/dynamic/{name}.js": f"https://cdn.jsdelivr.net/npm/@mathjax/mathjax-newcm-font@{NEWCM_VERSION}/chtml/dynamic/{name}.js"
        for name in NEWCM_DYNAMIC_SHA256
    }
)
# The one place the bundle turns a font record's `%%URL%%` into a request URL;
# every range's @font-face passes through it, so one patch covers them all.
# A family with no file in the table gets an empty data: URL instead of a CDN
# address, so the file never reaches for the network. NewCM 4.0.0 declares five
# families (DVB, DVI, DVBI, ABB, ABBI) whose files its package does not ship;
# the CDN answers 404 for them as well.
FONT_URL_ANCHOR = "r.src=r.src.replace(/%%URL%%/,s)"
FONT_URL_PATCH = (
    'r.src=r.src.replace(/%%URL%%\\/([^")]+)/,'
    '(m,f)=>window.__askrNcmFonts[f]||"data:,")'
)
MAP_FILES = ("base.json", "en.json", "nemeth.json")
WORKER_IMPORT = "importScripts('${Gi(n)}');"
MATHJAX_BUNDLE_MARKER = "var __webpack_modules__="
VIEWER_FILE_LIMIT = 16 * 2**20  # per-file limit of Claude's artifact gallery
# A property only Askr's compiled slide theme defines. A deck's own stylesheet may
# read or override the palette tokens, so those do not tell the two apart.
THEME_MARKER = re.compile(r"--askr-slides-dock-height\s*:")
# Script and style bodies shorter than this stay in each language's document.
SHARED_CONTENT_MINIMUM = 4096
FONT_FACE = re.compile(r"@font-face\s*\{[^}]*\}", re.I)
FONT_SOURCE = r"url\((?:\"[^\"]*\"|'[^']*'|[^)\"']*)\)(?:\s*format\([^)]*\))?"
FONT_SOURCES = re.compile(
    rf"src\s*:\s*(?P<sources>{FONT_SOURCE}(?:\s*,\s*{FONT_SOURCE})*)\s*;?", re.I
)
EMBEDDED_WOFF = re.compile(r"data:(?:font/|application/(?:x-)?font-)woff2?[;,]", re.I)


class PackageError(ValueError):
    """An input does not match the verified offline package contract."""


@dataclass(frozen=True)
class HtmlTag:
    name: str
    attributes: dict[str, str | None]
    start: int
    end: int
    raw: str


# The palette ids and modes the slide theme accepts; the portable runtime
# applies the chosen pair only when the file first opens.
PALETTES = ("spring-glass", "tech-slate", "nordic-calm", "coffee-terminal")
MODES = ("light", "dark")
DEFAULT_PALETTE = "spring-glass"
DEFAULT_MODE = "light"


@dataclass(frozen=True)
class PackageInputs:
    english_html: Path
    chinese_html: Path
    speaker_shell: Path
    wrapper_script: Path
    assets_dir: Path
    licenses_dir: Path
    output: Path
    deck_id: str
    starting_locale: str
    starting_palette: str = DEFAULT_PALETTE
    starting_mode: str = DEFAULT_MODE


class TagCollector(HTMLParser):
    """Record HTML start tags with exact source offsets for structural edits."""

    def __init__(self, source: str):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.line_offsets = [0]
        self.tags: list[HtmlTag] = []
        for match in re.finditer("\n", source):
            self.line_offsets.append(match.end())
        self.feed(source)

    def _record(self, name: str, attributes: list[tuple[str, str | None]]) -> None:
        line, column = self.getpos()
        start = self.line_offsets[line - 1] + column
        raw = self.get_starttag_text()
        self.tags.append(
            HtmlTag(
                name=name.lower(),
                attributes={key.lower(): value for key, value in attributes},
                start=start,
                end=start + len(raw),
                raw=raw,
            )
        )

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._record(tag, attrs)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self._record(tag, attrs)


def parse_tags(source: str) -> list[HtmlTag]:
    return TagCollector(source).tags


class TitleCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.in_title = False
        self.svg_depth = 0  # <title> inside <svg> names a figure, not the document
        self.parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        name = tag.lower()
        if name == "svg":
            self.svg_depth += 1
        elif name == "title" and self.svg_depth == 0:
            self.in_title = True

    def handle_endtag(self, tag: str) -> None:
        name = tag.lower()
        if name == "svg":
            self.svg_depth = max(0, self.svg_depth - 1)
        elif name == "title":
            self.in_title = False

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.parts.append(data)


def document_title(source: str) -> str:
    collector = TitleCollector()
    collector.feed(source)
    return " ".join("".join(collector.parts).split())


def render_tag(
    tag: HtmlTag, updates: dict[str, str | None], remove: Sequence[str] = ()
) -> str:
    """Serialize one parsed tag while preserving unrelated attributes."""
    attributes = {
        name: value for name, value in tag.attributes.items() if name not in remove
    }
    attributes.update(updates)
    pieces = [f"<{tag.name}"]
    for name, value in attributes.items():
        if value is None:
            pieces.append(f" {name}")
        else:
            pieces.append(f' {name}="{html.escape(value, quote=True)}"')
    pieces.append(" />" if tag.raw.rstrip().endswith("/>") else ">")
    return "".join(pieces)


def replace_spans(source: str, replacements: Sequence[tuple[int, int, str]]) -> str:
    for start, end, replacement in sorted(replacements, reverse=True):
        source = source[:start] + replacement + source[end:]
    return source


def locate_script(source: str, marker: str, path: Path) -> tuple[HtmlTag, int, int]:
    for tag in parse_tags(source):
        if tag.name != "script":
            continue
        closing = source.lower().find("</script", tag.end)
        if closing < 0:
            raise PackageError(f"{path}: script tag has no closing tag")
        if marker in source[tag.end : closing]:
            return tag, tag.end, closing
    raise PackageError(f"{path}: required script marker not found: {marker}")


def require_asset(assets_dir: Path, relative_path: str) -> Path:
    asset = assets_dir / relative_path
    if not asset.is_file():
        raise PackageError(f"missing pinned asset: {asset}")
    expected = PINNED_ASSETS[relative_path].sha256
    actual = file_sha256(asset)
    if actual != expected:
        raise PackageError(
            f"integrity mismatch for {relative_path}: expected {expected}, got {actual}"
        )
    return asset


def base64_text(value: str) -> str:
    return base64.b64encode(value.encode("utf-8")).decode("ascii")


def read_text(path: Path, description: str) -> str:
    if not path.is_file():
        raise PackageError(f"missing {description}: {path}")
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError as error:
        raise PackageError(f"{description} is not UTF-8 text: {path}") from error


def section_ids(tags: Sequence[HtmlTag]) -> list[str]:
    return [
        tag.attributes["id"]
        for tag in tags
        if tag.name == "section" and tag.attributes.get("id")
    ]


def validate_document(source: str, expected_language: str, path: Path) -> set[str]:
    tags = parse_tags(source)
    roots = [tag for tag in tags if tag.name == "html"]
    if len(roots) != 1 or roots[0].attributes.get("lang") != expected_language:
        raise PackageError(
            f"{path}: expected a single html root with lang={expected_language}"
        )
    sections = set(section_ids(tags))
    if not sections:
        raise PackageError(f"{path}: no explicitly identified slides were found")
    other_language = "zh-TW" if expected_language == "en" else "en"
    alternate_matches = [
        tag
        for tag in tags
        if tag.name == "link"
        and tag.attributes.get("rel", "").lower() == "alternate"
        and tag.attributes.get("hreflang") == other_language
        and tag.attributes.get("href")
    ]
    if not alternate_matches:
        raise PackageError(
            f"{path}: alternate language link for {other_language} is missing"
        )
    if MATHJAX_BUNDLE_MARKER not in source:
        raise PackageError(f"{path}: Quarto MathJax 4 bundle marker not found")
    if source.count(WORKER_IMPORT) != 1:
        raise PackageError(f"{path}: expected one pinned MathJax speech worker anchor")
    if source.count(FONT_URL_ANCHOR) != 1:
        raise PackageError(f"{path}: expected one MathJax font URL anchor")
    return sections


def css_text_from_data_uri(href: str) -> str:
    if not href.startswith("data:text/css,"):
        return ""
    return unquote(href.split(",", 1)[1])


def inline_style(tag: HtmlTag, css: str, *, is_theme: bool, path: Path) -> str:
    """Return a <style> element for a data: stylesheet link.

    Sandboxed viewers (Claude's artifact gallery) block stylesheet links whose
    source is a data: or blob: URL but allow inline <style>; the element keeps
    the link's media and, for the Askr theme, its marker attribute.
    """
    if re.search(r"</style", css, re.I):
        raise PackageError(f"{path}: embedded stylesheet contains a closing style tag")
    attributes = {"media": tag.attributes.get("media")}
    if is_theme:
        attributes["data-askr-slides-theme"] = "true"
    opening = "<style"
    for name, value in attributes.items():
        if value is not None:
            opening += f' {name}="{html.escape(value, quote=True)}"'
    return f"{opening}>{css}</style>"


def keep_woff_sources(css: str) -> str:
    """Drop a font's embedded EOT and TrueType copies when it also embeds a WOFF.

    Reveal's font files list EOT, WOFF and TrueType for each face. Every browser
    Askr supports takes the WOFF, so the others are bytes no one reads.
    """

    def keep_woff(face: re.Match[str]) -> str:
        if not EMBEDDED_WOFF.search(face.group(0)):
            return face.group(0)

        def only_woff(descriptor: re.Match[str]) -> str:
            sources = re.findall(FONT_SOURCE, descriptor.group("sources"), re.I)
            kept = [source for source in sources if EMBEDDED_WOFF.search(source)]
            return f"src:{','.join(kept)};" if kept else ""

        return FONT_SOURCES.sub(only_woff, face.group(0))

    return FONT_FACE.sub(keep_woff, css)


def blob_script_url(source: str) -> str:
    """JavaScript expression that turns embedded base64 script text into a blob: URL."""
    return (
        "URL.createObjectURL(new Blob([Uint8Array.from(atob("
        + json.dumps(base64_text(source))
        + "),c=>c.charCodeAt(0))],{type:'text/javascript'}))"
    )


SANDBOX_PATTERNS = (
    (
        r"importScripts\(\s*[\"'`]\s*(?:data|blob):",
        "importScripts of a data:/blob: URL",
    ),
    (r"data:(?:text|application)/(?:x-)?javascript", "a data: script source"),
)


def check_sandbox_compatible(document: str, path: Path) -> None:
    """Fail when the output loads a stylesheet or script from a data:/blob: URL.

    Sandboxed viewers block these loads with their CSP, so the deck would
    open without its layout, math extensions or speech worker.
    """
    problems = []
    for tag in parse_tags(document):
        if tag.name == "link" and "stylesheet" in tag.attributes.get("rel", "").lower():
            href = tag.attributes.get("href") or ""
            if href.startswith(("data:", "blob:")):
                problems.append(f"stylesheet link with a {href.split(':')[0]}: URL")
        elif tag.name == "script":
            src = tag.attributes.get("src") or ""
            if src.startswith(("data:", "blob:")):
                problems.append(f"script src with a {src.split(':')[0]}: URL")
    for pattern, description in SANDBOX_PATTERNS:
        found = re.search(pattern, document)
        if found:
            around = document[max(0, found.start() - 40) : found.end() + 40]
            problems.append(f"{description} near {around!r}")
    if problems:
        raise PackageError(
            f"{path}: output is not sandbox-viewer compatible: "
            + "; ".join(dict.fromkeys(problems))
        )


def strip_speaker_transport(source: str, path: Path) -> str:
    """Remove Quarto's opener/postMessage script; Askr owns this transport."""
    removals = []
    for tag in parse_tags(source):
        if tag.name != "script":
            continue
        closing = source.lower().find("</script", tag.end)
        if closing < 0:
            raise PackageError(f"{path}: speaker shell contains an unclosed script")
        script = source[tag.end : closing]
        if "window.opener" in script and "postMessage" in script:
            closing_end = source.find(">", closing)
            if closing_end < 0:
                raise PackageError(
                    f"{path}: speaker transport script has no closing delimiter"
                )
            removals.append((tag.start, closing_end + 1, ""))
    if len(removals) != 1:
        raise PackageError(
            f"{path}: expected one Quarto opener/postMessage transport script; found {len(removals)}"
        )
    shell = replace_spans(source, removals)
    external_resources = [
        tag.attributes.get("src") or tag.attributes.get("href")
        for tag in parse_tags(shell)
        if tag.name in ("link", "script", "img")
        and (tag.attributes.get("src") or tag.attributes.get("href"))
        and not str(tag.attributes.get("src") or tag.attributes.get("href")).startswith(
            ("data:", "#")
        )
    ]
    if external_resources:
        raise PackageError(
            f"{path}: speaker shell still references external/relative resources: "
            + ", ".join(str(item) for item in external_resources[:8])
        )
    return shell


def prepare_locale(
    source: str,
    path: Path,
    language: str,
    assets_dir: Path,
    deck_id: str,
) -> str:
    validate_document(source, language, path)
    tags = parse_tags(source)
    roots = [tag for tag in tags if tag.name == "html"]
    heads = [tag for tag in tags if tag.name == "head"]
    if len(heads) != 1:
        raise PackageError(f"{path}: expected one head element")

    edits: list[tuple[int, int, str]] = []
    theme_count = 0
    for tag in tags:
        relation = (tag.attributes.get("rel") or "").lower()
        if tag.name == "link" and "askr-portable-html" in relation.split():
            # The link offers this very file as a download; inside it, it has no use.
            edits.append((tag.start, tag.end, ""))
            continue
        if tag.name != "link" or relation != "stylesheet":
            continue
        href = tag.attributes.get("href") or ""
        if not href.startswith("data:text/css,"):
            continue
        css = keep_woff_sources(css_text_from_data_uri(href))
        is_theme = bool(THEME_MARKER.search(css))
        theme_count += is_theme
        edits.append(
            (tag.start, tag.end, inline_style(tag, css, is_theme=is_theme, path=path))
        )
    if theme_count != 1:
        raise PackageError(
            f"{path}: expected exactly one embedded Askr slide theme stylesheet"
        )

    root = roots[0]
    edits.append(
        (
            root.start,
            root.end,
            render_tag(
                root,
                {
                    "data-askr-slides-standalone": "true",
                    "data-askr-slides-deck-id": deck_id,
                },
            ),
        )
    )
    prepared = replace_spans(source, edits)

    prepared_tags = parse_tags(prepared)
    # Reject a page without <head> (StopIteration) before editing it.
    next(tag for tag in prepared_tags if tag.name == "head")
    # The pinned extensions: boldsymbol, and html for `\class{askr-hl-n}{...}`.
    extension_code = {
        f"[tex]/{name}": read_text(
            require_asset(assets_dir, f"mathjax/{name}.js"), f"MathJax {name}"
        )
        for name in ("boldsymbol", "html")
    }
    # The extensions run inline, right after the MathJax bundle, and are marked
    # as already loaded: the loader then fetches nothing, so no CSP that limits
    # script URLs (data:, blob: or both) can stop `\boldsymbol` or `\class`.
    extension_script = (
        "<script>MathJax.loader.preLoaded("
        + ",".join(json.dumps(key) for key in extension_code)
        + ");"
        + "\n".join(extension_code.values())
        + "</script>\n"
    )
    if any(re.search(r"</script", code, re.I) for code in extension_code.values()):
        raise PackageError(f"{path}: a MathJax extension contains a closing script tag")

    _, _, engine_end = locate_script(prepared, MATHJAX_BUNDLE_MARKER, path)
    engine_close = prepared.index(">", engine_end) + 1
    prepared = (
        prepared[:engine_close] + "\n" + extension_script + prepared[engine_close:]
    )
    # Re-find after insertion; offsets changed, but HTMLParser keeps edits structural.
    _, worker_start, worker_end = locate_script(prepared, WORKER_IMPORT, path)
    worker_source = prepared[worker_start:worker_end]
    speech_worker = read_text(
        require_asset(assets_dir, "mathjax/speech-worker.js"), "MathJax speech worker"
    )
    maps: dict[str, str] = {}
    for filename in MAP_FILES:
        map_path = require_asset(assets_dir, f"mathjax/mathmaps/{filename}")
        maps[filename] = read_text(map_path, f"MathJax speech map {filename}")
    maps_json_base64 = base64_text(
        json.dumps(maps, ensure_ascii=False, separators=(",", ":"))
    )
    worker_prelude = (
        "const __askrMaps=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob("
        + json.dumps(maps_json_base64)
        + "),c=>c.charCodeAt(0))));"
        "const __askrFetch=self.fetch.bind(self);"
        "self.fetch=(input,options)=>{const key=String(input).split('/').pop();"
        "if(Object.prototype.hasOwnProperty.call(__askrMaps,key))"
        "return Promise.resolve(new Response(__askrMaps[key],"
        "{headers:{'Content-Type':'application/json'}}));"
        "return __askrFetch(input,options)};self.maps='file:///sre/mathmaps';"
    )
    patched_worker = worker_source.replace(
        WORKER_IMPORT,
        worker_prelude + "importScripts(" + blob_script_url(speech_worker) + ");",
        1,
    )
    if patched_worker == worker_source:
        raise PackageError(f"{path}: MathJax worker anchor was not changed")
    prepared = prepared[:worker_start] + patched_worker + prepared[worker_end:]

    prepared = embed_newcm_fonts(prepared, assets_dir, path)

    # Reject relative/external runtime requests that Quarto should already have embedded.
    remaining_external = [
        tag.attributes.get("src") or tag.attributes.get("href")
        for tag in parse_tags(prepared)
        if tag.name in ("script", "link")
        and (tag.attributes.get("src") or tag.attributes.get("href"))
        and not str(tag.attributes.get("src") or tag.attributes.get("href")).startswith(
            ("data:", "#")
        )
        and tag.attributes.get("rel") != "alternate"
    ]
    if remaining_external:
        raise PackageError(
            f"{path}: generated output still has external/relative runtime assets: "
            + ", ".join(str(item) for item in remaining_external[:8])
        )
    check_sandbox_compatible(prepared, path)
    return prepared


def embed_newcm_fonts(prepared: str, assets_dir: Path, path: Path) -> str:
    """Make every NewCM range load from the file itself, with no request.

    MathJax draws a formula's glyphs from font files split by Unicode range and
    loads the rarely used ranges while it typesets. The export carries all of
    them (`NEWCM_FONT_SHA256`, `NEWCM_DYNAMIC_SHA256`), so what a formula needs
    never depends on which ranges the deck's author happened to use.

    - A table of every `.woff2` as a data URI goes in before the bundle, and the
      bundle's `%%URL%%` step reads it instead of building a CDN address. The
      fonts reach the page as `@font-face` data URIs, never as a data: script.
    - Every range's loader script runs inline after the bundle, and its promise
      is marked resolved: MathJax then finds each range loaded and fetches none.
    """
    fonts = {
        f"{name}.woff2": data_uri(
            require_asset(assets_dir, f"newcm/{name}.woff2"), "font/woff2"
        )
        for name in NEWCM_FONT_SHA256
    }
    ranges = {
        name: read_text(
            require_asset(assets_dir, f"newcm/dynamic/{name}.js"), f"NewCM range {name}"
        )
        for name in NEWCM_DYNAMIC_SHA256
    }
    if any(re.search(r"</script", code, re.I) for code in ranges.values()):
        raise PackageError(
            f"{path}: a NewCM range script contains a closing script tag"
        )

    bundle_tag, bundle_start, bundle_end = locate_script(
        prepared, MATHJAX_BUNDLE_MARKER, path
    )
    bundle = prepared[bundle_start:bundle_end]
    if bundle.count(FONT_URL_ANCHOR) != 1:
        raise PackageError(f"{path}: MathJax font URL anchor changed unexpectedly")
    bundle = bundle.replace(FONT_URL_ANCHOR, FONT_URL_PATCH, 1)

    font_script = (
        "<script>window.__askrNcmFonts="
        + json.dumps(fonts, separators=(",", ":"))
        + ";</script>\n"
    )
    range_script = (
        '<script>(()=>{const files=MathJax._.output.fonts["mathjax-newcm"]'
        ".chtml_ts.MathJaxNewcmFont.dynamicFiles;const ranges={"
        + ",".join(
            f"{json.dumps(name)}:()=>{{{code}\n}}" for name, code in ranges.items()
        )
        + "};for(const[name,run]of Object.entries(ranges)){run();"
        "files[name].promise=Promise.resolve()}})();</script>\n"
    )
    close = prepared.index(">", bundle_end) + 1
    return (
        prepared[: bundle_tag.start]
        + font_script
        + prepared[bundle_tag.start : bundle_start]
        + bundle
        + prepared[bundle_end:close]
        + "\n"
        + range_script
        + prepared[close:]
    )


def element_bodies(document: str) -> list[tuple[int, int]]:
    """Return the span of each script and style body long enough to share."""
    lowered = document.lower()
    spans = []
    for tag in parse_tags(document):
        if tag.name not in ("script", "style"):
            continue
        closing = lowered.find(f"</{tag.name}", tag.end)
        if closing - tag.end >= SHARED_CONTENT_MINIMUM:
            spans.append((tag.end, closing))
    return spans


def share_content(
    documents: dict[str, str],
) -> tuple[list[str], dict[str, list[str | int]]]:
    """Store what every language's document repeats once.

    Fonts, MathJax, the theme and the deck's scripts are the same bytes in each
    language and make up nearly the whole file. Each document becomes a list of
    its own text and indexes into the shared list; `slides-portable.js` joins
    them back into the document that was checked, character for character.
    """
    bodies = {
        locale: [document[start:end] for start, end in element_bodies(document)]
        for locale, document in documents.items()
    }
    repeated = set.intersection(*(set(texts) for texts in bodies.values()))
    shared = list(
        dict.fromkeys(t for t in next(iter(bodies.values())) if t in repeated)
    )
    index_of = {text: index for index, text in enumerate(shared)}

    parts: dict[str, list[str | int]] = {}
    for locale, document in documents.items():
        pieces: list[str | int] = []
        position = 0
        for start, end in element_bodies(document):
            index = index_of.get(document[start:end])
            if index is None:
                continue
            pieces += [document[position:start], index]
            position = end
        pieces.append(document[position:])
        joined = "".join(shared[p] if isinstance(p, int) else p for p in pieces)
        if joined != document:
            raise PackageError(
                f"{locale}: shared content does not rebuild the document"
            )
        parts[locale] = pieces
    return shared, parts


def asset_manifest(assets_dir: Path) -> list[dict[str, str]]:
    manifest = []
    for relative_path, pinned in PINNED_ASSETS.items():
        asset = require_asset(assets_dir, relative_path)
        manifest.append(
            {
                "path": relative_path,
                "sha256": pinned.sha256,
                "package": NPM_PACKAGES[pinned.package].spec,
                "license": "Apache-2.0",
                "source": ASSET_SOURCES.get(relative_path)
                or f"https://cdn.jsdelivr.net/npm/@mathjax/mathjax-newcm-font@{NEWCM_VERSION}/chtml/woff2/{asset.name}",
            }
        )
    return manifest


def license_notices(licenses_dir: Path) -> list[dict[str, str]]:
    notices = []
    for package, (filename, license_id, source_url) in LICENSE_INPUTS.items():
        license_text = read_text(licenses_dir / filename, f"license text for {package}")
        notices.append(
            {
                "package": package,
                "license": license_id,
                "source": source_url,
                "license_text": license_text,
            }
        )
    return notices


def safe_json_script(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace(
        "<", "\\u003c"
    )


def build_outer_document(
    english: str,
    chinese: str,
    speaker_shell: str,
    wrapper_script: str,
    manifest: list[dict[str, str]],
    notices: list[dict[str, str]],
    deck_id: str,
    starting_locale: str,
    starting_palette: str,
    starting_mode: str,
    title: str,
) -> str:
    shared, documents = share_content({"en": english, "zh-TW": chinese})
    shared_payload = safe_json_script(shared)
    payload = safe_json_script(documents)
    shell_payload = safe_json_script(speaker_shell)
    manifest_payload = safe_json_script(manifest)
    licenses_payload = safe_json_script(notices)
    safe_deck_id = html.escape(deck_id, quote=True)
    safe_title = html.escape(title, quote=True)
    return f'''<!doctype html>
<html lang="{starting_locale}" data-askr-slides-standalone="true" data-askr-slides-deck-id="{safe_deck_id}" data-askr-starting-palette="{starting_palette}" data-askr-starting-mode="{starting_mode}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{safe_title}</title>
  <style>html,body{{width:100%;height:100%;margin:0;overflow:hidden}}#askr-slides-audience{{position:fixed;inset:0;width:100%;height:100%}}#askr-slides-audience iframe{{display:block;width:100%;height:100%;border:0}}</style>
</head>
<body>
  <main id="askr-slides-audience" aria-label="Presentation"></main>
  <script id="askr-slides-shared-content" type="application/json">{shared_payload}</script>
  <script id="askr-slides-locale-documents" type="application/json">{payload}</script>
  <script id="askr-slides-speaker-shell" type="application/json">{shell_payload}</script>
  <script id="askr-slides-asset-integrity" type="application/json">{manifest_payload}</script>
  <script id="askr-slides-license-notices" type="application/json">{licenses_payload}</script>
  <script>{wrapper_script}</script>
</body>
</html>
'''


def parse_arguments(argv: Sequence[str] | None = None) -> PackageInputs:
    parser = argparse.ArgumentParser(
        description=(
            "Package Quarto-generated English and Traditional Chinese Reveal.js "
            "slides into one offline HTML document."
        ),
        epilog=(
            f"Assets are pinned by SHA-256 to MathJax {MATHJAX_VERSION} and its NewCM font "
            "package. The assets directory must contain mathjax/{boldsymbol.js, html.js, "
            "speech-worker.js, mathmaps/*.json} and newcm/*.woff2 from the "
            "pinned npm packages. License directory filenames: "
            + ", ".join(filename for filename, _, _ in LICENSE_INPUTS.values())
            + ". This candidate fails if generated HTML shape or external-resource "
            "closure changes. See README.md for the source-asset extraction map."
        ),
    )
    parser.add_argument(
        "--en-html", type=Path, required=True, help="Quarto output HTML for lang=en"
    )
    parser.add_argument(
        "--zh-tw-html",
        type=Path,
        required=True,
        help="Quarto output HTML for lang=zh-TW",
    )
    parser.add_argument(
        "--speaker-shell",
        type=Path,
        required=True,
        help="Quarto Reveal speaker-view.html shell",
    )
    parser.add_argument(
        "--wrapper-js",
        type=Path,
        required=True,
        help="Askr standalone presenter wrapper JavaScript",
    )
    parser.add_argument(
        "--assets-dir",
        type=Path,
        required=True,
        help=f"Pinned assets extracted from {NPM_PACKAGES['mathjax'].spec} and {NPM_PACKAGES['newcm'].spec}",
    )
    parser.add_argument(
        "--licenses-dir",
        type=Path,
        required=True,
        help="Directory containing the license text filenames listed by --help",
    )
    parser.add_argument(
        "--deck-id",
        default="floating-2q1c",
        help="Stable deck identifier (letters, digits, dot, underscore, hyphen)",
    )
    parser.add_argument(
        "--starting-locale",
        choices=("en", "zh-TW"),
        default="en",
        help="Locale initially shown when the file opens",
    )
    parser.add_argument(
        "--starting-palette",
        choices=PALETTES,
        default=DEFAULT_PALETTE,
        help="Palette initially shown when the file opens (default: %(default)s)",
    )
    parser.add_argument(
        "--starting-mode",
        choices=MODES,
        default=DEFAULT_MODE,
        help="Light or dark mode initially shown when the file opens (default: %(default)s)",
    )
    parser.add_argument(
        "--output", type=Path, required=True, help="Destination single-file HTML path"
    )
    parsed = parser.parse_args(argv)
    return PackageInputs(
        english_html=parsed.en_html,
        chinese_html=parsed.zh_tw_html,
        speaker_shell=parsed.speaker_shell,
        wrapper_script=parsed.wrapper_js,
        assets_dir=parsed.assets_dir,
        licenses_dir=parsed.licenses_dir,
        output=parsed.output,
        deck_id=parsed.deck_id,
        starting_locale=parsed.starting_locale,
        starting_palette=parsed.starting_palette,
        starting_mode=parsed.starting_mode,
    )


def validate_inputs(inputs: PackageInputs) -> None:
    paths = (
        inputs.english_html,
        inputs.chinese_html,
        inputs.speaker_shell,
        inputs.wrapper_script,
    )
    for path in paths:
        if not path.is_file():
            raise PackageError(f"input file does not exist: {path}")
    if inputs.output.resolve() in {path.resolve() for path in paths}:
        raise PackageError("output path must differ from all source inputs")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", inputs.deck_id):
        raise PackageError(
            "deck ID must use only letters, digits, dot, underscore, or hyphen"
        )
    shell = read_text(inputs.speaker_shell, "Quarto speaker view shell")
    for selector in ("current-slide", "upcoming-slide", "speaker-controls"):
        if selector not in shell:
            raise PackageError(
                f"speaker shell is missing required selector: #{selector}"
            )
    wrapper = read_text(inputs.wrapper_script, "Askr standalone wrapper script")
    if inputs.starting_palette not in PALETTES:
        raise PackageError(
            f"starting palette must be one of {', '.join(PALETTES)}; got {inputs.starting_palette!r}"
        )
    if inputs.starting_mode not in MODES:
        raise PackageError(
            f"starting mode must be one of {', '.join(MODES)}; got {inputs.starting_mode!r}"
        )
    for contract in (
        "askrStartingPalette",
        "askr-slides-shared-content",
        "askr-slides-locale-documents",
        "askr-slides-speaker-shell",
        "askr-slides-audience",
    ):
        if contract not in wrapper:
            raise PackageError(
                f"wrapper script does not implement the expected contract: {contract}"
            )
    for asset in PINNED_ASSETS:
        require_asset(inputs.assets_dir, asset)
    license_notices(inputs.licenses_dir)


def make_package(inputs: PackageInputs) -> dict[str, object]:
    validate_inputs(inputs)
    english_source = read_text(inputs.english_html, "Quarto English slide output")
    chinese_source = read_text(
        inputs.chinese_html, "Quarto Traditional Chinese slide output"
    )
    english_sections = validate_document(english_source, "en", inputs.english_html)
    chinese_sections = validate_document(chinese_source, "zh-TW", inputs.chinese_html)
    if english_sections != chinese_sections:
        missing_zh = sorted(english_sections - chinese_sections)
        missing_en = sorted(chinese_sections - english_sections)
        raise PackageError(
            f"locale slide IDs differ; missing zh-TW={missing_zh}, missing en={missing_en}"
        )

    english = prepare_locale(
        english_source, inputs.english_html, "en", inputs.assets_dir, inputs.deck_id
    )
    chinese = prepare_locale(
        chinese_source, inputs.chinese_html, "zh-TW", inputs.assets_dir, inputs.deck_id
    )
    raw_shell = read_text(inputs.speaker_shell, "Quarto Reveal speaker view shell")
    shell = strip_speaker_transport(raw_shell, inputs.speaker_shell)
    wrapper = read_text(
        inputs.wrapper_script, "Askr standalone presenter wrapper script"
    )
    document = build_outer_document(
        english,
        chinese,
        shell,
        wrapper,
        asset_manifest(inputs.assets_dir),
        license_notices(inputs.licenses_dir),
        inputs.deck_id,
        inputs.starting_locale,
        inputs.starting_palette,
        inputs.starting_mode,
        document_title(english_source) or inputs.deck_id,
    )
    inputs.output.parent.mkdir(parents=True, exist_ok=True)
    inputs.output.write_text(document, encoding="utf-8")
    if inputs.output.stat().st_size > VIEWER_FILE_LIMIT:
        print(
            f"packager: warning: {inputs.output} is "
            f"{inputs.output.stat().st_size / 2**20:.1f} MiB, over the "
            f"{VIEWER_FILE_LIMIT // 2**20} MiB per-file limit of sandboxed viewers; "
            "the file is written anyway. For such a viewer use the Claude artifact build",
            file=sys.stderr,
        )
    return {
        "output": str(inputs.output),
        "bytes": inputs.output.stat().st_size,
        "deck_id": inputs.deck_id,
        "languages": ["en", "zh-TW"],
        "starting_locale": inputs.starting_locale,
        "starting_palette": inputs.starting_palette,
        "starting_mode": inputs.starting_mode,
        "slides": len(english_sections),
        "pinned_assets": len(PINNED_ASSETS),
        "license_notices": len(LICENSE_INPUTS),
        "sha256": file_sha256(inputs.output),
    }


def main(argv: Sequence[str] | None = None) -> int:
    try:
        inputs = parse_arguments(argv)
        result = make_package(inputs)
    except PackageError as error:
        print(f"packager: error: {error}", file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
