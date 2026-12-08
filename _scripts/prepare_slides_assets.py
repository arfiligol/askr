#!/usr/bin/env python3
"""Stage pinned offline slide assets for Quarto or hand-authored Reveal.js.

This script prepares the --assets-dir and --licenses-dir consumed by packager.py.
It never writes into the Askr checkout or Quarto output; --out must be a new or
empty directory. npm is needed only when preparing assets without a cache.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import tarfile
import tempfile
from pathlib import Path

from askr_build import (
    LICENSE_NOTICE_SOURCES,
    MATHJAX_VERSION,
    NEWCM_VERSION,
    NPM_PACKAGES,
    PINNED_ASSETS,
    QUARTO_VERSION,
    REVEAL_VERSION,
    NpmPackage,
    bytes_sha256,
    copy_required,
    file_sha256,
    npm_integrity,
)


NEWCM_LICENSE_PREAMBLE = (
    f"MathJax NewCM fonts {NEWCM_VERSION}\n"
    f"Package: {NPM_PACKAGES['newcm'].spec}\n"
    f"License metadata: {NPM_PACKAGES['newcm'].license_id}\n"
    f"The package archive contains no separate NOTICE file; the Apache-2.0 text below is included from the MathJax {MATHJAX_VERSION} distribution.\n\n"
).encode("utf-8")


def version_tuple(raw: str) -> tuple[int, ...]:
    match = re.search(r"(\d+)\.(\d+)\.(\d+)", raw)
    if not match:
        raise SystemExit(f"Could not parse Quarto version: {raw!r}")
    return tuple(int(part) for part in match.groups())


def read_reveal_directory(reveal_directory: Path) -> str:
    reveal_js = reveal_directory / "dist/reveal.js"
    notes_shell = reveal_directory / "plugin/notes/speaker-view.html"
    for required in (reveal_js, notes_shell):
        if not required.is_file():
            raise SystemExit(f"Missing local Reveal asset: {required}")
    header = reveal_js.read_text(encoding="utf-8", errors="replace")[:256]
    match = re.search(r"reveal\.js\s+v?(\d+\.\d+\.\d+)", header, re.I)
    if not match or match.group(1) != REVEAL_VERSION:
        raise SystemExit(
            f"Expected Reveal.js {REVEAL_VERSION}; found {match.group(1) if match else 'unknown'}"
        )
    return match.group(1)


def npm_archive(package: NpmPackage, cache: Path | None, temp: Path) -> Path:
    candidates = [cache / package.archive] if cache else []
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    command = [
        "npm",
        "pack",
        "--ignore-scripts",
        "--json",
        "--pack-destination",
        str(temp),
        package.spec,
    ]
    try:
        result = subprocess.run(command, check=True, capture_output=True, text=True)
    except (FileNotFoundError, subprocess.CalledProcessError) as error:
        details = getattr(error, "stderr", "")
        raise SystemExit(
            f"Failed to acquire {package.spec} with npm pack. {details}"
        ) from error
    try:
        metadata = json.loads(result.stdout)
        filename = metadata[0]["filename"]
    except (ValueError, KeyError, IndexError, TypeError) as error:
        raise SystemExit(
            f"npm pack returned unexpected metadata for {package.spec}"
        ) from error
    archive = temp / filename
    if not archive.is_file():
        raise SystemExit(f"npm did not create the expected archive: {archive}")
    return archive


def checked_member(archive: tarfile.TarFile, member_name: str) -> bytes:
    # Only read exact regular-file members. Never unpack arbitrary archive paths.
    name = "package/" + member_name
    try:
        member = archive.getmember(name)
    except KeyError as error:
        raise SystemExit(f"Pinned archive is missing {name}") from error
    if not member.isfile():
        raise SystemExit(f"Pinned archive member is not a regular file: {name}")
    stream = archive.extractfile(member)
    if stream is None:
        raise SystemExit(f"Cannot read pinned archive member: {name}")
    return stream.read()


def validate_package(
    archive_path: Path, package: NpmPackage
) -> tuple[tarfile.TarFile, bytes | None]:
    """Open a pinned npm archive after checking its integrity, identity and declared license."""
    data = archive_path.read_bytes()
    actual_integrity = npm_integrity(data)
    if actual_integrity != package.integrity:
        raise SystemExit(
            f"Integrity mismatch for {archive_path.name}: {actual_integrity}"
        )
    archive = tarfile.open(archive_path, "r:gz")
    try:
        metadata = json.loads(checked_member(archive, "package.json"))
    except (ValueError, UnicodeDecodeError) as error:
        archive.close()
        raise SystemExit(f"Invalid package metadata in {archive_path.name}") from error
    if (
        metadata.get("name") != package.name
        or metadata.get("version") != package.version
    ):
        archive.close()
        raise SystemExit(
            f"Unexpected package identity in {archive_path.name}: {metadata.get('name')}@{metadata.get('version')}"
        )
    if metadata.get("license") != package.license_id:
        archive.close()
        raise SystemExit(
            f"Expected {package.license_id} package metadata for {package.name}"
        )
    if package == NPM_PACKAGES["newcm"]:
        license_text = (
            None  # Package metadata declares Apache-2.0; this tarball omits the text.
        )
    else:
        license_text = checked_member(archive, "LICENSE")
    return archive, license_text


def license_notice_sources(directory: Path | None) -> dict[str, Path]:
    """Map each staged notice name to its source file.

    Without --license-sources the notices come from this checkout. A supplied
    directory must hold every notice under its staged name.
    """
    if directory is None:
        return dict(LICENSE_NOTICE_SOURCES)
    directory = directory.resolve()
    return {filename: directory / filename for filename in LICENSE_NOTICE_SOURCES}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    runtime = parser.add_mutually_exclusive_group(required=True)
    runtime.add_argument(
        "--quarto-site",
        type=Path,
        help="A rendered Quarto site containing site_libs/revealjs",
    )
    runtime.add_argument(
        "--reveal-dir", type=Path, help="The Reveal.js directory from the HTML starter"
    )
    parser.add_argument(
        "--license-sources",
        type=Path,
        help="Directory containing the bundled license notices under their staged names (default: the notices in this checkout)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        required=True,
        help="New/empty directory receiving assets/ and licenses/",
    )
    parser.add_argument(
        "--npm-cache",
        type=Path,
        help="Optional directory of previously acquired exact-version npm tarballs",
    )
    parser.add_argument(
        "--quarto",
        default="quarto",
        help="Quarto executable used for version check (default: quarto)",
    )
    args = parser.parse_args()

    quarto_version = None
    if args.quarto_site:
        try:
            quarto_version = subprocess.run(
                [args.quarto, "--version"], check=True, capture_output=True, text=True
            ).stdout.strip()
        except (FileNotFoundError, subprocess.CalledProcessError) as error:
            raise SystemExit(f"Could not run {args.quarto} --version") from error
        if version_tuple(quarto_version) < version_tuple(QUARTO_VERSION):
            raise SystemExit(
                f"Quarto {quarto_version} is older than the supported author route ({QUARTO_VERSION})"
            )
        source = args.quarto_site.resolve()
        reveal_directory = source / "site_libs/revealjs"
    else:
        source = args.reveal_dir.resolve()
        reveal_directory = source

    reveal_version = read_reveal_directory(reveal_directory)
    license_sources = license_notice_sources(args.license_sources)
    out = args.out.resolve()
    if out == Path("/") or out == source or source in out.parents:
        raise SystemExit("Output must be separate from the Reveal.js source")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"Output directory must be new or empty: {out}")

    with tempfile.TemporaryDirectory(prefix="askr-slide-assets-") as scratch:
        temp = Path(scratch)
        archives = {
            key: npm_archive(
                package, args.npm_cache.resolve() if args.npm_cache else None, temp
            )
            for key, package in NPM_PACKAGES.items()
        }
        validated = {
            key: validate_package(archive_path, NPM_PACKAGES[key])
            for key, archive_path in archives.items()
        }

        asset_hashes = {}
        license_hashes = {}
        assets_dir = out / "assets"
        licenses_dir = out / "licenses"
        for output_path, (
            package_key,
            member_path,
            expected_hash,
        ) in PINNED_ASSETS.items():
            archive, _ = validated[package_key]
            data = checked_member(archive, member_path)
            actual_hash = bytes_sha256(data)
            if actual_hash != expected_hash:
                raise SystemExit(
                    f"Asset hash mismatch for {output_path}: {actual_hash}"
                )
            target = assets_dir / output_path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            asset_hashes[output_path] = actual_hash

        licenses_dir.mkdir(parents=True, exist_ok=True)
        for key, filename in (
            ("mathjax", NPM_PACKAGES["mathjax"].license_notice),
            ("newcm", NPM_PACKAGES["newcm"].license_notice),
        ):
            data = validated[key][1]
            if key == "newcm":
                data = NEWCM_LICENSE_PREAMBLE + (validated["mathjax"][1] or b"")
            if data is None:
                raise SystemExit(
                    f"The verified {key} archive did not provide license text"
                )
            target = licenses_dir / filename
            target.write_bytes(data)
            license_hashes[filename] = bytes_sha256(data)
        reveal_data = validated["reveal"][1]
        if reveal_data is None:
            raise SystemExit(
                "The verified Reveal archive did not provide its MIT license"
            )
        reveal_target = licenses_dir / "reveal-mit.txt"
        reveal_target.write_bytes(reveal_data)
        license_hashes[reveal_target.name] = bytes_sha256(reveal_data)
        for filename, source in license_sources.items():
            copy_required(source, licenses_dir / filename)
            license_hashes[filename] = file_sha256(source)

        # Keep exact names expected by package_slides.py, and make provenance auditable.
        expected_licenses = set(LICENSE_NOTICE_SOURCES) | {
            "reveal-mit.txt",
            NPM_PACKAGES["mathjax"].license_notice,
            NPM_PACKAGES["newcm"].license_notice,
        }
        if {path.name for path in licenses_dir.iterdir()} != expected_licenses:
            raise SystemExit("Staged license notice filenames do not match packager.py")

        manifest = {
            "quarto_cli": quarto_version,
            "reveal_js": reveal_version,
            "mathjax": {
                "version": MATHJAX_VERSION,
                "integrity": NPM_PACKAGES["mathjax"].integrity,
            },
            "newcm_fonts": {
                "version": NEWCM_VERSION,
                "integrity": NPM_PACKAGES["newcm"].integrity,
            },
            "reveal_archive": {
                "version": REVEAL_VERSION,
                "integrity": NPM_PACKAGES["reveal"].integrity,
            },
            "assets_sha256": asset_hashes,
            "licenses_sha256": license_hashes,
        }
        (out / "ASSET-MANIFEST.json").write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
        )
    print(
        f"Prepared {len(PINNED_ASSETS)} verified assets and {len(license_hashes)} license notices in {out}"
    )
    print(
        f"Reveal.js {reveal_version}, MathJax {MATHJAX_VERSION}, NewCM {NEWCM_VERSION}"
    )


if __name__ == "__main__":
    main()
