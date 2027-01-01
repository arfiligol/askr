#!/usr/bin/env python3
"""Check that the facts Askr repeats across files agree.

Askr states its release version, its Quarto build version and its supported
Quarto range in many places: the extension metadata, the version manifest,
the changelog, the workflows, the build scripts and the bilingual docs.
`ASSET_MANIFEST.md` records the hash of each bundled asset. A release that
updates one copy and misses another ships contradicting instructions, so the
Verify workflow runs this check on every pull request.

The npm package `askr-slides` (`packages/askr-slides/`) carries the Askr version
too, and its `dist/` is built, not committed; `check_npm_package` keeps the
manifest, the license copy, the ignore rule and the template's version pins honest.

Two lists are checked against the files themselves: each slide deck is registered
everywhere a reader or a script looks for it, and the guides linked from `AGENTS.md`
name each part of the repository.

Each fact has one authority, and every other statement of it is compared with
that authority. Each mismatch is printed as `path:line: message`. The check
does not decide which version is right. It skips `archives/` and the files
that record past releases on purpose (`HISTORY_FILES`); the changelog is read
only for its top released heading.
"""

import ast
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path

from askr_build import ROOT, file_sha256, tracked_files


EXTENSION_METADATA = "_extensions/askr/_extension.yml"
EXTENSION_DIRECTORY = "_extensions/askr"
VERSION_MANIFEST = "askr-versions.json"
PACKAGE_DIRECTORY = "packages/askr-slides"
PACKAGE_MANIFEST = f"{PACKAGE_DIRECTORY}/package.json"
PACKAGE_REPOSITORY = {
    "type": "git",
    "url": "git+https://github.com/arfiligol/askr.git",  # Trusted Publishing needs this exactly
    "directory": PACKAGE_DIRECTORY,
}
PACKAGE_FILES = ["dist", "LICENSE*", "README.md"]
DIST_IGNORE_RULE = f"/{PACKAGE_DIRECTORY}/dist/"
CHANGELOG = "CHANGELOG.md"
ASSET_MANIFEST = "ASSET_MANIFEST.md"
HISTORY_FILES = frozenset({CHANGELOG, "VALIDATION.md", "PLAN.md"})
REPOSITORY_MAP = "AGENTS.md"
VERSION_PAGE = "usage/versions.qmd"
ARCHIVED_SERIES_KEPT = 5  # the versions page promises this number
THUMBNAIL_SCRIPT = "_scripts/build_example_thumbnails.py"
THUMBNAILS = "slides/assets/examples"
SITES = ("", "zh-TW/")  # the English site and its Traditional Chinese twin
RELEASE = r"\d+\.\d+\.\d+"

# Docs also say "Askr 0.12.0 introduced ...", which stays true after a
# release, so only these current-version sentences are compared.
ASKR_VERSION_IN_DOCS = (
    re.compile(rf"quarto add arfiligol/askr@v(?P<value>{RELEASE})"),
    re.compile(rf"update-askr\.yml@v(?P<value>{RELEASE})"),
    re.compile(rf"Askr `?v?(?P<value>{RELEASE})`? (?:supports|支援)"),
    re.compile(rf"`(?P<value>{RELEASE})` is the current release"),
    # The npm package is released with Askr, and docs show its pinned CDN URLs.
    re.compile(rf"askr-slides@(?P<value>{RELEASE})"),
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

TABLE_SEPARATOR = re.compile(r"^\|[\s:|-]+\|\s*$")
SHA256_HEX = re.compile(r"[0-9a-f]{64}")

QUARTO_RANGE_IN_DOCS = (re.compile(r"Quarto[^`\n]{0,20}`(?P<value>[<>=][^`]+)`"),)


@dataclass(frozen=True)
class Statement:
    """One place in the repository that states a value."""

    path: str
    line: int
    value: str


@dataclass(frozen=True)
class AssetRow:
    """One `| path | SHA-256 |` row of ASSET_MANIFEST.md, cells as written."""

    line: int
    asset: str
    sha256: str


def main() -> int:
    """Run every consistency check and report the mismatches."""
    problems = [
        *check_askr_version(),
        *check_quarto_build_version(),
        *check_quarto_supported_range(),
        *check_asset_manifest(),
        *check_npm_package(),
        *check_archived_sites(),
        *check_slide_decks(),
        *check_repository_map(),
    ]
    for problem in problems:
        print(problem)
    if problems:
        print(f"{len(problems)} consistency problem(s).", file=sys.stderr)
        return 1
    print(
        "Askr version, Quarto version, Quarto range, asset hashes, the npm package, "
        "archived sites, slide deck registrations and the repository map agree."
    )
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
    return [problem for row in rows for problem in asset_row_problems(row)]


def check_npm_package() -> list[str]:
    """Check that `askr-slides` matches the release and cannot publish something stale.

    The version must equal Askr's. The repository field must be exact, because npm
    Trusted Publishing matches it to the workflow's repository. The package ships
    only what `files` lists, `dist/` stays out of git (it is built from sources that
    are tracked), the license is the repository's, and the template's pins come from
    tokens the build fills, never from a literal version.
    """
    manifest = json.loads((ROOT / PACKAGE_MANIFEST).read_text(encoding="utf-8"))
    authority = extension_metadata("version")
    line = first_line_containing(PACKAGE_MANIFEST, '"version"')
    problems = mismatches(
        "Askr version",
        authority,
        [Statement(PACKAGE_MANIFEST, line, manifest["version"])],
    )
    expected = {
        "name": "askr-slides",
        "license": "MIT",
        "repository": PACKAGE_REPOSITORY,
        "files": PACKAGE_FILES,
    }
    problems += [
        f"{PACKAGE_MANIFEST}:{first_line_containing(PACKAGE_MANIFEST, f'"{key}"')}: "
        f"{key} is {manifest.get(key)!r}, expected {value!r}"
        for key, value in expected.items()
        if manifest.get(key) != value
    ]
    license_copy = ROOT / PACKAGE_DIRECTORY / "LICENSE"
    if (
        not license_copy.is_file()
        or license_copy.read_bytes() != (ROOT / "LICENSE").read_bytes()
    ):
        problems.append(f"{PACKAGE_DIRECTORY}/LICENSE:1: must be a copy of LICENSE")
    if DIST_IGNORE_RULE not in read_lines(".gitignore"):
        problems.append(
            f".gitignore:1: must ignore {DIST_IGNORE_RULE}; dist is built, not committed"
        )
    problems += [
        f"{path}:1: dist is built, not committed"
        for path in tracked_files(f"{PACKAGE_DIRECTORY}/dist/*")
    ]
    for path in tracked_files(f"{PACKAGE_DIRECTORY}/src/*"):
        problems += [
            f"{path}:{number}: states the version {match.group()}; write a {{{{TOKEN}}}} the build fills"
            for number, text in enumerate(read_lines(path), start=1)
            for match in re.finditer(rf"@{RELEASE}", text)
        ]
    return problems


def check_archived_sites() -> list[str]:
    """Check which releases keep a site, and that every list of them agrees.

    A new series archives the previous site and retires the oldest, so the published
    site stays about the same size and nobody has to remember old versions.
    """
    entries = json.loads((ROOT / VERSION_MANIFEST).read_text(encoding="utf-8"))
    listed = [item["label"] for item in entries["versions"] if not item.get("latest")]
    folders = {path.split("/")[1] for path in tracked_files("archives/*")}
    problems = []
    if len(listed) > ARCHIVED_SERIES_KEPT:
        problems.append(
            f"{VERSION_MANIFEST}:1: lists {len(listed)} archived sites; the Gallery "
            f"keeps {ARCHIVED_SERIES_KEPT}, so retire {listed[-1]}"
        )
    if folders != {f"v{label}" for label in listed}:
        problems.append(
            f"{VERSION_MANIFEST}:1: archived sites differ from the folders in archives/: "
            f"{', '.join(sorted(folders ^ {f'v{label}' for label in listed}))}"
        )
    row = re.compile(rf"^\| ({RELEASE}) \| `/v", re.M)
    for site in SITES:
        path = f"{site}{VERSION_PAGE}"
        shown = row.findall((ROOT / path).read_text(encoding="utf-8"))
        if shown != listed:
            problems.append(
                f"{path}:1: the table shows {', '.join(shown)}; "
                f"{VERSION_MANIFEST} lists {', '.join(listed)}"
            )
    return problems


def check_slide_decks() -> list[str]:
    """Check that each slide deck is registered in every place of the Gallery.

    A deck is a folder with `slides/<deck>/index.qmd`. Readers find it through its
    example page, its card and the sidebar in both languages, and the thumbnail
    script draws it. A place that misses one deck leaves it unreachable there, and
    nothing else fails.
    """
    decks = {path.split("/")[1] for path in tracked_files("slides/*/index.qmd")}
    pages = {Path(path).stem for path in tracked_files("slides/examples/*.qmd")}
    return [
        problem for name in sorted(decks | pages) for problem in deck_problems(name)
    ]


def deck_problems(name: str) -> list[str]:
    """List the places that do not register one deck or example page."""
    problems = []
    files = [f"{THUMBNAILS}/{name}-{shot}.webp" for shot in thumbnail_shots()]
    entries = [(THUMBNAIL_SCRIPT, rf'ExampleDeck\(\s*"{re.escape(name)}"')]
    for site in SITES:
        files.append(f"{site}slides/examples/{name}.qmd")
        page = re.escape(f"examples/{name}.qmd")
        entries.append((f"{site}slides/examples.qmd", rf"\]\({page}\)"))
        entries.append((f"{site}_quarto.yml", rf"href: slides/{page}\s"))
    problems += [
        f"{path}:1: missing; slide deck {name} needs it"
        for path in files
        if not (ROOT / path).is_file()
    ]
    problems += [
        f"{path}:1: does not register slide deck {name}"
        for path, pattern in entries
        if not re.search(pattern, (ROOT / path).read_text(encoding="utf-8"))
    ]
    return problems


def thumbnail_shots() -> list[str]:
    """Name the thumbnails of one deck: card and cover, per language and mode."""
    return [
        f"{kind}-{locale}-{mode}"
        for kind in ("slide", "cover")
        for locale in ("en", "zh-TW")
        for mode in ("light", "dark")
    ]


def check_repository_map() -> list[str]:
    """Check the task index and the inventory reachable from it.

    Keep the existing coverage of top-level entries, extension files,
    build scripts and slide folders. An unlinked guide cannot supply names.
    """
    index = (ROOT / REPOSITORY_MAP).read_text(encoding="utf-8")
    links = set(re.findall(r"\[[^\]]+\]\((docs/maintenance/[^)]+)\)", index))
    guides = {
        path.relative_to(ROOT).as_posix()
        for path in (ROOT / "docs/maintenance").glob("*.md")
        if path.is_file()
    }
    problems = [
        f"{REPOSITORY_MAP}:1: no link to maintenance guide {path}"
        for path in sorted(guides - links)
    ]
    problems.extend(
        f"{REPOSITORY_MAP}:1: missing maintenance guide {path}"
        for path in sorted(links - guides)
    )
    sections = [index]
    for path in sorted(links & guides):
        sections.append((ROOT / path).read_text(encoding="utf-8"))
    text = "\n".join(sections)
    parts = set()
    for path in tracked_files():
        folders = path.split("/")
        if folders[0] in ("_scripts", "slides") or path.startswith(
            f"{EXTENSION_DIRECTORY}/"
        ):
            depth = 3 if folders[0] == "_extensions" else 2
            parts.add("/".join(folders[:depth]))
        parts.add(folders[0])
    return problems + [
        f"{REPOSITORY_MAP}:1: the repository map does not name {part}"
        for part in sorted(parts)
        if not part.startswith(".")
        and not re.search(rf"(?<![\w-]){re.escape(Path(part).name)}(?![\w-])", text)
    ]


def asset_row_problems(row: AssetRow) -> list[str]:
    """Compare one manifest row with the file it names."""
    where = f"{ASSET_MANIFEST}:{row.line}: {row.asset or '(no path)'}"
    asset = ROOT / EXTENSION_DIRECTORY / row.asset
    if not row.asset or not asset.is_file():
        return [f"{where} does not exist in {EXTENSION_DIRECTORY}/"]
    actual = file_sha256(asset)
    if not SHA256_HEX.fullmatch(row.sha256):
        return [
            f"{where} records {row.sha256!r}, which is not a 64-character "
            f"lowercase hex SHA-256; the file's SHA-256 is {actual}"
        ]
    if actual != row.sha256:
        return [f"{where} has SHA-256 {actual}, the manifest records {row.sha256}"]
    return []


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
    """Find module-level constants such as `askr_build.QUARTO_VERSION` in the scripts.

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


def asset_manifest_rows() -> list[AssetRow]:
    """Read every data row of the asset table, as written.

    Every table row except a header and its `| --- |` separator counts, so a
    row with a malformed digest or path is reported instead of skipped. Paths
    are relative to the extension directory.
    """
    lines = read_lines(ASSET_MANIFEST)
    separators = {
        number
        for number, text in enumerate(lines, start=1)
        if TABLE_SEPARATOR.match(text)
    }
    headers = {number - 1 for number in separators}
    rows = []
    for number, text in enumerate(lines, start=1):
        if not text.startswith("|") or number in separators | headers:
            continue
        cells = [cell.strip().strip("`") for cell in text.strip().strip("|").split("|")]
        cells += ["", ""]
        rows.append(AssetRow(number, cells[0], cells[1]))
    return rows


def first_line_containing(path: str, text: str) -> int:
    """Return the 1-based line of the first occurrence of `text`, or 1."""
    for number, line in enumerate(read_lines(path), start=1):
        if text in line:
            return number
    return 1


def read_lines(path: str) -> list[str]:
    """Read a repository file as lines."""
    return (ROOT / path).read_text(encoding="utf-8").splitlines()


def script_path() -> str:
    """Name this script relative to the repository root, for fix-it hints."""
    return str(Path(__file__).resolve().relative_to(ROOT))


if __name__ == "__main__":
    sys.exit(main())
