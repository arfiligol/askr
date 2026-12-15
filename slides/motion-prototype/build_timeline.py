#!/usr/bin/env python3
"""Build the agent-round timeline of the motion prototype from GitHub records.

This script owns `assets/timeline-94.json`, the data of the time-lapse slide.
Every event in that file comes from a GitHub record of the first Codebase
Architecture round (Topic #94, 2026-12-08 to 2026-12-09) and carries the URL of
that record. Nothing is typed in by hand: Issues, PRs, check runs, Codex review
rounds, the release and the Pages deploy are read with `gh api`, and the usage
figures are quoted from the Topic's closing history comment as written.

Run it by hand with an authenticated `gh`, then commit the JSON. It never runs
during `quarto render` or CI:

    python3 slides/motion-prototype/build_timeline.py

The output follows the `askr-timeline/0` schema, small enough that any agent
can write one for its own work:

- `schema`, `title` and `source` (repository, Topic URL, this generator).
- `interval`: `start` and `end` of the round, ISO 8601 in UTC.
- `lanes`: `id` and `label`, in display order.
- `events`: `id`, `lane`, `kind` (`milestone` or `span`), `type`, `start`,
  `end` (spans only), `label`, `url` (the record), and when they apply
  `group` (the PR a CI run or review belongs to), `outcome`, `actor`, `head`
  (short commit) and `note`.
- `usage`: the cost figures exactly as the source comment states them.

Labels are `{"en": ..., "zh-TW": ...}` objects. Titles that exist in only one
language on GitHub are repeated in both fields rather than translated.
"""

from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any


REPOSITORY = "arfiligol/askr"
TOPIC = 94
SUB_ISSUES = (95, 96, 97, 98)
PULL_REQUESTS = (99, 100, 101, 102, 103, 104)
RELEASE_TAG = "v0.18.3"
PAGES_DEPLOY_RUN = 48132819488
CLOSING_HISTORY_COMMENT = 7527327272
CODEX_LOGIN = "chatgpt-codex-connector"  # GraphQL drops the "[bot]" suffix.

OUTPUT = Path(__file__).resolve().parent / "assets" / "timeline-94.json"

# The Lead drafts some records that it posts from I-LI's account; the record
# itself says so with this phrase ("drafted for me by ...").
DRAFTED_FOR_HUMAN = "代我起草"

USAGE_HEADING = "### 用量（約略）"
USAGE_LABELS = {"盤點": "Inventory"}
USAGE_NOTES = {
    "Lead session 本身的用量沒有計量": "The Lead session itself was not metered."
}

LANES = [
    {"id": "lead", "label": {"en": "Lead", "zh-TW": "Lead"}},
    {"id": "implementers", "label": {"en": "Implementers", "zh-TW": "實作"}},
    {"id": "ci", "label": {"en": "CI", "zh-TW": "CI"}},
    {"id": "review", "label": {"en": "Review", "zh-TW": "審查"}},
    {"id": "release", "label": {"en": "Release", "zh-TW": "發布"}},
]


@dataclass
class TimelineEvent:
    """One `askr-timeline/0` event; an `end` makes it a span."""

    id: str
    lane: str
    type: str
    start: str
    label: dict[str, str]
    url: str
    end: str | None = None
    details: dict[str, Any] = field(default_factory=dict)

    def as_json(self) -> dict[str, Any]:
        """The event as the schema writes it, with times normalised to UTC."""
        record: dict[str, Any] = {
            "id": self.id,
            "lane": self.lane,
            "kind": "span" if self.end else "milestone",
            "type": self.type,
            "start": iso(parse_time(self.start)),
        }
        if self.end:
            record["end"] = iso(parse_time(self.end))
        record["label"] = self.label
        record["url"] = self.url
        record.update({k: v for k, v in self.details.items() if v is not None})
        return record


def main() -> None:
    """Read the round from GitHub and write the timeline file."""
    topic = gh(f"repos/{REPOSITORY}/issues/{TOPIC}")
    round_start = parse_time(topic["created_at"])
    round_end = parse_time(topic["closed_at"])
    pulls = [read_pull_request(number) for number in PULL_REQUESTS]
    events = [
        *lead_events(),
        *implementer_events(pulls, round_start, round_end),
        *ci_events(pulls, round_start, round_end),
        *review_events(),
        *release_events(),
    ]
    records = sorted(
        (event.as_json() for event in events),
        key=lambda record: (record["start"], record["id"]),
    )
    timeline = {
        "schema": "askr-timeline/0",
        "title": {
            "en": "Codebase Architecture, round 1",
            "zh-TW": "Codebase Architecture 第一輪",
        },
        "source": {
            "repository": REPOSITORY,
            "topic": topic["html_url"],
            "generator": "slides/motion-prototype/build_timeline.py",
        },
        "interval": {"start": iso(round_start), "end": iso(round_end)},
        "lanes": LANES,
        "events": records,
        "usage": usage_as_written(),
    }
    text = json.dumps(timeline, ensure_ascii=False, indent=1) + "\n"
    OUTPUT.write_text(text, encoding="utf-8")
    print(f"{OUTPUT}: {len(records)} events")


# ---- Lead: Issues, status panels and history notes ----


def lead_events() -> list[TimelineEvent]:
    """Open, panel, history and close events of the Topic and its sub-issues."""
    events: list[TimelineEvent] = []
    for number in (TOPIC, *SUB_ISSUES):
        issue = gh(f"repos/{REPOSITORY}/issues/{number}")
        name = "Topic" if number == TOPIC else issue_code(issue["title"])
        opened = TimelineEvent(
            id=f"issue-{number}-opened",
            lane="lead",
            type="issue-opened",
            start=issue["created_at"],
            label=label(f"Opened {name} #{number}", f"開立 #{number} {issue['title']}"),
            url=issue["html_url"],
            details={"actor": issue["user"]["login"]},
        )
        if DRAFTED_FOR_HUMAN in (issue["body"] or ""):
            opened.details["note"] = label(
                "Posted from I-LI's account; the Issue says the Lead drafted it.",
                "由 I-LI 的帳號貼出；Issue 本文寫明由 Lead 代為起草。",
            )
        events.append(opened)
        events.extend(issue_comment_events(number, name))
        events.append(
            TimelineEvent(
                id=f"issue-{number}-closed",
                lane="lead",
                type="issue-closed",
                start=issue["closed_at"],
                label=label(f"Closed {name} #{number}", f"關閉 #{number}"),
                url=issue["html_url"],
                details={"actor": (issue.get("closed_by") or {}).get("login")},
            )
        )
    return events


def issue_comment_events(number: int, name: str) -> list[TimelineEvent]:
    """Status panels and history notes the Lead posted on one Issue."""
    events = []
    for comment in gh(f"repos/{REPOSITORY}/issues/{number}/comments?per_page=100"):
        heading = (comment["body"] or "").splitlines()[0].removeprefix("## ").strip()
        if heading.startswith("現況面板"):  # "status panel"
            kind, english = "panel", f"Status panel on {name} #{number}"
        elif heading.startswith("歷程"):  # "history"
            kind, english = "history", f"History note on {name} #{number}"
        else:
            continue
        events.append(
            TimelineEvent(
                id=f"comment-{comment['id']}",
                lane="lead",
                type=kind,
                start=comment["created_at"],
                label=label(english, f"#{number} {heading}"),
                url=comment["html_url"],
                details={"actor": comment["user"]["login"]},
            )
        )
    return events


def issue_code(title: str) -> str:
    """The row code in a sub-issue title such as "[CA-1] ..."."""
    match = re.match(r"\[([^\]]+)\]", title)
    return match.group(1) if match else "Issue"


# ---- Implementers: one span per PR ----


def read_pull_request(number: int) -> dict[str, Any]:
    """A PR with its commits attached."""
    pull = gh(f"repos/{REPOSITORY}/pulls/{number}")
    pull["commits_list"] = gh(f"repos/{REPOSITORY}/pulls/{number}/commits?per_page=100")
    return pull


def implementer_events(
    pulls: list[dict[str, Any]], round_start: datetime, round_end: datetime
) -> list[TimelineEvent]:
    """Each PR's work span, from its first own commit in the round to its merge."""
    events = []
    for pull in pulls:
        number, group = pull["number"], f"#{pull['number']}"
        author = pull["user"]["login"]
        start = work_start(pull, pulls, round_start, round_end)
        events += [
            TimelineEvent(
                id=f"pr-{number}-work",
                lane="implementers",
                type="pr-work",
                start=iso(start),
                end=pull["merged_at"],
                label=label(pull["title"], pull["title"]),
                url=pull["html_url"],
                details={"group": group, "actor": author, "base": pull["base"]["ref"]},
            ),
            TimelineEvent(
                id=f"pr-{number}-opened",
                lane="implementers",
                type="pr-opened",
                start=pull["created_at"],
                label=label(f"Opened PR #{number}", f"開立 PR #{number}"),
                url=pull["html_url"],
                details={"group": group, "actor": author},
            ),
            TimelineEvent(
                id=f"pr-{number}-merged",
                lane="implementers",
                type="pr-merged",
                start=pull["merged_at"],
                label=label(
                    f"Merged PR #{number} into {pull['base']['ref']}",
                    f"PR #{number} 合併進 {pull['base']['ref']}",
                ),
                url=pull["html_url"],
                details={
                    "group": group,
                    "actor": (pull.get("merged_by") or {}).get("login"),
                },
            ),
        ]
    return events


def work_start(
    pull: dict[str, Any],
    pulls: list[dict[str, Any]],
    round_start: datetime,
    round_end: datetime,
) -> datetime:
    """When work on a PR began inside the round.

    Sync and promotion PRs also list commits that belong to other work: older
    rounds, every other PR's merge commit, and the commits of other PRs that
    merged first. Only the PR's own commits authored during the round count. A
    PR with none, such as a promotion of merged work, starts when it opened.
    """
    merged_first = [
        other
        for other in pulls
        if other is not pull and other["merged_at"] < pull["merged_at"]
    ]
    others = {other["merge_commit_sha"] for other in pulls if other is not pull}
    others |= {c["sha"] for other in merged_first for c in other["commits_list"]}
    authored = [
        parse_time(commit["commit"]["author"]["date"])
        for commit in pull["commits_list"]
        if commit["sha"] not in others
    ]
    own = [moment for moment in authored if round_start <= moment <= round_end]
    return min(own) if own else parse_time(pull["created_at"])


# ---- CI: every check run on every head each PR had ----


def ci_events(
    pulls: list[dict[str, Any]], round_start: datetime, round_end: datetime
) -> list[TimelineEvent]:
    """Jobs of the pull-request workflow runs, attributed to their PR.

    Runs are matched by head branch and time rather than by the PR's final
    head, because force-pushed heads (#101) were checked too.
    """
    window = f"{iso(round_start - timedelta(minutes=5))}..{iso(round_end)}"
    runs = gh(
        f"repos/{REPOSITORY}/actions/runs?per_page=100&event=pull_request&created={window}"
    )["workflow_runs"]
    events = []
    for pull in pulls:
        opened = parse_time(pull["created_at"]) - timedelta(minutes=1)
        merged = parse_time(pull["merged_at"])
        for run in runs:
            same_branch = run["head_branch"] == pull["head"]["ref"]
            while_open = opened <= parse_time(run["created_at"]) <= merged
            if not (same_branch and while_open):
                continue
            for job in gh(f"repos/{REPOSITORY}/actions/runs/{run['id']}/jobs")["jobs"]:
                name = f"{run['name']} · {job['name']}"
                events.append(
                    TimelineEvent(
                        id=f"check-{job['id']}",
                        lane="ci",
                        type="check",
                        start=job["started_at"],
                        end=job["completed_at"],
                        label=label(name, name),
                        url=job["html_url"],
                        details={
                            "group": f"#{pull['number']}",
                            "outcome": job["conclusion"],
                            "head": run["head_sha"][:7],
                        },
                    )
                )
    return events


# ---- Review: Codex rounds from the edit history of its summary comment ----

CODEX_STATE = re.compile(r"codex-review-state:v1 (\{.*?\}) -->")
CODEX_TIME = re.compile(r'datetime="([^"]+)"')
CODEX_TRIGGER = re.compile(r"\| `[0-9a-f]{7}` \| ([^|]+?) \|")

REVIEW_QUERY = """
query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      comments(first: 50) {
        nodes { author { login } url userContentEdits(first: 50) { nodes { diff } } }
      }
      reviews(first: 50) { nodes { author { login } url commit { oid } } }
    }
  }
}
"""


def review_events() -> list[TimelineEvent]:
    """One span per Codex review round, from "Running" to "Completed".

    Codex edits one summary comment in place, so its rounds survive only in
    that comment's edit history. A round that posted findings also left a
    review on the PR, which becomes the round's `findings_url`.
    """
    owner, name = REPOSITORY.split("/")
    events = []
    for number in PULL_REQUESTS:
        reply = gh_graphql(REVIEW_QUERY, owner=owner, name=name, number=number)
        pull = reply["repository"]["pullRequest"]
        findings = {
            review["commit"]["oid"]: review["url"]
            for review in pull["reviews"]["nodes"]
            if (review["author"] or {}).get("login") == CODEX_LOGIN
        }
        summaries = [
            comment
            for comment in pull["comments"]["nodes"]
            if (comment["author"] or {}).get("login") == CODEX_LOGIN
        ]
        for comment in summaries:
            for index, review_round in enumerate(codex_rounds(comment), start=1):
                commit = review_round["commit"]
                trigger = review_round["trigger"]
                events.append(
                    TimelineEvent(
                        id=f"review-{number}-{index}",
                        lane="review",
                        type="review",
                        start=review_round["start"],
                        end=review_round["end"],
                        label=label(
                            f"Codex review of {commit[:7]} ({trigger})",
                            f"Codex 審查 {commit[:7]}（{trigger}）",
                        ),
                        url=comment["url"],
                        details={
                            "group": f"#{number}",
                            "outcome": "findings"
                            if commit in findings
                            else "no-new-findings",
                            "findings_url": findings.get(commit),
                            "actor": f"{CODEX_LOGIN}[bot]",
                            "head": commit[:7],
                        },
                    )
                )
    return events


def codex_rounds(comment: dict[str, Any]) -> list[dict[str, str]]:
    """Pair each "running" version of the summary with its "completed" one."""
    started: dict[tuple[str, str], str] = {}
    rounds = []
    versions = [edit["diff"] or "" for edit in comment["userContentEdits"]["nodes"]]
    for body in reversed(versions):  # GitHub lists the newest edit first.
        state = CODEX_STATE.search(body)
        moment = CODEX_TIME.search(body)
        trigger = CODEX_TRIGGER.search(body)
        if not (state and moment and trigger):
            continue
        review = json.loads(state.group(1))["code_review"]
        key = (review["commit_sha"], trigger.group(1).strip())
        when = iso(parse_time(moment.group(1)))
        if review["status"] == "running":
            started.setdefault(key, when)
        elif review["status"] == "completed" and key in started:
            commit, cause = key
            rounds.append(
                {
                    "commit": commit,
                    "trigger": cause,
                    "start": started.pop(key),
                    "end": when,
                }
            )
    return rounds


# ---- Release: the GitHub Release and the Pages deploy ----


def release_events() -> list[TimelineEvent]:
    """The published release and the Pages deploy run that followed it."""
    release = gh(f"repos/{REPOSITORY}/releases/tags/{RELEASE_TAG}")
    deploy = gh(f"repos/{REPOSITORY}/actions/runs/{PAGES_DEPLOY_RUN}")
    return [
        TimelineEvent(
            id="release-published",
            lane="release",
            type="release",
            start=release["published_at"],
            label=label(f"Published {release['name']}", f"發布 {release['name']}"),
            url=release["html_url"],
            details={"actor": release["author"]["login"]},
        ),
        TimelineEvent(
            id="pages-deploy",
            lane="release",
            type="deploy",
            start=deploy["run_started_at"],
            end=deploy["updated_at"],
            label=label(
                f"{deploy['name']} to GitHub Pages",
                f"{deploy['name']} 部署到 GitHub Pages",
            ),
            url=deploy["html_url"],
            details={"outcome": deploy["conclusion"], "head": deploy["head_sha"][:7]},
        ),
    ]


# ---- Usage: quoted from the closing history comment ----


def usage_as_written() -> dict[str, Any]:
    """The usage section of the closing comment, quoted, with its token figures.

    Only the figures the comment states are kept; nothing is summed or
    estimated here.
    """
    comment = gh(f"repos/{REPOSITORY}/issues/comments/{CLOSING_HISTORY_COMMENT}")
    section = comment["body"].split(USAGE_HEADING, 1)[1].split("\n### ", 1)[0]
    lines = [
        line.removeprefix("- ").strip()
        for line in section.splitlines()
        if line.startswith("- ")
    ]
    tokens = []
    for line in lines:
        subject = line.split("：", 1)[0]
        for code, amount in re.findall(r"(CA-\d+)?\s*約\s*(\d+k)", line):  # 約 = about
            name = code or subject
            item = label(USAGE_LABELS.get(name, name), name)
            tokens.append({"label": item, "value": f"≈{amount}"})
    notes = [
        label(english, original + "。")
        for original, english in USAGE_NOTES.items()
        if original in section
    ]
    return {
        "source": comment["html_url"],
        "as_written": {"zh-TW": lines},
        "unit": label("tokens", "token"),
        "tokens": tokens,
        "notes": notes,
    }


# ---- Shared helpers and GitHub access ----


def label(english: str, chinese: str) -> dict[str, str]:
    """A bilingual label."""
    return {"en": english, "zh-TW": chinese}


def parse_time(value: str) -> datetime:
    """Parse GitHub's ISO 8601 timestamps, with or without fractional seconds."""
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(UTC)


def iso(moment: datetime) -> str:
    """A UTC timestamp to the second, as GitHub writes them."""
    whole_seconds = moment.astimezone(UTC).replace(microsecond=0)
    return whole_seconds.isoformat().replace("+00:00", "Z")


def gh(path: str) -> Any:
    """GET one GitHub REST path with the authenticated `gh` CLI."""
    return json.loads(run_gh(["api", path]))


def gh_graphql(query: str, **variables: Any) -> Any:
    """Run one GraphQL query with the authenticated `gh` CLI."""
    arguments = ["api", "graphql", "-f", f"query={query}"]
    for key, value in variables.items():
        arguments += ["-F" if isinstance(value, int) else "-f", f"{key}={value}"]
    return json.loads(run_gh(arguments))["data"]


def run_gh(arguments: list[str]) -> str:
    """Run `gh` inside this checkout, so it resolves the repository's remote."""
    completed = subprocess.run(
        ["gh", *arguments],
        check=True,
        capture_output=True,
        text=True,
        cwd=Path(__file__).resolve().parent,
    )
    return completed.stdout


if __name__ == "__main__":
    main()
