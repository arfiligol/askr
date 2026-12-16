#!/usr/bin/env python3
"""Build the data of the "One agent round, replayed" deck from GitHub records.

The deck replays one round of agent work on arfiligol/askr, from the opening of
Topic #120 on 2026-12-15 (UTC, as GitHub stamps it) to the time this script
runs. It owns two files in `assets/`, both committed:

- `timeline.json`: an `askr-timeline/1` record. Slide 2 plays it, and slide 3
  adds up its spans.
- `round-facts.json`: what the timeline has no field for. It holds the usage
  figures quoted from the Topic's usage history comment, and the Codex review
  findings with the category each belongs to.

Every event carries the URL of the GitHub record it comes from. Issues, pull
requests, check runs, Codex review rounds, labels and history comments are read
with `gh api`. Nothing is typed in by hand except the plain-language labels
(`PROBLEMS`, the coordination notes) and the category of each review finding
(`FINDING_CATEGORIES`), which is the author's reading of the finding's text.

Run it by hand with an authenticated `gh`, then commit the JSON. It never runs
during `quarto render` or CI:

    python3 slides/agent-round/build_timeline.py

How the spans are estimated. GitHub records instants, not effort, so the spans
of a problem row are derived from the instants and are estimates:

- `work` (first span): from the Lead's first history comment on the problem's
  Issue to the pull request opening. It includes any time the Issue waited for
  an implementer, which GitHub does not record.
- `wait`: from a push until the next push, or the end of the row (the merge, or
  the decision that met its goal). It covers checks, the
  review, the merge decision and waiting for another pull request. When the
  head had findings or failed checks, the wait ends where its checks and review
  end, and the time to the next push is a fix round instead.
- `work` (later spans, "Fix round n"): from the end of a head's checks and
  review, when it had findings or failed checks, to the next push.
- A re-run replaces the earlier result of the same check.

Slide 3 adds these spans up and says so.
"""

from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


REPOSITORY = "arfiligol/askr"
TOPIC = 120
CODEX_LOGIN = "chatgpt-codex-connector"  # GraphQL drops the "[bot]" suffix.
HARNESS_PROPOSAL = ("OrcaLovePenguin/Agent-Workflow-Harness", 122)
USAGE_COMMENTS = (7761633189, 7762815517)  # the usage record, then its supplement
ASSETS = Path(__file__).resolve().parent / "assets"
PLAYBACK_SECONDS = 60

# Comments on the Topic and on Issues that mark the coordination row.
DIRECTION_CONFIRMED_COMMENT = 7737668857
DIRECTION_ANSWER_COMMENTS = (7745560195, 7750941038)
ISSUE_82_COMMENTS = {"reopened": 7735751544, "closed": 7753975406}
ISSUE_117_TOPIC_COMMENT = 7736185650
DIRECTION_ISSUE = 128  # the Issue whose pull request (#130) had two direction checks


@dataclass(frozen=True)
class Problem:
    """One row: the problem solved, its Issues and its pull request."""

    id: str
    en: str
    zh: str
    issues: tuple[int, ...]
    pull: int | None
    start_issue: int  # the Issue whose first Lead history comment starts the work
    goal_comment: int | None = (
        None  # a history comment that records the goal met without a merge
    )


# The Issue #137 labels table, in its order. Labels are written for people; the
# Issue and PR numbers are secondary and appear only in `refs`.
PROBLEMS = (
    Problem(
        "titles",
        "Clean titles for single-file decks",
        "單檔簡報的標題不再混入圖說",
        (119,),
        122,
        119,
    ),
    Problem(
        "differences",
        "Mark what differs from a baseline",
        "標出與基準不同之處",
        (114, 116),
        123,
        114,
    ),
    Problem(
        "opening-look",
        "Choose a single file's opening look",
        "單檔簡報可指定開場配色",
        (118,),
        124,
        118,
    ),
    Problem(
        "quarto-example",
        "A Quarto example that uses every header feature",
        "Quarto 範例用上頁首頁尾的全部功能",
        (115,),
        125,
        115,
    ),
    Problem(
        "images",
        "Images survive a direct jump",
        "直接跳頁時圖片不消失",
        (117,),
        126,
        117,
    ),
    Problem(
        "prototype",
        "A prototype to judge the feel of motion",
        "先做原型，看動畫的手感",
        (121,),
        127,
        121,
        DIRECTION_CONFIRMED_COMMENT,
    ),
    Problem(
        "motion",
        "Motion that works with every Askr feature",
        "動畫與 Askr 每項功能共存",
        (128,),
        130,
        128,
    ),
    Problem(
        "ramsey", "A Ramsey lesson that moves", "會動的 Ramsey 課", (129,), 131, 129
    ),
    Problem(
        "sliders",
        "Sliders that don't flip the slide",
        "拖滑桿不會翻頁",
        (133,),
        134,
        133,
    ),
    Problem(
        "preview-math",
        "Typeset math in presenter previews",
        "講者預覽的公式正確排版",
        (132,),
        135,
        132,
    ),
    Problem(
        "stable-checks",
        "Checks that give the same answer every run",
        "每次結果一致的檢查",
        (136,),
        138,
        136,
    ),
)

# Usage rows that belong to no problem of the table.
UNASSIGNED_USAGE = {
    "盤點投影片能力": ("Survey of slide features", "盤點投影片能力"),
    "整理 SCQ Design 文件站的物理慣例": (
        "Physics conventions from the SCQ Design docs",
        "整理 SCQ Design 文件站的物理慣例",
    ),
    "MOT-4 Agent 縮時的第一版（PR #139）": (
        "This deck's first pass",
        "這份簡報的第一版",
    ),
}

# What each Codex finding is about: the author's reading of its text. Keys are
# the ids of the pull request review comments.
CATEGORIES = {
    "copies": (
        "Reveal's copies of a slide",
        "Reveal 複製出來的頁面",
        "Print pages and scroll view copied figures the runtime had built.",
        "列印頁與捲動檢視複製了已建好的圖形。",
    ),
    "controls": (
        "Controls and touch",
        "控制項與觸控",
        "A touch drag changed the slide; a list scroll was undone.",
        "觸控拖曳會翻頁；清單捲動被復原。",
    ),
    "resting": (
        "Still frames and palette changes",
        "靜止畫面與換配色",
        "A figure was built with the wrong still flag or kept old colours.",
        "圖形建立時拿到錯的靜止旗標，或換配色後沿用舊色。",
    ),
    "validation": (
        "Checking the record",
        "檢查資料",
        "A record with no time zone was accepted.",
        "缺少時區的資料也被接受。",
    ),
    "figures": (
        "Figures in the example deck",
        "範例裡的圖形",
        "A replay stayed frozen; an arrow flipped halfway through.",
        "重播卡住；箭頭在半途反轉。",
    ),
    "scripts": (
        "Check scripts",
        "檢查腳本",
        "The browser check assumed files that a render does not make.",
        "瀏覽器檢查假設了 render 不會產生的檔案。",
    ),
}
FINDING_CATEGORIES = {
    4931224322: "resting",  # ctx.still is false while a factory builds
    4931224338: "validation",  # a missing timezone is accepted
    4931873465: "resting",  # a figure keeps old colours after a palette change
    4931873485: "controls",  # scrolling the milestone list is undone
    4932034602: "controls",  # a touch drag across the timeline changes the slide
    4934728256: "copies",  # print copies duplicate the timeline
    4936189657: "copies",  # scroll view restores inert copies
    4937702016: "copies",  # a fade-out fragment is undercounted when printing
    4938732358: "figures",  # the pulse replay offset survives a revisit
    4938732365: "figures",  # the dephasing icon's arrow reverses mid-loop
    4938172245: "scripts",  # --portable needs a file that render does not make
    4938351792: "scripts",  # --site is ignored by the portable build
}


def main() -> None:
    """Read the round from GitHub and write both JSON files."""
    round_start = parse_time(gh(f"repos/{REPOSITORY}/issues/{TOPIC}")["created_at"])
    round_end = datetime.now(UTC).replace(microsecond=0)
    rounds = codex_rounds_by_pull()
    problem_events: list[dict[str, Any]] = []
    for problem in PROBLEMS:
        problem_events += events_of_problem(problem, rounds, round_start, round_end)
    coordination = coordination_events()
    events = sorted(
        [*coordination, *problem_events],
        key=lambda e: (e["start"], e["problem"], e["type"]),
    )
    timeline = {
        "schema": "askr-timeline/1",
        "title": {"en": "One agent round, replayed", "zh-TW": "一輪 Agent 工作的縮時"},
        "timezone": "Asia/Taipei",
        "interval": {"start": iso(round_start), "end": iso(round_end)},
        "playback": PLAYBACK_SECONDS,
        "coordination": {"label": label("Lead and I-LI", "Lead 與 I-LI")},
        "problems": [problem_row(problem) for problem in PROBLEMS],
        "events": events,
        "counters": [
            {"label": label("Pull requests merged", "已合併的 PR"), "type": "merge"},
            {
                "label": label("Checks passed", "通過的檢查"),
                "type": "check",
                "outcome": "success",
            },
            {"label": label("Review rounds", "審查輪數"), "type": "review"},
            {
                "label": label("Rounds with findings", "有發現的輪次"),
                "type": "review",
                "outcome": "findings",
            },
        ],
        "caption": {
            "text": label(
                "From GitHub Issues, pull requests, check runs and Codex reviews of Askr.",
                "資料來自 Askr 在 GitHub 上的 Issue、PR、檢查與 Codex 審查。",
            ),
            "url": f"https://github.com/{REPOSITORY}/issues/{TOPIC}",
        },
    }
    facts = round_facts(rounds, coordination, round_end)
    write_json(ASSETS / "timeline.json", timeline)
    write_json(ASSETS / "round-facts.json", facts)
    print(
        f"{len(events)} events, {len(facts['findings'])} findings, round {iso(round_start)} to {iso(round_end)}"
    )


# ---- Rows ----


def problem_row(problem: Problem) -> dict[str, Any]:
    """The `problems[]` entry: label, Issues and pull request as secondary refs."""
    refs = [ref("issue", number) for number in problem.issues]
    if problem.pull:
        refs.append(ref("pr", problem.pull))
    return {"id": problem.id, "label": label(problem.en, problem.zh), "refs": refs}


def ref(kind: str, number: int) -> dict[str, Any]:
    """A secondary reference with its link."""
    path = "pull" if kind == "pr" else "issues"
    return {
        "kind": kind,
        "number": number,
        "url": f"https://github.com/{REPOSITORY}/{path}/{number}",
    }


# ---- Coordination row ----


def coordination_events() -> list[dict[str, Any]]:
    """Notes of the Lead and I-LI: the Topic, the decisions, the proposal, #82 and #117."""
    topic = gh(f"repos/{REPOSITORY}/issues/{TOPIC}")
    events = [
        note(topic["created_at"], "Topic opened", "開出 Topic", topic["html_url"]),
        note_from_comment(
            DIRECTION_CONFIRMED_COMMENT, "Direction confirmed", "I-LI 確認方向"
        ),
        note_from_comment(
            ISSUE_82_COMMENTS["reopened"],
            "Portable-slides Topic reopened",
            "重新打開可攜簡報 Topic",
        ),
        note_from_comment(
            ISSUE_117_TOPIC_COMMENT, "Images issue became a Topic", "圖片問題升為 Topic"
        ),
    ]
    harness_repository, harness_number = HARNESS_PROPOSAL
    proposal = gh(f"repos/{harness_repository}/issues/{harness_number}")
    events.append(
        note(
            proposal["created_at"],
            "Issue-title idea sent to the workflow",
            "向工作流程提議標題寫法",
            proposal["html_url"],
        )
    )
    if proposal["state"] == "closed" and proposal["state_reason"] == "completed":
        events.append(
            note(
                proposal["closed_at"],
                "Workflow repository adopted it",
                "工作流程 repo 採納",
                proposal["html_url"],
            )
        )
    events += direction_check_events()
    events.append(
        note_from_comment(
            ISSUE_82_COMMENTS["closed"],
            "Portable-slides Topic closed",
            "可攜簡報 Topic 完成關閉",
        )
    )
    return events


def direction_check_events() -> list[dict[str, Any]]:
    """The two direction checks on the motion Issue and I-LI's answers.

    A check starts when the Lead labels the Issue `needs-human`; the answer is
    the Lead's history comment that quotes I-LI.
    """
    asked = [
        event
        for event in gh(
            f"repos/{REPOSITORY}/issues/{DIRECTION_ISSUE}/events?per_page=100"
        )
        if event["event"] == "labeled" and event["label"]["name"] == "needs-human"
    ]
    issue_url = f"https://github.com/{REPOSITORY}/issues/{DIRECTION_ISSUE}"
    events = []
    for number, (event, answer) in enumerate(
        zip(asked, DIRECTION_ANSWER_COMMENTS, strict=True), start=1
    ):
        events.append(
            note(
                event["created_at"],
                f"Direction check {number} asked",
                f"第 {number} 次方向檢查",
                f"{issue_url}#event-{event['id']}",
                milestone=True,
            )
        )
        events.append(
            note_from_comment(
                answer, f"I-LI answers check {number}", f"I-LI 回覆第 {number} 次檢查"
            )
        )
    return events


def note(
    start: str, en: str, zh: str, url: str, *, milestone: bool = True
) -> dict[str, Any]:
    """A `note` point on the coordination row."""
    return {
        "problem": "coordination",
        "type": "note",
        "start": iso(parse_time(start)),
        "label": label(en, zh),
        "url": url,
        "milestone": milestone,
    }


def note_from_comment(comment_id: int, en: str, zh: str) -> dict[str, Any]:
    """A coordination note stamped and linked by one history comment."""
    comment = gh(f"repos/{REPOSITORY}/issues/comments/{comment_id}")
    return note(comment["created_at"], en, zh, comment["html_url"])


# ---- Problem rows ----


def events_of_problem(
    problem: Problem,
    rounds: dict[int, list[dict[str, Any]]],
    round_start: datetime,
    round_end: datetime,
) -> list[dict[str, Any]]:
    """Work, waits, checks, reviews, opening and merge of one problem row."""
    began = work_started(problem, round_start)
    if problem.pull is None:
        issue_url = f"https://github.com/{REPOSITORY}/issues/{problem.issues[0]}"
        return [
            span(
                problem.id,
                "work",
                began,
                round_end,
                label("Working", "進行中"),
                issue_url,
            )
        ]
    pull = gh(f"repos/{REPOSITORY}/pulls/{problem.pull}")
    opened = parse_time(pull["created_at"])
    events = [
        span(
            problem.id,
            "work",
            began,
            opened,
            label("Working", "進行中"),
            pull["html_url"],
        ),
        point(
            problem.id,
            "open",
            opened,
            label("Pull request opened", "開出 PR"),
            pull["html_url"],
        ),
    ]
    merged = parse_time(pull["merged_at"]) if pull["merged_at"] else None
    goal = (
        gh(f"repos/{REPOSITORY}/issues/comments/{problem.goal_comment}")
        if problem.goal_comment
        else None
    )
    # A row ends at its merge, or at the decision that met its goal instead.
    finished = merged or (parse_time(goal["created_at"]) if goal else None)
    heads = pushed_heads(pull, opened)
    reviews = {r["commit"]: r for r in rounds.get(problem.pull, [])}
    fix_number = 0
    for index, head in enumerate(heads):
        checks = check_event(problem.id, head)
        review = reviews.get(head["sha"])
        if checks:
            events.append(checks["event"])
        if review:
            events.append(review_event(problem.id, review))
        ends = [e for e in (checks and checks["end"], review and review["end"]) if e]
        settled = max(ends) if ends else head["pushed"]
        following = heads[index + 1]["pushed"] if index + 1 < len(heads) else None
        # A push after a head with findings or failed checks starts a fix round;
        # any other push (merging develop, a planned addition) is more waiting.
        needs_fix = bool(
            (review and review["findings"]) or (checks and checks["failed"])
        )
        wait_end = wait_ends_at(settled, following, finished, needs_fix)
        if wait_end > head["pushed"]:
            events.append(
                span(
                    problem.id,
                    "wait",
                    head["pushed"],
                    wait_end,
                    label("Waiting", "等待"),
                    pull["html_url"],
                )
            )
        if following and needs_fix and following > wait_end:
            fix_number += 1
            events.append(
                span(
                    problem.id,
                    "work",
                    wait_end,
                    following,
                    label(f"Fix round {fix_number}", f"第 {fix_number} 輪修正"),
                    review["url"] if review else pull["html_url"],
                )
            )
    if goal:
        events.append(
            point(
                problem.id,
                "release",
                parse_time(goal["created_at"]),
                label("Goal met: direction confirmed", "目標達成：方向確認"),
                goal["html_url"],
                milestone=True,
            )
        )
    if merged:
        events.append(
            point(
                problem.id,
                "merge",
                merged,
                label("Merged", "已合併"),
                pull["html_url"],
                milestone=True,
            )
        )
    return events


def wait_ends_at(
    settled: datetime,
    following: datetime | None,
    finished: datetime | None,
    needs_fix: bool,
) -> datetime:
    """Where a head's waiting stops.

    The last head waits on to the row's end: the merge, or the decision that
    met its goal. A row still open has no end, so its wait stops when its
    checks and review do. A head that needs no fix waits until
    the next push. A head that needs one waits only until its checks and review
    are done.
    """
    if following is None:
        return finished or settled
    return min(settled, following) if needs_fix else following


def work_started(problem: Problem, round_start: datetime) -> datetime:
    """When the Lead opened or started the Issue: its first history comment in the round."""
    comments = gh(
        f"repos/{REPOSITORY}/issues/{problem.start_issue}/comments?per_page=100"
    )
    stamps = [
        parse_time(c["created_at"])
        for c in comments
        if c["body"].startswith("## 歷程")
        and parse_time(c["created_at"]) >= round_start
    ]
    return min(stamps)


def pushed_heads(pull: dict[str, Any], opened: datetime) -> list[dict[str, Any]]:
    """Every head the pull request had, with the time its first workflow run began.

    Runs are matched by branch rather than by the final head, because heads that
    were later replaced were checked too. The first head counts from the PR opening.
    """
    runs = gh(
        f"repos/{REPOSITORY}/actions/runs?branch={pull['head']['ref']}&event=pull_request&per_page=100"
    )["workflow_runs"]
    first_seen: dict[str, datetime] = {}
    for run in sorted(runs, key=lambda r: r["created_at"]):
        first_seen.setdefault(run["head_sha"], parse_time(run["created_at"]))
    first_seen.setdefault(pull["head"]["sha"], opened)
    heads = sorted(
        ({"sha": sha, "pushed": when} for sha, when in first_seen.items()),
        key=lambda h: h["pushed"],
    )
    heads[0]["pushed"] = min(heads[0]["pushed"], opened)
    return heads


def check_event(problem_id: str, head: dict[str, Any]) -> dict[str, Any] | None:
    """One `check` event for a head: its checks, one outcome.

    A re-run replaces the earlier result of the same check, so each check counts
    once, by its latest run. The outcome is `failure` if any check failed, else
    `cancelled` if every check was cancelled, else `success`. The link is the
    check that finished last.
    """
    runs = gh(f"repos/{REPOSITORY}/commits/{head['sha']}/check-runs?per_page=100")[
        "check_runs"
    ]
    latest: dict[str, dict[str, Any]] = {}
    for run in sorted(runs, key=lambda r: r["started_at"] or ""):
        if run["completed_at"] and run["conclusion"] != "skipped":
            latest[run["name"]] = run
    if not latest:
        return None
    conclusions = {r["conclusion"] for r in latest.values()}
    outcome = (
        "failure"
        if conclusions & {"failure", "timed_out", "action_required"}
        else "cancelled"
        if conclusions == {"cancelled"}
        else "success"
    )
    last = max(latest.values(), key=lambda r: r["completed_at"])
    start = min(parse_time(r["started_at"]) for r in latest.values())
    end = parse_time(last["completed_at"])
    words = {
        "success": ("Checks passed", "檢查通過"),
        "failure": ("Checks failed", "檢查失敗"),
        "cancelled": ("Checks cancelled", "檢查取消"),
    }[outcome]
    event = span(problem_id, "check", start, end, label(*words), last["html_url"])
    event["outcome"] = outcome
    return {"event": event, "end": end, "failed": outcome == "failure"}


def review_event(problem_id: str, review: dict[str, Any]) -> dict[str, Any]:
    """One `review` span for a Codex round."""
    words = (
        ("Codex review: findings", "Codex 審查：有發現")
        if review["findings"]
        else ("Codex review: nothing to fix", "Codex 審查：沒有要修的")
    )
    event = span(
        problem_id,
        "review",
        review["start"],
        review["end"],
        label(*words),
        review["url"],
    )
    event["outcome"] = "findings" if review["findings"] else "clean"
    return event


# ---- Codex review rounds ----

CODEX_STATE = re.compile(r"codex-review-state:v1 (\{.*?\}) -->")
CODEX_TIME = re.compile(r'datetime="([^"]+)"')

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


def codex_rounds_by_pull() -> dict[int, list[dict[str, Any]]]:
    """Every Codex review round of the round's pull requests.

    Codex edits one summary comment in place, so each round survives only in
    that comment's edit history: a "running" version, then a "completed" one. A
    round that posted findings also left a review on the same commit.
    """
    owner, name = REPOSITORY.split("/")
    rounds: dict[int, list[dict[str, Any]]] = {}
    for problem in PROBLEMS:
        if problem.pull is None:
            continue
        reply = gh_graphql(REVIEW_QUERY, owner=owner, name=name, number=problem.pull)[
            "repository"
        ]["pullRequest"]
        findings = {
            r["commit"]["oid"]: r["url"]
            for r in reply["reviews"]["nodes"]
            if (r["author"] or {}).get("login") == CODEX_LOGIN
        }
        summaries = [
            c
            for c in reply["comments"]["nodes"]
            if (c["author"] or {}).get("login") == CODEX_LOGIN
        ]
        rounds[problem.pull] = [
            {
                **one,
                "findings": one["commit"] in findings,
                "url": findings.get(one["commit"], summary["url"]),
            }
            for summary in summaries
            for one in rounds_of_summary(summary)
        ]
    return rounds


def rounds_of_summary(comment: dict[str, Any]) -> list[dict[str, Any]]:
    """Pair each "running" version of the summary comment with its "completed" one."""
    started: dict[str, datetime] = {}
    found = []
    versions = [edit["diff"] or "" for edit in comment["userContentEdits"]["nodes"]]
    for body in reversed(versions):  # GitHub lists the newest edit first.
        state, moment = CODEX_STATE.search(body), CODEX_TIME.search(body)
        if not (state and moment):
            continue
        review = json.loads(state.group(1))["code_review"]
        when = parse_time(moment.group(1)).replace(microsecond=0)
        if review["status"] == "running":
            started.setdefault(review["commit_sha"], when)
        elif review["status"] == "completed" and review["commit_sha"] in started:
            found.append(
                {
                    "commit": review["commit_sha"],
                    "start": started.pop(review["commit_sha"]),
                    "end": when,
                }
            )
    return found


# ---- Facts: usage and review findings ----


def round_facts(
    rounds: dict[int, list[dict[str, Any]]],
    coordination: list[dict[str, Any]],
    round_end: datetime,
) -> dict[str, Any]:
    """Usage quoted from the Topic's history comment, and the Codex findings."""
    return {
        "schema": "agent-round-facts/1",
        "generated": iso(round_end),
        "usage": usage_from_history(),
        "findings": findings_of_round(),
        "categories": [
            {"id": key, "label": label(*words[:2]), "about": label(*words[2:])}
            for key, words in CATEGORIES.items()
        ],
        "directionChecks": direction_checks(rounds, coordination),
    }


def usage_from_history() -> dict[str, Any]:
    """The token tables of the "本輪用量紀錄" comments, row by row, as written.

    A row's problems come from the `PR #n` it names; a row that names none is
    matched by its text in `UNASSIGNED_USAGE`. Nothing is summed except by the
    slides, and the model totals are the last comment's own words.
    """
    comments = [
        gh(f"repos/{REPOSITORY}/issues/comments/{comment_id}")
        for comment_id in USAGE_COMMENTS
    ]
    by_pull = {p.pull: p.id for p in PROBLEMS if p.pull}
    rows = []
    for comment in comments:
        for line in comment["body"].splitlines():
            row = usage_row(line, by_pull)
            if row:
                rows.append(row)
    return {
        "sources": [c["html_url"] for c in comments],
        "rows": rows,
        "models": models_total(comments[-1]["body"]),
    }


def usage_row(line: str, by_pull: dict[int, str]) -> dict[str, Any] | None:
    """One row of a usage table, or None for any other line."""
    cells = [c.strip() for c in line.strip("|").split("|")]
    if len(cells) != 3 or not cells[2].replace(",", "").isdigit():
        return None
    work, model, tokens = cells
    pulls = (
        [int(n) for n in re.findall(r"#(\d+)", work.split("（", 1)[-1])]
        if "PR" in work
        else []
    )
    problems = sorted(
        {by_pull[n] for n in pulls if n in by_pull},
        key=[p.id for p in PROBLEMS].index,
    )
    words = UNASSIGNED_USAGE.get(work)
    return {
        "problems": problems,
        "label": label(*words) if words else None,
        "model": model,
        "tokens": int(tokens.replace(",", "")),
        "as_written": work,
    }


def models_total(body: str) -> dict[str, Any]:
    """The totals the comment states: about 2.2M tokens, Opus and Sonnet shares."""
    match = re.search(
        r"合計約 ([\d.]+)M tokens：Opus 約 ([\d.]+)M，Sonnet 約 ([\d.]+)M", body
    )
    if not match:
        raise SystemExit(
            "The usage comment no longer states its totals in the expected words."
        )
    total, opus, sonnet = (float(part) for part in match.groups())
    return {"totalMillion": total, "opusMillion": opus, "sonnetMillion": sonnet}


def findings_of_round() -> list[dict[str, Any]]:
    """Codex's inline findings on the round's pull requests, with their categories."""
    found = []
    for problem in PROBLEMS:
        if problem.pull is None:
            continue
        for comment in gh(
            f"repos/{REPOSITORY}/pulls/{problem.pull}/comments?per_page=100"
        ):
            if comment["user"]["login"] != f"{CODEX_LOGIN}[bot]":
                continue
            category = FINDING_CATEGORIES.get(comment["id"])
            if category is None:
                raise SystemExit(
                    f"Classify Codex finding {comment['html_url']} in FINDING_CATEGORIES."
                )
            priority = re.search(r"!\[(P\d) Badge\]", comment["body"])
            found.append(
                {
                    "id": comment["id"],
                    "pull": problem.pull,
                    "problem": problem.id,
                    "priority": priority.group(1) if priority else None,
                    "category": category,
                    "created": iso(parse_time(comment["created_at"])),
                    "url": comment["html_url"],
                }
            )
    unknown = set(FINDING_CATEGORIES) - {f["id"] for f in found}
    if unknown:
        raise SystemExit(
            f"FINDING_CATEGORIES names comments that no longer exist: {sorted(unknown)}"
        )
    return sorted(found, key=lambda f: f["created"])


def direction_checks(
    rounds: dict[int, list[dict[str, Any]]], coordination: list[dict[str, Any]]
) -> dict[str, Any]:
    """How many Codex rounds of the motion pull request had finished at each direction check."""
    motion = next(p for p in PROBLEMS if p.issues == (DIRECTION_ISSUE,))
    asked = [
        parse_time(e["start"])
        for e in coordination
        if e["label"]["en"].startswith("Direction check")
    ]
    finished = [r["end"] for r in rounds[motion.pull]]
    return {
        "problem": motion.id,
        "afterRound": [
            sum(1 for end in finished if end <= when) for when in sorted(asked)
        ],
    }


# ---- Shared helpers and GitHub access ----


def span(  # noqa: PLR0913 - the arguments are the schema's own event fields
    problem: str,
    kind: str,
    start: datetime,
    end: datetime,
    words: dict[str, str],
    url: str,
) -> dict[str, Any]:
    """A span event of the timeline."""
    return {
        "problem": problem,
        "type": kind,
        "start": iso(start),
        "end": iso(end),
        "label": words,
        "url": url,
    }


def point(  # noqa: PLR0913 - the arguments are the schema's own event fields
    problem: str,
    kind: str,
    when: datetime,
    words: dict[str, str],
    url: str,
    *,
    milestone: bool = False,
) -> dict[str, Any]:
    """A point event of the timeline."""
    event = {
        "problem": problem,
        "type": kind,
        "start": iso(when),
        "label": words,
        "url": url,
    }
    if milestone:
        event["milestone"] = True
    return event


def label(english: str, chinese: str) -> dict[str, str]:
    """A bilingual label."""
    return {"en": english, "zh-TW": chinese}


def parse_time(value: str) -> datetime:
    """Parse GitHub's ISO 8601 timestamps, with or without fractional seconds."""
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(UTC)


def iso(moment: datetime) -> str:
    """A UTC timestamp to the second, as GitHub writes them."""
    return (
        moment.astimezone(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    )


def write_json(path: Path, data: dict[str, Any]) -> None:
    """Write one asset file, stable and readable in diffs."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )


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
