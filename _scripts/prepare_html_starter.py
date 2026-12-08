#!/usr/bin/env python3
"""Prepare the pinned local browser tree for Askr's editable HTML slide starter.

No Quarto command is run. The rendered site supplies its exact Reveal runtime
and compiled Askr theme; pinned npm archives supply the full MathJax/SRE and
NewCM font trees. Package acquisition, archive validation, and exact-member
reads are shared with prepare_slides_assets.py.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import tarfile
import tempfile
from pathlib import Path, PurePosixPath
from typing import Any
from html.parser import HTMLParser
import prepare_slides_assets as shared


class StylesheetLinks(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.hrefs: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag.lower() == "link" and "stylesheet" in (values.get("rel") or "").lower().split():
            href = values.get("href")
            if href:
                self.hrefs.append(href)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def find_theme(site: Path) -> Path:
    page = site / "slides/floating-2q1c/slides.html"
    if not page.is_file():
        raise SystemExit(f"Cannot find the known 2Q1C Quarto slide page: {page}")
    parser = StylesheetLinks()
    parser.feed(page.read_text(encoding="utf-8"))
    prefix = "../../site_libs/revealjs/dist/theme/"
    linked = [href for href in parser.hrefs if href.startswith(prefix) and Path(href).name.startswith("quarto-") and href.endswith(".css")]
    theme_dir = site / "site_libs/revealjs/dist/theme"
    if len(linked) != 1:
        raise SystemExit(f"Expected one Askr Quarto theme link in {page}; found {len(linked)}")
    resolved = (page.parent / linked[0]).resolve()
    if resolved.parent != theme_dir.resolve() or not resolved.is_file():
        raise SystemExit(f"The 2Q1C page's compiled Askr theme link is missing or escapes {theme_dir}: {resolved}")
    return resolved


def copy_file(source: Path, target: Path) -> None:
    if not source.is_file():
        raise SystemExit(f"Required pinned file is missing: {source}")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def copy_archive_prefix(archive: tarfile.TarFile, prefix: str, target: Path, suffix: str | None = None) -> dict[str, str]:
    hashes: dict[str, str] = {}
    package_prefix = "package/" + prefix
    for member in archive.getmembers():
        if not member.isfile() or not member.name.startswith(package_prefix):
            continue
        relative = PurePosixPath(member.name.removeprefix("package/"))
        if relative.is_absolute() or ".." in relative.parts or (suffix and not str(relative).endswith(suffix)):
            continue
        data = shared.checked_member(archive, str(relative))
        destination = target.joinpath(*relative.parts)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)
        hashes[str(relative)] = sha256(data)
    if not hashes:
        raise SystemExit(f"Pinned archive contains no files under {prefix}")
    return hashes


def copy_exact(archive: tarfile.TarFile, member: str, destination: Path) -> str:
    data = shared.checked_member(archive, member)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(data)
    return sha256(data)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--quarto-site", type=Path, required=True, help="Rendered Quarto site with the Askr 2Q1C slides and site_libs/revealjs")
    parser.add_argument("--out", type=Path, required=True, help="New or empty dependency output directory")
    parser.add_argument("--npm-cache", type=Path, help="Optional directory containing exact-version npm tarballs")
    args = parser.parse_args()

    site = args.quarto_site.resolve()
    out = args.out.resolve()
    if not site.is_dir():
        raise SystemExit(f"Quarto site does not exist: {site}")
    if out == Path("/") or out == site or site in out.parents or out in site.parents:
        raise SystemExit("Output must be separate from the Quarto site")
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise SystemExit(f"Output directory must be new or empty: {out}")

    theme = find_theme(site)
    reveal_source = site / "site_libs/revealjs"
    reveal_version = shared.read_reveal_directory(reveal_source)
    cache = args.npm_cache.resolve() if args.npm_cache else None
    validated: dict[str, tuple[tarfile.TarFile, bytes | None]] = {}
    manifest: dict[str, Any] = {"reveal_js": reveal_version, "theme_css": {}, "packages": {}, "files_sha256": {}}

    with tempfile.TemporaryDirectory(prefix="askr-html-starter-prepare-") as temp_dir:
        temp = Path(temp_dir)
        for key, package in shared.PACKAGES.items():
            archive_path = shared.npm_archive(package, cache, temp)
            expected_name, expected_version = {
                "mathjax": ("mathjax", shared.MATHJAX_VERSION),
                "newcm": ("@mathjax/mathjax-newcm-font", shared.NEWCM_VERSION),
                "reveal": ("reveal.js", shared.REVEAL_VERSION),
            }[key]
            expected_license = "MIT" if key == "reveal" else "Apache-2.0"
            validated[key] = shared.validate_package(archive_path, package, expected_name, expected_version, expected_license)

        out.mkdir(parents=True, exist_ok=True)
        reveal_dest = out / "site_libs/revealjs"
        for relative in (
            "dist/reset.css", "dist/reveal.css", "dist/reveal.js",
            "dist/theme/fonts/source-sans-pro", "plugin/notes/notes.js",
            "plugin/notes/speaker-view.html",
        ):
            source = reveal_source / relative
            target = reveal_dest / relative
            if source.is_dir():
                shutil.copytree(source, target, dirs_exist_ok=True)
                for copied in target.rglob("*"):
                    if copied.is_file():
                        manifest["files_sha256"][str(copied.relative_to(out))] = sha256(copied.read_bytes())
            else:
                copy_file(source, target)
                manifest["files_sha256"][str(target.relative_to(out))] = sha256(target.read_bytes())

        copy_file(theme, reveal_dest / "dist/theme" / theme.name)
        manifest["theme_css"] = {"file": theme.name, "sha256": sha256(theme.read_bytes())}

        mathjax_archive, mathjax_license = validated["mathjax"]
        font_archive, _ = validated["newcm"]
        reveal_archive, reveal_license = validated["reveal"]
        if mathjax_license is None or reveal_license is None:
            raise SystemExit("Pinned package license text is missing")
        mathjax_dir = out / "mathjax"
        font_dir = out / "mathjax-fonts"
        manifest["files_sha256"]["mathjax/tex-chtml.js"] = copy_exact(mathjax_archive, "tex-chtml.js", mathjax_dir / "tex-chtml.js")
        manifest["files_sha256"]["mathjax/LICENSE.txt"] = copy_exact(mathjax_archive, "LICENSE", mathjax_dir / "LICENSE.txt")
        manifest["files_sha256"].update({
            f"mathjax/{path}": digest
            for path, digest in copy_archive_prefix(mathjax_archive, "sre/", mathjax_dir).items()
        })
        manifest["files_sha256"].update({
            f"mathjax-fonts/{path}": digest
            for path, digest in copy_archive_prefix(font_archive, "chtml/woff2/", font_dir).items()
        })
        manifest["files_sha256"].update({
            f"mathjax-fonts/{path}": digest
            for path, digest in copy_archive_prefix(font_archive, "chtml/dynamic/", font_dir).items()
        })
        manifest["files_sha256"]["site_libs/revealjs/LICENSE.txt"] = copy_exact(reveal_archive, "LICENSE", reveal_dest / "LICENSE.txt")
        newcm_license = shared.NEWCM_LICENSE_PREAMBLE + mathjax_license
        newcm_license_path = font_dir / "LICENSE-Apache-2.0.txt"
        newcm_license_path.parent.mkdir(parents=True, exist_ok=True)
        newcm_license_path.write_bytes(newcm_license)
        manifest["files_sha256"]["mathjax-fonts/LICENSE-Apache-2.0.txt"] = sha256(newcm_license)

        manifest["packages"] = {
            key: {"spec": package["spec"], "integrity": package["integrity"]}
            for key, package in shared.PACKAGES.items()
        }
        (out / "DEPENDENCIES.txt").write_text(
            f"Reveal.js {reveal_version}: Quarto runtime copied byte-for-byte from the supplied site; MIT license is in site_libs/revealjs/LICENSE.txt.\n"
            f"Askr compiled theme CSS: {theme.name}; copied byte-for-byte from the supplied site's 2Q1C page link.\n"
            f"MathJax {shared.MATHJAX_VERSION}: archive integrity verified against the pinned npm SRI.\n"
            f"@mathjax/mathjax-newcm-font {shared.NEWCM_VERSION}: archive integrity verified against the pinned npm SRI.\n",
            encoding="utf-8",
        )
        (out / "BUILD-MANIFEST.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        for archive, _ in validated.values():
            archive.close()

    print(f"Prepared HTML starter browser dependencies in {out}")
    print(f"Reveal.js {reveal_version}; MathJax {shared.MATHJAX_VERSION}; NewCM {shared.NEWCM_VERSION}")
    print(f"Askr theme CSS {theme.name} ({sha256(theme.read_bytes())})")


if __name__ == "__main__":
    main()
