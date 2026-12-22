#!/usr/bin/env python3
"""Open a pull request that moves a project to the latest Askr release.

`.github/workflows/update-askr.yml` runs this inside the project's own checkout,
on the project's schedule and with the project's token. Nothing remembers which
projects use Askr or what was sent last: each run compares the installed copy with
the latest release and reads the earlier pull requests from GitHub, so a missed or
failed run is made up by the next one.

A release is the commit its tag names, and nothing else. Its files are read from
that commit in Git, never from a folder where they could have changed, and are only
compared and written, never run.

    python3 updater/_scripts/update_project.py --askr askr --release refs/tags/vX.Y.Z \\
        --project docs --dry-run

`--dry-run` replaces the files and prints the pull request without sending it.
"""

import argparse
import hashlib
import json
import re
import shlex
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from subprocess import PIPE


INSTALLED = "_extensions/arfiligol/askr"
SOURCE = "_extensions/askr"
BRANCH = "askr/v"
CHANGELOG_LIMIT = 40_000  # characters; a pull request body holds 65,536
RELEASE_URL = "https://github.com/arfiligol/askr/releases/tag/v"
NOT_PERMITTED = "not permitted to create or approve pull requests"
MANIFEST = "_extension.yml"
PLAIN_FILE = "100644"  # Git's mode for a file that is no link and no program
Version = tuple[int, int, int]
NUMBER = r"(?:0|[1-9][0-9]*)"  # one way to write each version: no 01, no other digits
VERSION = rf"{NUMBER}\.{NUMBER}\.{NUMBER}"
RELEASE_REF = re.compile(rf"refs/tags/v{VERSION}")
# The whole value, with or without quotes and a comment. YAML would join the next
# indented line to it, also after blank lines, so there must be none.
VERSION_LINE = re.compile(
    rf"^version:[ \t]+([\"']?)(?P<version>{VERSION})\1[ \t]*(?:[ \t]#.*)?$"
    r"(?!\s*\n[ \t]+[^\s#])",
    re.M,
)


@dataclass(frozen=True)
class Release:
    """An Askr release: its version, its commit and the files a project installs."""

    askr: Path  # a clone of Askr that has the commit
    version: Version
    commit: str
    files: dict[str, str]  # path in the extension folder: Git blob id

    def read(self, path: str) -> bytes:
        """Return a file of the release, by its path in the repository."""
        return git_bytes(self.askr, "cat-file", "blob", f"{self.commit}:{path}")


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
    release = read_release(args.askr, args.release)
    extension = args.project / INSTALLED
    installed, latest = installed_version(extension), release.version
    branch = f"{BRANCH}{text(latest)}"
    # Read before the pull requests: what is pushed to the branch after this is kept.
    left_over = "" if args.dry_run else remote_commit(args.project, branch)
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

    body = describe(release, installed, edited_files(extension, args.askr, installed))
    if args.dry_run:
        write_extension(extension, release)
        print(body)
        return 0
    # The update goes into the branch the project was checked out on.
    base = run(args.project, "git branch --show-current")
    write_extension(extension, release)
    commit_and_push(args.project, branch, left_over, installed, latest)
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
        "--askr", type=Path, help="clone of Askr with its tags; its files are not used"
    )
    parser.add_argument(
        "--release", help="tag ref of the release, as --latest-release prints it"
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


def read_release(askr: Path, ref: str) -> Release:
    """Read the release a tag names from its commit.

    Only plain files are taken: a symbolic link could point at any file of the
    machine that runs the update. The manifest has to state the tag's version, so
    the pull request cannot carry one release under the name of another.
    """
    if not RELEASE_REF.fullmatch(ref):
        raise SystemExit(f"{ref!r} is not the tag of an Askr release")
    commit = run(askr, f"git rev-parse --verify {ref}^{{commit}}")
    files = {}
    for path, (mode, blob) in tree(askr, commit, SOURCE, "CHANGELOG.md").items():
        if mode != PLAIN_FILE:
            raise SystemExit(f"{path} in {ref} is not a plain file (mode {mode})")
        if path.startswith(f"{SOURCE}/"):
            files[path.removeprefix(f"{SOURCE}/")] = blob
    release = Release(askr, version_of(ref.removeprefix("refs/tags/v")), commit, files)
    if stated_version(release.read(f"{SOURCE}/{MANIFEST}").decode()) != release.version:
        raise SystemExit(f"{ref} holds a manifest that states another version")
    return release


# ---- Versions and files ----


def stated_version(manifest: str) -> Version | None:
    """Return the version of a manifest, or None when it is not plainly `X.Y.Z`."""
    match = VERSION_LINE.search(manifest)
    return version_of(match["version"]) if match else None


def version_of(value: str) -> Version:
    major, minor, patch = value.split(".")
    return int(major), int(minor), int(patch)


def text(version: Version) -> str:
    return ".".join(str(part) for part in version)


def installed_version(extension: Path) -> Version:
    """Read the version of the project's copy."""
    manifest = extension / MANIFEST
    if not manifest.is_file():
        raise SystemExit(f"No Askr in {extension}. Set the folder that holds it.")
    version = stated_version(manifest.read_text(encoding="utf-8"))
    if version is None:
        raise SystemExit(f"{manifest} does not state the version of an Askr release")
    return version


def edited_files(extension: Path, askr: Path, installed: Version) -> list[str] | None:
    """List installed files that differ from the release they came from.

    The update replaces them, so the pull request names them instead of dropping
    someone's edit without a word. None when Askr has no tag for that version.
    """
    tag = f"refs/tags/v{text(installed)}"
    if not run(askr, f"git for-each-ref {tag}"):
        return None
    released = tree(askr, tag, SOURCE)
    return sorted(
        name
        for path in extension.rglob("*")
        if path.is_file() or path.is_symlink()
        for name in [path.relative_to(extension).as_posix()]
        if blob_id(path) != released.get(f"{SOURCE}/{name}", ("", ""))[1]
    )


def blob_id(path: Path) -> str:
    """Return the id Git gives a file's bytes, without reading through a link."""
    if path.is_symlink():
        return "a link"
    content = path.read_bytes()
    return hashlib.sha1(b"blob %d\0" % len(content) + content).hexdigest()


def write_extension(extension: Path, release: Release) -> None:
    """Replace the project's copy with the files of the release."""
    contents = {name: release.read(f"{SOURCE}/{name}") for name in release.files}
    shutil.rmtree(extension)
    for name, content in contents.items():
        path = extension / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


def tree(askr: Path, commit: str, *paths: str) -> dict[str, tuple[str, str]]:
    """List the files under paths of a commit, each with its Git mode and blob id."""
    listing = git_bytes(askr, "ls-tree", "-r", "-z", "--full-tree", commit, *paths)
    entries = (entry.split("\t", 1) for entry in listing.decode().split("\0") if entry)
    return {path: (about.split()[0], about.split()[2]) for about, path in entries}


def git_bytes(folder: Path, *arguments: str) -> bytes:
    command = ["git", *arguments]
    return subprocess.run(command, cwd=folder, check=True, stdout=PIPE).stdout


# ---- The pull request ----


def describe(release: Release, installed: Version, edited: list[str] | None) -> str:
    """Write the pull request body: what changes, what it replaces, what to check."""
    latest = release.version
    manifest = release.read(f"{SOURCE}/{MANIFEST}").decode()
    quarto = re.search(r"^quarto-required:\s*[\"']?([^\"'\n]+)", manifest, re.M)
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
    if edited is None:
        parts.append(
            f"## Edited here?\n\nAskr has no release {text(installed)} to compare this "
            "project's copy with. Check the diff for edits you still need."
        )
    elif edited:
        parts.append(
            "## Edited here\n\nThese files differ from the "
            f"{text(installed)} release and are replaced. Move an edit you still "
            "need to your own stylesheet, or propose it to Askr.\n\n"
            + "\n".join(f"- `{name}`" for name in edited)
        )
    parts.append("## What changed in Askr\n\n" + changes(release, installed))
    return "\n\n".join(parts) + "\n"


def changes(release: Release, installed: Version) -> str:
    """Quote the changelog of each release after the installed one, newest first."""
    changelog = release.read("CHANGELOG.md").decode()
    quoted = ""
    for section in re.split(r"^## (?=\d)", changelog, flags=re.M)[1:]:
        heading, _, entry = section.partition("\n")
        number = tuple(
            int(part) for part in re.match(r"(\d+)\.(\d+)\.(\d+)", heading).groups()
        )
        if not installed < number <= release.version:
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
        match = re.fullmatch(rf"{re.escape(BRANCH)}({VERSION})", item["headRefName"])
        if match:
            version = version_of(match[1])
            found.append(PullRequest(item["number"], version, item["state"]))
    return found


def remote_commit(project: Path, branch: str) -> str:
    """Return the commit a branch has on GitHub, or nothing when there is no branch."""
    return run(project, f"git ls-remote origin refs/heads/{branch}").partition("\t")[0]


def commit_and_push(
    project: Path, branch: str, left_over: str, installed: Version, latest: Version
) -> None:
    """Push the update as one commit on the branch the project was checked out on.

    This runs only while the branch has no pull request, so a branch that is there
    already was left by a run that could not open one. It is replaced, not trusted:
    it may start from another base or hold other files. The push stops when the branch
    is no longer at `left_over`: somebody works on it at this moment.
    """
    run(project, f"git switch --quiet --create {branch}")
    # `--force`: many projects ignore *.html, which would leave out Askr's fragments.
    run(project, f"git add --force --all {INSTALLED}")
    message = f"Update Askr from {text(installed)} to {text(latest)}"
    subprocess.run(
        ["git", "commit", "--quiet", "--message", message], cwd=project, check=True
    )
    lease = f"--force-with-lease=refs/heads/{branch}:{left_over}"
    run(project, f"git push --quiet {lease} origin {branch}")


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
        stdout=PIPE,
        text=True,
    ).stdout.strip()


if __name__ == "__main__":
    sys.exit(main())
