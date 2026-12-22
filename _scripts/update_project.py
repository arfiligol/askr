#!/usr/bin/env python3
"""Open a pull request that moves a project to the latest Askr release.

`.github/workflows/update-askr.yml` runs this inside the project's own checkout,
on the project's schedule and with the project's token. Nothing remembers which
projects use Askr or what was sent last: each run compares the installed copy with
the latest release and reads the earlier pull requests from GitHub, so a missed or
failed run is made up by the next one.

A release is data here: its files are compared and copied, never run, and one that
holds anything but plain files stops the update before it reads or copies any.

    python3 updater/_scripts/update_project.py --askr askr --release refs/tags/vX.Y.Z \\
        --project docs --dry-run

`--dry-run` replaces the files and prints the pull request without sending it.
"""

import argparse
import filecmp
import json
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path


INSTALLED = "_extensions/arfiligol/askr"
SOURCE = "_extensions/askr"
BRANCH = "askr/v"
CHANGELOG_LIMIT = 40_000  # characters; a pull request body holds 65,536
RELEASE_URL = "https://github.com/arfiligol/askr/releases/tag/v"
NOT_PERMITTED = "not permitted to create or approve pull requests"
Version = tuple[int, int, int]
RELEASE_REF = re.compile(r"refs/tags/v(\d+)\.(\d+)\.(\d+)")


@dataclass(frozen=True)
class PullRequest:
    """An earlier update pull request, named by the version it moves to."""

    number: int
    version: Version
    state: str  # OPEN, MERGED or CLOSED


def main() -> int:
    args = parse_arguments()
    if args.latest_release:
        print(f"ref={latest_release()}")
        return 0
    require_plain_files(args.askr)
    latest = released_version(args.askr, args.release)
    extension = args.project / INSTALLED
    installed = version_in(extension)
    earlier = [] if args.dry_run else update_pull_requests(args.project)
    decision = decide(
        installed,
        latest,
        open_versions={pr.version for pr in earlier if pr.state == "OPEN"},
        declined={pr.version for pr in earlier if pr.state == "CLOSED"},
    )
    print(f"Askr {text(installed)} installed, {text(latest)} released: {decision}")
    if decision == "current":
        outdated = [pr for pr in earlier if pr.version <= installed]
        close_outdated(args.project, outdated, f"Askr {text(installed)} is installed.")
    if decision != "open":
        return 0

    edited = locally_edited(extension, args.askr, installed)
    body = describe(args.askr, installed, latest, edited)
    if args.dry_run:
        replace_extension(extension, args.askr / SOURCE)
        print(body)
        return 0
    # The update goes into the branch the project was checked out on.
    base = run(args.project, "git branch --show-current")
    branch = BRANCH + text(latest)
    if not branch_exists(args.project, branch):
        replace_extension(extension, args.askr / SOURCE)
        commit_and_push(args.project, branch, installed, latest)
    number = open_pull_request(args.project, base, branch, latest, body)
    if number:
        close_outdated(args.project, earlier, f"Replaced by #{number}.")
    return 0


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    task = parser.add_mutually_exclusive_group(required=True)
    task.add_argument(
        "--latest-release",
        action="store_true",
        help="print the ref of Askr's latest release for the workflow",
    )
    task.add_argument(
        "--askr", type=Path, help="Askr checkout at the latest release, with tags"
    )
    parser.add_argument(
        "--release", help="the ref --latest-release printed, which --askr is at"
    )
    parser.add_argument(
        "--project",
        type=Path,
        default=Path("."),
        help=f"folder that holds {INSTALLED} (default: here)",
    )
    parser.add_argument("--dry-run", action="store_true", help="send nothing")
    args = parser.parse_args()
    if args.askr and not args.release:
        parser.error("--askr needs --release")
    return args


def decide(
    installed: Version,
    latest: Version,
    open_versions: set[Version],
    declined: set[Version],
) -> str:
    """Say what to do for the latest release; only `open` acts.

    `check_update_flow.py` walks this rule through every order of releases, runs,
    merges, declined pull requests and failures.
    """
    if installed >= latest:
        return "current"
    if latest in open_versions:
        return "waiting for its pull request"
    if latest in declined:
        return "declined; the next release opens a new pull request"
    return "open"


# ---- The release ----


def latest_release() -> str:
    """Return the full tag ref of Askr's latest release.

    Anything but one release tag stops the run. An empty ref would make the
    checkout that follows take Askr's development branch without a word.
    """
    command = ["gh", "api", "repos/arfiligol/askr/releases/latest"]
    result = subprocess.run(
        [*command, "--jq", ".tag_name"], capture_output=True, text=True
    )
    ref = f"refs/tags/{result.stdout.strip()}"
    if result.returncode or not RELEASE_REF.fullmatch(ref):
        raise SystemExit(
            f"Askr's latest release could not be read (found {ref!r}). "
            f"{result.stderr.strip()}"
        )
    return ref


def released_version(askr: Path, ref: str) -> Version:
    """Return the version the release's tag names, once its files agree.

    The tag alone says which release this is. Files from another commit, or a
    manifest that states another version, would become an update under a wrong name.
    """
    match = RELEASE_REF.fullmatch(ref)
    if not match:
        raise SystemExit(f"{ref!r} is not the tag of an Askr release")
    version = tuple(int(part) for part in match.groups())
    commits = [
        run(askr, f"git rev-parse --verify {name}")
        for name in ("HEAD", f"{ref}^{{commit}}")
    ]
    stated = version_in(askr / SOURCE)
    if commits[0] != commits[1] or stated != version:
        raise SystemExit(
            f"{ref} is commit {commits[1]}; the files are from {commits[0]} and "
            f"state version {text(stated)}. Nothing was changed."
        )
    return version


def require_plain_files(askr: Path) -> None:
    """Stop when what the update reads from a release is not plain files and folders.

    A symbolic link could point at any file of the machine that runs the update,
    and reading or copying it would publish that file in the pull request.
    """
    source = askr / SOURCE
    for path in (askr / "CHANGELOG.md", source.parent, source, *source.rglob("*")):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise SystemExit(
                f"The release holds something other than plain files: "
                f"{path.relative_to(askr)}. Nothing was changed."
            )


# ---- Versions and files ----


def version_in(extension: Path) -> Version:
    """Read the version an extension folder declares."""
    metadata = extension / "_extension.yml"
    if not metadata.is_file():
        raise SystemExit(f"No Askr in {extension}. Set the folder that holds it.")
    match = re.search(
        r"^version:\s*[\"']?(\d+)\.(\d+)\.(\d+)",
        metadata.read_text(encoding="utf-8"),
        re.M,
    )
    if not match:
        raise SystemExit(f"{metadata} declares no release version")
    return tuple(int(part) for part in match.groups())


def text(version: Version) -> str:
    return ".".join(str(part) for part in version)


def locally_edited(extension: Path, askr: Path, installed: Version) -> list[str]:
    """List installed files that differ from the release they came from.

    The update replaces them, so the pull request names them instead of dropping
    someone's edit without a word.
    """
    with tempfile.TemporaryDirectory() as work:
        released = Path(work) / SOURCE
        archive = subprocess.run(
            ["git", "-C", askr, "archive", f"v{text(installed)}", SOURCE],
            check=True,
            capture_output=True,
        ).stdout
        subprocess.run(["tar", "-x", "-C", work], input=archive, check=True)
        return sorted(
            str(path.relative_to(extension))
            for path in extension.rglob("*")
            if path.is_file()
            and not same_file(path, released / path.relative_to(extension))
        )


def same_file(path: Path, released: Path) -> bool:
    return released.is_file() and filecmp.cmp(path, released, shallow=False)


def replace_extension(extension: Path, source: Path) -> None:
    shutil.rmtree(extension)
    shutil.copytree(source, extension)


# ---- The pull request ----


def describe(askr: Path, installed: Version, latest: Version, edited: list[str]) -> str:
    """Write the pull request body: what changes, what it replaces, what to check."""
    metadata = (askr / SOURCE / "_extension.yml").read_text(encoding="utf-8")
    quarto = re.search(r"^quarto-required:\s*[\"']?([^\"'\n]+)", metadata, re.M)
    parts = [
        f"Moves this project's copy of Askr from {text(installed)} to "
        f"[{text(latest)}]({RELEASE_URL}{text(latest)}). It replaces "
        f"`{INSTALLED}` and touches nothing else.",
        "## Recommended before merging\n\n"
        "- If GitHub holds the checks, choose **Approve workflows to run**.\n"
        "- Open the built site and look at one page of each kind it has.\n"
        f"- Askr {text(latest)} supports Quarto `{quarto.group(1).strip()}`.\n"
        "- Close this pull request to skip this release. The next one opens a new "
        "pull request.",
    ]
    if edited:
        parts.append(
            "## Edited here\n\nThese files differ from the "
            f"{text(installed)} release and are replaced. Move an edit you still "
            "need to your own stylesheet, or propose it to Askr.\n\n"
            + "\n".join(f"- `{name}`" for name in edited)
        )
    parts.append("## What changed in Askr\n\n" + changes(askr, installed, latest))
    return "\n\n".join(parts) + "\n"


def changes(askr: Path, installed: Version, latest: Version) -> str:
    """Quote the changelog of each release after the installed one, newest first."""
    changelog = (askr / "CHANGELOG.md").read_text(encoding="utf-8")
    quoted = ""
    for section in re.split(r"^## (?=\d)", changelog, flags=re.M)[1:]:
        heading, _, entry = section.partition("\n")
        number = tuple(
            int(part) for part in re.match(r"(\d+)\.(\d+)\.(\d+)", heading).groups()
        )
        if not installed < number <= latest:
            continue
        # Askr's `#12` is an Askr Issue, not one of this project's.
        entry = re.sub(r"(?<![\w/])#(\d+)", r"arfiligol/askr#\1", entry.strip())
        entry = re.sub(r"^### ", "#### ", entry, flags=re.M)
        if len(quoted) + len(entry) > CHANGELOG_LIMIT:
            quoted += f"Earlier releases: {RELEASE_URL.removesuffix('/tag/v')}\n"
            break
        quoted += f"### {heading}\n\n{entry}\n\n"
    return quoted.strip()


def update_pull_requests(project: Path) -> list[PullRequest]:
    """Read every update pull request this script opened in the project."""
    listing = run(
        project,
        "gh pr list --state all --limit 1000 --json number,state,headRefName",
    )
    found = []
    for item in json.loads(listing):
        match = re.fullmatch(
            re.escape(BRANCH) + r"(\d+)\.(\d+)\.(\d+)", item["headRefName"]
        )
        if match:
            version = tuple(int(part) for part in match.groups())
            found.append(PullRequest(item["number"], version, item["state"]))
    return found


def branch_exists(project: Path, branch: str) -> bool:
    """A run that pushed and then failed to open its pull request left the branch."""
    return bool(run(project, f"git ls-remote --heads origin refs/heads/{branch}"))


def commit_and_push(
    project: Path, branch: str, installed: Version, latest: Version
) -> None:
    run(project, f"git switch --quiet --create {branch}")
    # `--force`: many projects ignore *.html, which would leave out Askr's fragments.
    run(project, f"git add --force --all {INSTALLED}")
    message = f"Update Askr from {text(installed)} to {text(latest)}"
    subprocess.run(
        ["git", "commit", "--quiet", "--message", message], cwd=project, check=True
    )
    run(project, f"git push --quiet origin {branch}")


def open_pull_request(
    project: Path, base: str, branch: str, latest: Version, body: str
) -> int | None:
    """Open the pull request into `base` and return its number.

    A project may keep GitHub Actions from opening pull requests. Its branch is
    ready all the same, so the run ends well and links to the page that opens the
    pull request by hand.
    """
    command = ["gh", "pr", "create", "--base", base, "--head", branch]
    command += ["--title", f"Update Askr to {text(latest)}", "--body-file", "-"]
    result = subprocess.run(
        command, cwd=project, input=body, capture_output=True, text=True
    )
    if NOT_PERMITTED in result.stderr:
        page = run(project, "gh repo view --json url --jq .url")
        print(
            f"::notice title=Askr {text(latest)} is ready::Open its pull request at "
            f"{page}/compare/{base}...{branch}?expand=1"
        )
        return None
    if result.returncode:
        raise SystemExit(result.stderr.strip())
    print(result.stdout.strip())
    return int(result.stdout.strip().rsplit("/", 1)[1])


def close_outdated(project: Path, earlier: list[PullRequest], reason: str) -> None:
    """Close open update pull requests nobody needs any more; their branches stay."""
    for pr in earlier:
        if pr.state == "OPEN":
            run(project, f"gh pr close {pr.number} --comment {shlex.quote(reason)}")


def run(project: Path, command: str) -> str:
    """Run a command in the project and return its output; stop when it fails."""

    return subprocess.run(
        shlex.split(command),
        cwd=project,
        check=True,
        stdout=subprocess.PIPE,
        text=True,
    ).stdout.strip()


if __name__ == "__main__":
    sys.exit(main())
