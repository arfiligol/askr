"""Facts and file helpers that the Askr build scripts must share.

This module owns the checkout location, the pinned third-party releases, where
each bundled license notice comes from, and the small file helpers that every
script used to define for itself. It runs no build step of its own.

The scripts run as `python3 _scripts/<name>.py`, so Python puts `_scripts/` on
the import path and they import this module by name.
"""

from __future__ import annotations

import base64
import hashlib
import mimetypes
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import NamedTuple


ROOT = Path(__file__).resolve().parents[1]
"""The Askr checkout that contains these scripts."""

EXTENSION = ROOT / "_extensions/askr"
EXTENSION_METADATA = EXTENSION / "_extension.yml"

SLIDES_PACKAGE = ROOT / "packages/askr-slides"
"""The npm package `askr-slides`; its `dist/` is built, never committed."""

JSDELIVR_NPM = "https://cdn.jsdelivr.net/npm/"
"""The CDN prefix a sandboxed artifact viewer allows for scripts, styles and fonts."""

# The slide runtime is these fragments, in this order: each is markup, styles and
# one script. The HTML starter pastes them into a page; the npm package `askr-slides`
# concatenates them into `askr-slides.js`. `slides-theme-init.html` runs in the head.
SLIDE_FRAGMENTS = (
    "slides-controls.html",
    "slides-chrome.html",
    "slides-motion.html",
    "slides-timeline.html",
    "slides-contents.html",
    "slides-help.html",
    "slides-laser.html",
    "slides-presenter.html",
)
THEME_INIT_FRAGMENT = "slides-theme-init.html"


def askr_version() -> str:
    """Return the Askr release written in `_extensions/askr/_extension.yml`."""
    for line in EXTENSION_METADATA.read_text(encoding="utf-8").splitlines():
        if match := re.fullmatch(r"version:\s*[\"']?(\d+\.\d+\.\d+)[\"']?\s*", line):
            return match.group(1)
    raise SystemExit(f"{EXTENSION_METADATA}: no top-level version")


# Pinned third-party releases. Each version is written only here; the offline
# slide downloads embed files from exactly these releases.
MATHJAX_VERSION = "4.0.0"
NEWCM_VERSION = "4.0.0"  # MathJax's New Computer Modern (NewCM) font package
REVEAL_VERSION = "5.1.0"
PLOTLY_VERSION = "3.1.0"
QUARTO_VERSION = "1.11.9"  # Named in the license notices; older Quarto is rejected.

PLOTLY_BASIC_SCRIPT = f"plotly-basic-{PLOTLY_VERSION}.min.js"
"""The Plotly.js basic bundle the 2Q1C example keeps in its assets folder."""


@dataclass(frozen=True)
class NpmPackage:
    """One npm release that the slide tools take files from, pinned by integrity."""

    name: str
    version: str
    archive: str  # File name `npm pack` writes for this release.
    integrity: str  # npm's SHA-512 integrity string for the archive.
    license_id: str  # License the package.json must declare.
    license_notice: str  # Staged license notice file name.

    @property
    def spec(self) -> str:
        """The `name@version` form npm and the manifests use."""
        return f"{self.name}@{self.version}"


NPM_PACKAGES = {
    "mathjax": NpmPackage(
        name="mathjax",
        version=MATHJAX_VERSION,
        archive=f"mathjax-{MATHJAX_VERSION}.tgz",
        integrity="sha512-ThMPHiPl9ibZBInAmfoTCNq9MgCdH7ChIQ9YhKFc325noJ4DMzy9/Q14qdcuPzVJjEmC3kyXhwnERZWX3hbWzQ==",
        license_id="Apache-2.0",
        license_notice="mathjax-apache-2.0.txt",
    ),
    "newcm": NpmPackage(
        name="@mathjax/mathjax-newcm-font",
        version=NEWCM_VERSION,
        archive=f"mathjax-mathjax-newcm-font-{NEWCM_VERSION}.tgz",
        integrity="sha512-kpsJgIF4FpWiwIkFgOPmWwy5GXfL25spmJJNg27HQxPddmEL8Blx0jn2BuU/nlwjM/9SnYpEfDrWiAMgLPlB8Q==",
        license_id="Apache-2.0",
        license_notice="newcm-apache-2.0.txt",
    ),
    "reveal": NpmPackage(
        name="reveal.js",
        version=REVEAL_VERSION,
        archive=f"reveal.js-{REVEAL_VERSION}.tgz",
        integrity="sha512-KDt7m0+xwKV6nAZt4CNPVFBf42sTKRQapg0bGGKB5PKO5XvChnMfwlZkybydHiQJ7p5+6LbHKRGrhXODdoNIaA==",
        license_id="MIT",
        license_notice="reveal-mit.txt",
    ),
}


class PinnedAsset(NamedTuple):
    """One file the single-file slide export embeds, read from an npm archive."""

    package: str  # Key in NPM_PACKAGES.
    member: str  # Path inside the archive's `package/` folder.
    sha256: str


# Keyed by the path inside the staged assets folder. The order is the order of
# the asset integrity list inside the exported HTML.
PINNED_ASSETS = {
    "mathjax/boldsymbol.js": PinnedAsset(
        "mathjax",
        "input/tex/extensions/boldsymbol.js",
        "f7f3415069429d1d70a371961213bd20b78d928b097cdaa2df84848fa6467110",
    ),
    # `\class{askr-hl-n}{...}` on slides needs the TeX html extension.
    "mathjax/html.js": PinnedAsset(
        "mathjax",
        "input/tex/extensions/html.js",
        "7b44445208c13e31b0bff2782ee2ab8d266e83f71a4510ec6c42051ee6265439",
    ),
    "mathjax/speech-worker.js": PinnedAsset(
        "mathjax",
        "sre/speech-worker.js",
        "2c5b0691ac3f7cb7bae7ff22f8c0e86f4ea8e166f6fa98b89e4f1c271e4f61aa",
    ),
    "mathjax/mathmaps/base.json": PinnedAsset(
        "mathjax",
        "sre/mathmaps/base.json",
        "11957a3cb228674cbdb0b6faf95dc462525ab6e98836e94ef56ee6ed23a8632d",
    ),
    "mathjax/mathmaps/en.json": PinnedAsset(
        "mathjax",
        "sre/mathmaps/en.json",
        "f8007b522fa58710ffd495402adeefeba40b5aa76d8fcbf88b1561ec7cf02176",
    ),
    "mathjax/mathmaps/nemeth.json": PinnedAsset(
        "mathjax",
        "sre/mathmaps/nemeth.json",
        "16f30ad5bc7db02bbcce4623b108626f1a73d65660799891f23efd76dcaa333e",
    ),
    "newcm/mjx-ncm-zero.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-zero.woff2",
        "bffb401878772d813b9da4cdfdead61436d87175a32baada00bfa7455d1b9961",
    ),
    "newcm/mjx-ncm-n.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-n.woff2",
        "d0024b2948cdfc34b1693283459791d50e0769ff81a47f082db5bc6737e267ad",
    ),
    "newcm/mjx-ncm-brk.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-brk.woff2",
        "fe3268dc6d731e2d25a4ecb09fa877e35e8624fe154bea14354a26b3866511e1",
    ),
    "newcm/mjx-ncm-lo.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-lo.woff2",
        "06c120b75bd77b0fbd3ed526c04311a8886f14de7d076e1cfe8ef4d1fe494118",
    ),
    "newcm/mjx-ncm-s5.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-s5.woff2",
        "00a3fb74bec52ae36f6a3227b27955dd70dd5c21c16b9584374f40650839d657",
    ),
    # Two more glyph ranges that the Ramsey deck's formulas use; without them
    # an offline file asks the CDN for these glyphs.
    "newcm/mjx-ncm-s3.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-s3.woff2",
        "c1b39eb7e9845caeebf13745f4f185a48d11110016bba4f4f8529dafa51d1b1e",
    ),
    "newcm/mjx-ncm-so.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-so.woff2",
        "025c356fb484f54a2cfa191d99999876fc6989911e953ba9c122470b9eea1c78",
    ),
    # Two more that the Purcell filter deck's formulas use (stretched delimiters
    # among them); without them its offline file asks the CDN for these glyphs.
    "newcm/mjx-ncm-s4.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-s4.woff2",
        "cf8d6a85fbcc63649adc6ad9f1bb0dc2f44bcb95240f8ba5fa61ec5c0d8bad07",
    ),
    "newcm/mjx-ncm-v.woff2": PinnedAsset(
        "newcm",
        "chtml/woff2/mjx-ncm-v.woff2",
        "bda6cc6b5a6f517974f4172951259dfc6f893f20889e80e97956fc3879f549f0",
    ),
}


EXTENSION_LICENSES = ROOT / "_extensions/askr/licenses"
SCRIPT_LICENSES = ROOT / "_scripts/slides-licenses"

# License notices that are not fetched from an npm archive, keyed by the file
# name the slide downloads give them. The Askr extension already ships six of
# these texts, so they are read from there; `_scripts/slides-licenses/` keeps
# only the notices for tools the extension does not bundle.
LICENSE_NOTICE_SOURCES = {
    "plotly-mit.txt": SCRIPT_LICENSES / "plotly-mit.txt",
    "quarto-mit.txt": SCRIPT_LICENSES / "quarto-mit.txt",
    "askr-mit.txt": EXTENSION_LICENSES / "Askr-MIT.txt",
    "source-sans-ofl.txt": EXTENSION_LICENSES / "Source-Sans-OFL.txt",
    "ibm-plex-ofl.txt": EXTENSION_LICENSES / "IBM-Plex-OFL.txt",
    "schibsted-grotesk-ofl.txt": EXTENSION_LICENSES / "Schibsted-Grotesk-OFL.txt",
    "lucide-isc-feather-mit.txt": EXTENSION_LICENSES / "Lucide-ISC-and-Feather-MIT.txt",
    "quartz-mit.txt": EXTENSION_LICENSES / "Quartz-MIT.txt",
}


def file_sha256(path: Path) -> str:
    """Return the hex SHA-256 of a file, read in 1 MiB chunks."""
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def bytes_sha256(data: bytes) -> str:
    """Return the hex SHA-256 of bytes not yet written, such as an archive member."""
    return hashlib.sha256(data).hexdigest()


def npm_integrity(data: bytes) -> str:
    """Return npm's `sha512-<base64>` integrity string for an archive."""
    return "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode("ascii")


def copy_required(source: Path, target: Path) -> None:
    """Copy a file or folder the build cannot do without, or stop with its path.

    A folder merges into an existing target. Files keep their timestamps and
    permissions (`shutil.copy2`).
    """
    if source.is_dir():
        shutil.copytree(source, target, dirs_exist_ok=True)
    elif source.is_file():
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    else:
        raise SystemExit(f"Required input is missing: {source}")


def data_uri(path: Path, media_type: str | None = None) -> str:
    """Return a file as a base64 data URI, guessing the media type from its name if none is given."""
    if media_type is None:
        media_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{media_type};base64,{encoded}"


def tracked_files(*patterns: str) -> list[str]:
    """List the checkout's tracked files that match git pathspecs, sorted.

    Paths are relative to `ROOT`. Build output and other untracked files never
    count, and `*` in a pathspec also matches `/`.
    """
    listing = subprocess.run(
        ["git", "-C", str(ROOT), "ls-files", "-z", "--", *patterns],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    return sorted(path for path in listing.split("\0") if path)
