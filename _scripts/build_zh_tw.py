import copy
import json
import os
import posixpath
import re
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PUBLIC_SITE_PREFIX = "/askr/"
ZH_TW_MIN_VERSION = (0, 14, 0)
LEGACY_ARCHIVE = "v0.3.0"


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


def copy_directory(source: Path, destination: Path) -> None:
    if not source.is_dir():
        raise FileNotFoundError(f"Required shared directory is missing: {source}")
    shutil.copytree(source, destination, dirs_exist_ok=True)


def copy_file(source: Path, destination: Path) -> None:
    if not source.is_file():
        raise FileNotFoundError(f"Required shared file is missing: {source}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)


def version_manifest() -> dict:
    source = ROOT / "askr-versions.json"
    return json.loads(source.read_text(encoding="utf-8"))


def copy_archives(output: Path, archives: tuple[str, ...]) -> None:
    for archive in archives:
        copy_directory(ROOT / "archives" / archive, output / archive)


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
        if archive == LEGACY_ARCHIVE:
            continue
        modern = copy.deepcopy(source)
        for item in modern["versions"]:
            root = relative_site_root(archive, item["root"])
            item["href"] = root
            if item["label"] == archive[1:]:
                item["root"] = root
            else:
                item.pop("root", None)
        write_manifest(output / archive / "askr-versions.json", modern)

    if LEGACY_ARCHIVE not in archives:
        return

    # The frozen 0.3 selector matches origin-root paths and resolves fixed hrefs
    # from the origin. Supply its repository prefix without changing its HTML.
    legacy = copy.deepcopy(source)
    for item in legacy["versions"]:
        suffix = item["root"].strip("/")
        root = PUBLIC_SITE_PREFIX + (suffix + "/" if suffix else "")
        item["root"] = root
        item["href"] = root
    write_manifest(output / LEGACY_ARCHIVE / "askr-versions.json", legacy)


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


def generate_zh_tw_manifest(
    path: Path, source: dict, site_root: str = "zh-TW"
) -> None:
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
        if archive == LEGACY_ARCHIVE:
            continue
        site = output / archive / "zh-TW"
        if not site.is_dir():
            continue
        version = stable_version(archive.removeprefix("v"))
        if version is None or version < ZH_TW_MIN_VERSION:
            continue
        generate_zh_tw_manifest(
            site / "askr-versions.json", source, f"{archive}/zh-TW"
        )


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
    copy_directory(ROOT / "_extensions" / "askr", child / "_extensions" / "askr")
    copy_directory(ROOT / "components" / "images", child / "components" / "images")
    copy_file(ROOT / "components" / "references.bib", child / "components" / "references.bib")
    slide_assets = Path("slides/floating-2q1c/assets")
    copy_directory(ROOT / slide_assets, child / slide_assets)
    subprocess.run(["quarto", "render", str(child)], cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
