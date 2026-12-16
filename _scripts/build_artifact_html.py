#!/usr/bin/env python3
"""Turn a rendered `askr-revealjs` deck into one small HTML file for a Claude artifact.

An artifact tool asks the publisher to read every file it did not write, so the
page must hold only the deck's own content. This script rewrites the page Quarto
renders (`quarto render deck.qmd --to askr-revealjs`, without `embed-resources`):

- Reveal.js, MathJax and the Askr runtime and theme are loaded from jsDelivr at
  pinned versions instead of from the `deck_files/` folder or inline;
- Quarto's own Reveal plugins load from the `askr-slides` package, which ships them;
- the deck's own scripts, styles and images are inlined, so the result is one file;
- code that cannot run in a viewer, or that no CDN carries (clipboard, tabsets,
  hover cards, the Notes plugin), is dropped.

The script needs only Python 3.12. It finds the Askr extension in the project
that holds the deck (`_extensions/askr/`): its version is the `askr-slides`
version to load, and its `slides-*.html` files are the blocks to replace.

    python3 build_artifact_html.py deck.html -o deck-artifact.html

The file is published at `dist/tools/build_artifact_html.py` in `askr-slides`,
so it can be fetched at the version of the runtime it targets.
"""

from __future__ import annotations

import argparse
import base64
import mimetypes
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


CDN = "https://cdn.jsdelivr.net/npm/"
LIMIT_MIB = 16  # the artifact viewer's size limit for one file
PINNED_CDN = re.compile(rf"^{re.escape(CDN)}(?:@[\w.-]+/)?[\w.-]+@\d+\.\d+\.\d+/")

# A rendered deck loads these Reveal plugins from Reveal's own package.
REVEAL_PLUGINS = {"search", "zoom", "highlight", "markdown", "math"}
# Quarto's own plugins; the `askr-slides` package ships them under `dist/quarto/`.
QUARTO_PLUGINS = {
    "quarto-line-highlight",
    "reveal-menu",
    "quarto-support",
    "pdf-export",
}
# Libraries a deck only needs for features this build does not offer.
DROPPED_LIBRARIES = ("quarto-html/tippy", "quarto-html/popper", "quarto-html/tabby")
DROPPED_LIBRARIES += ("quarto-html/light-border", "clipboard/")
# Markup that needs a dropped library; the build stops rather than ship it broken.
UNSUPPORTED_MARKUP = {
    "panel-tabset": "tabsets",
    "code-copy-button": "code copy buttons",
}

LIBRARY_PATH = re.compile(r"/(?:[^/]+_files/libs|site_libs)/(.+)$")
ATTRIBUTE = re.compile(r'([\w:-]+)(?:="([^"]*)")?')
TAG_BODY = r"""(?:[^>"']|"[^"]*"|'[^']*')*"""
# A script or style element, body included: the text inside is the deck's code, not markup.
RAW_ELEMENT = re.compile(r"<(script|style)\b([^>]*)>(.*?)</\1>\s*", re.DOTALL)
LINK = re.compile(rf"<link\b({TAG_BODY})>\s*")
IMG = re.compile(rf"<img\b({TAG_BODY})>")
CSS_URL = re.compile(r"url\(\s*(['\"]?)([^)'\"]+)\1\s*\)")
AFTER_BODY = re.compile(
    r'<script id="quarto-html-after-body"[^>]*>.*?</script>\s*', re.DOTALL
)


class Conversion:
    """One deck's conversion: the text being rewritten and what is left to report."""

    def __init__(self, page: Path, version: str, reveal: str) -> None:
        self.page = page
        self.folder = page.parent
        self.version = version
        self.reveal = reveal
        self.askr = f"{CDN}askr-slides@{version}/dist/"
        self.dropped: list[str] = []
        self.inlined: list[str] = []

    # ---- Where a reference goes ----

    def library_url(self, path: str) -> str | None:
        """Map a path under the deck's `libs/` folder to a CDN URL, or None to drop it."""
        if any(path.startswith(prefix) for prefix in DROPPED_LIBRARIES):
            return None
        reveal_root = f"{CDN}reveal.js@{self.reveal}/"
        parts = path.split("/")
        if path.startswith("quarto-html/quarto-syntax-highlighting"):
            return "inline"  # Pandoc's own code colors, not a library
        if parts[0] == "revealjs" and parts[1:3] == ["dist", "theme"]:
            return f"{self.askr}theme/askr-slides.css"
        if parts[0] == "revealjs" and parts[1] == "dist":
            return reveal_root + "/".join(parts[1:])
        if parts[0] == "revealjs" and parts[1] == "plugin":
            plugin = parts[2]
            if plugin == "notes":
                return None  # its speaker page is served as text/plain by jsDelivr
            if plugin in REVEAL_PLUGINS:
                return reveal_root + "/".join(parts[1:])
            if plugin in QUARTO_PLUGINS:
                return f"{self.askr}quarto/{plugin}/{parts[-1]}"
        raise SystemExit(
            f"{self.page.name}: the deck loads {path}, which no CDN carries and the "
            "artifact build does not support. Remove the feature that needs it."
        )

    def resolve(self, url: str, base: Path) -> tuple[str, Path] | None:
        """Return (path under libs/ or "", file) for a relative reference; None if it is external."""
        parts = urlsplit(url)
        if parts.scheme or parts.netloc or url.startswith(("#", "data:")):
            return None
        file = (base / unquote(parts.path)).resolve()
        # Quarto puts its libraries in `<deck>_files/libs/` for one page and in
        # `site_libs/` (above the page) in a website; both hold the same tree.
        libs = LIBRARY_PATH.search(file.as_posix())
        return (libs.group(1) if libs else ""), file

    def read(self, file: Path, url: str) -> bytes:
        if not file.is_file():
            raise SystemExit(f"{self.page.name}: {url} does not exist ({file})")
        return file.read_bytes()

    def data_uri(self, url: str, base: Path) -> str:
        resolved = self.resolve(url, base)
        if resolved is None:
            return url
        _, file = resolved
        data = self.read(file, url)
        media = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        self.inlined.append(f"{url} ({len(data):,} bytes, as a data: URI)")
        return f"data:{media};base64,{base64.b64encode(data).decode('ascii')}"

    def inline_css(self, css: str, base: Path) -> str:
        def replace(match: re.Match[str]) -> str:
            return f'url("{self.data_uri(match.group(2), base)}")'

        return CSS_URL.sub(replace, css)

    # ---- The rewrites ----

    def rewrite(self, text: str) -> str:
        """Rewrite the page's references, leaving the inside of the deck's own scripts alone."""
        pieces = []
        position = 0
        for match in RAW_ELEMENT.finditer(text):
            pieces.append(self.markup(text[position : match.start()]))
            pieces.append(self.raw_element(match))
            position = match.end()
        pieces.append(self.markup(text[position:]))
        return "".join(pieces)

    def markup(self, text: str) -> str:
        text = LINK.sub(self.link, text)
        text = IMG.sub(self.image, text)
        return self.background_images(text)

    def raw_element(self, match: re.Match[str]) -> str:
        tag, attributes, body = match.groups()
        if tag == "style":
            css = self.inline_css(body, self.folder)
            return f"<style{attributes}>{css}</style>\n"
        if "src=" in attributes and not body.strip():
            return self.script(attributes, match.group(0))
        return match.group(0)

    def script(self, attribute_text: str, original: str) -> str:
        attributes = attributes_of(attribute_text)
        url = attributes.get("src")
        if url is None:
            return original
        resolved = self.resolve(url, self.folder)
        if resolved is None:
            return original
        path, file = resolved
        if path:
            target = self.library_url(path)
            if target is None:
                self.dropped.append(url)
                return ""
            return f'<script src="{target}"></script>\n'
        for flag in ("defer", "async"):
            if flag in attributes:
                raise SystemExit(
                    f"{self.page.name}: {url} has `{flag}`, which an inlined script cannot keep. Remove it."
                )
        extra = ' type="module"' if attributes.get("type") == "module" else ""
        body = self.read(file, url).decode("utf-8").replace("</script", "<\\/script")
        self.inlined.append(f"{url} ({file.stat().st_size:,} bytes)")
        return f"<script{extra}>\n{body}\n</script>\n"

    def link(self, match: re.Match[str]) -> str:
        attributes = attributes_of(match.group(1))
        relations = attributes.get("rel", "").split()
        url = attributes.get("href", "")
        if "alternate" in relations and attributes.get("hreflang"):
            self.dropped.append(url)  # the counterpart deck is not in the artifact
            return ""
        if "askr-portable-html" in relations:
            self.dropped.append(url)  # the offline download is not part of the artifact
            return ""
        if "stylesheet" not in relations:
            return match.group(0)
        resolved = self.resolve(url, self.folder)
        if resolved is None:
            return match.group(0)
        path, file = resolved
        target = self.library_url(path) if path else "inline"
        if target is None:
            self.dropped.append(url)
            return ""
        if target != "inline":
            return f'<link rel="stylesheet" href="{target}">\n'
        css = self.inline_css(self.read(file, url).decode("utf-8"), file.parent)
        identifier = f' id="{attributes["id"]}"' if "id" in attributes else ""
        self.inlined.append(f"{url} ({file.stat().st_size:,} bytes)")
        return f"<style{identifier}>\n{css}\n</style>\n"

    def image(self, match: re.Match[str]) -> str:
        tag = match.group(0)
        for name in ("src", "data-src"):
            value = attributes_of(match.group(1)).get(name)
            if value:
                tag = tag.replace(
                    f'{name}="{value}"', f'{name}="{self.data_uri(value, self.folder)}"'
                )
        return tag

    def background_images(self, text: str) -> str:
        pattern = re.compile(r'(data-background-image=")([^"]+)(")')
        return pattern.sub(
            lambda m: m.group(1) + self.data_uri(m.group(2), self.folder) + m.group(3),
            text,
        )


def attributes_of(text: str) -> dict[str, str]:
    return {name: value for name, value in ATTRIBUTE.findall(text)}


# ---- Finding Askr's own blocks, whatever Quarto did to them ----
#
# Quarto reads the page back and writes it again: indentation changes and markup is
# re-serialized (`data-x` becomes `data-x=""`, `viewBox` becomes `viewbox`), but the
# text of a script or style stays. So a script or style is found by its words, and a
# markup element by its tag and `id` or `class`.

VOID = frozenset(
    "area base br col embed hr img input link meta source track wbr".split()
)
RAW = re.compile(r"<(script|style)\b[^>]*>(.*?)</\1>", re.DOTALL)


class TopLevel(HTMLParser):
    """Collect the tag and attributes of each outermost element of a markup string."""

    def __init__(self) -> None:
        super().__init__()
        self.depth = 0
        self.elements: list[tuple[str, dict[str, str | None]]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if self.depth == 0:
            self.elements.append((tag, dict(attrs)))
        if tag not in VOID:
            self.depth += 1

    def handle_endtag(self, tag: str) -> None:
        self.depth -= 1


def word_span(
    text: str, tokens: list[tuple[str, int, int]], block: str
) -> tuple[int, int] | None:
    """Find a block of text in the page, ignoring white space; return its span."""
    words = block.split()
    texts = [token[0] for token in tokens]
    for index, word in enumerate(texts):
        if word == words[0] and texts[index : index + len(words)] == words:
            return tokens[index][1], tokens[index + len(words) - 1][2]
    return None


def enclosing_element(text: str, tag: str, inner: tuple[int, int]) -> tuple[int, int]:
    """Widen the span of a script's or style's text to its whole element."""
    return text.rindex(f"<{tag}", 0, inner[0]), text.index(f"</{tag}>", inner[1]) + len(
        tag
    ) + 3


def element_span(
    text: str, tag: str, attrs: dict[str, str | None]
) -> tuple[int, int] | None:
    """Find an element by tag and `id` (or `class`), and follow it to its closing tag."""
    key = "id" if attrs.get("id") else "class"
    if not attrs.get(key):
        return None
    opening = re.search(rf'<{tag}\b[^>]*\b{key}="{re.escape(attrs[key])}"[^>]*>', text)
    if not opening:
        return None
    depth = 0
    for match in re.finditer(rf"<(/?){tag}\b[^>]*>", text[opening.start() :]):
        depth += -1 if match.group(1) else 1
        if depth == 0:
            return opening.start(), opening.start() + match.end()
    return None


def replace_askr_blocks(text: str, extension: Path, askr: str) -> str:
    """Swap the inline runtime for two script tags, and stop if a block is missing."""
    tokens = [(m.group(0), m.start(), m.end()) for m in re.finditer(r"\S+", text)]
    removals: list[tuple[int, int, str]] = []  # span and what replaces it
    runtime_scripts = []
    for fragment in sorted(extension.glob("slides-*.html")):
        source = fragment.read_text(encoding="utf-8")
        is_init = fragment.name == "slides-theme-init.html"
        markup = RAW.sub("", source)
        for tag, body in ((m.group(1), m.group(2)) for m in RAW.finditer(source)):
            inner = word_span(text, tokens, body)
            if inner is None:
                raise SystemExit(
                    f"The page does not contain the {tag} of {fragment.name} from {extension}. "
                    "Render the deck with that Askr version, in the askr-revealjs format."
                )
            span = enclosing_element(text, tag, inner)
            if tag == "script" and is_init:
                removals.append(
                    (*span, f'<script src="{askr}askr-theme-init.js"></script>')
                )
            else:
                removals.append((*span, ""))
                if tag == "script":
                    runtime_scripts.append(span)
        walker = TopLevel()
        walker.feed(markup)
        for tag, attrs in walker.elements:
            span = element_span(text, tag, attrs)
            if span is None:
                raise SystemExit(
                    f"The page does not contain the <{tag}> element of {fragment.name}."
                )
            removals.append((*span, ""))
    first = min(runtime_scripts)
    for start, end, replacement in sorted(removals, reverse=True):
        if (start, end) == first:
            replacement = f'<script src="{askr}askr-slides.js"></script>'
        text = text[:start] + replacement + text[end:]
    return text


def turn_off_speech(page: Path, text: str) -> str:
    """Stop MathJax's speech and braille: their worker fetches rules a viewer's CSP refuses."""
    options = 'ignoreHtmlClass:"tex2jax_ignore|aria-status"'
    if options not in text:
        raise SystemExit(
            f"{page.name}: cannot find the MathJax options that Askr's filter writes"
        )
    return text.replace(
        options, options + ",menuOptions:{settings:{speech:false,braille:false}}", 1
    )


def find_extension(folder: Path, given: Path | None) -> Path:
    if given:
        return given
    for parent in (folder, *folder.parents):
        candidate = parent / "_extensions/askr"
        if (candidate / "_extension.yml").is_file():
            return candidate
    raise SystemExit("No _extensions/askr found above the deck; pass --extension-dir.")


def extension_version(extension: Path) -> str:
    for line in (extension / "_extension.yml").read_text(encoding="utf-8").splitlines():
        if match := re.fullmatch(r"version:\s*[\"']?(\d+\.\d+\.\d+)[\"']?\s*", line):
            return match.group(1)
    raise SystemExit(f"{extension}/_extension.yml has no top-level version")


def reveal_version(page: Path, text: str) -> str:
    """Read the Reveal.js release from the deck's own copy, which the CDN URL must match."""
    match = re.search(
        r'<script src="([^"]*(?:libs|site_libs)/revealjs/dist/reveal\.js)"', text
    )
    if not match:
        raise SystemExit(
            f"{page.name} does not load Reveal.js; is it an askr-revealjs deck?"
        )
    source = (page.parent / match.group(1)).read_text(encoding="utf-8")[:300]
    found = re.search(r"reveal\.js\s+v?(\d+\.\d+\.\d+)", source, re.IGNORECASE)
    if not found:
        raise SystemExit(f"Cannot read the Reveal.js version from {match.group(1)}")
    return found.group(1)


# ---- Checking and reporting ----


def check_unsupported(page: Path, text: str) -> None:
    """Stop on markup that needs a library this build drops (Quarto's own handler is excluded)."""
    deck = AFTER_BODY.sub("", text)
    for marker, feature in UNSUPPORTED_MARKUP.items():
        if marker in deck:
            raise SystemExit(
                f"{page.name} uses {feature}, which needs a library the artifact build "
                "does not load. Remove them or deliver the deck another way."
            )


def load_sources(text: str) -> list[str]:
    """Every URL the page fetches: script, stylesheet, `@import`, `url()` and `src`."""
    found = re.findall(r'<script\b[^>]*\bsrc="([^"]+)"', text)
    found += re.findall(r'<link\b[^>]*\bhref="([^"]+)"[^>]*>', text)
    found += re.findall(
        r'<(?:iframe|source|video|audio|embed)\b[^>]*\bsrc="([^"]+)"', text
    )
    found += re.findall(r'<img\b[^>]*\bsrc="([^"]+)"', text)
    found += css_references(text)
    return found


def css_references(text: str) -> list[str]:
    """Every `url()` and `@import` in the page's style elements and `style` attributes."""
    found = []
    styles = [m.group(3) for m in RAW_ELEMENT.finditer(text) if m.group(1) == "style"]
    styles += re.findall(r'\bstyle="([^"]*)"', text)
    for css in styles:
        found += [m.group(2) for m in CSS_URL.finditer(css)]
        found += re.findall(r"@import\s*['\"]([^'\"]+)['\"]", css)
    return found


def check_sources(page: Path, text: str) -> list[str]:
    """Stop on any load that is not a pinned CDN URL or inline data; return the loads."""
    sources = load_sources(text)
    stray = sorted(
        {
            url
            for url in sources
            if not url.startswith(("data:", "#")) and not PINNED_CDN.match(url)
        }
    )
    if stray:
        raise SystemExit(
            f"{page.name}: these loads are not pinned jsDelivr npm URLs: "
            + ", ".join(stray)
        )
    return sources


def convert(
    page: Path, extension_dir: Path | None, version: str | None
) -> tuple[str, Conversion]:
    text = page.read_text(encoding="utf-8")
    extension = find_extension(page.parent, extension_dir)
    version = version or extension_version(extension)
    conversion = Conversion(page, version, reveal_version(page, text))
    check_unsupported(page, text)
    text = replace_askr_blocks(text, extension, conversion.askr)
    text = AFTER_BODY.sub("", text)
    text = conversion.rewrite(text)
    text = re.sub(r"RevealNotes\s*,\s*|,\s*RevealNotes\b", "", text)
    text = turn_off_speech(page, text)
    return text, conversion


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "deck", type=Path, help="rendered askr-revealjs HTML (not embed-resources)"
    )
    parser.add_argument(
        "-o", "--output", type=Path, required=True, help="artifact HTML to write"
    )
    parser.add_argument(
        "--askr-slides-version",
        help="default: the version of the deck's Askr extension",
    )
    parser.add_argument(
        "--extension-dir", type=Path, help="default: _extensions/askr above the deck"
    )
    parser.add_argument("--max-mib", type=float, default=LIMIT_MIB)
    args = parser.parse_args()

    text, conversion = convert(
        args.deck.resolve(), args.extension_dir, args.askr_slides_version
    )
    sources = check_sources(args.deck, text)
    size = len(text.encode("utf-8"))
    if size > args.max_mib * 2**20:
        raise SystemExit(
            f"{args.output.name} is {size / 2**20:.1f} MiB, over the {args.max_mib} MiB limit"
        )
    args.output.write_text(text, encoding="utf-8")
    print(
        f"{args.output}: {size:,} bytes; askr-slides {conversion.version}, Reveal.js {conversion.reveal}"
    )
    print("Loads from:")
    for url in sorted(set(sources)):
        print(f"  {url}")
    print(
        f"Inlined from the deck ({len(conversion.inlined)}): "
        + "; ".join(conversion.inlined)
    )
    print(f"Dropped ({len(conversion.dropped)}): " + "; ".join(conversion.dropped))
    return 0


if __name__ == "__main__":
    sys.exit(main())
