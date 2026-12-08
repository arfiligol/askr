#!/usr/bin/env python3
"""Stage pinned offline slide assets for Quarto or hand-authored Reveal.js.

This script prepares the --assets-dir and --licenses-dir consumed by packager.py.
It never writes into the Askr checkout or Quarto output; --out must be a new or
empty directory. npm is needed only when preparing assets without a cache.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import re
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path, PurePosixPath

MATHJAX_VERSION = "4.0.0"
NEWCM_VERSION = "4.0.0"
REVEAL_VERSION = "5.1.0"
MIN_QUARTO_VERSION = (1, 11, 9)

PACKAGES = {
    "mathjax": {
        "spec": f"mathjax@{MATHJAX_VERSION}",
        "filename": f"mathjax-{MATHJAX_VERSION}.tgz",
        "integrity": "sha512-ThMPHiPl9ibZBInAmfoTCNq9MgCdH7ChIQ9YhKFc325noJ4DMzy9/Q14qdcuPzVJjEmC3kyXhwnERZWX3hbWzQ==",
        "license": "mathjax-apache-2.0.txt",
    },
    "newcm": {
        "spec": f"@mathjax/mathjax-newcm-font@{NEWCM_VERSION}",
        "filename": f"mathjax-mathjax-newcm-font-{NEWCM_VERSION}.tgz",
        "integrity": "sha512-kpsJgIF4FpWiwIkFgOPmWwy5GXfL25spmJJNg27HQxPddmEL8Blx0jn2BuU/nlwjM/9SnYpEfDrWiAMgLPlB8Q==",
        "license": "newcm-apache-2.0.txt",
    },
    "reveal": {
        "spec": f"reveal.js@{REVEAL_VERSION}",
        "filename": f"reveal.js-{REVEAL_VERSION}.tgz",
        "integrity": "sha512-KDt7m0+xwKV6nAZt4CNPVFBf42sTKRQapg0bGGKB5PKO5XvChnMfwlZkybydHiQJ7p5+6LbHKRGrhXODdoNIaA==",
        "license": "reveal-mit.txt",
    },
}

ASSETS = {
    "mathjax/boldsymbol.js": ("mathjax", "input/tex/extensions/boldsymbol.js", "f7f3415069429d1d70a371961213bd20b78d928b097cdaa2df84848fa6467110"),
    "mathjax/speech-worker.js": ("mathjax", "sre/speech-worker.js", "2c5b0691ac3f7cb7bae7ff22f8c0e86f4ea8e166f6fa98b89e4f1c271e4f61aa"),
    "mathjax/mathmaps/base.json": ("mathjax", "sre/mathmaps/base.json", "11957a3cb228674cbdb0b6faf95dc462525ab6e98836e94ef56ee6ed23a8632d"),
    "mathjax/mathmaps/en.json": ("mathjax", "sre/mathmaps/en.json", "f8007b522fa58710ffd495402adeefeba40b5aa76d8fcbf88b1561ec7cf02176"),
    "mathjax/mathmaps/nemeth.json": ("mathjax", "sre/mathmaps/nemeth.json", "16f30ad5bc7db02bbcce4623b108626f1a73d65660799891f23efd76dcaa333e"),
    "newcm/mjx-ncm-zero.woff2": ("newcm", "chtml/woff2/mjx-ncm-zero.woff2", "bffb401878772d813b9da4cdfdead61436d87175a32baada00bfa7455d1b9961"),
    "newcm/mjx-ncm-n.woff2": ("newcm", "chtml/woff2/mjx-ncm-n.woff2", "d0024b2948cdfc34b1693283459791d50e0769ff81a47f082db5bc6737e267ad"),
    "newcm/mjx-ncm-brk.woff2": ("newcm", "chtml/woff2/mjx-ncm-brk.woff2", "fe3268dc6d731e2d25a4ecb09fa877e35e8624fe154bea14354a26b3866511e1"),
    "newcm/mjx-ncm-lo.woff2": ("newcm", "chtml/woff2/mjx-ncm-lo.woff2", "06c120b75bd77b0fbd3ed526c04311a8886f14de7d076e1cfe8ef4d1fe494118"),
    "newcm/mjx-ncm-s5.woff2": ("newcm", "chtml/woff2/mjx-ncm-s5.woff2", "00a3fb74bec52ae36f6a3227b27955dd70dd5c21c16b9584374f40650839d657"),
}
NEWCM_LICENSE_PREAMBLE = (
    "MathJax NewCM fonts 4.0.0\n"
    "Package: @mathjax/mathjax-newcm-font@4.0.0\n"
    "License metadata: Apache-2.0\n"
    "The package archive contains no separate NOTICE file; the Apache-2.0 text below is included from the MathJax 4.0.0 distribution.\n\n"
).encode("utf-8")
OTHER_LICENSES = (
    "plotly-mit.txt",
    "quarto-mit.txt",
    "askr-mit.txt",
    "source-sans-ofl.txt",
    "ibm-plex-ofl.txt",
    "schibsted-grotesk-ofl.txt",
    "lucide-isc-feather-mit.txt",
    "quartz-mit.txt",
)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def integrity(data: bytes) -> str:
    return "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode("ascii")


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
        raise SystemExit(f"Expected Reveal.js {REVEAL_VERSION}; found {match.group(1) if match else 'unknown'}")
    return match.group(1)


def npm_archive(package: dict[str, str], cache: Path | None, temp: Path) -> Path:
    candidates = [cache / package["filename"]] if cache else []
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    command = ["npm", "pack", "--ignore-scripts", "--json", "--pack-destination", str(temp), package["spec"]]
    try:
        result = subprocess.run(command, check=True, capture_output=True, text=True)
    except (FileNotFoundError, subprocess.CalledProcessError) as error:
        details = getattr(error, "stderr", "")
        raise SystemExit(f"Failed to acquire {package['spec']} with npm pack. {details}") from error
    try:
        metadata = json.loads(result.stdout)
        filename = metadata[0]["filename"]
    except (ValueError, KeyError, IndexError, TypeError) as error:
        raise SystemExit(f"npm pack returned unexpected metadata for {package['spec']}") from error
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


def validate_package(archive_path: Path, package: dict[str, str], expected_name: str, expected_version: str, expected_license: str) -> tuple[tarfile.TarFile, bytes | None]:
    data = archive_path.read_bytes()
    actual_integrity = integrity(data)
    if actual_integrity != package["integrity"]:
        raise SystemExit(f"Integrity mismatch for {archive_path.name}: {actual_integrity}")
    archive = tarfile.open(archive_path, "r:gz")
    try:
        metadata = json.loads(checked_member(archive, "package.json"))
    except (ValueError, UnicodeDecodeError) as error:
        archive.close()
        raise SystemExit(f"Invalid package metadata in {archive_path.name}") from error
    if metadata.get("name") != expected_name or metadata.get("version") != expected_version:
        archive.close()
        raise SystemExit(f"Unexpected package identity in {archive_path.name}: {metadata.get('name')}@{metadata.get('version')}")
    if metadata.get("license") != expected_license:
        archive.close()
        raise SystemExit(f"Expected {expected_license} package metadata for {expected_name}")
    if expected_name == "@mathjax/mathjax-newcm-font":
        license_text = None  # Package metadata declares Apache-2.0; this tarball omits the text.
    else:
        license_text = checked_member(archive, "LICENSE")
    return archive, license_text


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    runtime = parser.add_mutually_exclusive_group(required=True)
    runtime.add_argument("--quarto-site", type=Path, help="A rendered Quarto site containing site_libs/revealjs")
    runtime.add_argument("--reveal-dir", type=Path, help="The Reveal.js directory from the HTML starter")
    parser.add_argument(
        "--license-sources", type=Path, default=Path(__file__).with_name("slides-licenses"),
        help="Directory containing the bundled license notices",
    )
    parser.add_argument("--out", type=Path, required=True, help="New/empty directory receiving assets/ and licenses/")
    parser.add_argument("--npm-cache", type=Path, help="Optional directory of previously acquired exact-version npm tarballs")
    parser.add_argument("--quarto", default="quarto", help="Quarto executable used for version check (default: quarto)")
    args = parser.parse_args()

    quarto_version = None
    if args.quarto_site:
        try:
            quarto_version = subprocess.run([args.quarto, "--version"], check=True, capture_output=True, text=True).stdout.strip()
        except (FileNotFoundError, subprocess.CalledProcessError) as error:
            raise SystemExit(f"Could not run {args.quarto} --version") from error
        if version_tuple(quarto_version) < MIN_QUARTO_VERSION:
            raise SystemExit(f"Quarto {quarto_version} is older than the supported author route (1.11.9)")
        source = args.quarto_site.resolve()
        reveal_directory = source / "site_libs/revealjs"
    else:
        source = args.reveal_dir.resolve()
        reveal_directory = source

    reveal_version = read_reveal_directory(reveal_directory)
    license_sources = args.license_sources.resolve()
    out = args.out.resolve()
    if out == Path("/") or out == source or source in out.parents:
        raise SystemExit("Output must be separate from the Reveal.js source")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"Output directory must be new or empty: {out}")

    with tempfile.TemporaryDirectory(prefix="askr-slide-assets-") as scratch:
        temp = Path(scratch)
        archives = {
            key: npm_archive(package, args.npm_cache.resolve() if args.npm_cache else None, temp)
            for key, package in PACKAGES.items()
        }
        validated = {}
        for key, archive_path in archives.items():
            package = PACKAGES[key]
            expected_name, expected_version = {
                "mathjax": ("mathjax", MATHJAX_VERSION),
                "newcm": ("@mathjax/mathjax-newcm-font", NEWCM_VERSION),
                "reveal": ("reveal.js", REVEAL_VERSION),
            }[key]
            expected_license = "MIT" if key == "reveal" else "Apache-2.0"
            validated[key] = validate_package(archive_path, package, expected_name, expected_version, expected_license)

        asset_hashes = {}
        license_hashes = {}
        assets_dir = out / "assets"
        licenses_dir = out / "licenses"
        for output_path, (package_key, member_path, expected_hash) in ASSETS.items():
            archive, _ = validated[package_key]
            data = checked_member(archive, member_path)
            actual_hash = sha256(data)
            if actual_hash != expected_hash:
                raise SystemExit(f"Asset hash mismatch for {output_path}: {actual_hash}")
            target = assets_dir / output_path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            asset_hashes[output_path] = actual_hash

        licenses_dir.mkdir(parents=True, exist_ok=True)
        for key, filename in (("mathjax", PACKAGES["mathjax"]["license"]), ("newcm", PACKAGES["newcm"]["license"])):
            data = validated[key][1]
            if key == "newcm":
                data = NEWCM_LICENSE_PREAMBLE + (validated["mathjax"][1] or b"")
            if data is None:
                raise SystemExit(f"The verified {key} archive did not provide license text")
            target = licenses_dir / filename
            target.write_bytes(data)
            license_hashes[filename] = sha256(data)
        reveal_data = validated["reveal"][1]
        if reveal_data is None:
            raise SystemExit("The verified Reveal archive did not provide its MIT license")
        reveal_target = licenses_dir / "reveal-mit.txt"
        reveal_target.write_bytes(reveal_data)
        license_hashes[reveal_target.name] = sha256(reveal_data)
        for filename in OTHER_LICENSES:
            source = license_sources / filename
            if not source.is_file():
                raise SystemExit(f"Missing required supplied license notice: {source}")
            data = source.read_bytes()
            target = licenses_dir / filename
            shutil.copyfile(source, target)
            license_hashes[filename] = sha256(data)

        # Keep exact names expected by package_slides.py, and make provenance auditable.
        expected_licenses = set(OTHER_LICENSES) | {"reveal-mit.txt", PACKAGES["mathjax"]["license"], PACKAGES["newcm"]["license"]}
        if {path.name for path in licenses_dir.iterdir()} != expected_licenses:
            raise SystemExit("Staged license notice filenames do not match packager.py")

        manifest = {
            "quarto_cli": quarto_version,
            "reveal_js": reveal_version,
            "mathjax": {"version": MATHJAX_VERSION, "integrity": PACKAGES["mathjax"]["integrity"]},
            "newcm_fonts": {"version": NEWCM_VERSION, "integrity": PACKAGES["newcm"]["integrity"]},
            "reveal_archive": {"version": REVEAL_VERSION, "integrity": PACKAGES["reveal"]["integrity"]},
            "assets_sha256": asset_hashes,
            "licenses_sha256": license_hashes,
        }
        (out / "ASSET-MANIFEST.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Prepared {len(ASSETS)} verified assets and {len(license_hashes)} license notices in {out}")
    print(f"Reveal.js {reveal_version}, MathJax {MATHJAX_VERSION}, NewCM {NEWCM_VERSION}")


if __name__ == "__main__":
    main()
