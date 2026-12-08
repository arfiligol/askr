#!/usr/bin/env python3
"""Check that the versions and hashes Askr repeats across files agree.

Askr states its release version, its Quarto build version and its supported
Quarto range in many places: the extension metadata, the version manifest,
the changelog, the workflows, the build scripts and the bilingual docs.
`ASSET_MANIFEST.md` records the hash of each bundled asset. A release that
updates one copy and misses another ships contradicting instructions, so the
Verify workflow runs this check on every pull request.

Each fact has one authority, and every other statement of it is compared with
that authority. Each mismatch is printed as `path:line: message`. The check
does not decide which version is right. It skips `archives/` and the files
that record past releases on purpose (`HISTORY_FILES`); the changelog is read
only for its top released heading.
"""

import ast
import hashlib
import json
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXTENSION_METADATA = "_extensions/askr/_extension.yml"
EXTENSION_DIRECTORY = "_extensions/askr"
VERSION_MANIFEST = "askr-versions.json"
CHANGELOG = "CHANGELOG.md"
ASSET_MANIFEST = "ASSET_MANIFEST.md"
HISTORY_FILES = frozenset({CHANGELOG, "VALIDATION.md", "PLAN.md"})
RELEASE = r"\d+\.\d+\.\d+"

# Docs also say "Askr 0.12.0 introduced ...", which stays true after a
# release, so only these current-version sentences are compared.
ASKR_VERSION_IN_DOCS = (
    re.compile(rf"quarto add arfiligol/askr@v(?P<value>{RELEASE})"),
    re.compile(rf"Askr `?v?(?P<value>{RELEASE})`? (?:supports|支援)"),
    re.compile(rf"`(?P<value>{RELEASE})` is the current release"),
    re.compile(rf"目前版本為 `(?P<value>{RELEASE})`"),
    # The versions page: the table row and JSON example of the root site.
    re.compile(rf"^\| (?P<value>{RELEASE}) \| `/` \|"),
    re.compile(rf'"label": "(?P<value>{RELEASE})", "root": "/", "latest": true'),
)

# A Quarto patch release named in the docs is the build version, except the
# releases listed in PAST_QUARTO_RELEASES.
QUARTO_BUILD_VERSION_IN_DOCS = (
    re.compile(rf"Quarto `?(?P<value>{RELEASE})"),
    re.compile(rf"quarto-cli/releases/tag/v(?P<value>{RELEASE})"),
)
# Releases the docs name to describe that release's own behavior; those
# sentences stay correct when the build version moves.
PAST_QUARTO_RELEASES = frozenset({"1.10.18"})

QUARTO_RANGE_IN_DOCS = (re.compile(r"Quarto[^`\n]{0,20}`(?P<value>[<>=][^`]+)`"),)


@dataclass(frozen=True)
class Statement:
    """One place in the repository that states a value."""

    path: str
    line: int
    value: str


def main() -> int:
    """Run every consistency check and report the mismatches."""
    problems = [
        *check_askr_version(),
        *check_quarto_build_version(),
        *check_quarto_supported_range(),
        *check_asset_manifest(),
    ]
    for problem in problems:
        print(problem)
    if problems:
        print(f"{len(problems)} consistency problem(s).", file=sys.stderr)
        return 1
    print("Askr version, Quarto version, Quarto range and asset hashes agree.")
    return 0


def check_askr_version() -> list[str]:
    """Compare every current Askr version statement with the extension metadata."""
    authority = extension_metadata("version")
    latest = latest_versions(VERSION_MANIFEST)
    problems = []
    if len(latest) != 1:
        problems.append(
            f'{VERSION_MANIFEST}:1: expected one entry with "latest": true, found {len(latest)}'
        )
    docs = doc_statements(ASKR_VERSION_IN_DOCS)
    if not docs:
        problems.append(
            f"README.md:1: no current Askr version statement found; update ASKR_VERSION_IN_DOCS in {script_path()}"
        )
    statements = [*latest, top_changelog_release(), *docs]
    return problems + mismatches("Askr version", authority, statements)


def check_quarto_build_version() -> list[str]:
    """Compare the Quarto version in workflows and docs with the build-script pin."""
    pins = quarto_pins_in_scripts()
    if not pins:
        return [
            f"_scripts:1: no Quarto version constant found; expected a module-level name containing QUARTO and VERSION ({script_path()})"
        ]
    workflows = quarto_setup_versions()
    if not workflows:
        return [
            f".github/workflows:1: no quarto-dev/quarto-actions/setup step found; update {script_path()}"
        ]
    authority, *other_pins = pins
    statements = [
        *other_pins,
        *workflows,
        *doc_statements(QUARTO_BUILD_VERSION_IN_DOCS, skip=PAST_QUARTO_RELEASES),
    ]
    return mismatches("Quarto build version", authority, statements)


def check_quarto_supported_range() -> list[str]:
    """Compare the supported Quarto range in the docs with `quarto-required`."""
    authority = extension_metadata("quarto-required")
    docs = doc_statements(QUARTO_RANGE_IN_DOCS)
    if not docs:
        return [
            f"README.md:1: no supported Quarto range statement found; update QUARTO_RANGE_IN_DOCS in {script_path()}"
        ]
    return mismatches("Supported Quarto range", authority, docs)


def check_asset_manifest() -> list[str]:
    """Check that each asset in ASSET_MANIFEST.md exists and has the recorded SHA-256."""
    rows = asset_manifest_rows()
    if not rows:
        return [f"{ASSET_MANIFEST}:1: no asset rows found"]
    problems = []
    for row in rows:
        asset = ROOT / EXTENSION_DIRECTORY / row.asset
        if not asset.is_file():
            problems.append(
                f"{ASSET_MANIFEST}:{row.line}: {row.asset} does not exist in {EXTENSION_DIRECTORY}/"
            )
            continue
        actual = hashlib.sha256(asset.read_bytes()).hexdigest()
        if actual != row.sha256:
            problems.append(
                f"{ASSET_MANIFEST}:{row.line}: {row.asset} has SHA-256 {actual}, the manifest records {row.sha256}"
            )
    return problems


def mismatches(
    fact: str, authority: Statement, statements: list[Statement]
) -> list[str]:
    """Describe each statement whose value differs from the authority's."""
    return [
        f"{statement.path}:{statement.line}: {fact} {statement.value} differs from "
        f"{authority.value} in {authority.path}:{authority.line}"
        for statement in statements
        if statement.value != authority.value
    ]


def extension_metadata(key: str) -> Statement:
    """Read one top-level scalar from the extension's `_extension.yml`."""
    pattern = re.compile(
        rf"^{re.escape(key)}:\s*[\"']?(?P<value>[^\"'\n#]+?)[\"']?\s*$"
    )
    for number, text in enumerate(read_lines(EXTENSION_METADATA), start=1):
        if match := pattern.match(text):
            return Statement(EXTENSION_METADATA, number, match.group("value"))
    raise SystemExit(f"{EXTENSION_METADATA}:1: no top-level {key}")


def latest_versions(path: str) -> list[Statement]:
    """Return the labels a version manifest marks as latest."""
    entries = json.loads((ROOT / path).read_text(encoding="utf-8"))["versions"]
    labels = [entry["label"] for entry in entries if entry.get("latest") is True]
    return [
        Statement(path, first_line_containing(path, f'"{label}"'), label)
        for label in labels
    ]


def top_changelog_release() -> Statement:
    """Return the first released version heading; `## Unreleased` is not one."""
    pattern = re.compile(rf"^## (?P<value>{RELEASE})\b")
    for number, text in enumerate(read_lines(CHANGELOG), start=1):
        if match := pattern.match(text):
            return Statement(CHANGELOG, number, match.group("value"))
    raise SystemExit(f"{CHANGELOG}:1: no released version heading")


def doc_statements(
    patterns: tuple[re.Pattern[str], ...], skip: frozenset[str] = frozenset()
) -> list[Statement]:
    """Find every match of the patterns in the current docs."""
    statements = []
    for path in documentation_files():
        for number, text in enumerate(read_lines(path), start=1):
            values = [
                match.group("value")
                for pattern in patterns
                for match in pattern.finditer(text)
            ]
            statements += [
                Statement(path, number, value) for value in values if value not in skip
            ]
    return statements


def documentation_files() -> list[str]:
    """List the tracked Markdown and Quarto sources that describe the current release."""
    return [
        path
        for path in tracked_files("*.md", "*.qmd")
        if not path.startswith("archives/") and path not in HISTORY_FILES
    ]


def quarto_pins_in_scripts() -> list[Statement]:
    """Find module-level constants such as `QUARTO_VERSION` in the build scripts.

    A pin may be a string ("1.11.9") or a version tuple ((1, 11, 9)).
    """
    pins = []
    for path in tracked_files("_scripts/*.py"):
        tree = ast.parse((ROOT / path).read_text(encoding="utf-8"), filename=path)
        for node in tree.body:
            name, value = assigned_constant(node)
            if is_quarto_pin(name, value):
                pins.append(Statement(path, node.lineno, value))
    return pins


def is_quarto_pin(name: str | None, value: str | None) -> bool:
    """Tell whether a constant names a Quarto version, such as `QUARTO_VERSION`."""
    words = (name or "").upper()
    return (
        "QUARTO" in words
        and "VERSION" in words
        and bool(re.fullmatch(RELEASE, value or ""))
    )


def assigned_constant(node: ast.stmt) -> tuple[str | None, str | None]:
    """Return the name and version text of a `NAME = "x.y.z"` or `NAME = (x, y, z)` line."""
    if isinstance(node, ast.Assign) and len(node.targets) == 1:
        target, value = node.targets[0], node.value
    elif isinstance(node, ast.AnnAssign) and node.value is not None:
        target, value = node.target, node.value
    else:
        return None, None
    if not isinstance(target, ast.Name):
        return None, None
    if isinstance(value, ast.Constant) and isinstance(value.value, str):
        return target.id, value.value
    if isinstance(value, ast.Tuple) and all(
        isinstance(part, ast.Constant) and isinstance(part.value, int)
        for part in value.elts
    ):
        return target.id, ".".join(str(part.value) for part in value.elts)
    return target.id, None


def quarto_setup_versions() -> list[Statement]:
    """Find the `version` given to each quarto-actions/setup step in the workflows.

    A setup step without one installs whatever Quarto is newest, so it is
    reported as `(no version)`.
    """
    setup = re.compile(r"uses:\s*quarto-dev/quarto-actions/setup@")
    version = re.compile(r"^\s*version:\s*[\"']?(?P<value>[^\"'\s#]+)")
    next_step = re.compile(r"^\s*-\s")
    statements = []
    for path in tracked_files(".github/workflows/*.yml", ".github/workflows/*.yaml"):
        lines = read_lines(path)
        for start, text in enumerate(lines, start=1):
            if not setup.search(text):
                continue
            found = Statement(path, start, "(no version)")
            for number in range(start + 1, len(lines) + 1):
                if next_step.match(lines[number - 1]):
                    break
                if match := version.match(lines[number - 1]):
                    found = Statement(path, number, match.group("value"))
                    break
            statements.append(found)
    return statements


@dataclass(frozen=True)
class AssetRow:
    """One `| path | SHA-256 |` row of ASSET_MANIFEST.md."""

    line: int
    asset: str
    sha256: str


def asset_manifest_rows() -> list[AssetRow]:
    """Read the asset table; paths are relative to the extension directory."""
    row = re.compile(r"^\|\s*`(?P<asset>[^`]+)`\s*\|\s*`(?P<sha256>[0-9a-f]{64})`\s*\|")
    return [
        AssetRow(number, match.group("asset"), match.group("sha256"))
        for number, text in enumerate(read_lines(ASSET_MANIFEST), start=1)
        if (match := row.match(text))
    ]


def first_line_containing(path: str, text: str) -> int:
    """Return the 1-based line of the first occurrence of `text`, or 1."""
    for number, line in enumerate(read_lines(path), start=1):
        if text in line:
            return number
    return 1


def tracked_files(*patterns: str) -> list[str]:
    """List tracked files matching git pathspecs, so build output never counts."""
    listing = subprocess.run(
        ["git", "-C", str(ROOT), "ls-files", "-z", "--", *patterns],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    return sorted(path for path in listing.split("\0") if path)


def read_lines(path: str) -> list[str]:
    """Read a repository file as lines."""
    return (ROOT / path).read_text(encoding="utf-8").splitlines()


def script_path() -> str:
    """Name this script relative to the repository root, for fix-it hints."""
    return str(Path(__file__).resolve().relative_to(ROOT))


if __name__ == "__main__":
    sys.exit(main())
