#!/usr/bin/env python3
"""Build `dist/` of the npm package `askr-slides` from the Askr extension.

The package lets a slide deck load Askr's runtime from jsDelivr instead of
embedding it, so the deck's HTML holds only the author's own slides. `dist/`
reuses what the rest of the repository already produces; nothing here is a
second runtime:

- `theme/askr-slides.css` is the theme Quarto compiles from `slides.scss`
  (all four palettes in light and dark), with the two remote font imports
  removed, as for the HTML starter. `theme/fonts/` is Reveal's Source Sans.
- `askr-slides.js` is the eight `slides-*.html` fragments the HTML starter
  pastes into a page (markup, styles and scripts), in the same order.
- `askr-theme-init.js` is `slides-theme-init.html`, which runs in the head.
- `quarto/` holds the Quarto Reveal plugins a rendered `askr-revealjs` deck
  loads and npm does not carry.
- `artifact-template.html` is the HTML-authoring page, with the versions filled in.
- `tools/build_artifact_html.py` turns a rendered Quarto deck into the same form.

`dist/` is not committed: it is built from sources that are, so a copy in git
could only go stale. The publish workflow and the browser check build it.

    python3 _scripts/build_npm_slides.py            # writes packages/askr-slides/dist
    python3 _scripts/build_npm_slides.py --out DIR  # a new or empty directory
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from askr_build import (
    EXTENSION,
    JSDELIVR_NPM,
    LICENSE_NOTICE_SOURCES,
    MATHJAX_VERSION,
    NEWCM_VERSION,
    NPM_PACKAGES,
    PLOTLY_VERSION,
    QUARTO_VERSION,
    REVEAL_VERSION,
    ROOT,
    SLIDE_FRAGMENTS,
    SLIDES_PACKAGE,
    THEME_INIT_FRAGMENT,
    askr_version,
    copy_required,
)
from prepare_slides_assets import npm_archive, validate_package


DEFAULT_OUT = SLIDES_PACKAGE / "dist"
TEMPLATE = SLIDES_PACKAGE / "src/artifact-template.html"
CONVERTER = ROOT / "_scripts/build_artifact_html.py"

# What a rendered `askr-revealjs` deck loads from Quarto's own Reveal plugins, which
# npm does not carry. Source folder (in the rendered libs) -> files copied.
QUARTO_PLUGINS = {
    "quarto-line-highlight": ("line-highlight.js", "line-highlight.css"),
    "reveal-menu": ("menu.js", "quarto-menu.js", "menu.css", "quarto-menu.css"),
    "quarto-support": ("support.js", "footer.css"),
    "pdf-export": ("pdfexport.js",),
}

# Licenses shipped with `dist/`, from files the repository already keeps; the
# Reveal text comes from the pinned npm archive, like the HTML starter's.
DIST_LICENSES = {
    "askr-mit.txt": LICENSE_NOTICE_SOURCES["askr-mit.txt"],
    "quarto-mit.txt": LICENSE_NOTICE_SOURCES["quarto-mit.txt"],
    "source-sans-ofl.txt": LICENSE_NOTICE_SOURCES["source-sans-ofl.txt"],
    "reveal-menu-mit.txt": LICENSE_NOTICE_SOURCES["reveal-menu-mit.txt"],
    "reveal-pdfexport-mit.txt": LICENSE_NOTICE_SOURCES["reveal-pdfexport-mit.txt"],
}

SCRIPT = re.compile(r"<script>(.*?)</script>", re.DOTALL)
GOOGLE_FONT_IMPORT = re.compile(
    r'@import\s*(?:url\()?"https://fonts\.googleapis\.com[^;]*;'
)

PROBE_DECK = """---
title: Askr slides runtime sources
format: askr-revealjs
---

### One slide
"""


def main() -> None:
    args = parse_arguments()
    out = args.out.resolve()
    require_empty(out)
    version = askr_version()
    with tempfile.TemporaryDirectory(prefix="askr-npm-slides-") as work:
        libs = render_quarto_libs(Path(work))
        write_theme(libs, out)
        write_runtime(out)
        write_quarto_plugins(libs, out)
        write_licenses(out, args.npm_cache, Path(work))
        write_template(out, version)
        write_tools(out)
    verify(out, version)
    print_listing(out, version)


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUT,
        help="new or empty directory (default: packages/askr-slides/dist, rebuilt in place)",
    )
    parser.add_argument(
        "--npm-cache",
        type=Path,
        help="directory with the pinned npm tarballs, as for prepare_slides_assets.py",
    )
    return parser.parse_args()


def require_empty(out: Path) -> None:
    if out == DEFAULT_OUT.resolve():
        shutil.rmtree(out, ignore_errors=True)  # dist is built output only
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise SystemExit(f"Choose a new or empty output directory: {out}")
    out.mkdir(parents=True, exist_ok=True)


# ---- Quarto's own output: the theme and its plugins ----


def render_quarto_libs(work: Path) -> Path:
    """Render a one-slide `askr-revealjs` deck and return its `libs/revealjs` folder.

    The theme is compiled from the extension's SCSS by Quarto, so the only way to
    get the exact CSS a deck uses is to render a deck with the pinned Quarto.
    """
    report = subprocess.run(
        ["quarto", "--version"], check=True, capture_output=True, text=True
    )
    if report.stdout.strip() != QUARTO_VERSION:
        raise SystemExit(
            f"Quarto {QUARTO_VERSION} is pinned for this build; found {report.stdout.strip()}"
        )
    project = work / "probe"
    (project / "_extensions").mkdir(parents=True)
    (project / "_extensions/askr").symlink_to(EXTENSION, target_is_directory=True)
    (project / "_quarto.yml").write_text(
        "project:\n  type: default\n", encoding="utf-8"
    )
    (project / "deck.qmd").write_text(PROBE_DECK, encoding="utf-8")
    subprocess.run(
        ["quarto", "render", "deck.qmd", "--to", "askr-revealjs", "--no-execute"],
        cwd=project,
        check=True,
        capture_output=True,
    )
    libs = project / "deck_files/libs/revealjs"
    if not libs.is_dir():
        raise SystemExit(f"Quarto wrote no Reveal libraries under {libs}")
    return libs


def write_theme(libs: Path, out: Path) -> None:
    themes = sorted((libs / "dist/theme").glob("quarto-*.css"))
    if len(themes) != 1:
        raise SystemExit(f"Expected one compiled Askr theme CSS, found {len(themes)}")
    css = themes[0].read_text(encoding="utf-8")
    css, removed = GOOGLE_FONT_IMPORT.subn("", css)
    if removed != 2 or "fonts.googleapis.com" in css:
        raise SystemExit(
            f"Expected two remote font imports to remove; removed {removed}"
        )
    target = out / "theme/askr-slides.css"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(css, encoding="utf-8")
    # The CSS imports ./fonts/source-sans-pro/source-sans-pro.css. Its `src` lists
    # eot, woff and ttf in that order; every browser Askr supports takes the woff,
    # so the eot and ttf files (two thirds of the folder) stay out of the package.
    fonts = libs / "dist/theme/fonts/source-sans-pro"
    for source in sorted(fonts.iterdir()):
        if source.suffix in {".css", ".woff"} or source.name == "LICENSE":
            copy_required(source, out / "theme/fonts/source-sans-pro" / source.name)


def write_quarto_plugins(libs: Path, out: Path) -> None:
    for plugin, names in QUARTO_PLUGINS.items():
        for name in names:
            copy_required(
                libs / "plugin" / plugin / name, out / "quarto" / plugin / name
            )


# ---- Askr's runtime: the fragments, unchanged ----


def write_runtime(out: Path) -> None:
    """Concatenate the slide fragments into `askr-slides.js`, keeping each one's order.

    A fragment is markup, then styles, then one script. The page version has the
    parser build the markup before each script runs; the file does the same:
    `mount()` inserts the markup, then the script follows in its own block.
    """
    header = (
        f"/* Askr slides runtime {askr_version()}. Built by _scripts/build_npm_slides.py\n"
        "   from _extensions/askr/slides-*.html; read those files for the source. MIT. */\n"
    )
    parts = [
        'const mount = (html) => document.body.insertAdjacentHTML("beforeend", html);'
    ]
    for name in SLIDE_FRAGMENTS:
        source = (EXTENSION / name).read_text(encoding="utf-8")
        scripts = SCRIPT.findall(source)
        markup = SCRIPT.sub("", source).strip()
        if len(scripts) != 1:
            raise SystemExit(f"{name}: expected one script, found {len(scripts)}")
        parts.append(f"// {name}")
        if markup:
            parts.append(f"mount({json.dumps(markup, ensure_ascii=False)});")
        parts.append("{\n" + scripts[0].strip() + "\n}")
    (out / "askr-slides.js").write_text(
        header + "{\n" + "\n".join(parts) + "\n}\n", encoding="utf-8"
    )

    init = SCRIPT.findall((EXTENSION / THEME_INIT_FRAGMENT).read_text(encoding="utf-8"))
    if len(init) != 1:
        raise SystemExit(f"{THEME_INIT_FRAGMENT}: expected one script")
    (out / "askr-theme-init.js").write_text(
        header + init[0].strip() + "\n", encoding="utf-8"
    )


# ---- The page, the converter and the notices ----


def write_template(out: Path, version: str) -> None:
    text = TEMPLATE.read_text(encoding="utf-8")
    values = {
        "JSDELIVR": JSDELIVR_NPM,
        "ASKR_SLIDES_VERSION": version,
        "REVEAL_VERSION": REVEAL_VERSION,
        "MATHJAX_VERSION": MATHJAX_VERSION,
        "PLOTLY_VERSION": PLOTLY_VERSION,
        "NEWCM_VERSION": NEWCM_VERSION,
    }
    for token, value in values.items():
        text = text.replace("{{" + token + "}}", value)
    (out / "artifact-template.html").write_text(text, encoding="utf-8")


def write_tools(out: Path) -> None:
    """Ship the converter, so a Quarto author fetches it at the version of the runtime it targets."""
    copy_required(CONVERTER, out / "tools/build_artifact_html.py")


def write_licenses(out: Path, npm_cache: Path | None, work: Path) -> None:
    for name, source in DIST_LICENSES.items():
        copy_required(source, out / "licenses" / name)
    reveal = NPM_PACKAGES["reveal"]
    _, license_text = validate_package(npm_archive(reveal, npm_cache, work), reveal)
    if license_text is None:
        raise SystemExit("The pinned Reveal.js archive has no license text")
    (out / "licenses/reveal-mit.txt").write_bytes(license_text)
    (out / "NOTICES.md").write_text(
        NOTICES.format(
            reveal=REVEAL_VERSION, mathjax=MATHJAX_VERSION, plotly=PLOTLY_VERSION
        ),
        encoding="utf-8",
    )


NOTICES = """# Third-party notices

`askr-slides` redistributes only the files listed below. Reveal.js, MathJax and
Plotly are not part of the package: a deck loads them from jsDelivr at the
pinned versions, from their own npm packages and under their own licenses.

| Material in `dist/` | License | Notice | Source |
| --- | --- | --- | --- |
| Askr runtime, theme and tools (`askr-slides.js`, `askr-theme-init.js`, `theme/askr-slides.css`, `tools/`) | MIT | `licenses/askr-mit.txt` | https://github.com/arfiligol/askr |
| Theme CSS compiled by Quarto from Askr's SCSS on top of Reveal.js {reveal}'s `simple` theme | MIT (Quarto, Reveal.js) | `licenses/quarto-mit.txt`, `licenses/reveal-mit.txt` | https://github.com/quarto-dev/quarto-cli, https://github.com/hakimel/reveal.js |
| Source Sans Pro fonts (`theme/fonts/source-sans-pro/`, woff files and CSS from Reveal.js) | SIL OFL 1.1 | `licenses/source-sans-ofl.txt`, `theme/fonts/source-sans-pro/LICENSE` | https://github.com/adobe-fonts/source-sans |
| `quarto/reveal-menu/menu.js`, `menu.css` (reveal.js-menu, Greg Denehy) | MIT | `licenses/reveal-menu-mit.txt` | https://github.com/denehyg/reveal.js-menu (LICENSE) |
| `quarto/reveal-menu/quarto-menu.*`, `quarto/quarto-support/`, `quarto/quarto-line-highlight/` (Quarto's own; line highlight is adapted from Reveal.js's highlight plugin) | MIT (Quarto, Reveal.js) | `licenses/quarto-mit.txt`, `licenses/reveal-mit.txt` | https://github.com/quarto-dev/quarto-cli |
| `quarto/pdf-export/pdfexport.js` (reveal-pdfexport, Sören Weber, as shipped by Quarto) | MIT | `licenses/reveal-pdfexport-mit.txt` | https://github.com/McShelby/reveal-pdfexport (LICENSE) |

The Quarto plugins are copied unmodified from the pinned Quarto's output.

Loaded from the CDN, not redistributed: Reveal.js {reveal} (MIT), MathJax {mathjax}
and its New Computer Modern font package (Apache-2.0), and, when a deck uses
it, Plotly.js basic {plotly} (MIT).
"""


# ---- Checking what was built ----


def verify(out: Path, version: str) -> None:
    """Stop if the package is missing a file, has an unfilled token or a script that does not parse."""
    required = (
        "askr-slides.js",
        "askr-theme-init.js",
        "artifact-template.html",
        "theme/askr-slides.css",
        "theme/fonts/source-sans-pro/source-sans-pro.css",
        "tools/build_artifact_html.py",
        "NOTICES.md",
        "licenses/reveal-mit.txt",
        *(
            f"quarto/{plugin}/{name}"
            for plugin, names in QUARTO_PLUGINS.items()
            for name in names
        ),
    )
    missing = [name for name in required if not (out / name).is_file()]
    if missing:
        raise SystemExit(f"dist is missing: {', '.join(missing)}")
    template = (out / "artifact-template.html").read_text(encoding="utf-8")
    if "{{" in template:
        raise SystemExit("artifact-template.html still has an unfilled {{token}}")
    pin = f"{JSDELIVR_NPM}askr-slides@{version}/dist/"
    if pin not in template:
        raise SystemExit(f"artifact-template.html does not load {pin}")
    if "@import" in (out / "theme/askr-slides.css").read_text(encoding="utf-8").replace(
        '@import"./fonts/source-sans-pro/source-sans-pro.css"', ""
    ):
        raise SystemExit(
            "theme/askr-slides.css imports something beyond the bundled font"
        )
    for script in ("askr-slides.js", "askr-theme-init.js"):
        subprocess.run(["node", "--check", str(out / script)], check=True)


def print_listing(out: Path, version: str) -> None:
    files = sorted(path for path in out.rglob("*") if path.is_file())
    total = sum(path.stat().st_size for path in files)
    for path in files:
        print(f"{path.stat().st_size:>9,}  {path.relative_to(out)}")
    print(f"askr-slides {version}: {len(files)} files, {total:,} bytes in {out}")


if __name__ == "__main__":
    main()
