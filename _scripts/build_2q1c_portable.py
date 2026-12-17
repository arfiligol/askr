#!/usr/bin/env python3
"""Build the Gallery's bilingual offline slide files after `quarto render`.

This is an explicit preview command. The regular Gallery build does not call
it or fetch packages. It uses the already-rendered `_site` for Reveal.js and
prepares exact hash-pinned build assets. For each deck in `DECKS` (the 2Q1C
lesson and the flagship motion decks) it renders temporary self-contained
copies of the two language sources, packages each starting locale, and
refreshes the hosted slide pages with their export links. It also builds the
HTML starter zip and its packaged example.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence
from zipfile import ZIP_DEFLATED, ZipFile

from askr_build import PLOTLY_BASIC_SCRIPT, ROOT, copy_required, file_sha256
from package_slides import parse_tags, section_ids


STARTER_ZIP_FILENAME = "askr-slides-html-starter.zip"
STARTER_EXAMPLE_FILENAME = "askr-slides-html-example.html"
LOCALES = ("en", "zh-TW")
# Figure helpers and layout styles that the flagship decks load from `slides/`.
DECK_KIT = Path("slides/deck-kit")


def slides_assets(locale: str) -> Path:
    """The site folder that holds the packaged downloads of one language."""
    return Path("zh-TW/slides/assets") if locale == "zh-TW" else Path("slides/assets")


@dataclass(frozen=True)
class PortableDeck:
    """One bilingual Quarto deck of the Gallery and its offline download.

    `folder` is the deck's directory under `slides/` (and `zh-TW/slides/`),
    `page` the slide page Quarto writes there, and `filename` the packaged file
    that lands in `slides/assets/` (and `zh-TW/slides/assets/`).
    """

    deck_id: str
    folder: str
    page: str
    filename: str

    def source(self, locale: str) -> Path:
        prefix = Path("zh-TW") if locale == "zh-TW" else Path()
        return prefix / "slides" / self.folder / "index.qmd"

    def hosted(self, locale: str) -> Path:
        prefix = Path("zh-TW") if locale == "zh-TW" else Path()
        return prefix / "slides" / self.folder / self.page

    def preview(self, locale: str) -> Path:
        return slides_assets(locale) / self.filename

    @property
    def export_link(self) -> str:
        return "../assets/" + self.filename


DECKS = (
    PortableDeck(
        "floating-2q1c",
        "floating-2q1c",
        "slides.html",
        "floating-2q1c-portable-preview.html",
    ),
    PortableDeck("ramsey", "ramsey", "index.html", "ramsey-portable.html"),
    PortableDeck(
        "agent-round", "agent-round", "index.html", "agent-round-portable.html"
    ),
    PortableDeck(
        "purcell-filter", "purcell-filter", "index.html", "purcell-filter-portable.html"
    ),
    PortableDeck(
        "s21-linewidth", "s21-linewidth", "index.html", "s21-linewidth-portable.html"
    ),
    PortableDeck(
        "four-wave-mixing",
        "four-wave-mixing",
        "index.html",
        "four-wave-mixing-portable.html",
    ),
    PortableDeck(
        "maxwell-circuit",
        "maxwell-circuit",
        "index.html",
        "maxwell-circuit-portable.html",
    ),
)


def run(
    command: Sequence[str], *, cwd: Path, env: dict[str, str] | None = None
) -> None:
    print("+", " ".join(command), flush=True)
    subprocess.run(command, cwd=cwd, env=env, check=True)


def validate_site(root: Path) -> None:
    required = [
        root / "_site/site_libs/revealjs/plugin/notes/speaker-view.html",
        root / "_extensions/askr/slides-portable.js",
        root / "_scripts/prepare_slides_assets.py",
        root / "_scripts/package_slides.py",
        root / "_scripts/add_slides_export.lua",
        root / DECK_KIT / "figure-kit.js",
        root / DECK_KIT / "deck.css",
    ]
    for path in required:
        if not path.is_file():
            raise SystemExit(f"Missing build input. Run `quarto render` first: {path}")
    for deck in DECKS:
        for locale in LOCALES:
            qmd = root / deck.source(locale)
            assets = qmd.parent / "assets"
            if not qmd.is_file() or not assets.is_dir():
                raise SystemExit(f"Missing {locale} deck source or assets: {qmd}")


def make_temp_project(
    root: Path, work: Path, deck: PortableDeck, locale: str
) -> tuple[Path, Path]:
    project = work / deck.deck_id / locale
    project.mkdir(parents=True)
    language = "zh-TW" if locale == "zh-TW" else "en"
    (project / "_quarto.yml").write_text(
        f"project:\n  type: default\n  output-dir: rendered\nlang: {language}\n",
        encoding="utf-8",
    )
    extensions = project / "_extensions"
    extensions.mkdir()
    (extensions / "askr").symlink_to(
        root / "_extensions/askr", target_is_directory=True
    )

    source = root / deck.source(locale)
    copied = project / "slides" / deck.folder / "index.qmd"
    copied.parent.mkdir(parents=True)
    copy_required(source.parent / "assets", copied.parent / "assets")
    copy_required(root / DECK_KIT, project / DECK_KIT)
    qmd_text = source.read_text(encoding="utf-8")
    qmd_text = mark_counterpart_external(qmd_text, locale)
    copied.write_text(qmd_text, encoding="utf-8")
    return project, copied


def mark_counterpart_external(qmd_text: str, locale: str) -> str:
    expected_language = "zh-TW" if locale == "en" else "en"
    link_pattern = re.compile(
        r"(?m)^(\s*<link\b[^\n]*\brel=[\"']alternate[\"'][^\n]*)(>)"
    )
    matches = list(link_pattern.finditer(qmd_text))
    if len(matches) != 1:
        raise SystemExit(
            f"Expected one alternate link in {locale} source; found {len(matches)}"
        )
    match = matches[0]
    tag = match.group(1)
    if not re.search(rf"\bhreflang=[\"']{re.escape(expected_language)}[\"']", tag):
        raise SystemExit(
            f"Alternate link in {locale} source does not target {expected_language}"
        )
    if re.search(r"\bdata-external\s*=", tag):
        return qmd_text
    return qmd_text[: match.end(1)] + ' data-external="1"' + qmd_text[match.end(1) :]


def render_portable_source(
    quarto: str, project: Path, copied_qmd: Path, work: Path, deck: PortableDeck
) -> Path:
    output_dir = work / "rendered"
    command = [
        quarto,
        "render",
        str(copied_qmd),
        "--to",
        "askr-revealjs",
        "--no-execute",
        "-M",
        "embed-resources:true",
        "-M",
        "self-contained-math:true",
        "--output-dir",
        str(output_dir),
    ]
    run(command, cwd=project)
    rendered = output_dir / "slides" / deck.folder / deck.page
    if not rendered.is_file():
        raise SystemExit(
            f"Quarto did not create the expected standalone source: {rendered}"
        )
    return rendered


def prepare_assets(
    root: Path, work: Path, quarto: str, npm_cache: Path | None
) -> tuple[Path, Path]:
    staged = work / "staged-assets"
    command = [
        "python3",
        str(root / "_scripts/prepare_slides_assets.py"),
        "--quarto-site",
        str(root / "_site"),
        "--quarto",
        quarto,
        "--out",
        str(staged),
    ]
    if npm_cache is not None:
        command.extend(("--npm-cache", str(npm_cache)))
    run(command, cwd=root)
    return staged / "assets", staged / "licenses"


def build_html_starter(root: Path, work: Path, npm_cache: Path | None) -> Path:
    dependencies = work / "html-starter-dependencies"
    starter = work / "askr-standalone-html-minimal"
    prepare = [
        "python3",
        str(root / "_scripts/prepare_html_starter.py"),
        "--quarto-site",
        str(root / "_site"),
        "--out",
        str(dependencies),
    ]
    if npm_cache is not None:
        prepare.extend(("--npm-cache", str(npm_cache)))
    run(prepare, cwd=root)
    run(
        [
            "python3",
            str(root / "_scripts/build_html_starter.py"),
            "--repo",
            str(root),
            "--deps",
            str(dependencies),
            "--out",
            str(starter),
        ],
        cwd=root,
    )
    verify_starter(starter)
    return starter


def verify_starter(starter: Path) -> None:
    ids: dict[str, list[str]] = {}
    for locale in LOCALES:
        page = starter / locale / "index.html"
        if not page.is_file():
            raise SystemExit(
                f"Editable HTML starter is missing its {locale} page: {page}"
            )
        source = page.read_text(encoding="utf-8")
        tags = parse_tags(source)
        identifiers = section_ids(tags)
        if len(identifiers) != 8 or len(identifiers) != len(set(identifiers)):
            raise SystemExit(f"Expected eight unique section ids in {page}")
        header_depths = set()
        for index, tag in enumerate(tags):
            slide_id = tag.attributes.get("id")
            if tag.name != "section" or not slide_id:
                continue
            if slide_id == "title-slide":
                required = {"quarto-title-block", "center"}
                heading_name = "h1"
            else:
                required = {"slide", "level3"}
                heading_name = "h3"
            classes = set((tag.attributes.get("class") or "").split())
            heading = tags[index + 1] if index + 1 < len(tags) else None
            if (
                not required.issubset(classes)
                or not heading
                or heading.name != heading_name
            ):
                raise SystemExit(
                    f"Starter slide {slide_id} does not match its Quarto master: {page}"
                )
            header_depths.add(
                starter_header_depth(
                    tag.attributes.get("data-askr-header"), slide_id, page
                )
            )
        if header_depths != {1, 2, 3}:
            raise SystemExit(f"Expected one-, two-, and three-level headers in {page}")
        if "https://fonts.googleapis.com" in source or re.search(
            r'<script\b[^>]*\bsrc=["\']https?://', source, re.I
        ):
            raise SystemExit(f"Unexpected remote runtime reference in {page}")
        ids[locale] = identifiers
    if ids["en"] != ids["zh-TW"]:
        raise SystemExit(
            "Starter language pages must declare the same slide ids in the same order"
        )
    for relative in (
        "README-standalone-authoring.md",
        "assets/plotly-slide.js",
        f"assets/{PLOTLY_BASIC_SCRIPT}",
        "site_libs/revealjs/plugin/notes/notes.js",
        "mathjax/tex-chtml.js",
        "mathjax/input/tex/extensions/html.js",
    ):
        if not (starter / relative).is_file():
            raise SystemExit(
                f"Editable HTML starter is missing required file: {starter / relative}"
            )


def starter_header_depth(value: str | None, slide_id: str, page: Path) -> int:
    try:
        levels = json.loads(value or "null")
    except json.JSONDecodeError as error:
        raise SystemExit(
            f"Invalid header path on starter slide {slide_id}: {page}"
        ) from error
    if not isinstance(levels, list) or not all(
        isinstance(level, str) and level.strip() for level in levels
    ):
        raise SystemExit(f"Expected a header path on starter slide {slide_id}: {page}")
    return len(levels)


def write_starter_zip(root: Path, starter: Path) -> Path:
    archive = root / "_site/slides/assets" / STARTER_ZIP_FILENAME
    archive.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(archive, "w", compression=ZIP_DEFLATED, compresslevel=6) as output:
        for source in sorted(starter.rglob("*")):
            if source.is_file():
                output.write(source, Path(starter.name) / source.relative_to(starter))
    with ZipFile(archive) as check:
        expected_prefix = starter.name + "/"
        names = check.namelist()
        if not names or any(not name.startswith(expected_prefix) for name in names):
            raise SystemExit(f"Starter ZIP has an invalid top-level layout: {archive}")
        for locale in LOCALES:
            if f"{expected_prefix}{locale}/index.html" not in names:
                raise SystemExit(f"Starter ZIP is missing {locale}/index.html")
    return archive


def package_starter_example(
    root: Path,
    starter: Path,
    assets: Path,
    licenses: Path,
    output: Path,
    locale: str,
) -> None:
    run(
        [
            "python3",
            str(root / "_scripts/package_html_slides.py"),
            "--asset-root",
            str(starter),
            "--en-html",
            str(starter / "en/index.html"),
            "--zh-tw-html",
            str(starter / "zh-TW/index.html"),
            "--speaker-shell",
            str(starter / "site_libs/revealjs/plugin/notes/speaker-view.html"),
            "--assets-dir",
            str(assets),
            "--licenses-dir",
            str(licenses),
            "--deck-id",
            "floating-2q1c-html",
            "--starting-locale",
            locale,
            "--output",
            str(output),
        ],
        cwd=root,
    )


def package_locale(
    root: Path,
    deck: PortableDeck,
    english_html: Path,
    chinese_html: Path,
    assets: Path,
    licenses: Path,
    output: Path,
    locale: str,
) -> dict[str, object]:
    command = [
        "python3",
        str(root / "_scripts/package_slides.py"),
        "--en-html",
        str(english_html),
        "--zh-tw-html",
        str(chinese_html),
        "--speaker-shell",
        str(root / "_site/site_libs/revealjs/plugin/notes/speaker-view.html"),
        "--wrapper-js",
        str(root / "_extensions/askr/slides-portable.js"),
        "--assets-dir",
        str(assets),
        "--licenses-dir",
        str(licenses),
        "--deck-id",
        deck.deck_id,
        "--starting-locale",
        locale,
        "--output",
        str(output),
    ]
    print("+", " ".join(command), flush=True)
    result = subprocess.run(command, cwd=root, capture_output=True, text=True)
    if result.returncode:
        # The packager says why it refused on stderr; do not hide it.
        raise SystemExit(
            result.stderr.strip() or f"packager exited {result.returncode}"
        )
    # A warning (a file over the viewer limit) is on stderr even on success.
    print(result.stderr, end="", file=sys.stderr, flush=True)
    print(result.stdout, end="", flush=True)
    return json.loads(result.stdout)


def render_hosted_page(
    root: Path, quarto: str, deck: PortableDeck, locale: str
) -> Path:
    source = root / deck.source(locale)
    output_dir = root / "_site"
    export_path = deck.export_link
    env = os.environ.copy()
    env["ASKR_PREVIEW_EXPORT_PATH"] = export_path
    command = [
        quarto,
        "render",
        str(source),
        "--to",
        "askr-revealjs",
        "--no-execute",
        "--lua-filter",
        str(root / "_scripts/add_slides_export.lua"),
    ]
    run(command, cwd=root, env=env)
    rendered = output_dir / deck.hosted(locale)
    if not rendered.is_file():
        raise SystemExit(
            f"Quarto did not create the expected hosted slide page: {rendered}"
        )
    verify_export_link(rendered, export_path, locale)
    return rendered


def verify_export_link(slide_html: Path, expected_href: str, locale: str) -> None:
    source = slide_html.read_text(encoding="utf-8")
    if not re.search(
        rf"<html\b[^>]*\blang=[\"']{re.escape(locale)}[\"']", source, re.I
    ):
        raise SystemExit(
            f"Hosted {locale} slides rendered in the wrong language: {slide_html}"
        )
    links = re.findall(
        r"<link\b[^>]*\brel=[\"']askr-portable-html[\"'][^>]*>", source, re.I
    )
    if len(links) != 1 or not re.search(
        rf"\bhref=[\"']{re.escape(expected_href)}[\"']", links[0]
    ):
        raise SystemExit(f"Portable export link missing or incorrect in {slide_html}")


def build_deck(
    root: Path,
    quarto: str,
    deck: PortableDeck,
    work: Path,
    assets: Path,
    licenses: Path,
) -> list[dict[str, object]]:
    rendered_sources: dict[str, Path] = {}
    for locale in LOCALES:
        project, copied_qmd = make_temp_project(root, work, deck, locale)
        rendered_sources[locale] = render_portable_source(
            quarto, project, copied_qmd, work / deck.deck_id / locale, deck
        )

    staged_outputs: dict[str, Path] = {}
    reports: dict[str, dict[str, object]] = {}
    for locale in LOCALES:
        output = work / f"{deck.deck_id}-{locale}-portable.html"
        reports[locale] = package_locale(
            root,
            deck,
            rendered_sources["en"],
            rendered_sources["zh-TW"],
            assets,
            licenses,
            output,
            locale,
        )
        staged_outputs[locale] = output

    hosted_pages = {
        locale: render_hosted_page(root, quarto, deck, locale) for locale in LOCALES
    }

    published = []
    for locale in LOCALES:
        target = root / "_site" / deck.preview(locale)
        copy_required(staged_outputs[locale], target)
        target_hash = file_sha256(target)
        if file_sha256(staged_outputs[locale]) != target_hash:
            raise SystemExit(f"Preview copy hash mismatch: {target}")
        published.append(
            {
                "deck": deck.deck_id,
                "locale": locale,
                "preview": str(target),
                "bytes": target.stat().st_size,
                "sha256": target_hash,
                "hosted_slides": str(hosted_pages[locale]),
                "export_link": deck.export_link,
                "starting_locale": reports[locale]["starting_locale"],
                "slide_count": reports[locale]["slides"],
            }
        )
    return published


def build(root: Path, quarto: str, npm_cache: Path | None) -> list[dict[str, object]]:
    validate_site(root)
    with tempfile.TemporaryDirectory(prefix="askr-portable-") as temp_name:
        work = Path(temp_name)
        assets, licenses = prepare_assets(root, work, quarto, npm_cache)
        published_reports = []
        for deck in DECKS:
            published_reports.extend(
                build_deck(root, quarto, deck, work, assets, licenses)
            )

        starter = build_html_starter(root, work, npm_cache)
        starter_examples = {}
        for locale in LOCALES:
            example = work / f"{locale}-{STARTER_EXAMPLE_FILENAME}"
            package_starter_example(root, starter, assets, licenses, example, locale)
            starter_examples[locale] = example

        starter_zip = write_starter_zip(root, starter)
        for locale, example in starter_examples.items():
            target = root / "_site" / slides_assets(locale) / STARTER_EXAMPLE_FILENAME
            copy_required(example, target)
            published_reports.append(
                {
                    "asset": str(target),
                    "bytes": target.stat().st_size,
                    "sha256": file_sha256(target),
                    "starting_locale": locale,
                }
            )
        published_reports.append(
            {
                "asset": str(starter_zip),
                "bytes": starter_zip.stat().st_size,
                "sha256": file_sha256(starter_zip),
                "archive_root": starter.name + "/",
            }
        )
        return published_reports


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help="Askr checkout containing the rendered _site",
    )
    parser.add_argument("--quarto", default="quarto", help="Quarto CLI executable")
    parser.add_argument(
        "--npm-cache",
        type=Path,
        help="Optional directory containing the exact npm tarballs; without it this explicit build downloads pinned packages.",
    )
    args = parser.parse_args(argv)
    root = args.root.resolve()
    npm_cache = args.npm_cache.resolve() if args.npm_cache else None
    result = build(root, args.quarto, npm_cache)
    print(json.dumps({"previews": result}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
