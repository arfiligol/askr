#!/usr/bin/env python3
"""Build two no-Quarto Reveal pages from editable HTML and pinned local assets."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from askr_build import (
    LICENSE_NOTICE_SOURCES,
    MATHJAX_VERSION,
    NEWCM_VERSION,
    NPM_PACKAGES,
    PLOTLY_BASIC_SCRIPT,
    PLOTLY_VERSION,
    REVEAL_VERSION,
    ROOT,
    copy_required,
    file_sha256,
)
from package_slides import parse_tags, section_ids


SOURCE = ROOT / "_scripts/html_starter"
FRAGMENTS = (
    "slides-controls.html",
    "slides-chrome.html",
    "slides-motion.html",
    "slides-timeline.html",
    "slides-contents.html",
    "slides-help.html",
    "slides-laser.html",
    "slides-presenter.html",
)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--repo",
        type=Path,
        default=ROOT,
        help="Askr checkout with the slides extension and topology SVG",
    )
    parser.add_argument(
        "--deps",
        type=Path,
        required=True,
        help="Verified Reveal/MathJax asset tree from the pinned dependency bundle",
    )
    parser.add_argument(
        "--out", type=Path, required=True, help="Fresh output directory"
    )
    args = parser.parse_args()

    repo = args.repo.resolve()
    deps = args.deps.resolve()
    out = args.out.resolve()
    if (
        out == Path("/")
        or out in (repo, deps)
        or repo in out.parents
        or deps in out.parents
    ):
        raise SystemExit("Refusing to use a source or dependency directory as output")
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise SystemExit("Choose a new or empty output directory")

    theme_css = sorted((deps / "site_libs/revealjs/dist/theme").glob("quarto-*.css"))
    if len(theme_css) != 1:
        raise SystemExit(
            f"Expected one compiled Quarto/Askr theme CSS, found {len(theme_css)}"
        )
    reveal_js = deps / "site_libs/revealjs/dist/reveal.js"
    reveal_head = reveal_js.read_text(encoding="utf-8")[:120]
    if f"reveal.js {REVEAL_VERSION}" not in reveal_head:
        raise SystemExit(f"Pinned Reveal input must be reveal.js {REVEAL_VERSION}")

    # Copy the exact runtime tree from the verified pinned dependency bundle.
    for relative in ("site_libs/revealjs", "mathjax", "mathjax-fonts"):
        copy_required(deps / relative, out / relative)
    copy_required(repo / "LICENSE", out / "LICENSE-Askr.txt")
    copy_required(LICENSE_NOTICE_SOURCES["plotly-mit.txt"], out / "LICENSE-Plotly.txt")
    copy_required(LICENSE_NOTICE_SOURCES["quarto-mit.txt"], out / "LICENSE-Quarto.txt")
    copy_required(
        LICENSE_NOTICE_SOURCES["lucide-isc-feather-mit.txt"],
        out / "LICENSE-Lucide-Feather.txt",
    )
    copy_required(
        repo / "slides/floating-2q1c/assets/floating-topology.svg",
        out / "assets/floating-topology.svg",
    )
    copy_required(
        repo / "slides/floating-2q1c/assets" / PLOTLY_BASIC_SCRIPT,
        out / "assets" / PLOTLY_BASIC_SCRIPT,
    )
    copy_required(
        repo / "slides/floating-2q1c/assets/plotly-slide.js",
        out / "assets/plotly-slide.js",
    )
    copy_required(SOURCE / "deck.css", out / "assets/deck.css")
    copy_required(
        SOURCE / "README-standalone-authoring.md",
        out / "README-standalone-authoring.md",
    )
    (out / "NOTICES.md").write_text(
        "# Third-party notices\n\n"
        "- Askr presentation fragments and theme: MIT; see `LICENSE-Askr.txt`.\n"
        f"- Reveal.js {REVEAL_VERSION} and Notes plugin: MIT; see `site_libs/revealjs/LICENSE.txt`.\n"
        "- Quarto-generated theme CSS: see `LICENSE-Quarto.txt` for Quarto's MIT license.\n"
        f"- MathJax {MATHJAX_VERSION} and New Computer Modern font package {NEWCM_VERSION}: Apache-2.0; see the license files under `mathjax/` and `mathjax-fonts/`.\n"
        f"- Plotly.js {PLOTLY_VERSION}: MIT; see `LICENSE-Plotly.txt`.\n"
        "- Lucide and Feather toolbar icon references: ISC and MIT; see `LICENSE-Lucide-Feather.txt`.\n"
        "- Source Sans Pro: see `site_libs/revealjs/dist/theme/fonts/source-sans-pro/LICENSE`.\n",
        encoding="utf-8",
    )

    # Preserve the Quarto-compiled source CSS verbatim, and derive its local-only
    # counterpart by removing only the two unused Google Fonts imports.
    copied_theme = out / "site_libs/revealjs/dist/theme" / theme_css[0].name
    copy_required(theme_css[0], copied_theme)
    css = copied_theme.read_text(encoding="utf-8")
    css, removed = re.subn(
        r'@import\s*(?:url\()?"https://fonts\.googleapis\.com[^;]*;', "", css
    )
    if removed != 2 or "fonts.googleapis.com" in css:
        raise SystemExit(
            f"Expected to remove exactly two remote font imports; removed {removed}"
        )
    offline_css = copied_theme.with_name("askr-slides-offline.css")
    offline_css.write_text(css, encoding="utf-8")

    theme_init = (
        (repo / "_extensions/askr/slides-theme-init.html")
        .read_text(encoding="utf-8")
        .strip()
    )
    fragments = []
    fragment_hashes = {}
    for name in FRAGMENTS:
        path = repo / "_extensions/askr" / name
        source = path.read_text(encoding="utf-8").strip()
        if not source:
            raise SystemExit(f"Askr fragment is empty: {path}")
        fragments.append(source)
        fragment_hashes[name] = file_sha256(path)
    all_fragments = "\n\n".join(fragments)

    template = (SOURCE / "page.html").read_text(encoding="utf-8")
    page_specs = (
        (
            "en",
            "English",
            "zh-TW",
            "zh-TW",
            "From floating topology to local interface participation",
            "Floating 2Q1C · Sources and speaker notes",
        ),
        (
            "zh-TW",
            "繁體中文",
            "en",
            "en",
            "從浮接拓撲到局部界面參與率",
            "浮接 2Q1C · 來源與講稿見備註",
        ),
    )
    output_hashes = {}
    paired_ids = []
    for language, _, alt_lang, alt_path, title, footer in page_specs:
        slides_path = SOURCE / "slides" / f"{language}.html"
        slides = slides_path.read_text(encoding="utf-8").strip()
        page = template.replace("{{LANG}}", language)
        page = page.replace("{{ALT_LANG}}", alt_lang).replace("{{ALT_DIR}}", alt_path)
        page = page.replace("{{TITLE}}", title).replace("{{FOOTER}}", footer)
        page = page.replace("{{THEME_INIT}}", theme_init)
        page = page.replace(
            "{{SLIDES}}", "\n".join("      " + line for line in slides.splitlines())
        )
        page = page.replace("{{ASKR_FRAGMENTS}}", all_fragments)
        if re.search(r"\{\{[A-Z_]+\}\}", page):
            raise SystemExit(f"Unexpanded template token in {language} output")
        if (
            '<script src="https://' in page
            or '<link rel="stylesheet" href="https://' in page
        ):
            raise SystemExit(f"Remote runtime reference found in {language} output")
        ids = section_ids(parse_tags(slides))
        if len(ids) != len(set(ids)) or len(ids) < 6:
            raise SystemExit(
                f"Expected at least six unique stable slide ids in {slides_path}"
            )
        paired_ids.append(ids)
        target = out / language / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(page, encoding="utf-8")
        output_hashes[str(target.relative_to(out))] = file_sha256(target)
    if paired_ids[0] != paired_ids[1]:
        raise SystemExit(
            "Starter language sources must declare the same slide ids in the same order"
        )

    mathjax, newcm = NPM_PACKAGES["mathjax"], NPM_PACKAGES["newcm"]
    manifest = {
        "reveal": REVEAL_VERSION,
        "mathjax": f"{MATHJAX_VERSION} (npm integrity is recorded below)",
        "mathjax_font_package": newcm.spec,
        "npm_integrity": {
            mathjax.spec: mathjax.integrity,
            newcm.spec: newcm.integrity,
        },
        "theme_css_source": str(copied_theme.relative_to(out)),
        "theme_css_sha256": file_sha256(copied_theme),
        "offline_theme_css_sha256": file_sha256(offline_css),
        "askr_fragment_sha256": fragment_hashes,
        "output_sha256": output_hashes,
        "source_sha256": {
            "page.html": file_sha256(SOURCE / "page.html"),
            "deck.css": file_sha256(SOURCE / "deck.css"),
            "en.html": file_sha256(SOURCE / "slides/en.html"),
            "zh-TW.html": file_sha256(SOURCE / "slides/zh-TW.html"),
        },
    }
    (out / "BUILD-MANIFEST.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (out / "RESOURCE-MANIFEST.md").write_text(
        "# Local presentation resource manifest\n\n"
        "The editable HTML pages are assembled by `_scripts/build_html_starter.py`. The generated pages call no remote scripts, stylesheets, fonts, or data services.\n\n"
        "| Resource | Version/source | Purpose |\n| --- | --- | --- |\n"
        f"| Reveal.js and Notes plugin | {REVEAL_VERSION}, Quarto runtime | Slide playback and speaker view |\n"
        "| Askr compiled theme | Quarto-generated `quarto-*.css`, plus local-only copy | Layout and eight theme/mode combinations |\n"
        f"| MathJax and SRE files | npm `{mathjax.spec}` | TeX rendering, maps, and speech worker |\n"
        f"| New Computer Modern font assets | npm `{newcm.spec}` | Local WOFF2 glyphs and dynamic font definitions |\n"
        "| Askr controls and SVG | Current checkout | Contents, themes, language switching, speaker view, topology illustration |\n\n"
        "`BUILD-MANIFEST.json` records source-fragment hashes and generated page SHA-256 values. `NOTICES.md` and the retained license files identify third-party terms. The browser pages were verified over HTTP with external HTTPS requests blocked; direct `file://` playback is unsupported because browsers block the MathJax speech worker's file URL import.\n",
        encoding="utf-8",
    )
    print(f"Built EN and zh-TW HTML slides in {out}")
    for relative, digest in output_hashes.items():
        print(f"sha256 {digest}  {relative}")


if __name__ == "__main__":
    main()
