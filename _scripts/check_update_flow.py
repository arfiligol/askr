#!/usr/bin/env python3
"""Walk every way a project's Askr updates can go, and look for a dead end.

`update_project.py` keeps no memory; it decides from the installed version and the
project's earlier pull requests. This check runs its real `decide` rule through all
orders of the events below, up to three releases, and reports the shortest path to
a broken promise.

Events: Askr releases; the weekly run succeeds, or pushes the branch and then fails
to open the pull request; the project merges or closes the pull request, or
installs a newer version by hand.

Promises:
- after a run, the one open update is the latest release, and none is open when the
  project already has that release or declined it;
- from every state the project can still reach the latest release, at once or, when
  it declined that one, after the next release.

It proves the rule, not GitHub or the script's commands.
"""

import sys
from collections import deque
from dataclasses import dataclass, replace

from update_project import Version, decide


RELEASES: tuple[Version, ...] = ((0, 22, 0), (0, 23, 0), (0, 24, 0), (0, 25, 0))


@dataclass(frozen=True)
class Project:
    """What a run can see: files, releases and pull requests."""

    installed: Version = RELEASES[0]
    latest: Version = RELEASES[0]
    open: frozenset[Version] = frozenset()
    declined: frozenset[Version] = frozenset()


def main() -> int:
    paths = explore(Project())
    for state, path in paths.items():
        problem = broken_promise(state)
        if problem:
            print(f"{problem}\n  after: {' -> '.join(path) or 'start'}\n  {state}")
            return 1
    print(f"{len(paths)} reachable states keep every update promise.")
    return 0


def explore(start: Project) -> dict[Project, tuple[str, ...]]:
    """Return each reachable state with a shortest path to it."""
    paths = {start: ()}
    queue = deque([start])
    while queue:
        state = queue.popleft()
        for event, following in next_states(state):
            if following not in paths:
                paths[following] = (*paths[state], event)
                queue.append(following)
    return paths


def next_states(state: Project) -> list[tuple[str, Project]]:
    states = [("run", after_run(state)), ("failed run", state)]
    later = [version for version in RELEASES if version > state.latest]
    if later:
        states.append(("release", replace(state, latest=later[0])))
    newer = [version for version in RELEASES if version > state.installed]
    if newer:
        # Also before its release: a project can copy Askr's development branch.
        states.append(("install by hand", replace(state, installed=newer[0])))
    for version in state.open:
        rest = state.open - {version}
        closed = replace(state, declined=state.declined | {version}, open=rest)
        states.append(("close", closed))
        if version > state.installed:  # otherwise Git reports a conflict
            states.append(("merge", replace(state, installed=version, open=rest)))
    return states


def after_run(state: Project) -> Project:
    """Apply what `update_project.main` does for the decision it gets."""
    found = decision(state)
    if found == "open":
        return replace(state, open=frozenset({state.latest}))
    if found == "current":
        needed = {version for version in state.open if version > state.installed}
        return replace(state, open=frozenset(needed))
    return state


def decision(state: Project) -> str:
    return decide(state.installed, state.latest, set(state.open), set(state.declined))


def broken_promise(state: Project) -> str | None:
    if decision(state) == "open" and state.latest in state.open:
        return "A run opens the same update twice."
    wanted = state.latest > state.installed and state.latest not in state.declined
    offered = after_run(state).open
    if offered != (frozenset({state.latest}) if wanted else frozenset()):
        return f"A run leaves the wrong updates open: {sorted(offered)}."
    if state.latest in state.declined and state.latest < RELEASES[-1]:
        state = replace(state, latest=RELEASES[RELEASES.index(state.latest) + 1])
    if state.latest in state.declined:
        return None  # it declined the last release this model has
    if not can_reach_latest(state):
        return "The project can no longer reach the latest release."
    return None


def can_reach_latest(state: Project) -> bool:
    """Tell whether runs and merges alone bring the project up to date."""
    seen, queue = {state}, deque([state])
    while queue:
        current = queue.popleft()
        if current.installed >= state.latest:
            return True
        for event, following in next_states(current):
            if event in ("run", "merge") and following not in seen:
                seen.add(following)
                queue.append(following)
    return False


if __name__ == "__main__":
    sys.exit(main())
