#!/usr/bin/env python3
"""Run `update_project.py` on small releases and see what it refuses.

`check_update_flow.py` checks the rule that decides; this checks the program around
it, with real files and Git, and a stand-in for `gh`. Each case is a way a release or
its lookup could put something into a project that nobody released.
"""

import os
import subprocess
import sys
import tempfile
from pathlib import Path

from update_project import INSTALLED, SOURCE


PROGRAM = Path(__file__).with_name("update_project.py")
SECRET = "a file of the machine that runs the update"
# What `gh` prints and its exit status, for lookups that name no release.
BAD_LOOKUPS = {
    "failed": ("", 1),
    "failed with output": ("v9.9.9", 1),
    "empty": ("", 0),
    "a branch": ("develop", 0),
    "a pre-release": ("v1.0.0-rc.1", 0),
    "two lines": ("v1.0.0\\nref=develop", 0),
}
LINKS = {  # path in the release, and what it points at
    "a linked file": (f"{SOURCE}/linked.css", "private/secret.txt"),
    "a linked folder": (f"{SOURCE}/linked", "private"),
    "a linked manifest": (f"{SOURCE}/_extension.yml", "private/secret.txt"),
    "a linked changelog": ("CHANGELOG.md", "private/secret.txt"),
}
TAG = "refs/tags/v1.1.0"
MISMATCHES = {  # the manifest's version, whether a commit follows the tag, the ref
    "a manifest of another version": ("1.0.5", False, TAG),
    "files from another commit": ("1.1.0", True, TAG),
    "a branch instead of a tag": ("1.1.0", False, "refs/heads/main"),
}
PLAIN = ("1.1.0", False, TAG)


def main() -> int:
    problems = []
    with tempfile.TemporaryDirectory(prefix="askr-update-") as name:
        work = Path(name)
        problems += lookup_problems(work)
        cases = {"a plain release": (PLAIN, None)}
        cases |= {case: (PLAIN, link) for case, link in LINKS.items()}
        cases |= {case: (release, None) for case, release in MISMATCHES.items()}
        for case, (release, link) in cases.items():
            folder = work / case.replace(" ", "-")
            problems += release_problems(folder, case, release, link)
    for problem in problems:
        print(problem)
    if problems:
        return 1
    count = 1 + len(BAD_LOOKUPS) + len(cases)
    print(f"{count} lookups and releases are used or refused as they should be.")
    return 0


def lookup_problems(work: Path) -> list[str]:
    """Check that only one release tag becomes a ref."""
    problems = []
    lookups = {"a release": ("v1.2.3", 0), **BAD_LOOKUPS}
    for case, (output, status) in lookups.items():
        gh = work / "bin/gh"
        gh.parent.mkdir(exist_ok=True)
        gh.write_text(f"#!/bin/sh\nprintf '{output}\\n'\nexit {status}\n")
        gh.chmod(0o755)
        path = f"{gh.parent}{os.pathsep}{os.environ['PATH']}"
        result = run("--latest-release", env={**os.environ, "PATH": path})
        expected = "ref=refs/tags/v1.2.3" if case == "a release" else ""
        if result.stdout.strip() != expected or (
            not expected and not result.returncode
        ):
            problems.append(f"lookup, {case}: printed {result.stdout.strip()!r}")
    return problems


def release_problems(
    folder: Path,
    case: str,
    made: tuple[str, bool, str],
    link: tuple[str, str] | None,
) -> list[str]:
    """Check that a sound release is installed and any other changes nothing."""
    version, commit_after_tag, ref = made
    release = folder / "askr"
    (folder / "private").mkdir(parents=True)
    (folder / "private/secret.txt").write_text(SECRET)
    write_version(release / SOURCE, "1.0.0")
    git(release, "init", "--quiet", "--initial-branch", "main")
    commit(release, tag="v1.0.0")
    write_version(release / SOURCE, version)
    (release / "CHANGELOG.md").write_text("## 1.1.0 — today\n\n- New.\n")
    commit(release, tag="v1.1.0")
    if commit_after_tag:
        commit(release)
    if link:
        path, target = release / link[0], folder / link[1]
        path.unlink(missing_ok=True)
        path.symlink_to(target.resolve())
    sound = made == PLAIN and not link

    project = folder / "project"
    write_version(project / INSTALLED, "1.0.0")
    source = ("--askr", str(release), "--release", ref)
    result = run(*source, "--project", str(project), "--dry-run")
    manifest = (project / INSTALLED / "_extension.yml").read_text()
    installed = manifest.split("\n")[0].removeprefix("version: ")
    files = "".join(
        path.read_text(errors="replace")
        for path in project.rglob("*")
        if path.is_file()
    )
    if SECRET in files + result.stdout + result.stderr:
        return [f"release, {case}: the linked file reached the project or the log"]
    if installed != ("1.1.0" if sound else "1.0.0"):
        return [f"release, {case}: left {installed} installed. {result.stderr[-200:]}"]
    if bool(result.returncode) == sound:
        return [f"release, {case}: exit status {result.returncode}"]
    return []


def write_version(extension: Path, version: str) -> None:
    extension.mkdir(parents=True, exist_ok=True)
    (extension / "_extension.yml").write_text(
        f'version: {version}\nquarto-required: ">=1.9"\n'
    )


def commit(folder: Path, tag: str | None = None) -> None:
    git(folder, "add", "--all")
    git(folder, "commit", "--quiet", "--allow-empty", "--message", "Askr")
    if tag:
        git(folder, "tag", tag)


def git(folder: Path, *arguments: str) -> None:
    identity = ("-c", "user.name=check", "-c", "user.email=check@example.invalid")
    subprocess.run(["git", *identity, *arguments], cwd=folder, check=True)


def run(*arguments: str, env: dict[str, str] | None = None):
    command = [sys.executable, str(PROGRAM), *arguments]
    return subprocess.run(command, capture_output=True, text=True, env=env, timeout=30)


if __name__ == "__main__":
    sys.exit(main())
