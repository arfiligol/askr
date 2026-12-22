#!/usr/bin/env python3
"""Run `update_project.py` on small releases and see what reaches the project.

`check_update_flow.py` checks the rule that decides; this checks the program around
it, with real files and Git, and a stand-in for `gh`. A project must get exactly the
files of the commit the release's tag names, or keep what it has.
"""

import os
import subprocess
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path

from update_project import INSTALLED, SOURCE


PROGRAM = Path(__file__).with_name("update_project.py")
TAG = "refs/tags/v1.1.0"
RELEASED = "body { color: green }\n"
SECRET = "a file of the machine that runs the update"
# What `gh` prints and its exit status, for lookups that name no release.
BAD_LOOKUPS = {
    "failed": ("", 1),
    "failed with output": ("v9.9.9", 1),
    "empty": ("", 0),
    "a branch": ("develop", 0),
    "a pre-release": ("v1.0.0-rc.1", 0),
    "a leading zero": ("v01.0.0", 0),
    "two lines": ("v1.0.0\\nref=develop", 0),
}
# A `gh` that lists no pull requests and records or refuses the one it should open.
# With PUSH_FROM, somebody pushes to the update branch while the list is read.
GH = """#!/bin/sh
case "$1 $2" in
  "pr list")
    [ -z "$PUSH_FROM" ] || git -C "$PUSH_FROM" push --quiet --force origin HEAD
    echo "[]" ;;
  "pr create")
    cat > /dev/null
    [ -e "$GH_LOG" ] || { echo "HTTP 502" >&2; touch "$GH_LOG"; exit 1; }
    echo "$@" >> "$GH_LOG"
    echo "https://github.com/x/y/pull/1" ;;
esac
"""


def main() -> int:
    problems = []
    with tempfile.TemporaryDirectory(prefix="askr-update-") as name:
        work = Path(name)
        problems += lookup_problems(work / "lookups")
        for number, (case, (spoil, message)) in enumerate(REFUSED.items()):
            problems += refusal_problems(
                work / f"refused-{number}", case, spoil, message
            )
        for number, (case, change) in enumerate(INSTALLED_AS_TAGGED.items()):
            problems += install_problems(work / f"installed-{number}", case, change)
        problems += retry_problems(work / "retry")
    for problem in problems:
        print(problem)
    if problems:
        return 1
    print("Projects get exactly the tagged files, or keep what they have.")
    return 0


# ---- Releases that must be refused ----


def link_to(path: str, target: str) -> Callable[[Path], None]:
    def spoil(askr: Path) -> None:
        (askr / path).unlink(missing_ok=True)
        (askr / path).symlink_to((askr.parent / target).resolve())

    return spoil


def state_version(version: str) -> Callable[[Path], None]:
    return lambda askr: write_copy(askr / SOURCE, version)


# What is wrong in the tagged commit, and what the program must say about it.
REFUSED = {
    "a linked file": (link_to(f"{SOURCE}/x.css", "private/secret.txt"), "plain file"),
    "a linked folder": (link_to(f"{SOURCE}/x", "private"), "plain file"),
    "a linked manifest": (
        link_to(f"{SOURCE}/_extension.yml", "private/secret.txt"),
        "plain file",
    ),
    "a linked changelog": (link_to("CHANGELOG.md", "private/secret.txt"), "plain file"),
    "another version": (state_version("1.0.5"), "states another version"),
    "a pre-release": (state_version("1.1.0-rc.1"), "states another version"),
    "a version over two lines": (
        state_version("1.1.0\n  -rc.1"),
        "states another version",
    ),
    "a version after a blank line": (
        state_version("1.1.0\n\n  -rc.1"),
        "states another version",
    ),
}


def refusal_problems(
    folder: Path, case: str, spoil: Callable[[Path], None], message: str
) -> list[str]:
    askr, project = make_askr(folder, spoil), make_project(folder)
    result = dry_run(askr, project)
    problems = []
    if not result.returncode or message not in result.stderr:
        problems.append(f"release with {case}: not refused for it: {result.stderr!r}")
    if copy_of(project) != copy_of(make_project(folder / "untouched")):
        problems.append(f"release with {case}: changed the project")
    if SECRET in result.stdout + result.stderr:
        problems.append(f"release with {case}: showed the linked file")
    return problems


# ---- Clones that differ from the release they hold ----


def edit_checkout(askr: Path) -> None:
    (askr / SOURCE / "theme.css").write_text("edited after the release\n")
    (askr / SOURCE / "extra.css").write_text("not released\n")


def commit_more(askr: Path) -> None:
    edit_checkout(askr)
    commit(askr)


# Whatever happened in the clone after the tag, the tagged files are installed.
INSTALLED_AS_TAGGED = {
    "nothing else": lambda askr: None,
    "edited and extra files": edit_checkout,
    "a later commit": commit_more,
}


def install_problems(
    folder: Path, case: str, change: Callable[[Path], None]
) -> list[str]:
    askr, project = make_askr(folder), make_project(folder)
    change(askr)
    result = dry_run(askr, project)
    if result.returncode or copy_of(project) != tagged_copy(askr):
        return [f"clone with {case}: installed {copy_of(project)} {result.stderr}"]
    if "`theme.css`" not in result.stdout:
        return [f"clone with {case}: did not name the project's edited file"]
    branch = run(askr, "--release", "refs/heads/main", "--project", str(project))
    if not branch.returncode or "not the tag" not in branch.stderr:
        return [f"clone with {case}: took a branch for a release"]
    return []


# ---- A run that failed half way ----


def retry_problems(folder: Path) -> list[str]:
    """Push, fail to open the pull request, and run again on another branch.

    In between, somebody edits the branch the first run left. The second run has to
    propose the release on its own base, whatever that branch holds.
    """
    askr, project = make_askr(folder), make_project(folder)
    git(project, "init", "--quiet", "--initial-branch", "main")
    commit(project)
    git(project, "switch", "--quiet", "--create", "develop")
    (project / "develop.md").write_text("only on develop\n")
    commit(project)
    remote = folder / "remote.git"
    git(folder, "clone", "--quiet", "--bare", str(project), str(remote))
    (folder / "bin").mkdir()
    (folder / "bin/gh").write_text(GH)
    (folder / "bin/gh").chmod(0o755)
    env = environment(folder / "bin") | {"GH_LOG": str(folder / "gh.log")}

    def weekly_run(base: str, **more: str) -> int:
        checkout = folder / f"on-{base}{''.join(more)}"
        git(folder, "clone", "--quiet", "--branch", base, str(remote), str(checkout))
        arguments = ("--release", TAG, "--project", str(checkout))
        return run(askr, *arguments, env=env | more).returncode

    branch = "askr/v1.1.0"
    first = weekly_run("main")
    git(folder, "clone", "--quiet", "--branch", branch, str(remote), "edited")
    (folder / "edited" / INSTALLED / "theme.css").write_text("somebody's edit\n")
    (folder / "edited/other.md").write_text("somebody's file\n")
    commit(folder / "edited")
    git(folder / "edited", "push", "--quiet", "origin", branch)
    second = weekly_run("develop")
    changed = git(remote, "diff", "--name-only", f"develop...{branch}").split()
    theme = git(remote, "show", f"{branch}:{INSTALLED}/theme.css")
    outside = [path for path in changed if not path.startswith(INSTALLED)]
    if (bool(first), second, theme, outside) != (True, 0, RELEASED, []):
        return [f"retry: exits {first}, {second}; proposes {changed} and {theme!r}"]

    working = git(folder / "edited", "rev-parse", "HEAD")
    during = weekly_run("main", PUSH_FROM=str(folder / "edited"))
    if not during or git(remote, "rev-parse", branch) != working:
        return ["retry: replaced a commit that was pushed during the run"]
    return []


# ---- The lookup of the latest release ----


def lookup_problems(folder: Path) -> list[str]:
    """Check that only one release tag becomes a ref."""
    problems = []
    folder.mkdir()
    gh = folder / "gh"
    for case, (output, status) in {"a release": ("v1.2.3", 0), **BAD_LOOKUPS}.items():
        gh.write_text(f"#!/bin/sh\nprintf '{output}\\n'\nexit {status}\n")
        gh.chmod(0o755)
        result = run(None, "--latest-release", env=environment(folder))
        expected = "ref=refs/tags/v1.2.3" if case == "a release" else ""
        refused = bool(result.returncode)
        if result.stdout.strip() != expected or refused == bool(expected):
            problems.append(f"lookup, {case}: printed {result.stdout.strip()!r}")
    return problems


# ---- Samples ----


def make_askr(folder: Path, spoil: Callable[[Path], None] | None = None) -> Path:
    """Make a clone of Askr with the releases 1.0.0 and 1.1.0."""
    (folder / "private").mkdir(parents=True)
    (folder / "private/secret.txt").write_text(SECRET)
    askr = folder / "askr"
    write_copy(askr / SOURCE, "1.0.0", theme="body { color: red }\n")
    git(askr, "init", "--quiet", "--initial-branch", "main")
    commit(askr, tag="v1.0.0")
    write_copy(askr / SOURCE, "1.1.0")
    (askr / "CHANGELOG.md").write_text("## 1.1.0 — today\n\n- New.\n")
    if spoil:
        spoil(askr)
    commit(askr, tag="v1.1.0")
    return askr


def make_project(folder: Path) -> Path:
    """Make a project with 1.0.0 installed and its theme edited."""
    project = folder / "project"
    noted = "'1.0.0' # a note of the project"
    write_copy(project / INSTALLED, noted, theme="body { color: mine }\n")
    return project


def write_copy(extension: Path, version: str, theme: str = RELEASED) -> None:
    extension.mkdir(parents=True, exist_ok=True)
    manifest = f'version: {version}\nquarto-required: ">=1.9"\n'
    (extension / "_extension.yml").write_text(manifest)
    (extension / "theme.css").write_text(theme)


def copy_of(project: Path) -> dict[str, str]:
    root = project / INSTALLED
    files = (path for path in root.rglob("*") if path.is_file())
    return {str(path.relative_to(root)): path.read_text() for path in files}


def tagged_copy(askr: Path) -> dict[str, str]:
    names = ("_extension.yml", "theme.css")
    return {name: git(askr, "show", f"{TAG}:{SOURCE}/{name}") for name in names}


def commit(folder: Path, tag: str | None = None) -> None:
    git(folder, "add", "--all")
    git(folder, "commit", "--quiet", "--allow-empty", "--message", "Askr")
    if tag:
        git(folder, "tag", tag)


# ---- Commands ----


def dry_run(askr: Path, project: Path) -> subprocess.CompletedProcess[str]:
    return run(askr, "--release", TAG, "--project", str(project), "--dry-run")


def run(
    askr: Path | None, *arguments: str, env: dict[str, str] | None = None
) -> subprocess.CompletedProcess[str]:
    clone = ("--askr", str(askr)) if askr else ()
    command = [sys.executable, str(PROGRAM), *clone, *arguments]
    return subprocess.run(command, capture_output=True, text=True, env=env, timeout=30)


def environment(tools: Path) -> dict[str, str]:
    """Return an environment that finds `gh` in `tools` and can commit."""
    identity = {
        f"GIT_{role}_{field}": value
        for role in ("AUTHOR", "COMMITTER")
        for field, value in (("NAME", "check"), ("EMAIL", "check@example.invalid"))
    }
    return os.environ | identity | {"PATH": f"{tools}{os.pathsep}{os.environ['PATH']}"}


def git(folder: Path, *arguments: str) -> str:
    return subprocess.run(
        ["git", *arguments],
        cwd=folder,
        check=True,
        env=environment(folder),
        stdout=subprocess.PIPE,
        text=True,
    ).stdout


if __name__ == "__main__":
    sys.exit(main())
