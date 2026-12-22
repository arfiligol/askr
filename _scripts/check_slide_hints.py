#!/usr/bin/env python3
"""Check the hint cards of the slides in a real browser.

This script owns the browser checks for `_extensions/askr/slides-hints.html`. It
renders its own small bilingual deck, so it needs no built site, and opens it in
headless Chromium. It does not run in CI; run it by hand when the runtime, the
presenter window or the slide styles change:

    uv run --with playwright==1.57.0 playwright install chromium   # once
    uv run --with playwright==1.57.0 python _scripts/check_slide_hints.py

`--outputs` also packages the deck as an offline single file and puts a hint into the
`askr-slides` artifact template, and opens both (needs npm). Requests to the CDN are
answered from pinned packages, as in `check_slide_motion.py`.

What must never happen: a card over the word it explains or outside the slide, a card
left on the next slide, a card in one window of Presenter View only, or a note that
can be neither seen nor opened.
"""

import argparse
import shutil
import subprocess
import sys
import tempfile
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
from playwright.sync_api import Browser, Frame, Page, sync_playwright


LONG = " ".join(["An explanation this long does not belong on a slide."] * 30)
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
"""
)

# The open card of a deck, and whether it keeps its place.
CARD = """() => {
  const notes = [...document.querySelectorAll("[data-askr-open]")].filter((note) => note.getClientRects().length);
  if (!notes.length) return null;
  const word = document.querySelector("a.askr-preview[aria-expanded=true]");
  const [card, term, slide] = [notes[0], word, document.querySelector(".reveal .slides")]
    .map((element) => element.getBoundingClientRect());
  const apart = card.bottom <= term.top || card.top >= term.bottom ||
    card.right <= term.left || card.left >= term.right;
  const inside = card.left >= slide.left && card.right <= slide.right &&
    card.top >= slide.top && card.bottom <= slide.bottom;
  return { note: notes[0].id, one: notes.length === 1, apart, inside, shown: card.width > 0 };
}"""
PLACED = {"one": True, "apart": True, "inside": True, "shown": True}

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
    return project / "_site"


# ---- Reading and driving a deck ----


def card(target: Page | Frame) -> str | None:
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
    passed = seen == {"marked": 0, "notes": 4, "open": 0} and len(named) == 4
    return Check("mistakes stay visible", passed, seen | {"warnings": named})


def check_print(browser: Browser, url: str) -> Check:
    """In print every note is on its page, after its word, and hides nothing."""
    with deck(browser, f"{url}?print-pdf") as (page, errors):
        wait_until(page, "document.querySelectorAll('.pdf-page').length > 0")
        notes = page.evaluate(
            """() => [...document.querySelectorAll(".askr-link-summary")].map((note) => {
                 const box = note.getBoundingClientRect(), sheet = note.closest(".pdf-page").getBoundingClientRect();
                 const footer = note.closest("section").querySelector(".askr-slide-footer")?.getBoundingClientRect();
                 return { id: note.id, text: note.textContent.trim().slice(0, 22), shown: box.height > 0,
                   onPage: box.top >= sheet.top && box.bottom <= sheet.bottom + 1,
                   clear: !footer || box.bottom <= footer.top || box.top >= footer.bottom }; })"""
        )
    terms = {note["id"]: note["text"] for note in notes}
    passed = (
        len(notes) == 12
        and all(note["shown"] and note["onPage"] and note["clear"] for note in notes)
        and terms["why-ratio"].startswith("3.2 times: Compared")
        and terms["orphan"].startswith("A note nobody")
        and not errors
    )
    return Check("print keeps every note", passed, {"notes": notes, "errors": errors})


def check_scroll_view(browser: Browser, url: str) -> Check:
    """In Reveal's scroll view a card opens on the slide in view."""
    with deck(browser, f"{url}?view=scroll#/readout") as (page, errors):
        page.wait_for_timeout(600)
        page.click(word("why-ratio"))
        seen = page.evaluate(
            """() => { const note = document.querySelector("[data-askr-open]"); if (!note) return null;
                 const box = note.getBoundingClientRect(), word = document.querySelector("a[aria-expanded=true]").getBoundingClientRect();
                 return { note: note.id, beside: box.top >= word.bottom && box.top - word.bottom < 30, wide: box.width > 100 }; }"""
        )
    passed = seen == {"note": "why-ratio", "beside": True, "wide": True} and not errors
    return Check("scroll view", passed, {"seen": seen, "errors": errors})


def check_leaving_scroll_view(browser: Browser, url: str) -> Check:
    """Reveal rebuilds the slides: no card comes back, and words still open their notes."""
    wide, narrow = VIEWPORT, {"width": 700, "height": 900}
    with deck(browser, f"{url}?scrollActivationWidth=900#/readout") as (page, errors):
        page.keyboard.press("i")
        seen = [card(page)]
        page.set_viewport_size(narrow)
        wait_until(page, "Reveal.isScrollView()")
        seen.append(card(page))
        page.set_viewport_size(wide)
        wait_until(page, "!Reveal.isScrollView()")
        page.wait_for_timeout(300)
        seen.append(card(page))
        page.click(word("why-loss"))
        seen.append(card(page))
        page.keyboard.press("Escape")
        page.keyboard.press("i")
        seen.append(card(page))
    passed = seen == ["why-ratio", None, None, "why-loss", "why-ratio"] and not errors
    return Check("leaving scroll view", passed, {"seen": seen, "errors": errors})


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
    check_opening,
    check_step_back,
    check_place,
    check_touch_scroll,
    check_late_layout,
    check_palettes,
    check_mistakes,
    check_print,
    check_scroll_view,
    check_leaving_scroll_view,
    check_presenter,
]


if __name__ == "__main__":
    sys.exit(main())
