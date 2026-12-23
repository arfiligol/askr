#!/usr/bin/env python3
"""Check the hint cards of the slides in a real browser.

This script owns the browser checks for `_extensions/askr/slides-hints.html`. It
renders its own small bilingual deck, so it needs no built site, and opens it in
headless Chromium. It does not run in CI; run it by hand when the runtime, the
presenter window or the slide styles change:

    uv run --with playwright==1.57.0 playwright install chromium   # once
    uv run --with playwright==1.57.0 --with pypdfium2==5.16.0 --with pillow==13.0.0 \\
        python _scripts/check_slide_hints.py

`--outputs` also packages the deck as an offline single file and puts a hint into the
`askr-slides` artifact template, and opens both (needs npm). Requests to the CDN are
answered from pinned packages, as in `check_slide_motion.py`.

`explore` is the heart of it. It walks the running deck through every state it can reach
and tries every action in each, so no order of actions is left for a reader to find.
`promised` says what must come out, written from the guide and not from the runtime. The
other checks cover what a state does not show: place, colors, print and the outputs.

What must never happen: a card over the word it explains or outside the slide, a card
left on the next slide, a card in one window of Presenter View only, a note that can be
neither seen nor opened, or a slide more on the screen because the PDF has more pages.
"""

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, replace
from functools import reduce
from io import BytesIO
from pathlib import Path

from askr_build import ROOT
from check_slide_motion import (
    VIEWER_HOST,
    VIEWPORT,
    Check,
    build_artifact_template,
    build_portable,
    deck,
    ready_frame,
    ready_previews,
    report,
    serve,
    serve_artifact_viewer,
    touch_drag,
    wait_until,
)
from PIL import ImageChops, ImageFilter
from PIL.Image import Image
from PIL.Image import open as open_image
from playwright.sync_api import Browser, ElementHandle, Frame, Page, sync_playwright
from pypdfium2 import PdfDocument


SLIDE = {"width": 1280, "height": 720}
PLOTLY = ROOT / "slides/floating-2q1c/assets/plotly-basic-3.1.0.min.js"
LONG = " ".join(["An explanation this long does not belong on a slide."] * 30)
EQUATIONS = "\n\n".join(
    ["$$x = " + " + ".join(f"a_{{{i}}}" for i in range(24)) + "$$"] * 6
)
CORNERS = {
    "top-right": "right:48px; top:60px",
    "bottom-right": "right:48px; bottom:60px",
    "bottom-left": "left:48px; bottom:60px",
}
SAMPLE = (
    r"""---
title: "Hints"
lang: LOCALE
format:
  askr-revealjs:
    slide-level: 3
    slide-number: c
    include-before-body:
      - text: <div id="taken"></div>
    include-in-header:
      - text: |
          <link rel="alternate" hreflang="OTHER" href="other.html">
---

### Faster readout {#readout}

Readout is [3.2 times](#why-ratio){.askr-preview} faster, limited by [$\kappa$](#what-kappa){.askr-preview}.

::: {.fragment}
Later: [a hidden word](#later){.askr-preview}.
:::

| Design | Loss |
|---|---|
| Filter | [0.4 dB](#why-loss){.askr-preview} |

: Loss of the [chain](#why-loss){.askr-preview}. {#tbl-loss}

::: {#why-ratio .askr-link-summary}
Compared with the same device, without the filter. See [the source](https://example.org/).
:::

::: {#what-kappa .askr-link-summary}
The rate at which the resonator loses its photons:

$$\kappa = \omega_r / Q$$

- set by the coupler
:::

::: {#why-loss .askr-link-summary}
Measured at 6 GHz.
:::

::: {#later .askr-link-summary}
Shown by a step.
:::

::: footer
Footer
:::

### Mistakes {#mistakes}

One [right word](#right){.askr-preview} between mistakes.

::: {#right .askr-link-summary}
A note that opens.
:::

A [wrong ID](#nowhere){.askr-preview}, [a note on another slide](#why-ratio){.askr-preview}
[two notes with one ID](#twin){.askr-preview} and [an ID the page uses](#taken){.askr-preview}.

::: {#taken .askr-link-summary}
A note whose ID is taken.
:::

::: {#twin .askr-link-summary}
First twin.
:::

::: {#twin .askr-link-summary}
Second twin.
:::

::: {#orphan .askr-link-summary}
A note nobody points to.
:::

### Corners {#corners}

"""
    + "\n".join(
        f"""::: {{style="position:absolute; {position}"}}
[{name}](#note-{name}){{.askr-preview}}
:::

::: {{#note-{name} .askr-link-summary}}
Compared with the same device at the same drive power, averaged over four qubits.
:::
"""
        for name, position in CORNERS.items()
    )
    + f"""
::: {{style="position:absolute; left:600px; top:330px; width:160px"}}
[a phrase that wraps over several lines](#note-long){{.askr-preview}}
:::

::: {{#note-long .askr-link-summary}}
{LONG}
:::

### Stage {{#stage}}

:::: {{data-askr-steps=""}}
::: {{data-askr-from="1"}}
A part of a figure with [a word](#staged){{.askr-preview}}.
:::

[This word is the step.](#step){{.askr-preview .fragment}}

<div id="chart" data-askr-from="1"></div>
::::

::: {{#staged .askr-link-summary}}
Shown by a step of the figure.
:::

::: {{#step .askr-link-summary}}
Shown by its own word.
:::

### Replaced {{#replaced}}

::: {{.fragment .fade-out fragment-index=1}}
The old value, 3.
:::

::: {{.fragment fragment-index=1}}
The new value, 4.
:::

::: {{.fragment .current-visible fragment-index=2}}
Only during step two.
:::

::: {{.fragment .fade-in-then-semi-out fragment-index=3}}
The last step.
:::

### Wide {{#wide}}

::: {{style="position:absolute; right:200px; top:250px"}}
[equations](#note-wide){{.askr-preview}}
:::

::: {{#note-wide .askr-link-summary}}
{EQUATIONS}
:::
"""
)

# The open card of a deck or of one printed page, and whether it keeps its place.
CARD = """(sheet) => {
  const scope = sheet ?? document;
  const notes = [...scope.querySelectorAll("[data-askr-open]")].filter((note) => note.getClientRects().length);
  if (!notes.length) return null;
  const word = scope.querySelector("a.askr-preview[aria-expanded=true]");
  const slides = document.querySelector(".reveal .slides");
  const [card, term, slide] = [notes[0], word, sheet ?? word.closest(".scroll-page-content") ?? slides]
    .map((element) => element.getBoundingClientRect());
  const apart = card.bottom <= term.top || card.top >= term.bottom ||
    card.right <= term.left || card.left >= term.right;
  const inside = card.left >= slide.left && card.right <= slide.right &&
    card.top >= slide.top && card.bottom <= slide.bottom;
  const footer = word.closest("section").querySelector(".askr-slide-footer")?.getBoundingClientRect();
  const clear = !footer || card.bottom <= footer.top;
  return { note: notes[0].id, one: notes.length === 1, apart, inside, clear, shown: card.width > 0 };
}"""
PLACED = {key: True for key in ("one", "apart", "inside", "clear", "shown")}

# WCAG contrast of the card's text and of the dotted line, as the screen shows them.
CONTRAST = """() => {
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const luminance = (color) => {
    canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => {
      v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  const card = getComputedStyle(document.querySelector("[data-askr-open]"));
  const word = getComputedStyle(document.querySelector("#why-ratio").closest("section").querySelector("a[data-askr-hint]"));
  const slide = getComputedStyle(document.querySelector(".reveal")).backgroundColor;
  const source = getComputedStyle(document.querySelector("[data-askr-open] a"));
  return { text: ratio(card.color, card.backgroundColor), source: ratio(source.color, card.backgroundColor), dots: ratio(word.borderBottomColor, slide) };
}"""


def main() -> None:
    args = parse_arguments()
    with tempfile.TemporaryDirectory(prefix="askr-hints-") as name:
        work = Path(name)
        site = render_sample(work / "sample")
        with serve(site) as base, sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            url = f"{base}/index.html"
            checks = [scenario(browser, url) for scenario in SCENARIOS]
            if args.outputs:
                checks.append(check_offline_file(browser, site, work))
                checks.append(check_artifact(browser, work))
            browser.close()
    report(checks)


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--outputs",
        action="store_true",
        help="also check the offline file and the artifact template",
    )
    return parser.parse_args()


def render_sample(project: Path) -> Path:
    """Render the sample deck as a one-page site and return the site."""
    (project / "_extensions").mkdir(parents=True)
    shutil.copytree(ROOT / "_extensions/askr", project / "_extensions/askr")
    (project / "_quarto.yml").write_text("project:\n  type: website\n")
    for name, locale, other in (("index.qmd", "en", "zh-TW"), ("zh.md", "zh-TW", "en")):
        text = SAMPLE.replace("LOCALE", locale).replace("OTHER", other)
        (project / name).write_text(text)
    render = ["quarto", "render", "index.qmd", "--to", "askr-revealjs"]
    subprocess.run(render, cwd=project, check=True, capture_output=True)
    # A deck may have no title slide, which hides Reveal's own numbers.
    deck_html = (project / "_site/index.html").read_text(encoding="utf-8")
    before, title = deck_html.split('<section id="title-slide"', 1)
    untitled = before + title.split("</section>", 1)[1]
    (project / "_site/untitled.html").write_text(untitled, encoding="utf-8")
    return project / "_site"


# ---- Reading and driving a deck ----


def card(target: Page | Frame | ElementHandle) -> str | None:
    """Return the note on show, with what is wrong about its place if anything is."""
    seen = target.evaluate(CARD)
    if seen is None:
        return None
    wrong = [key for key, value in PLACED.items() if seen[key] != value]
    return " ".join([seen["note"], *wrong])


def word(note: str) -> str:
    return f"a[aria-controls={note}]"


def step(target: Page | Frame) -> int:
    return target.evaluate("Reveal.getIndices().f")


# ---- Every order of actions ----


@dataclass(frozen=True)
class State:
    """What a person can tell about the deck, read from the page."""

    slide: str
    step: int  # how many steps of the deck are shown; the scroll view shows them too
    view: str  # slides, overview or scroll
    open: int | None  # position of the open word in the deck
    preview: str = "none"  # the view of the presenter's preview, when there is one


@dataclass(frozen=True)
class Words:
    """The words of the deck: which are on the page, the note each opens, and its slide.

    The scroll view has all slides on one page, so a word can be used on a slide that
    is not the current one.
    """

    seen: tuple[int, ...]
    notes: tuple[str, ...]
    slides: tuple[str, ...]


Reading = tuple[State, Words, list[str]]  # and what is wrong whatever came before
Possible = Callable[[State, Words], list[str]]

READ = """() => {
  const slide = Reveal.getCurrentSlide();
  const words = [...document.querySelectorAll("a.askr-preview[data-askr-hint]")];
  const open = words.flatMap((word, i) => word.getAttribute("aria-expanded") === "true" ? [i] : []);
  return {
    state: { slide: slide.id, step: document.querySelectorAll(".slides .fragment.visible").length,
      view: Reveal.isOverview() ? "overview" : Reveal.isScrollView() ? "scroll" : "slides",
      open: open[0] ?? null },
    seen: words.flatMap((word, i) => (Reveal.isScrollView() || slide.contains(word)) && word.getClientRects().length &&
      getComputedStyle(word).visibility === "visible" ? [i] : []),
    notes: words.map((word) => word.getAttribute("aria-controls")),
    slides: words.map((word) => word.closest("section").id),
    marked: open.length,
  };
}"""


# Slide and step. The two windows tell each other through messages, so it can lag.
PLACE = """(() => { const slide = Reveal.getCurrentSlide();
  return slide.id + " " + slide.querySelectorAll(".fragment.visible").length; })"""


def read(target: Page | Frame) -> Reading:
    """Read the state, and check that the slides show exactly what it says."""
    page = target.evaluate(READ)
    state = State(**page["state"])
    words = Words(tuple(page["seen"]), tuple(page["notes"]), tuple(page["slides"]))
    faults = []
    if page["marked"] != (state.open is not None):
        faults.append(f"{page['marked']} words are marked as open")
    shown = target.evaluate(CARD)
    hidden = state.open is None or state.view == "overview"
    if hidden and shown:
        faults.append(f"shows {shown['note']}")
    elif not hidden and (not shown or shown["note"] != words.notes[state.open]):
        faults.append(f"shows {shown and shown['note']}")
    elif not hidden:
        faults += [f"is not {key}" for key in PLACED if not shown[key]]
    return state, words, faults


def promised(before: State, action: str, words: Words, after: Reading) -> int | None:
    """Return the word whose card has to be open after an action, by the guide."""
    who, what, *which = action.split()
    covered = before.view == "overview"
    covered |= who == "presenter" and before.preview == "overview"
    word = before.open
    if what == "click":
        word = None if int(which[0]) == before.open else int(which[0])
    elif what == "I" and not covered:
        start = -1 if before.open is None else before.open
        now = None if before.open is None else words.notes[before.open]
        here = (i for i in words.seen if words.slides[i] == before.slide)
        later = (i for i in here if i > start and words.notes[i] != now)
        word = next(later, None)
    elif what == "Esc" and not covered:
        word = None
    # A card stays exactly as long as its word is on the page.
    return word if word in after[1].seen else None


def explore(
    read_deck: Callable[[], Reading], act: Callable[[str], None], possible: Possible
) -> Check:
    """Try every possible action in every state the deck can reach.

    The walk goes on from where it is and takes the shortest known way to the next
    untried action.
    """
    known: dict[State, Words] = {}
    tried: dict[State, dict[str, State]] = {}
    problems: list[str] = []
    state, words, problems = read_deck()
    while len(problems) < 8:
        known[state] = words
        action = next_action(state, known, tried, possible)
        if action is None:
            break
        act(action)
        after = read_deck()
        faults = list(after[2])
        expected = promised(state, action, words, after)
        if after[0].open != expected:
            faults.append(f"word {expected} should be open")
        closing = state.open is not None and state.view != "overview"
        if action == "audience Esc" and closing and after[0].view != state.view:
            faults.append("Esc has to close the card first")
        problems += [f"{state}, {action} -> {after[0]}: {fault}" for fault in faults]
        tried.setdefault(state, {})[action] = after[0]
        state, words = after[0], after[1]
    for state, words in known.items():
        if left := set(possible(state, words)) - set(tried.get(state, {})):
            problems.append(f"{state}: no way back to try {sorted(left)}")
    size = f"{len(known)} states, {sum(map(len, tried.values()))} actions"
    return Check(size, not problems, problems)


def next_action(
    start: State,
    known: dict[State, Words],
    tried: dict[State, dict[str, State]],
    possible: Possible,
) -> str | None:
    """Return an untried action here, or the first one on the shortest way to one."""
    queue: deque[tuple[State, str | None]] = deque([(start, None)])
    passed = {start}
    while queue:
        state, first = queue.popleft()
        done = tried.get(state, {})
        for action in possible(state, known[state]):
            if action not in done:
                return first or action
        for action, after in done.items():
            if after not in passed and after in known:
                passed.add(after)
                queue.append((after, first or action))
    return None


def click_word(target: Page | Frame, position: str) -> None:
    """Click a word by its position: with the mouse where it reaches the word.

    Under the open card, and in a preview, as the Enter key does on a focused link.
    """
    spot = target.evaluate(
        """(i) => {
          const word = document.querySelectorAll("a.askr-preview[data-askr-hint]")[i];
          const box = word.getClientRects()[0];
          const spot = [box.x + box.width / 2, box.y + box.height / 2];
          if (window === top && word.contains(document.elementFromPoint(...spot))) return spot;
          word.click();
        }""",
        int(position),
    )
    if spot:
        target.mouse.click(*spot)


def check_every_order(browser: Browser, url: str) -> Check:
    """One window: words, steps, slides, the overview and the scroll view."""
    cover, first, last = "title-slide", "readout", "mistakes"
    wide, narrow = VIEWPORT, {"width": 700, "height": 900}
    shorter = {"width": 700, "height": 800}
    keys = {"I": "i", "Esc": "Escape", "O": "o", "next": "ArrowRight"}
    keys["back"] = "ArrowLeft"
    address = f"{url}?scrollActivationWidth=900#/{first}"
    with deck(browser, address, reduced=True) as (page, errors):

        def possible(state: State, words: Words) -> list[str]:
            clicks = [
                f"click {i}" for i in words.seen if words.slides[i] in (first, last)
            ]
            if state.view == "overview":
                names = ["I", "Esc", "O", f"pick {first}", f"pick {last}"]
            elif state.view == "scroll":
                names = [*clicks, "I", "widen", "resize"]
                others = {cover, first, last} - {state.slide}
                names += [f"scroll {slide}" for slide in sorted(others)]
                names += ["Esc"] if state.open is not None else []
            else:
                names = [*clicks, "I", "Esc", "O", "narrow"]
                names += ["next"] if state.slide == first else ["back"]
                names += ["back"] if state.slide == first and state.step else []
            return [f"audience {name}" for name in names]

        def act(action: str) -> None:
            what, *which = action.split()[1:]
            if what == "click":
                click_word(page, which[0])
            elif what == "pick":
                page.evaluate("(id) => document.getElementById(id).click()", which[0])
            elif what == "resize":
                same = page.viewport_size == narrow
                page.set_viewport_size(shorter if same else narrow)
                page.wait_for_timeout(120)  # Reveal rebuilds its scroll triggers
            elif what == "scroll":
                page.evaluate(
                    "(id) => document.getElementById(id).scrollIntoView()", which[0]
                )
                wait_until(
                    page, f"Reveal.getCurrentSlide().id === '{which[0]}'", timeout=5000
                )
            elif what in ("narrow", "widen"):
                # Reveal would go back to where the scroll view was left. Without that the
                # same action always has the same end; "scroll" gets to the other slides.
                page.evaluate("sessionStorage.clear()")
                page.set_viewport_size(narrow if what == "narrow" else wide)
                wait_until(
                    page, f"Reveal.isScrollView() === {str(what == 'narrow').lower()}"
                )
            else:
                page.keyboard.press(keys[what])
            page.evaluate(
                "() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))"
            )

        found = explore(lambda: read(page), act, possible)
    return Check(
        f"every order of actions in one window ({found.name})",
        found.passed and not errors,
        {"problems": found.seen, "errors": errors},
    )


def check_every_order_with_presenter(browser: Browser, url: str) -> Check:
    """Two windows: either one acts, and both show the same card."""
    first = "readout"
    keys = {"I": "i", "Esc": "Escape", "O": "o", "next": "ArrowRight"}
    keys["back"] = "ArrowLeft"
    with deck(browser, f"{url}#/{first}", reduced=True) as (page, errors):
        with page.expect_popup() as popup:
            page.click("#askr-slides-speaker")
        window = popup.value
        window.on("pageerror", lambda error: errors.append(str(error)[:200]))
        ready_previews(window, "true")
        preview, upcoming = (
            window.query_selector(f"#{name}-slide iframe").content_frame()
            for name in ("current", "upcoming")
        )

        def read_both() -> Reading:
            state, words, faults = read(page)
            # Slides reach the preview through messages; the card may not come later.
            place = page.evaluate(PLACE)
            preview.wait_for_function(f"{PLACE}() === '{place}'", timeout=8_000)
            theirs, _, their_faults = read(preview)
            faults += [f"preview: {fault}" for fault in their_faults]
            if theirs.open != state.open:
                faults.append(f"the preview has word {theirs.open} open")
            if upcoming.evaluate(CARD):
                faults.append("the preview of the next slide shows a card")
            return replace(state, preview=theirs.view), words, faults

        def possible(state: State, words: Words) -> list[str]:
            clicks = [f"click {i}" for i in words.seen]
            closes = ["Esc"] if state.open is not None else []
            actions = [f"audience {name}" for name in (*clicks, "I", *closes)]
            if state.preview == "overview":
                return actions + [f"presenter {name}" for name in ("I", "Esc", "O")]
            moves = ["next"] if state.slide == first else ["back"]
            moves += ["back"] if state.slide == first and state.step else []
            theirs = (*clicks, "I", *closes, "O", *moves)
            return actions + [f"presenter {name}" for name in theirs]

        def act(action: str) -> None:
            who, what, *which = action.split()
            place = page.evaluate(PLACE)
            if what == "click":
                click_word(page if who == "audience" else preview, which[0])
            elif who == "audience":
                page.keyboard.press(keys[what])
            else:
                window.keyboard.press(keys[what])
            if what in ("next", "back"):
                page.wait_for_function(f"{PLACE}() !== '{place}'", timeout=8_000)

        found = explore(read_both, act, possible)
    return Check(
        f"every order of actions in two windows ({found.name})",
        found.passed and not errors,
        {"problems": found.seen, "errors": errors},
    )


# ---- Scenarios ----


def check_opening(browser: Browser, url: str) -> Check:
    """Mouse, touch and keyboard open and close the same card, in any mix."""
    seen = []
    with deck(browser, f"{url}#/readout", touch=True) as (page, errors):

        def after(action: str, *arguments: object) -> None:
            target = page if "." not in action else getattr(page, action.split(".")[0])
            getattr(target, action.split(".")[-1])(*arguments)
            seen.append(card(page))

        after("click", word("why-ratio"))
        after("click", word("why-ratio"))
        after("tap", word("why-ratio"))
        after("keyboard.press", "Escape")
        overview = page.evaluate("Reveal.isOverview()")
        for _ in range(4):
            after("keyboard.press", "i")
        after("click", word("why-ratio"))
        after("keyboard.press", "i")
        after("keyboard.press", "ArrowRight")  # shows the hidden word
        page.wait_for_selector(word("later"), state="visible")
        after("keyboard.press", "i")
        after("click", word("later"))
        steps = step(page)
        after("click", word("later"))
        after("keyboard.press", "End")
        after("keyboard.press", "Home")
        after("keyboard.press", "i")
    expected = [
        *("why-ratio", None, "why-ratio", None),
        *("why-ratio", "what-kappa", "why-loss", None),
        *("why-ratio", "what-kappa", "what-kappa", "later"),
        *(None, "later", None, None, None),
    ]
    passed = (seen, overview, steps, errors) == (expected, False, 0, [])
    return Check(
        "mouse, touch and keyboard open and close cards",
        passed,
        {"seen": seen, "expected": expected, "overview": overview, "step": steps}
        | {"errors": errors},
    )


def check_step_back(browser: Browser, url: str) -> Check:
    """A card closes with its word; the overview covers it and gives it back."""
    with deck(browser, f"{url}#/readout") as (page, _):
        page.keyboard.press("ArrowRight")
        page.click(word("later"))
        opened = card(page)
        page.keyboard.press("ArrowLeft")
        wait_until(page, "!document.querySelector('[data-askr-open]')")
        page.keyboard.press("i")
        page.keyboard.press("o")
        page.wait_for_timeout(300)
        overview = [page.evaluate("Reveal.isOverview()"), card(page)]
        page.keyboard.press("i")
        overview.append(card(page))
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
        overview += [page.evaluate("Reveal.isOverview()"), card(page)]
    passed = (opened, overview) == ("later", [True, None, None, False, "why-ratio"])
    return Check(
        "a card closes with its word", passed, {"opened": opened, "overview": overview}
    )


def check_place(browser: Browser, url: str) -> Check:
    """In every corner and window size a card is on the slide and beside its word."""
    expected = [f"note-{name}" for name in (*CORNERS, "long")]
    seen = {}
    for width, height in ((1280, 776), (1920, 1080), (700, 900), (390, 780)):
        size = {"width": width, "height": height}
        with deck(browser, f"{url}#/corners", viewport=size) as (page, _):
            cards = []
            for _ in expected:
                page.keyboard.press("i")
                cards.append(card(page))
            seen[f"{width} x {height}"] = cards
    passed = all(cards == expected for cards in seen.values())
    return Check("cards stay on the slide and off their word", passed, seen)


def check_touch_scroll(browser: Browser, url: str) -> Check:
    """A finger scrolls a note that is too long; the slide and the card stay.

    A slide below makes an upward swipe a slide change anywhere else.
    """
    with deck(browser, f"{url}#/corners", touch=True) as (page, _):
        page.evaluate(
            """() => {
              const slide = Reveal.getCurrentSlide();
              const [stack, below] = [0, 1].map(() => document.createElement("section"));
              slide.before(stack);
              stack.append(slide, below);
              below.id = "below";
              Reveal.sync();
              Reveal.slide(3, 0);
            }"""
        )
        touch_drag(page, 400, 250, 0, -120)
        elsewhere = page.evaluate("Reveal.getCurrentSlide().id")
        page.evaluate("Reveal.slide(3, 0)")
        page.tap(word("note-long"))
        page.wait_for_timeout(400)  # a drag at once would be a double tap
        box = page.locator("#note-long").bounding_box()
        middle = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        touch_drag(page, *middle, 0, -120)
        scrolled = page.evaluate("document.querySelector('#note-long').scrollTop")
        touch_drag(page, *middle, 200)
        seen = {"elsewhere": elsewhere, "scrolled": scrolled, "card": card(page)}
        seen["slide"] = page.evaluate("Reveal.getCurrentSlide().id")
    passed = scrolled > 50 and seen == {
        "elsewhere": "below",
        "scrolled": scrolled,
        "card": "note-long",
        "slide": "corners",
    }
    return Check("a finger scrolls a long note", passed, seen)


def check_late_layout(browser: Browser, url: str) -> Check:
    """A card opened before the deck has a layout is placed once it has one.

    The preview of a presenter window can still be loading when it is told to show the
    card that is already open for the audience.
    """
    with deck(browser, f"{url}#/readout") as (page, errors):
        slides = "document.querySelector('.reveal .slides').style.display"
        page.evaluate(f"{slides} = 'none'; AskrHints.show(0); {slides} = ''")
        page.set_viewport_size({"width": 900, "height": 600})
        wait_until(
            page,
            "!!document.querySelector('[data-askr-open]')?.style.left",
            timeout=5000,
        )
        seen = card(page)
    passed = seen == "why-ratio" and not errors
    return Check(
        "a card waits for the layout", passed, {"card": seen, "errors": errors}
    )


def check_palettes(browser: Browser, url: str) -> Check:
    """Text and dots can be read in every palette, light and dark."""
    seen = {}
    with deck(browser, f"{url}#/readout") as (page, _):
        page.keyboard.press("i")
        palettes = page.evaluate(
            "[...document.querySelectorAll('.askr-slides-palette-control option')].map(o => o.value)"
        )
        for palette in palettes:
            for mode in ("light", "dark"):
                page.evaluate(
                    "([p, m]) => Object.assign(document.documentElement.dataset, {askrPalette: p, askrTheme: m})",
                    [palette, mode],
                )
                page.hover("[data-askr-open] a")
                page.wait_for_timeout(250)  # colors fade for 0.18 s
                seen[f"{palette} {mode}"] = page.evaluate(CONTRAST)
    passed = len(seen) == 8 and all(
        min(ratio["text"], ratio["source"]) >= 4.5 and ratio["dots"] >= 3
        for ratio in seen.values()
    )
    return Check("cards and dotted lines are readable in 8 themes", passed, seen)


def check_mistakes(browser: Browser, url: str) -> Check:
    """A word without its note looks like a plain link; a note without a word stays."""
    warnings = []
    with deck(browser, f"{url}#/readout") as (page, _):
        page.on("console", lambda message: warnings.append(message.text))
        page.reload()
        wait_until(page, "!!window.AskrHints && Reveal.isReady()")
        page.evaluate("Reveal.slide(2)")
        page.keyboard.press("i")
        seen = page.evaluate(
            """() => ({ marked: document.querySelectorAll("#mistakes [data-askr-hint]").length,
                        notes: [...document.querySelectorAll("#mistakes .askr-link-summary")]
                          .filter((note) => note.getBoundingClientRect().height > 0).length,
                        open: document.querySelectorAll("[data-askr-open]").length })"""
        )
    named = [text for text in warnings if "needs one .askr-link-summary" in text]
    passed = seen == {"marked": 1, "notes": 5, "open": 1} and len(named) == 4
    return Check("mistakes stay visible", passed, seen | {"warnings": named})


# What the sample deck prints: slide, number in the corner, steps shown, open note. A note
# follows the first page that shows its word, as in a talk. The long one needs so much of
# the page that it lies over its word.
EVERY_STEP = """
title-slide - 0 -
readout 2 0 -
readout 2 0 why-ratio
readout 2 0 what-kappa
readout 2 0 why-loss
readout 2 1 -
readout 2 1 later
mistakes 3 0 -
mistakes 3 0 right
corners 4 0 -
corners 4 0 note-top-right
corners 4 0 note-bottom-right
corners 4 0 note-bottom-left
corners 4 0 note-long apart
stage 5 0 -
stage 5 1 -
stage 5 1 staged
stage 5 1 step
replaced 6 0 -
replaced 6 2 -
replaced 6 3 -
replaced 6 4 -
wide 7 0 -
wide 7 0 note-wide
""".split("\n")[1:-1]
ONE_PER_SLIDE = """
title-slide - 0 -
readout 2 1 -
mistakes 3 0 -
corners 4 0 -
stage 5 1 -
replaced 6 4 -
wide 7 0 -
""".split("\n")[1:-1]


def printed(target: Page) -> list[str]:
    """Say what a reader sees on each printed page, once the pages are there."""
    wait_until(target, "document.querySelectorAll('.pdf-page').length > 0")
    target.wait_for_timeout(500)
    place = """(page) => [page.querySelector("section").id,
      [...page.querySelectorAll(".slide-number, .askr-slide-page-number")].filter((number) =>
        number.getClientRects().length).map((number) => number.textContent).join("+") || "-",
      page.querySelectorAll(".fragment.visible").length].join(" ")"""
    cut = """(page) => [...page.querySelectorAll("[data-askr-open]")].some((note) =>
      note.scrollHeight > note.clientHeight || note.scrollWidth > note.clientWidth) ? " cut off" : \"\""""
    return [
        f"{sheet.evaluate(place)} {card(sheet) or '-'}{sheet.evaluate(cut)}"
        for sheet in target.query_selector_all(".pdf-page")
    ]


def print_menu(window: Page) -> dict[str, list[str]]:
    """Open both print links of a presenter window and say what they print."""
    # Not a mouse click: without its stylesheet, which the checks keep off, the window overlaps.
    window.evaluate("document.querySelector('#askr-presenter-files-toggle').click()")
    seen = {}
    for link in window.query_selector_all("a.askr-presenter-files-pdf"):
        sheet = window.context.new_page()
        sheet.goto(link.evaluate("(link) => link.href"))
        seen[link.inner_text()] = printed(sheet)
        sheet.close()
    return seen


PRINT_MENU = {
    "Print / PDF: every step and explanation": EVERY_STEP,
    "Print / PDF: one page per slide": ONE_PER_SLIDE,
}


def difference(one: Image, two: Image, near: int, more_than: int) -> str | None:
    """Say where two pictures differ by more than an amount of color.

    `near` allows for the same edge drawn up to so many pixels away.
    """
    parts = []
    for picture, other in ((one, two), (two, one)):
        darkest = other.filter(ImageFilter.MinFilter(2 * near + 1))
        lightest = other.filter(ImageFilter.MaxFilter(2 * near + 1))
        parts.append(ImageChops.subtract(darkest, picture))
        parts.append(ImageChops.subtract(picture, lightest))
    channels = [channel for part in parts for channel in part.split()]
    most = reduce(ImageChops.lighter, channels)
    box = most.point(lambda amount: 255 * (amount > more_than)).getbbox()
    return box and f"differs in x {box[0]}-{box[2]}, y {box[1]}-{box[3]}"


def picture_of(png: bytes) -> Image:
    return open_image(BytesIO(png)).convert("RGB")


SHOW = """([slide, steps, note]) => {
  AskrHints.close();
  Reveal.slide(Reveal.getIndices(document.getElementById(slide)).h, 0, -1);
  while (Reveal.getCurrentSlide().querySelectorAll(".fragment.visible").length < steps) Reveal.nextFragment();
  const words = [...document.querySelectorAll("a[data-askr-hint]")];
  if (note !== "-") AskrHints.show(words.findIndex((word) => word.getAttribute("aria-controls") === note));
}"""
CHART = (
    "Plotly.newPlot('chart', [{ type: 'bar', y: [3, 1] }], { width: 500, height: 260 })"
)


def check_pages_are_the_screen(browser: Browser, url: str) -> Check:
    """The real PDF shows what the screen shows in the same state, page by page.

    So nothing on a page can be missing, doubled, covered or one step off, whatever it is.
    Two comparisons lead from one to the other: the PDF with the page it was made from,
    where letters and thin lines are drawn a little differently, and that page with the
    screen, where nothing may differ. Only a note that scrolls on the screen is left out
    of the second one, because print shows all of it. A real chart draws late in both
    decks, after the pages were made.
    """
    scrolls = ("note-long", "note-wide")
    faults, pages = [], {}
    forms = {"true": EVERY_STEP, "false": ONE_PER_SLIDE}
    for form, lines in forms.items():
        address = f"{url}?print-pdf&pdfPageHeightOffset=0&pdfSeparateFragments={form}"
        with deck(browser, address) as (page, errors):
            printed(page)
            page.add_script_tag(path=PLOTLY)
            page.evaluate(CHART)
            pdf = PdfDocument(
                page.pdf(prefer_css_page_size=True, print_background=True)
            )
            sheets = page.query_selector_all(".pdf-page")
            pages[form] = [picture_of(sheet.screenshot()) for sheet in sheets]
            faults += errors
        if not len(pdf) == len(pages[form]) == len(lines):
            faults.append(f"the PDF has {len(pdf)} pages, not {len(lines)}")
        for line, sheet, picture in zip(lines, pdf, pages[form], strict=False):
            in_pdf = sheet.render(scale=96 / 72).to_pil().convert("RGB")
            if where := difference(in_pdf, picture, near=1, more_than=100):
                faults.append(f"{line} (every step: {form}): the PDF {where}")
    size = {"width": 1280, "height": 776}  # the toolbar takes 56
    with deck(browser, url, viewport=size, reduced=True) as (page, errors):
        page.add_script_tag(path=PLOTLY)
        page.evaluate(SHOW, ["stage", 1, "-"])
        page.evaluate(CHART)
        for form, lines in forms.items():
            if form == "false":
                plain = "a[data-askr-hint] { border-color: transparent !important; }"
                page.add_style_tag(content=plain)
            for line, picture in zip(lines, pages[form], strict=False):
                slide, _, steps, note, *_ = line.split()
                if note in scrolls:
                    continue
                page.evaluate(SHOW, [slide, int(steps), note])
                page.wait_for_timeout(300)
                screen = picture_of(page.screenshot(clip={"x": 0, "y": 0} | SLIDE))
                if where := difference(picture, screen, near=0, more_than=24):
                    faults.append(f"{line} (every step: {form}): the page {where}")
        faults += errors
    return Check("the PDF is the screen", not faults, faults)


def check_print(browser: Browser, url: str) -> Check:
    """Print has a page for all that a talk can show, or one page per slide without notes.

    The deck on the screen keeps its slides either way.
    """
    seen, faults = {}, []
    slides = (
        "[...document.querySelectorAll('.slides section')].map((slide) => slide.id)"
    )
    with deck(browser, url) as (page, errors):
        seen["screen"] = page.evaluate(slides)
        faults += errors
    with deck(browser, f"{url}?print-pdf") as (page, errors):
        seen["every step"] = printed(page)
        faults += errors
    with deck(browser, f"{url.replace('index', 'untitled')}?print-pdf") as (page, _):
        seen["without a title slide"] = printed(page)
    with deck(browser, f"{url}?print-pdf&pdfSeparateFragments=false") as (page, errors):
        seen["one per slide"] = printed(page)
        seen["traces of notes"] = page.evaluate(
            """() => [...document.querySelectorAll("a[data-askr-hint], [data-askr-card]")]
                 .filter((element) => element.getClientRects().length && (element.matches("[data-askr-card]") ||
                   getComputedStyle(element).borderBottomStyle !== "none")).map((element) => element.outerHTML)"""
        )
        faults += errors
    expected = {
        "screen": [line.split()[0] for line in ONE_PER_SLIDE],
        "every step": EVERY_STEP,
        "without a title slide": [
            re.sub(r" (\d)", lambda number: f" {int(number[1]) - 1}", line, count=1)
            for line in EVERY_STEP[1:]
        ],
        "one per slide": ONE_PER_SLIDE,
        "traces of notes": [],
    }
    passed = seen == expected and not faults
    return Check(
        "print has a page for every step and note, or one per slide",
        passed,
        {key: seen[key] for key in seen if seen[key] != expected[key]}
        | {"errors": faults},
    )


def check_scroll_view(browser: Browser, url: str) -> Check:
    """In Reveal's scroll view a card opens on any slide in the window.

    The compact layout shows two slides at once. A card scrolls with its slide and stays
    until it is closed.
    """
    compact = f"{url}?view=scroll&scrollLayout=compact&scrollSnap=false#/readout"
    window = {"width": 700, "height": 900}
    seen = []
    with deck(browser, compact, viewport=window) as (page, errors):

        def note_after(action: str) -> None:
            page.wait_for_timeout(400)
            current = page.evaluate("Reveal.getCurrentSlide().id")
            seen.append(f"{action}: {card(page)}, on {current}")

        page.wait_for_timeout(600)
        scroll = (
            "(id) => document.getElementById(id).scrollIntoView({ block: 'center' })"
        )
        page.evaluate(scroll, "mistakes")
        note_after("start")
        page.mouse.click(*middle_of(page, word("right")))
        note_after("click")
        page.mouse.click(*middle_of(page, word("note-top-right")))
        note_after("click on the slide below")
        page.evaluate(scroll, "stage")
        note_after("scroll away")
        page.evaluate(scroll, "mistakes")
        note_after("scroll back")
        page.keyboard.press("Escape")
        note_after("Esc")
    expected = [
        "start: None, on mistakes",
        "click: right, on mistakes",
        "click on the slide below: note-top-right, on mistakes",
        "scroll away: note-top-right, on stage",
        "scroll back: note-top-right, on mistakes",
        "Esc: None, on mistakes",
    ]
    return Check(
        "scroll view", seen == expected and not errors, {"seen": seen, "errors": errors}
    )


def middle_of(page: Page, selector: str) -> tuple[float, float]:
    """Return where to click an element without scrolling to it."""
    box = page.locator(selector).bounding_box()
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def check_presenter(browser: Browser, url: str) -> Check:
    """Either window opens and closes the card in both; the next slide shows none."""
    with deck(browser, f"{url}#/readout") as (page, errors):
        page.click(word("why-ratio"))  # open before the presenter window exists
        with page.expect_popup() as popup:
            page.click("#askr-slides-speaker")
        window = popup.value
        window.on("pageerror", lambda error: errors.append(str(error)[:200]))
        ready_previews(window, "true")
        seen, expected = drive_presenter(page, window, page)
        seen["print menu"], expected["print menu"] = print_menu(window), PRINT_MENU
        page.keyboard.press("i")
        window.close()
        page.wait_for_timeout(500)
        page.keyboard.press("Escape")
        seen["Esc after closing the presenter"] = card(page)
        expected["Esc after closing the presenter"] = None
    return Check(
        "both presenter windows show the same card",
        seen == expected and not errors,
        {
            key: {"seen": seen[key], "expected": expected[key]}
            for key in seen
            if seen[key] != expected[key]
        }
        | {"errors": errors},
    )


def drive_presenter(
    page: Page, window: Page, audience: Page | Frame
) -> tuple[dict, dict]:
    """Use both windows in turn; return what each step showed and should show."""
    current = window.query_selector("#current-slide iframe").content_frame()
    upcoming = window.query_selector("#upcoming-slide iframe").content_frame()
    seen, expected = {}, {}

    def after(step_name: str, note: str | None) -> None:
        both = f"(document.querySelector('[data-askr-open]')?.id ?? null) === {'null' if note is None else repr(note)}"
        for target in (audience, current):
            target.wait_for_function(both, timeout=8_000)
        seen[step_name] = (card(audience), card(current), card(upcoming))
        expected[step_name] = (note, note, None)

    after("open before the presenter window", "why-ratio")
    window.keyboard.press("o")
    current.wait_for_function("Reveal.isOverview()")
    window.keyboard.press("i")  # the presenter could not see the next card
    window.keyboard.press("Escape")
    current.wait_for_function("!Reveal.isOverview()")
    after("back from the presenter's overview", "why-ratio")
    window.keyboard.press("i")
    after("I in the presenter window", "what-kappa")
    window.keyboard.press("Escape")
    after("Esc in the presenter window", None)
    current.click(word("why-loss"))
    after("click in the preview", "why-loss")
    window.keyboard.press("i")
    after("I after a click in the preview", None)
    audience.click(word("why-ratio"))
    after("click in the audience window", "why-ratio")
    current.click(word("why-ratio"))
    after("click the open word in the preview", None)
    page.keyboard.press("i")
    after("I in the audience window", "why-ratio")
    current.click(word("why-ratio"))
    window.keyboard.press("ArrowRight")  # an arrow still works after a click
    window.keyboard.press("ArrowRight")
    audience.wait_for_function("Reveal.getCurrentSlide().id === 'mistakes'")
    after("next slide", None)
    window.keyboard.press("ArrowLeft")
    audience.wait_for_function("Reveal.getCurrentSlide().id === 'readout'")
    after("back", None)
    return seen, expected


# ---- The other outputs ----


def check_offline_file(browser: Browser, site: Path, work: Path) -> Check:
    """The offline single file behaves the same, Presenter View included."""
    sources = {
        "en": work / "sample/index.qmd",
        "zh-TW": work / "sample/zh.md",
    }
    file = build_portable(site, work / "portable", sources)
    context = browser.new_context(viewport=VIEWPORT, offline=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)[:200]))
    page.goto(file.as_uri())
    frame = ready_frame(page)
    frame.evaluate("Reveal.slide(1)")
    frame.click(word("why-ratio"))
    with page.expect_popup() as popup:
        frame.click("#askr-slides-speaker")
    window = popup.value
    window.on("pageerror", lambda error: errors.append(str(error)[:200]))
    ready_previews(window, "true")
    seen, expected = drive_presenter(page, window, frame)
    seen["print menu"], expected["print menu"] = print_menu(window), PRINT_MENU
    context.close()
    return Check(
        "offline single file",
        seen == expected and not errors,
        {key: (seen[key], expected[key]) for key in seen if seen[key] != expected[key]}
        | {"errors": errors},
    )


def check_artifact(browser: Browser, work: Path) -> Check:
    """The published package gives a hand-written HTML deck the same cards."""
    page_file = build_artifact_template(work / "artifact")
    slide = """<section id="hint" class="slide level3 askr-html-slide"><h3>Hint</h3>
      <p>Readout is <a class="askr-preview" href="#why">3.2 times</a> faster.</p>
      <div id="why" class="askr-link-summary"><p>Without the filter.</p></div></section>"""
    html = page_file.read_text(encoding="utf-8")
    start = html.index("<section ")
    page_file.write_text(html[:start] + slide + html[start:], encoding="utf-8")
    context = browser.new_context(viewport=VIEWPORT)
    requests: dict = {"stray requests": [], "loaded from": set()}
    serve_artifact_viewer(context, page_file, page_file.parent, requests)
    page = context.new_page()
    page.goto(VIEWER_HOST)
    frame = ready_frame(page)
    frame.evaluate("Reveal.slide(Reveal.getIndices(document.getElementById('hint')).h)")
    seen = [card(frame)]
    frame.click(word("why"))
    seen.append(card(frame))
    page.keyboard.press("i")
    seen.append(card(frame))
    page.keyboard.press("i")
    seen.append(card(frame))
    context.close()
    return Check(
        "artifact in a sandboxed viewer", seen == [None, "why", None, "why"], seen
    )


SCENARIOS = [
    check_every_order,
    check_every_order_with_presenter,
    check_opening,
    check_step_back,
    check_place,
    check_touch_scroll,
    check_late_layout,
    check_palettes,
    check_mistakes,
    check_print,
    check_pages_are_the_screen,
    check_scroll_view,
    check_presenter,
]


if __name__ == "__main__":
    sys.exit(main())
