#!/usr/bin/env python3
"""Normalize paired standalone HTML/Reveal sources for Askr's offline packager.

This bridge never invokes Quarto. It reads ordinary author-generated Reveal
HTML, inlines local CSS/JS/images, then delegates the normalized documents to
package_slides.py for the existing single-file presenter transport.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Sequence
from urllib.parse import quote, unquote, urlsplit

from askr_build import NEWCM_VERSION, ROOT, data_uri, file_sha256
from package_slides import (
    DEFAULT_MODE,
    DEFAULT_PALETTE,
    MODES,
    PALETTES,
    locate_script,
    parse_tags,
    render_tag,
    replace_spans,
)


NEWCM_DYNAMIC_SHA256 = (
    "06632edfc5bd2d36567cfc95a3f1b013c20aeb8bef55bce4a56358a163609573"
)
NEWCM_SS_WOFF_SHA256 = (
    "6539658ab3f85c769ff024b20e0fff00ce6b835534c46d32703e9b8f267a2413"
)


def resolve_local(raw: str, base_dir: Path, allowed_root: Path, kind: str) -> Path:
    value = unquote(raw.strip().strip("\"'"))
    parsed = urlsplit(value)
    if parsed.scheme or parsed.netloc or value.startswith("//"):
        raise ValueError(
            f"external {kind} is not allowed in the standalone source: {raw}"
        )
    if value.startswith("data:") or value.startswith("#"):
        raise ValueError(f"expected a local file for {kind}, found {raw}")
    path = (base_dir / parsed.path).resolve()
    if path != allowed_root and allowed_root not in path.parents:
        raise ValueError(
            f"{kind} escapes the selected asset root {allowed_root}: {raw}"
        )
    if not path.is_file():
        raise ValueError(f"missing local {kind}: {path}")
    return path


def inline_css(
    css: str, source_path: Path, allowed_root: Path, stack: tuple[Path, ...] = ()
) -> str:
    if source_path in stack:
        raise ValueError(f"cyclic CSS import: {source_path}")
    stack = (*stack, source_path)
    import_pattern = re.compile(
        r"@import\s+(?:url\(\s*)?([\"']?)([^\"')\s]+)\1\s*\)?([^;]*);", re.I
    )

    def replace_import(match: re.Match[str]) -> str:
        path = resolve_local(
            match.group(2), source_path.parent, allowed_root, "CSS import"
        )
        imported = inline_css(
            path.read_text(encoding="utf-8"), path, allowed_root, stack
        )
        media = match.group(3).strip()
        return f"@media {media}{{{imported}}}" if media else imported

    css = import_pattern.sub(replace_import, css)
    url_pattern = re.compile(r"url\(\s*([\"']?)(.*?)\1\s*\)", re.I)

    def replace_url(match: re.Match[str]) -> str:
        value = match.group(2).strip()
        if value.startswith(("data:", "#")):
            return match.group(0)
        path = resolve_local(value, source_path.parent, allowed_root, "CSS asset")
        return f'url("{data_uri(path)}")'

    return url_pattern.sub(replace_url, css)


def normalize(
    source_path: Path, output_path: Path, allowed_root: Path
) -> dict[str, int]:
    source_path = source_path.resolve()
    allowed_root = allowed_root.resolve()
    if source_path != allowed_root and allowed_root not in source_path.parents:
        raise ValueError(
            f"input HTML escapes the selected asset root {allowed_root}: {source_path}"
        )
    source = source_path.read_text(encoding="utf-8")
    tags = parse_tags(source)
    replacements: list[tuple[int, int, str]] = []
    inline_counts = {"stylesheets": 0, "scripts": 0, "images": 0}

    for tag in tags:
        if tag.name == "script" and tag.attributes.get("src"):
            raw_src = str(tag.attributes["src"])
            if raw_src.startswith("data:"):
                continue
            script_path = resolve_local(
                raw_src, source_path.parent, allowed_root, "script"
            )
            closing = source.lower().find("</script", tag.end)
            if closing < 0:
                raise ValueError(f"{source_path}: script element has no closing tag")
            closing_end = source.find(">", closing)
            if closing_end < 0:
                raise ValueError(
                    f"{source_path}: script element has no closing delimiter"
                )
            script_text = script_path.read_text(encoding="utf-8")
            script_text = re.sub(r"</script", r"<\\/script", script_text, flags=re.I)
            opening = render_tag(tag, {}, remove={"src", "integrity", "crossorigin"})
            replacements.append(
                (tag.start, closing_end + 1, f"{opening}{script_text}</script>")
            )
            inline_counts["scripts"] += 1
        elif (
            tag.name == "link"
            and "stylesheet" in str(tag.attributes.get("rel", "")).lower().split()
        ):
            raw_href = str(tag.attributes.get("href") or "")
            if raw_href.startswith("data:text/css,"):
                continue
            css_path = resolve_local(
                raw_href, source_path.parent, allowed_root, "stylesheet"
            )
            css_text = inline_css(
                css_path.read_text(encoding="utf-8"), css_path, allowed_root
            )
            href = "data:text/css," + quote(css_text, safe="")
            replacements.append(
                (
                    tag.start,
                    tag.end,
                    render_tag(
                        tag, {"href": href}, remove={"integrity", "crossorigin"}
                    ),
                )
            )
            inline_counts["stylesheets"] += 1
        elif tag.name in ("img", "source") and tag.attributes.get("src"):
            raw_src = str(tag.attributes["src"])
            if raw_src.startswith("data:"):
                continue
            path = resolve_local(raw_src, source_path.parent, allowed_root, "image")
            replacements.append(
                (tag.start, tag.end, render_tag(tag, {"src": data_uri(path)}))
            )
            inline_counts["images"] += 1
        elif tag.name == "video" and tag.attributes.get("poster"):
            path = resolve_local(
                str(tag.attributes["poster"]),
                source_path.parent,
                allowed_root,
                "video poster",
            )
            replacements.append(
                (tag.start, tag.end, render_tag(tag, {"poster": data_uri(path)}))
            )
            inline_counts["images"] += 1

    source = replace_spans(source, replacements)

    # MathJax's NewCM package requests this one metrics module for formulas in
    # the example. Map the exact pinned module before URL normalization so the
    # file:// packager never falls back to jsDelivr.
    dynamic_module = (
        allowed_root / "mathjax-fonts/chtml/dynamic/sans-serif.js"
    ).resolve()
    if allowed_root not in dynamic_module.parents or not dynamic_module.is_file():
        raise ValueError(
            f"{source_path}: pinned NewCM dynamic module is missing inside the asset root"
        )
    if file_sha256(dynamic_module) != NEWCM_DYNAMIC_SHA256:
        raise ValueError(
            f"{source_path}: NewCM dynamic module is not the pinned {NEWCM_VERSION} asset"
        )
    module_code = dynamic_module.read_text(encoding="utf-8")
    if re.search(r"</script", module_code, re.I):
        raise ValueError(
            f"{source_path}: NewCM dynamic module contains a closing script tag"
        )
    ss_font = (allowed_root / "mathjax-fonts/chtml/woff2/mjx-ncm-ss.woff2").resolve()
    if allowed_root not in ss_font.parents or not ss_font.is_file():
        raise ValueError(
            f"{source_path}: pinned NewCM sans-serif font is missing inside the asset root"
        )
    if file_sha256(ss_font) != NEWCM_SS_WOFF_SHA256:
        raise ValueError(
            f"{source_path}: NewCM sans-serif font is not the pinned {NEWCM_VERSION} asset"
        )
    sans_serif_url = 'url("%%URL%%/mjx-ncm-ss.woff2")'
    if source.count(sans_serif_url) != 1:
        raise ValueError(
            f"{source_path}: expected one pinned MathJax sans-serif font record"
        )
    source = source.replace(sans_serif_url, f'url("{data_uri(ss_font)}")', 1)
    # Run the module inline right after the MathJax bundle and mark its file
    # loaded, so nothing is fetched: no URL for a viewer's CSP to refuse
    # and nothing for MathJax to rewrite (base path, `.js`).
    _, _, engine_end = locate_script(source, "var __webpack_modules__=", source_path)
    engine_close = source.index(">", engine_end) + 1
    source = (
        source[:engine_close]
        + "\n<script>"
        + module_code
        # MathJax loads a dynamic file once and remembers the promise; mark this
        # one as loaded so it does not ask for a URL.
        + ';MathJax._.output.fonts["mathjax-newcm"].chtml_ts.MathJaxNewcmFont'
        + '.dynamicFiles["sans-serif"].promise=Promise.resolve();</script>'
        + source[engine_close:]
    )

    # The editable multi-file starter points MathJax at its local font folders.
    # The single-file packager instead replaces MathJax's own %%URL%% font
    # anchors with verified data URIs; retaining local output paths would cause
    # a file:// consumer to request a non-existent sibling folder.
    local_mathjax_fonts = re.compile(
        r'output\s*:\s*\{\s*fontURL\s*:\s*["\']\.\./mathjax-fonts/chtml/woff2["\']\s*,\s*'
        r'dynamicPrefix\s*:\s*["\']\.\./mathjax-fonts/chtml/dynamic["\']\s*\}\s*,?'
    )
    source, removed_font_config = local_mathjax_fonts.subn("output: {},", source)
    if removed_font_config != 1:
        raise ValueError(
            f"{source_path}: expected one local MathJax font-path config, found {removed_font_config}"
        )

    # Fail closed on runtime references. Language alternate links are retained
    # for the source-site language pairing.
    remaining = []
    for tag in parse_tags(source):
        if (
            tag.name == "link"
            and "stylesheet" in str(tag.attributes.get("rel", "")).lower().split()
        ):
            value = tag.attributes.get("href") or ""
            if not str(value).startswith("data:"):
                remaining.append(f"link href={value}")
        elif tag.name == "script" and tag.attributes.get("src"):
            value = tag.attributes["src"] or ""
            if not str(value).startswith("data:"):
                remaining.append(f"script src={value}")
        elif tag.name in ("img", "source") and tag.attributes.get("src"):
            value = tag.attributes["src"] or ""
            if not str(value).startswith("data:"):
                remaining.append(f"{tag.name} src={value}")
    if remaining:
        raise ValueError(
            f"{source_path}: unresolved local/external resources: "
            + ", ".join(remaining)
        )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(source, encoding="utf-8")
    return inline_counts


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--en-html", type=Path, required=True)
    parser.add_argument("--zh-tw-html", type=Path, required=True)
    parser.add_argument("--speaker-shell", type=Path, required=True)
    parser.add_argument(
        "--wrapper-js", type=Path, default=ROOT / "_extensions/askr/slides-portable.js"
    )
    parser.add_argument("--assets-dir", type=Path, required=True)
    parser.add_argument("--licenses-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--asset-root",
        type=Path,
        required=True,
        help="Explicit root; every local path must resolve inside it",
    )
    parser.add_argument("--deck-id", default="floating-2q1c")
    parser.add_argument("--starting-locale", choices=("en", "zh-TW"), default="en")
    parser.add_argument("--starting-palette", choices=PALETTES, default=DEFAULT_PALETTE)
    parser.add_argument("--starting-mode", choices=MODES, default=DEFAULT_MODE)
    args = parser.parse_args(argv)

    output = args.output.resolve()
    if output in {args.en_html.resolve(), args.zh_tw_html.resolve()}:
        parser.error("The portable output must differ from both editable HTML sources.")
    if output.suffix.lower() != ".html":
        parser.error("The portable output must have an .html extension.")

    with tempfile.TemporaryDirectory(prefix="askr-embedded-slides-") as work:
        inputs_dir = Path(work)
        try:
            en_counts = normalize(args.en_html, inputs_dir / "en.html", args.asset_root)
            zh_counts = normalize(
                args.zh_tw_html, inputs_dir / "zh-TW.html", args.asset_root
            )
        except (OSError, ValueError) as error:
            parser.error(str(error))
        command = [
            sys.executable,
            str(ROOT / "_scripts/package_slides.py"),
            "--en-html",
            str(inputs_dir / "en.html"),
            "--zh-tw-html",
            str(inputs_dir / "zh-TW.html"),
            "--speaker-shell",
            str(args.speaker_shell.resolve()),
            "--wrapper-js",
            str(args.wrapper_js.resolve()),
            "--assets-dir",
            str(args.assets_dir.resolve()),
            "--licenses-dir",
            str(args.licenses_dir.resolve()),
            "--deck-id",
            args.deck_id,
            "--starting-locale",
            args.starting_locale,
            "--starting-palette",
            args.starting_palette,
            "--starting-mode",
            args.starting_mode,
            "--output",
            str(output),
        ]
        print(f"Inlined assets: EN {en_counts}; zh-TW {zh_counts}", flush=True)
        return subprocess.run(command, check=False).returncode


if __name__ == "__main__":
    raise SystemExit(main())
