import copy
import json
import os
import posixpath
import re
import subprocess
from pathlib import Path

from askr_build import ROOT, copy_required
from build_waves import build_waves


ZH_TW_MIN_VERSION = (0, 14, 0)
# Offline single-file decks, 18 to 20 MB each, sit here in an archived site.
OFFLINE_DECKS = "slides/assets/*.html"
EXAMPLES_URL = "https://arfiligol.github.io/askr/{locale}slides/examples.html"
RETIRED_DECK_PAGE = """<!doctype html>
<html lang="{lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>body{{font:1.1rem/1.7 system-ui,sans-serif;max-width:34rem;margin:20vh auto;padding:0 1.5rem;color-scheme:light dark}}</style>
<h1>{title}</h1>
<p>{text} <a href="{url}">{link}</a></p>
</html>
"""


def archived_sites(manifest: dict) -> tuple[str, ...]:
    """Derive the Gallery snapshots from its single version manifest."""
    versions = manifest["versions"]
    current = [item for item in versions if item.get("latest")]
    if len(current) != 1 or current[0].get("root") != "/":
        raise ValueError("The Gallery manifest must have one current site at `/`.")

    seen_series = set()
    archives = []
    for item in versions:
        label = str(item.get("label", ""))
        version = stable_version(label)
        if version is None:
            raise ValueError(f"Unsupported Gallery version label: {label!r}")
        series = version[:2]
        if series in seen_series:
            raise ValueError(
                f"Gallery manifest contains multiple versions in series {series}."
            )
        seen_series.add(series)

        if item.get("latest"):
            continue
        label = item["label"]
        archive = f"v{label}"
        if item.get("root") != f"/{archive}/":
            raise ValueError(f"Archive root must be `/{archive}/` for {label}.")
        archives.append(archive)
    return tuple(archives)


def version_manifest() -> dict:
    source = ROOT / "askr-versions.json"
    return json.loads(source.read_text(encoding="utf-8"))


def copy_archives(output: Path, archives: tuple[str, ...]) -> None:
    for archive in archives:
        site = output / archive
        copy_required(ROOT / "archives" / archive, site)
        for locale in ("", "zh-TW/"):
            for deck in sorted(site.glob(locale + OFFLINE_DECKS)):
                deck.write_text(retired_deck_page(archive, locale), encoding="utf-8")


def retired_deck_page(archive: str, locale: str) -> str:
    """Say where to get an offline deck that an archived page still links to.

    An archived site keeps its pages, not its offline decks: those alone would
    put the published site over GitHub Pages' limit. The original files stay in
    `archives/`.
    """
    url = EXAMPLES_URL.format(locale=locale)
    if locale:
        return RETIRED_DECK_PAGE.format(
            lang="zh-TW",
            title="這份離線簡報已不在舊版網站提供",
            text=f"Askr {archive} 的網站只保留頁面。",
            url=url,
            link="到目前版本下載離線簡報",
        )
    return RETIRED_DECK_PAGE.format(
        lang="en",
        title="This offline deck is no longer kept here",
        text=f"The Askr {archive} site keeps its pages only.",
        url=url,
        link="Download the offline decks of the current version",
    )


def relative_site_root(archive: str, root: str) -> str:
    archive_path = archive.strip("/")
    target_path = root.strip("/") or "."
    relative = posixpath.relpath(target_path, archive_path)
    return "./" if relative == "." else relative.rstrip("/") + "/"


def write_manifest(path: Path, manifest: dict) -> None:
    path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def generate_archive_manifests(
    output: Path, source: dict, archives: tuple[str, ...]
) -> None:
    for archive in archives:
        modern = copy.deepcopy(source)
        for item in modern["versions"]:
            root = relative_site_root(archive, item["root"])
            item["href"] = root
            if item["label"] == archive[1:]:
                item["root"] = root
            else:
                item.pop("root", None)
        write_manifest(output / archive / "askr-versions.json", modern)


def stable_version(label: str) -> tuple[int, int, int] | None:
    match = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", label)
    return tuple(map(int, match.groups())) if match else None


def zh_tw_manifest(source: dict) -> dict:
    """Build a language-local manifest from the root manifest authority."""
    manifest = copy.deepcopy(source)
    manifest["versions"] = [
        copy.deepcopy(item)
        for item in source["versions"]
        if (version := stable_version(str(item.get("label", "")))) is not None
        and version >= ZH_TW_MIN_VERSION
    ]
    return manifest


def zh_tw_target_root(item: dict) -> str:
    root = item.get("root", "/").strip("/")
    return posixpath.join(root, "zh-TW") + "/"


def generate_zh_tw_manifest(path: Path, source: dict, site_root: str = "zh-TW") -> None:
    manifest = zh_tw_manifest(source)
    for item in manifest["versions"]:
        item["root"] = relative_site_root(site_root, zh_tw_target_root(item))
        item.pop("href", None)
    write_manifest(path, manifest)


def generate_archive_zh_tw_manifests(
    output: Path, source: dict, archives: tuple[str, ...]
) -> None:
    """Write manifests only into copied modern archives that contain zh-TW."""
    for archive in archives:
        site = output / archive / "zh-TW"
        if not site.is_dir():
            continue
        version = stable_version(archive.removeprefix("v"))
        if version is None or version < ZH_TW_MIN_VERSION:
            continue
        generate_zh_tw_manifest(site / "askr-versions.json", source, f"{archive}/zh-TW")


def main() -> None:
    if os.environ.get("QUARTO_PROJECT_RENDER_ALL") != "1":
        return

    output = ROOT / "_site"
    manifest = version_manifest()
    archives = archived_sites(manifest)
    copy_archives(output, archives)
    generate_archive_manifests(output, manifest, archives)
    generate_archive_zh_tw_manifests(output, manifest, archives)

    child = ROOT / "zh-TW"
    generate_zh_tw_manifest(child / "askr-versions.json", manifest)
    copy_required(ROOT / "_extensions" / "askr", child / "_extensions" / "askr")
    copy_required(ROOT / "components" / "images", child / "components" / "images")
    copy_required(
        ROOT / "components" / "references.bib", child / "components" / "references.bib"
    )
    for resource in ("home.js", "home-opening.js", "home.css", "stories/assets"):
        copy_required(ROOT / resource, child / resource)
    for slide_assets in (
        Path("slides/deck-kit"),
        # The example pages' styles, preview script and cover thumbnails.
        Path("slides/assets"),
        Path("slides/floating-2q1c/assets"),
        Path("slides/motion-examples/assets"),
        Path("slides/ramsey/assets"),
        Path("slides/agent-round/assets"),
        Path("slides/purcell-filter/assets"),
        Path("slides/s21-linewidth/assets"),
        Path("slides/four-wave-mixing/assets"),
        Path("slides/maxwell-circuit/assets"),
    ):
        copy_required(ROOT / slide_assets, child / slide_assets)
    subprocess.run(["quarto", "render", str(child)], cwd=ROOT, check=True)
    build_waves()


if __name__ == "__main__":
    main()
