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
from html import escape, unescape
from html.parser import HTMLParser
from pathlib import Path
from typing import NoReturn
from urllib.parse import unquote, urlsplit


CDN = "https://cdn.jsdelivr.net/npm/"
# MathJax asks for its font package by name, which the CDN answers with the newest release;
# the deck names the release instead, so its math looks the same on every day it opens.
# Equal to `askr_build.NEWCM_VERSION`; `check_consistency.py` keeps them so.
NEWCM_VERSION = "4.0.0"
NEWCM = f"{CDN}@mathjax/mathjax-newcm-font@{NEWCM_VERSION}/chtml/"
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
AFTER_BODY = re.compile(
    r'<script id="quarto-html-after-body"[^>]*>.*?</script>\s*', re.DOTALL
)

# ---- The one resource walker ----
#
# Every place that can carry a URL goes through `Resources.url()`, which applies one
# rule, deny by default:
#   a file next to the deck       -> inlined (a data: URI, or the text of a CSS or JS file)
#   `data:` or `#anchor`          -> kept
#   a pinned jsDelivr npm URL     -> kept
#   anything else                 -> the build stops, naming the URL and where it was found.
# The walker visits every tag attribute, `style` attributes, `<style>` elements and linked
# CSS (`url()`, `@import`, `image-set()`), and external scripts. The inside of the deck's own
# scripts is code, not markup; a URL a script builds at run time is caught by the browser
# check, which records every request the converted deck makes.

NODE = re.compile(
    r"<!--.*?-->"
    r"|<(script|style)\b([^>]*)>(.*?)</\1>\s*"
    r"|<([a-zA-Z][\w:-]*)((?:[^>\"']|\"[^\"]*\"|'[^']*')*)>",
    re.DOTALL,
)
ATTRIBUTE = re.compile(r"""([^\s=/>"']+)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>"']+))""")
# Attributes whose value is fetched, whatever the element.
LOAD_ATTRIBUTES = {
    "src",
    "poster",
    "data",
    "xlink:href",
    "data-src",
    "data-preview-link",
}
LOAD_PATTERN = re.compile(r"^data-(?:background|preview)-(?:image|video|iframe|link)$")
SRCSET_ATTRIBUTES = {"srcset", "imagesrcset", "data-srcset"}
# Attributes that hold text or navigate, not fetch: a link to another site is not a load.
NAVIGATION = {
    ("a", "href"),
    ("area", "href"),
    ("form", "action"),
    ("blockquote", "cite"),
    ("q", "cite"),
    ("meta", "content"),
}
TEXT_ATTRIBUTES = {"title", "alt", "aria-label", "aria-description", "placeholder"}
NAVIGATION_RELATIONS = {
    "canonical",
    "alternate",
    "author",
    "license",
    "prev",
    "next",
    "help",
}


# ---- CSS, read as CSS Syntax Level 3 reads it ----
#
# A regular expression cannot tell `url("plot(1).png")` from a function call, or a string
# from a comment, so CSS is scanned token by token: comments, strings (either quote,
# backslash escapes), `url(` with a quoted or an unquoted argument (white space around it,
# escapes inside it, any letter case), `@import`, and the strings of `image-set()`.

CSS_ESCAPE = re.compile(r"\\([0-9a-fA-F]{1,6})[ \t\n\r\f]?|\\(.)", re.DOTALL)
CSS_FUNCTION = re.compile(r"-?[A-Za-z_][\w-]*\(")
CSS_SPACE = " \t\n\r\f"


def css_unescape(text: str) -> str:
    return CSS_ESCAPE.sub(
        lambda m: chr(int(m.group(1), 16)) if m.group(1) else m.group(2), text
    )


def css_quote(text: str) -> str:
    return (
        '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\a ") + '"'
    )


def css_string(text: str, i: int) -> tuple[str, int]:
    """Read the string that starts at `text[i]`; return its value and the index after it."""
    quote, j, value = text[i], i + 1, []
    while j < len(text) and text[j] != quote:
        if text[j] == "\\" and j + 1 < len(text):
            value.append(text[j : j + 2])
            j += 2
        else:
            value.append(text[j])
            j += 1
    if j >= len(text):
        raise SystemExit("CSS: a string is never closed")
    return css_unescape("".join(value)), j + 1


def css_url_argument(text: str, i: int) -> tuple[str, int]:
    """Read what follows `url(`: a string or an unquoted URL, then `)`. Return value and end."""
    while i < len(text) and text[i] in CSS_SPACE:
        i += 1
    if i < len(text) and text[i] in "\"'":
        value, i = css_string(text, i)
    else:
        start = i
        while i < len(text) and text[i] != ")" and text[i] not in CSS_SPACE:
            i += 2 if text[i] == "\\" else 1
        value = css_unescape(text[start:i])
    while i < len(text) and text[i] in CSS_SPACE:
        i += 1
    if i >= len(text) or text[i] != ")":
        raise SystemExit("CSS: a url( is not closed with )")
    return value, i + 1


def css_rewrite(text: str, on_url, on_import) -> str:
    """Rewrite the URLs of CSS: `url()`, the strings of `image-set()`, and `@import`.

    `on_url(url)` returns the URL to write; `on_import(url, media)` returns the text that
    replaces the whole rule, or None to keep the rule as written.
    """
    out, i, functions = [], 0, []
    while i < len(text):
        char = text[i]
        if text.startswith("/*", i):
            end = text.find("*/", i + 2)
            end = len(text) if end < 0 else end + 2
            out.append(text[i:end])
            i = end
        elif char in "\"'":
            value, end = css_string(text, i)
            in_set = functions and functions[-1] in ("image-set", "-webkit-image-set")
            out.append(css_quote(on_url(value)) if in_set else text[i:end])
            i = end
        elif char == "@" and text[i : i + 7].lower() == "@import":
            end = css_import(text, i, on_import)
            out.append(end[0])
            i = end[1]
        elif (call := CSS_FUNCTION.match(text, i)) and (
            i == 0 or not re.match(r"[\w-]", text[i - 1])
        ):
            name = call.group(0)[:-1].lower()
            if name == "url":
                value, end = css_url_argument(text, call.end())
                out.append(f"url({css_quote(on_url(value))})")
                i = end
            else:
                functions.append(name)
                out.append(call.group(0))
                i = call.end()
        else:
            if char == "(":
                functions.append("")
            elif char == ")" and functions:
                functions.pop()
            out.append(char)
            i += 1
    return "".join(out)


def css_import(text: str, start: int, on_import) -> tuple[str, int]:
    """Handle one `@import` rule; return its replacement text and the index after it."""
    i = start + len("@import")
    while i < len(text) and text[i] in CSS_SPACE:
        i += 1
    if text[i : i + 4].lower() == "url(":
        url, i = css_url_argument(text, i + 4)
    elif i < len(text) and text[i] in "\"'":
        url, i = css_string(text, i)
    else:
        raise SystemExit("CSS: an @import has no URL")
    end = i
    while end < len(text) and text[end] != ";":
        end += css_string(text, end)[1] - end if text[end] in "\"'" else 1
    media = text[i:end].strip()
    replacement = on_import(url, media)
    stop = min(end + 1, len(text))
    return (text[start:stop] if replacement is None else replacement), stop


class Resources:
    """Walk a page and bring every reference under the rule above.

    With `inline=False` the same walk only checks: a file reference that would have been
    inlined is an error, so a converted page can be audited by the code that made it.
    """

    def __init__(
        self, page: Path, version: str, reveal: str, *, inline: bool = True
    ) -> None:
        self.page = page
        self.folder = page.parent
        self.version = version
        self.reveal = reveal
        self.inline = inline
        self.askr = f"{CDN}askr-slides@{version}/dist/"
        self.dropped: list[str] = []
        self.inlined: list[str] = []
        self.loads: list[str] = []

    # ---- The rule ----

    def refuse(self, url: str, where: str, why: str) -> NoReturn:
        raise SystemExit(f"{self.page.name}: {url} ({where}) {why}")

    def locate(self, raw: str, base: Path, where: str) -> Path | None:
        """Return the local file a reference names, or None to keep it; stop on anything else."""
        url = raw.strip()
        if not url or url.startswith(("#", "data:")):
            return None
        if PINNED_CDN.match(url):
            self.loads.append(url)
            return None
        parts = urlsplit(url)
        if parts.scheme or parts.netloc:
            return self.refuse(
                url, where, "is not a pinned jsDelivr npm URL, so a viewer may block it"
            )
        file = (base / unquote(parts.path)).resolve()
        if not file.is_file():
            return self.refuse(url, where, f"does not exist ({file})")
        if not self.inline:
            return self.refuse(url, where, "is a file reference left in the page")
        return file

    def url(self, raw: str, base: Path, where: str) -> str:
        """Apply the rule to one URL; return what stands in its place."""
        file = self.locate(raw, base, where)
        if file is None:
            return raw
        data = file.read_bytes()
        media = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        self.inlined.append(f"{raw} ({len(data):,} bytes, as a data: URI)")
        fragment = urlsplit(raw).fragment
        uri = f"data:{media};base64,{base64.b64encode(data).decode('ascii')}"
        return uri + (f"#{fragment}" if fragment else "")

    def css(self, text: str, base: Path, where: str) -> str:
        """Apply the rule to the `@import`, `url()` and `image-set()` references of CSS."""

        def imported(url: str, media: str) -> str | None:
            file = self.locate(url, base, f"@import in {where}")
            if file is None:
                return None
            body = self.css(file.read_text(encoding="utf-8"), file.parent, str(file))
            self.inlined.append(f"{url} ({file.stat().st_size:,} bytes)")
            return f"@media {media} {{{body}}}" if media else body

        return css_rewrite(
            text, lambda url: self.url(url, base, f"url() in {where}"), imported
        )

    def srcset(self, value: str, where: str) -> str:
        """Apply the rule to each candidate of a `srcset`; a data: URI may hold commas."""
        candidates = []
        i, n = 0, len(value)
        while i < n:
            while i < n and (value[i].isspace() or value[i] == ","):
                i += 1
            start = i
            while i < n and not value[i].isspace():
                i += 1
            token, descriptor = value[start:i], ""
            if token.endswith(","):
                token = token.rstrip(",")
            else:
                start, depth = i, 0
                while i < n and not (value[i] == "," and depth == 0):
                    depth += (value[i] == "(") - (value[i] == ")")
                    i += 1
                descriptor = value[start:i].strip()
            if token:
                candidates.append(
                    f"{self.url(token, self.folder, where)} {descriptor}".strip()
                )
        return ", ".join(candidates)

    # ---- Attributes ----

    def looks_like_url(self, value: str) -> bool:
        """An attribute no rule names counts as a URL when it is one or names a file here."""
        if not value or re.search(r"\s", value) or value.startswith("#"):
            return False
        if re.match(r"^(?:https?:)?//", value):
            return True
        if "/" not in value and "." not in value:
            return False
        try:
            return (self.folder / unquote(urlsplit(value).path)).is_file()
        except (OSError, ValueError):
            return False

    def attribute(self, tag: str, name: str, value: str) -> str:
        where = f"<{tag} {name}>"
        if name.startswith("xmlns") or name in TEXT_ATTRIBUTES:
            return value
        if (tag, name) in NAVIGATION:
            return value
        if name == "style":
            return self.css(value, self.folder, f"style attribute of <{tag}>")
        if name in SRCSET_ATTRIBUTES:
            return self.srcset(value, where)
        if name == "data-background-video":
            return self.background_video(value, where)
        loaded = name in LOAD_ATTRIBUTES or LOAD_PATTERN.match(name)
        if loaded or (name == "href" and tag not in {"a", "area"}):
            return self.url(value, self.folder, where)
        if self.looks_like_url(value):
            return self.url(value, self.folder, where)
        return value

    def background_video(self, value: str, where: str) -> str:
        """Reveal splits this list on commas, so only pinned CDN URLs fit; no file is inlined."""
        for part in value.split(","):
            if not PINNED_CDN.match(part.strip()):
                self.refuse(
                    part.strip() or value,
                    where,
                    "is not a pinned jsDelivr npm URL. The artifact build does not carry "
                    "background videos (a file is too large to inline, and a data: URI "
                    "breaks Reveal's comma-separated list); use the offline single file",
                )
            self.loads.append(part.strip())
        return value

    def attributes(self, tag: str, text: str) -> str:
        def one(match: re.Match[str]) -> str:
            raw = next(group for group in match.groups()[2:] if group is not None)
            value = unescape(raw)
            new = self.attribute(tag.lower(), match.group(1).lower(), value)
            if new == value:
                return match.group(0)
            return f'{match.group(1)}{match.group(2)}"{escape(new, quote=True)}"'

        return ATTRIBUTE.sub(one, text)

    # ---- Elements ----

    def walk(self, text: str) -> str:
        """Visit every tag, style element and external script of the page."""
        return NODE.sub(self.node, text)

    def node(self, match: re.Match[str]) -> str:
        if match.group(0).startswith("<!--"):
            return match.group(0)
        if match.group(1):
            return self.raw_element(match)
        tag, text = match.group(4), match.group(5)
        if tag.lower() == "link":
            return self.link(match)
        return f"<{tag}{self.attributes(tag, text)}>"

    def raw_element(self, match: re.Match[str]) -> str:
        tag, attributes, body = match.group(1, 2, 3)
        if tag == "style":
            css = self.css(body, self.folder, "<style>")
            return f"<style{attributes}>{css}</style>\n"
        if re.search(r"\bsrc\s*=", attributes):
            return self.script(attributes, match.group(0))
        return match.group(0)

    def library(self, path: str, url: str) -> str | None:
        """The CDN URL of a library, None to drop it, or "inline" to keep its text."""
        target = self.library_url(path)
        if target not in (None, "inline"):
            self.loads.append(target)
        if target is None:
            self.dropped.append(url)
        return target

    def script(self, attribute_text: str, original: str) -> str:
        attributes = {
            m.group(1).lower(): unescape(
                next(g for g in m.groups()[2:] if g is not None)
            )
            for m in ATTRIBUTE.finditer(attribute_text)
        }
        url = attributes["src"]
        file = self.locate(url, self.folder, "<script src>")
        if file is None:
            return original
        libs = LIBRARY_PATH.search(file.as_posix())
        if libs:
            target = self.library(libs.group(1), url)
            return "" if target is None else f'<script src="{target}"></script>\n'
        for flag in ("defer", "async"):
            if flag in attributes:
                self.refuse(
                    url,
                    "<script src>",
                    f"has `{flag}`, which an inlined script cannot keep; remove it",
                )
        extra = ' type="module"' if attributes.get("type") == "module" else ""
        body = file.read_text(encoding="utf-8").replace("</script", "<\\/script")
        self.inlined.append(f"{url} ({file.stat().st_size:,} bytes)")
        return f"<script{extra}>\n{body}\n</script>\n"

    def link(self, match: re.Match[str]) -> str:
        text = match.group(5)
        attributes = {
            m.group(1).lower(): unescape(
                next(g for g in m.groups()[2:] if g is not None)
            )
            for m in ATTRIBUTE.finditer(text)
        }
        relations = set(attributes.get("rel", "").lower().split())
        url = attributes.get("href", "")
        if "alternate" in relations and attributes.get("hreflang"):
            self.dropped.append(url)  # the counterpart deck is not in the artifact
            return ""
        if "askr-portable-html" in relations:
            self.dropped.append(url)  # the offline download is not part of the artifact
            return ""
        if "stylesheet" not in relations:
            if relations & NAVIGATION_RELATIONS:
                return match.group(0)
            return f"<link{self.attributes('link', text)}>\n"
        file = self.locate(url, self.folder, "<link rel=stylesheet>")
        if file is None:
            return match.group(0)
        libs = LIBRARY_PATH.search(file.as_posix())
        target = self.library(libs.group(1), url) if libs else "inline"
        if target is None:
            return ""
        kept = "".join(
            f' {name}="{escape(attributes[name])}"'
            for name in ("media", "id", "title")
            if name in attributes
        )
        if target != "inline":
            return f'<link rel="stylesheet" href="{target}"{kept}>\n'
        css = self.css(file.read_text(encoding="utf-8"), file.parent, str(file))
        self.inlined.append(f"{url} ({file.stat().st_size:,} bytes)")
        return f"<style{kept}>\n{css}\n</style>\n"

    def library_url(self, path: str) -> str | None:
        """Map a path under Quarto's `libs/` folder to a CDN URL, "inline", or None to drop it."""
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
    """Stop MathJax's speech and braille (a viewer's CSP refuses the worker's fetches) and pin its fonts."""
    options = 'ignoreHtmlClass:"tex2jax_ignore|aria-status"'
    if options not in text:
        raise SystemExit(
            f"{page.name}: cannot find the MathJax options that Askr's filter writes"
        )
    text = text.replace(
        options, options + ",menuOptions:{settings:{speech:false,braille:false}}", 1
    )
    fonts = f'window.MathJax.output={{fontURL:"{NEWCM}woff2",dynamicPrefix:"{NEWCM}dynamic"}};'
    return text.replace("window.MathJax.options=", fonts + "window.MathJax.options=", 1)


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


def check_sources(page: Path, text: str) -> list[str]:
    """Audit a converted page with the same walker: stop on any reference the rule refuses.

    Returns every pinned CDN URL the page loads.
    """
    audit = Resources(page, "0.0.0", "0.0.0", inline=False)
    audit.walk(text)
    return audit.loads


def convert(
    page: Path, extension_dir: Path | None, version: str | None
) -> tuple[str, Resources]:
    text = page.read_text(encoding="utf-8")
    extension = find_extension(page.parent, extension_dir)
    version = version or extension_version(extension)
    conversion = Resources(page, version, reveal_version(page, text))
    check_unsupported(page, text)
    text = replace_askr_blocks(text, extension, conversion.askr)
    text = AFTER_BODY.sub("", text)
    text = conversion.walk(text)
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
