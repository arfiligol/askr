#!/usr/bin/env python3
"""Check the slide motion runtime and the timeline in a real browser.

This script owns the browser checks for `_extensions/askr/slides-motion.html`
and `slides-timeline.html`. It serves a rendered `_site`, opens the examples
deck `slides/motion-examples/` in headless Chromium, and checks each
lifecycle promise of `slides/authoring-motion.qmd` through Reveal's own entry
points. It does not run in CI; run it by hand after `quarto render`:

    uv run --with playwright==1.57.0 playwright install chromium   # once
    uv run --with playwright==1.57.0 python _scripts/check_slide_motion.py

`--portable` also packages the bilingual examples deck with the documented
offline commands (Quarto and npm needed) and opens it from `file://`.
Each check prints PASS or FAIL with what it saw; any FAIL exits with 1.
"""

import argparse
import functools
import http.server
import json
import subprocess
import sys
import tempfile
import threading
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from askr_build import ROOT
from playwright.sync_api import Browser, Page, sync_playwright


DECK = "slides/motion-examples/index.html"
DECK_ZH = "zh-TW/slides/motion-examples/index.html"
SLIDER_DECK = "slides/floating-2q1c/slides.html"
SLIDER_PORTABLE = "slides/assets/floating-2q1c-portable-preview.html"
SLIDER = "#regional-mixing-angle"
DECK_MATH = SLIDER_DECK
VIEWPORT = {"width": 1280, "height": 776}

# Counts requestAnimationFrame calls, so a check can tell a running loop (about
# one call per frame) from a still figure (none).
COUNT_FRAMES = """
window.__frames = 0;
const nativeFrame = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (callback) => { window.__frames += 1; return nativeFrame(callback); };
"""

# Changes Reveal's configuration, and optionally the slides, right before the
# deck's own Reveal.initialize() runs. Reveal reads print and scroll-view
# settings only at start, so this is the only way to reach those views.
RECONFIGURE = """
const extra = %s;
const addCues = %s;
let reveal;
Object.defineProperty(window, "Reveal", { configurable: true, get: () => reveal, set(value) {
  reveal = value;
  const initialize = value.initialize.bind(value);
  value.initialize = (options) => {
    for (const [slide, count] of Object.entries(addCues)) {
      for (let i = 0; i < count; i += 1) {
        const cue = document.createElement("div");
        cue.className = "fragment askr-cue";
        document.getElementById(slide).append(cue);
      }
    }
    return initialize({ ...options, ...extra });
  };
} });
"""

STATE = """() => ({
  slide: Reveal.getCurrentSlide()?.id ?? null,
  figures: Object.fromEntries([...document.querySelectorAll('[data-askr-motion]')].map(e => [e.dataset.askrMotion, e.dataset.askrMotionState ?? null])),
  layouts: document.querySelectorAll('.askr-timeline-layout').length,
  phasors: document.querySelectorAll('[data-askr-motion=phasor] svg').length,
  playhead: document.querySelector('[data-askr-motion=askr-timeline]')?.dataset.playhead ?? null
})"""

FRAME_RATE = """async () => { const a = window.__frames; await new Promise(r => setTimeout(r, 700)); return window.__frames - a; }"""

# A figure that records what it saw while it was being built and redrawn.
PROBE = """(slide) => {
  const host = document.createElement('div');
  host.dataset.askrMotion = 'probe';
  host.id = 'probe';
  document.getElementById(slide).append(host);
  AskrMotion.define('probe', (element, ctx) => {
    const paint = (why) => {
      element.dataset.painted = ctx.color('hl-1');
      element.dataset.calls = (element.dataset.calls ? element.dataset.calls + ',' : '') + why;
    };
    element.dataset.stillAtBuild = String(ctx.still);
    paint('build');
    return { redraw: () => paint('redraw') };
  });
}"""


@dataclass
class Check:
    """One scenario's outcome: what was expected held, and what was seen."""

    name: str
    passed: bool
    seen: object


def main() -> None:
    args = parse_arguments()
    site = args.site.resolve()
    require_rendered(site)
    with serve(site) as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        checks = [run(browser, base) for run in SCENARIOS]
        if args.portable:
            checks.append(check_portable_offline(browser, site))
            if site.name == "_site":
                checks.append(check_slider_swipe_portable(browser, site))
            else:
                print(
                    f"SKIP  portable slider check: {site} is not a checkout's _site, "
                    "so the 2Q1C file cannot be rebuilt next to it"
                )
        browser.close()
    report(checks)


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--site",
        type=Path,
        default=ROOT / "_site",
        help="rendered site (default: _site)",
    )
    parser.add_argument(
        "--portable",
        action="store_true",
        help="also package the examples deck and open it offline",
    )
    return parser.parse_args()


def require_rendered(site: Path) -> None:
    for page in dict.fromkeys((DECK, DECK_ZH, SLIDER_DECK, DECK_MATH)):
        if not (site / page).is_file():
            raise SystemExit(f"Missing {site / page}. Run `quarto render` first.")


@contextmanager
def serve(site: Path):
    """Serve the site on a free local port for the length of the block."""

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args: object) -> None:
            pass

    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Quiet, directory=str(site))
    )
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()


# ---- Opening a deck ----


@contextmanager
def deck(
    browser: Browser,
    url: str,
    *,
    reduced: bool = False,
    touch: bool = False,
    viewport: dict | None = None,
    init: str | None = None,
):
    """Open a deck and yield (page, errors); errors collects console errors and page errors."""
    context = browser.new_context(
        viewport=viewport or VIEWPORT,
        reduced_motion="reduce" if reduced else "no-preference",
        has_touch=touch,
    )
    context.add_init_script(COUNT_FRAMES)
    if init:
        context.add_init_script(init)
    page = context.new_page()
    errors: list[str] = []
    page.on(
        "console",
        lambda message: (
            errors.append(message.text[:200]) if message.type == "error" else None
        ),
    )
    page.on("pageerror", lambda error: errors.append(str(error)[:200]))
    page.goto(url)
    # A busy machine loads a deck slowly; wait longer than Playwright's 30 s default.
    page.wait_for_function("window.Reveal && Reveal.isReady()", timeout=120_000)
    page.wait_for_timeout(800)
    try:
        yield page, errors
    finally:
        context.close()


def reconfigure(extra: dict, add_cues: dict | None = None) -> str:
    return RECONFIGURE % (json.dumps(extra), json.dumps(add_cues or {}))


def go(page: Page, slide: str) -> None:
    page.evaluate(
        f"Reveal.slide(Reveal.getIndices(document.getElementById('{slide}')).h, 0, -1)"
    )
    page.wait_for_timeout(500)


def state(page: Page) -> dict:
    return page.evaluate(STATE) | {"frames": page.evaluate(FRAME_RATE)}


def playhead(page: Page) -> float:
    return float(
        page.get_attribute("[data-askr-motion=askr-timeline]", "data-playhead")
    )


# ---- Scenarios ----


def check_still_at_build(browser: Browser, base: str) -> Check:
    """ctx.still is already right while the factory runs, in every still view."""
    seen = {}
    for view, query, reduced in (
        ("normal", "", False),
        ("print", "?print-pdf", False),
        ("reduced", "", True),
    ):
        with deck(browser, f"{base}/{DECK}{query}#/step-stage", reduced=reduced) as (
            page,
            _,
        ):
            page.wait_for_timeout(1500)
            page.evaluate(PROBE, "scripted-figure")
            if view != "print":
                go(page, "scripted-figure")
            seen[view] = page.get_attribute("#probe", "data-still-at-build")
    with deck(browser, f"{base}/{DECK}#/scripted-figure") as (page, _):
        with page.expect_popup() as popup:
            page.click("#askr-slides-speaker")
        popup.value.wait_for_timeout(4000)
        for index, frame in enumerate(popup.value.frames[1:]):
            frame.evaluate(PROBE, "scripted-figure")
            seen[f"preview {index + 1}"] = frame.get_attribute(
                "#probe", "data-still-at-build"
            )
    expected = {
        "normal": "false",
        "print": "true",
        "reduced": "true",
        "preview 1": "true",
        "preview 2": "true",
    }
    return Check("ctx.still is set before the factory runs", seen == expected, seen)


def check_redraw_after_theme_change(browser: Browser, base: str) -> Check:
    """A figure off its slide during a palette change redraws once on return."""
    with deck(browser, f"{base}/{DECK}?theme=spring-glass&mode=light#/step-stage") as (
        page,
        _,
    ):
        page.evaluate(PROBE, "scripted-figure")
        go(page, "scripted-figure")
        go(page, "step-stage")
        page.select_option("#askr-slides-palette", "tech-slate")
        go(page, "scripted-figure")
        returned = {
            "painted": page.get_attribute("#probe", "data-painted"),
            "calls": page.get_attribute("#probe", "data-calls"),
        }
        go(page, "step-stage")
        go(page, "scripted-figure")
        again = page.get_attribute("#probe", "data-calls")
        token = page.evaluate(
            "getComputedStyle(document.documentElement).getPropertyValue('--askr-slide-hl-1').trim()"
        )
    seen = {"after return": returned, "after a second return": again, "hl-1 now": token}
    return Check(
        "redraw() runs on re-entry after an off-slide theme change",
        returned == {"painted": token, "calls": "build,redraw"}
        and again == "build,redraw",
        seen,
    )


def check_contents_leave_and_return(browser: Browser, base: str) -> Check:
    """Leaving through Contents stops a figure; returning replays it."""
    with deck(browser, f"{base}/{DECK}#/scripted-figure") as (page, errors):

        def jump(title: str) -> dict:
            page.click("#askr-slides-menu")
            page.wait_for_timeout(300)
            page.locator(
                "#askr-slides-contents a.askr-slides-item-link", has_text=title
            ).first.click()
            page.wait_for_timeout(2500)
            return state(page)

        on_phasor = state(page)
        on_timeline = jump("Two problems")
        on_stage = jump("Energy moves")
        back = jump("Two problems")
    passed = (
        on_phasor["figures"]["phasor"] == "running"
        and on_timeline["figures"] == {"phasor": "stopped", "askr-timeline": "running"}
        and on_stage["frames"] == 0
        and float(back["playhead"]) < float(on_timeline["playhead"])
        and not errors
    )
    return Check(
        "Contents jumps stop figures and replay them",
        passed,
        {
            "phasor": on_phasor,
            "timeline": on_timeline,
            "stage": on_stage,
            "back": back,
            "errors": errors,
        },
    )


def check_live_recolour(browser: Browser, base: str) -> Check:
    """Highlight colours follow every palette and mode while the deck runs."""
    seen = []
    with deck(
        browser, f"{base}/{DECK}?theme=spring-glass&mode=light#/scripted-figure"
    ) as (page, _):
        go(page, "timeline")
        for palette in ("spring-glass", "tech-slate", "nordic-calm", "coffee-terminal"):
            page.select_option("#askr-slides-palette", palette)
            for mode in ("light", "dark"):
                if page.evaluate("document.documentElement.dataset.askrTheme") != mode:
                    page.click("#askr-slides-mode")
                page.wait_for_timeout(100)
                seen.append(
                    page.evaluate("""() => {
                  const hex = getComputedStyle(document.documentElement).getPropertyValue('--askr-slide-hl-1').trim();
                  const rgb = (s) => getComputedStyle(document.querySelector(s)).color;
                  return {palette: document.documentElement.dataset.askrPalette, mode: document.documentElement.dataset.askrTheme, token: hex,
                    mathjax: rgb('#step-stage mjx-container .askr-hl-1'), timeline_check: getComputedStyle(document.querySelector('.askr-timeline rect.askr-hl-1')).fill};
                }""")
                )
    passed = len({entry["mathjax"] for entry in seen}) == 8 and all(
        entry["mathjax"] == entry["timeline_check"] for entry in seen
    )
    return Check("hl-1 follows all 8 palette and mode states", passed, seen)


def check_reduced_motion(browser: Browser, base: str) -> Check:
    """Reduced motion: figures still, no frame loop, steps still advance."""
    with deck(browser, f"{base}/{DECK}#/scripted-figure", reduced=True) as (page, _):
        page.evaluate("Reveal.next()")
        page.wait_for_timeout(300)
        phasor = state(page) | {
            "step": page.get_attribute(
                "#scripted-figure [data-askr-steps]", "data-askr-step"
            )
        }
        go(page, "timeline")
        timeline = state(page)
    passed = (
        phasor["figures"]["phasor"] == "still"
        and phasor["frames"] == 0
        and phasor["step"] == "1"
        and timeline["playhead"] == "1440.0"
        and timeline["frames"] == 0
    )
    return Check(
        "reduced motion shows still frames",
        passed,
        {"phasor": phasor, "timeline": timeline},
    )


def check_timeline_controls(browser: Browser, base: str) -> Check:
    """Pause holds, a drag scrubs, a milestone jumps; times use the record's zone."""
    with deck(browser, f"{base}/{DECK}#/timeline") as (page, _):
        page.wait_for_timeout(1000)
        page.click(".askr-timeline-play")
        held = [playhead(page), page.wait_for_timeout(700) or playhead(page)]
        box = page.locator(".askr-timeline svg").bounding_box()
        page.mouse.move(box["x"] + box["width"] * 0.4, box["y"] + box["height"] * 0.9)
        page.mouse.down()
        page.mouse.move(
            box["x"] + box["width"] * 0.7, box["y"] + box["height"] * 0.9, steps=5
        )
        page.mouse.up()
        scrubbed = playhead(page)
        page.locator(
            ".askr-timeline-milestones button", has_text="review found a P1"
        ).click()
        jumped = playhead(page)
        axis = page.evaluate(
            "[...document.querySelectorAll('.askr-timeline svg text.tl-small')].map(t => t.textContent).filter(t => /UTC/.test(t))"
        )
    passed = (
        held[0] == held[1]
        and scrubbed > held[1]
        and jumped == 309.0
        and axis == ["2026-12-09 · UTC+8"]
    )
    return Check(
        "timeline pause, scrub, jump and time zone",
        passed,
        {"paused": held, "scrubbed": scrubbed, "jumped": jumped, "axis": axis},
    )


def check_milestone_list_scroll(browser: Browser, base: str) -> Check:
    """A paused timeline leaves a scrolled list alone and changes no DOM; playing follows the next milestone."""
    every_check_a_milestone = """() => {
      const node = document.querySelector('#timeline script[type="application/json"]');
      const data = JSON.parse(node.textContent);
      for (const e of data.events) if (e.type === 'check') e.milestone = true;
      node.textContent = JSON.stringify(data);
    }"""
    with deck(browser, f"{base}/{DECK}#/step-stage") as (page, _):
        page.evaluate(every_check_a_milestone)
        go(page, "timeline")
        page.wait_for_timeout(4000)
        page.click(".askr-timeline-play")
        page.evaluate("""() => { window.__changes = 0; new MutationObserver((m) => { window.__changes += m.length; })
          .observe(document.querySelector('.askr-timeline'), {subtree: true, attributes: true, childList: true, characterData: true}); }""")
        page.mouse.move(1100, 450)
        page.mouse.wheel(0, 1200)
        page.wait_for_timeout(300)
        page.evaluate("window.__changes = 0")
        scrolled = page.evaluate(
            "document.querySelector('.askr-timeline-milestones').scrollTop"
        )
        page.wait_for_timeout(1500)
        held = page.evaluate(
            "[document.querySelector('.askr-timeline-milestones').scrollTop, window.__changes]"
        )
        before = page.evaluate(
            "document.querySelector('.askr-timeline-milestones [data-state=current]')?.textContent"
        )
        page.click(".askr-timeline-play")
        page.wait_for_function(
            "(b) => document.querySelector('.askr-timeline-milestones [data-state=current]')?.textContent !== b",
            arg=before,
            timeout=20000,
        )
        followed = page.evaluate("""() => { const l = document.querySelector('.askr-timeline-milestones'); const c = l.querySelector('[data-state=current]');
          return {scrollTop: l.scrollTop, visible: c.offsetTop >= l.scrollTop && c.offsetTop + c.offsetHeight <= l.scrollTop + l.clientHeight}; }""")
    passed = (
        scrolled > 0
        and held == [scrolled, 0]
        and followed["visible"]
        and followed["scrollTop"] != scrolled
    )
    return Check(
        "milestone list keeps a manual scroll and follows changes",
        passed,
        {"scrolled": scrolled, "held, changes": held, "followed": followed},
    )


def touch_drag(page: Page, x: float, y: float, dx: float) -> None:
    """Drag one finger from page point (x, y) by dx, through Reveal's own touch controller."""
    session = page.context.new_cdp_session(page)
    session.send(
        "Input.dispatchTouchEvent",
        {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]},
    )
    for i in range(1, 11):
        session.send(
            "Input.dispatchTouchEvent",
            {"type": "touchMove", "touchPoints": [{"x": x + dx * i / 10, "y": y}]},
        )
    session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_timeout(600)


def check_touch_scrub(browser: Browser, base: str) -> Check:
    """A touch drag on the timeline scrubs and keeps the slide; a swipe elsewhere navigates."""

    def drag(page: Page, selector: str, start: float, end: float) -> None:
        box = page.locator(selector).bounding_box()
        y = box["y"] + box["height"] * 0.8
        touch_drag(page, box["x"] + start, y, end - start)

    seen = {}
    with deck(browser, f"{base}/{DECK}#/timeline", touch=True) as (page, _):
        page.click(".askr-timeline-play")
        before = playhead(page)
        drag(page, ".askr-timeline svg", 300, 650)
        seen["timeline drag"] = {
            "slide": page.evaluate("Reveal.getCurrentSlide().id"),
            "playhead": [before, playhead(page)],
        }
        drag(page, "#timeline h3", 40, 340)
        seen["title swipe"] = page.evaluate("Reveal.getCurrentSlide().id")
    passed = (
        seen["timeline drag"]["slide"] == "timeline"
        and seen["timeline drag"]["playhead"][1] > before
        and seen["title swipe"] == "scripted-figure"
    )
    return Check("touch scrub keeps the slide; swipes elsewhere navigate", passed, seen)


SLIDER_STATE = """() => {
  const slider = document.querySelector('#regional-mixing-angle');
  return {
    slide: Reveal.getCurrentSlide().id,
    value: slider.value,
    marked: slider.hasAttribute('data-prevent-swipe'),
  };
}"""


def slider_swipe(page: Page, frame) -> dict:
    """Drag the 2Q1C slider, then swipe on the slide heading, with the deck in `frame`."""
    frame.evaluate(
        f"""(() => {{
          const slide = document.querySelector('{SLIDER}').closest('section');
          const {{ h, v }} = Reveal.getIndices(slide);
          Reveal.slide(h, v, -1);
        }})()"""
    )
    page.wait_for_timeout(1000)
    offset = frame.frame_element().bounding_box() if frame != page.main_frame else None
    shift = (offset["x"], offset["y"]) if offset else (0, 0)
    seen = {"before": frame.evaluate(SLIDER_STATE)}
    box = frame.locator(SLIDER).bounding_box()
    touch_drag(
        page,
        shift[0] + box["x"] + box["width"] * 0.2,
        shift[1] + box["y"] + box["height"] / 2,
        box["width"] * 0.5,
    )
    seen["after slider drag"] = frame.evaluate(SLIDER_STATE)
    heading = frame.locator(".reveal .present h2").first.bounding_box()
    touch_drag(
        page,
        shift[0] + heading["x"] + 10,
        shift[1] + heading["y"] + heading["height"] / 2,
        -300,
    )
    seen["after swipe elsewhere"] = frame.evaluate("Reveal.getCurrentSlide().id")
    return seen


def slider_holds(seen: dict) -> bool:
    before, dragged = seen["before"], seen["after slider drag"]
    return (
        before["marked"]
        and dragged["slide"] == before["slide"]
        and dragged["value"] != before["value"]
        and seen["after swipe elsewhere"] != before["slide"]
    )


def check_slider_swipe(browser: Browser, base: str) -> Check:
    """A touch drag on a slider moves it and keeps the slide; the preview sliders are marked too."""
    with deck(browser, f"{base}/{SLIDER_DECK}", touch=True) as (page, errors):
        seen = slider_swipe(page, page.main_frame)
        page.evaluate(
            f"""(() => {{
              const slide = document.getElementById('{seen["before"]["slide"]}');
              const {{ h, v }} = Reveal.getIndices(slide);
              Reveal.slide(h, v, -1);
            }})()"""
        )
        page.wait_for_timeout(500)
        with page.expect_popup() as popup:
            page.click("#askr-slides-speaker")
        popup.value.wait_for_timeout(4000)
        seen["preview sliders marked"] = [
            frame.evaluate(
                f"document.querySelector('{SLIDER}')?.hasAttribute('data-prevent-swipe') ?? null"
            )
            for frame in popup.value.frames[1:]
        ]
    passed = (
        slider_holds(seen)
        and True in seen["preview sliders marked"]
        and False not in seen["preview sliders marked"]
        and not errors
    )
    return Check(
        "slider touch drag keeps the slide; swipes elsewhere navigate",
        passed,
        seen | {"errors": errors},
    )


def check_slider_swipe_portable(browser: Browser, site: Path) -> Check:
    """The same holds in the 2Q1C single file, rebuilt from current sources and opened from file://."""
    # The 2Q1C file needs the Plotly and starter staging that only its own build does;
    # it writes into the `_site` of the checkout it is given, which is the one opened below.
    subprocess.run(
        [
            sys.executable,
            str(ROOT / "_scripts/build_2q1c_portable.py"),
            "--root",
            str(site.parent),
        ],
        check=True,
        capture_output=True,
    )
    portable = site / SLIDER_PORTABLE
    context = browser.new_context(viewport=VIEWPORT, has_touch=True)
    page = context.new_page()
    page.goto(portable.as_uri())
    page.wait_for_timeout(3500)
    frame = next(
        f
        for f in page.frames
        if f.evaluate("!!(window.Reveal && Reveal.isReady && Reveal.isReady())")
    )
    seen = slider_swipe(page, frame)
    context.close()
    return Check(
        "portable file: slider touch drag keeps the slide; swipes elsewhere navigate",
        slider_holds(seen),
        seen,
    )


def check_print_pages(browser: Browser, base: str) -> Check:
    """Print draws each page once at its own step, with or without one page per fragment."""
    pages = """() => [...document.querySelectorAll('.pdf-page')].map(page => {
      const slide = page.querySelector('section')?.id;
      return [slide, page.querySelector('[data-askr-steps]')?.dataset.askrStep ?? '-',
        page.querySelectorAll('.askr-timeline-layout').length + page.querySelectorAll('[data-askr-motion=phasor] svg').length,
        [...page.querySelectorAll('[data-askr-motion]')].map(e => e.dataset.askrMotionState).join(',')].join(' ');
    }).filter(line => !line.startsWith('title-slide'))"""
    per_fragment = reconfigure({"pdfSeparateFragments": True}, {"timeline": 2})
    seen = {}
    for label, init in (
        ("one page per fragment", per_fragment),
        ("Askr default", None),
    ):
        with deck(browser, f"{base}/{DECK}?print-pdf", init=init) as (page, errors):
            page.wait_for_timeout(3000)
            seen[label] = page.evaluate(pages) + [
                f"frames {page.evaluate(FRAME_RATE)}",
                f"errors {len(errors)}",
            ]
    expected = {
        "one page per fragment": [
            "step-stage 0 0 ",
            "step-stage 1 0 ",
            "step-stage 2 0 ",
            "scripted-figure 0 1 still",
            "scripted-figure 1 1 still",
            "timeline - 1 still",
            "timeline - 1 still",
            "timeline - 1 still",
            "frames 0",
            "errors 0",
        ],
        "Askr default": [
            "step-stage 2 0 ",
            "scripted-figure 1 1 still",
            "timeline - 1 still",
            "frames 0",
            "errors 0",
        ],
    }
    return Check(
        "print: one drawn figure per page, at the page's step", seen == expected, seen
    )


def check_print_fade_out_step(browser: Browser, base: str) -> Check:
    """A fade-out fragment counts as a step in print, with and without one page per fragment."""
    scratch = """
    const slides = document.querySelector('.reveal .slides');
    slides.insertAdjacentHTML('beforeend', `<section id="fade-stage">
      <div data-askr-steps="">
        <p id="part-1" data-askr-from="1">one</p>
        <p id="part-2" data-askr-from="2">two</p>
      </div>
      <div class="fragment fade-out"></div>
      <div class="fragment askr-cue"></div>
    </section>`);
    """
    pages = """() => [...document.querySelectorAll('.pdf-page')]
      .filter(page => page.querySelector('section')?.id === 'fade-stage')
      .map(page => {
        const stage = page.querySelector('[data-askr-steps]');
        return stage.dataset.askrStep + ':' + [...stage.querySelectorAll('[data-askr-from]')]
          .map(part => part.hasAttribute('data-askr-reached') ? 'on' : 'off').join('/');
      })"""
    seen = {}
    for separate in (False, True):
        init = reconfigure({"pdfSeparateFragments": separate}).replace(
            "return initialize(", f"{scratch}\n    return initialize(", 1
        )
        with deck(browser, f"{base}/{DECK}?print-pdf", init=init) as (page, errors):
            page.wait_for_timeout(3000)
            seen[f"separate={separate}"] = page.evaluate(pages) + [
                f"errors {len(errors)}"
            ]
    expected = {
        "separate=False": ["2:on/on", "errors 0"],
        "separate=True": ["0:off/off", "1:on/off", "2:on/on", "errors 0"],
    }
    return Check(
        "print: a fade-out fragment counts, so the page is at the last step",
        seen == expected,
        seen,
    )


def check_overview(browser: Browser, base: str) -> Check:
    """Overview gives other slides still frames; leaving it stops them; a revisit runs."""
    with deck(browser, f"{base}/{DECK}#/step-stage") as (page, errors):
        page.evaluate("Reveal.toggleOverview(true)")
        shown = state(page)
        page.evaluate("Reveal.toggleOverview(false)")
        hidden = state(page)
        go(page, "scripted-figure")
        revisit = state(page)
    passed = (
        shown["figures"] == {"phasor": "still", "askr-timeline": "still"}
        and shown["frames"] == 0
        and hidden["figures"] == {"phasor": "stopped", "askr-timeline": "stopped"}
        and revisit["figures"]["phasor"] == "running"
        and revisit["phasors"] == 1
        and revisit["layouts"] == 1
        and not errors
    )
    return Check(
        "overview: still frames, then stopped, then running on revisit",
        passed,
        {"overview": shown, "after": hidden, "revisit": revisit, "errors": errors},
    )


def check_scroll_view(browser: Browser, base: str) -> Check:
    """Entering and leaving scroll view keeps figures live: restored slides rebuild once."""
    init = reconfigure({"scrollActivationWidth": 1000})
    with deck(browser, f"{base}/{DECK}#/scripted-figure", init=init) as (page, errors):
        go(page, "timeline")
        go(page, "scripted-figure")
        page.set_viewport_size({"width": 800, "height": 600})
        page.wait_for_timeout(1500)
        inside = state(page) | {"scroll": page.evaluate("Reveal.isScrollView()")}
        page.set_viewport_size(VIEWPORT)
        page.wait_for_timeout(1500)
        go(page, "step-stage")
        go(page, "scripted-figure")
        phasor = state(page) | {
            "scroll": page.evaluate("Reveal.isScrollView()"),
            "templates": page.evaluate(
                "document.querySelectorAll('template[data-askr-motion-source]').length"
            ),
        }
        go(page, "timeline")
        page.click(".askr-timeline-play")
        timeline = state(page) | {
            "pressed": page.get_attribute(".askr-timeline-play", "aria-pressed")
        }
    passed = (
        inside["scroll"]
        and inside["layouts"] <= 1
        and inside["phasors"] == 1
        and not phasor["scroll"]
        and phasor["figures"]["phasor"] == "running"
        and phasor["frames"] > 0
        and phasor["phasors"] == 1
        and timeline["figures"]["askr-timeline"] == "running"
        and timeline["layouts"] == 1
        and timeline["pressed"] == "true"
        and not errors
    )
    return Check(
        "scroll view: enter, leave, revisit keeps figures live",
        passed,
        {
            "in scroll view": inside,
            "phasor after": phasor,
            "timeline after": timeline,
            "errors": errors,
        },
    )


def check_presenter_previews(browser: Browser, base: str) -> Check:
    """Presenter previews stay still at the end frame, without errors, while the audience runs."""
    with deck(browser, f"{base}/{DECK}#/timeline") as (page, errors):
        with page.expect_popup() as popup:
            page.click("#askr-slides-speaker")
        popup.value.on("pageerror", lambda error: errors.append(str(error)[:200]))
        popup.value.wait_for_timeout(4000)
        previews = [frame.evaluate(STATE) for frame in popup.value.frames[1:]]
        audience = page.evaluate(STATE)
    passed = (
        len(previews) == 2
        and all(
            p["figures"]["askr-timeline"] == "still" and p["playhead"] == "1440.0"
            for p in previews
        )
        and audience["figures"]["askr-timeline"] == "running"
        and not errors
    )
    return Check(
        "presenter previews are still; the audience runs",
        passed,
        {"previews": previews, "audience": audience, "errors": errors},
    )


# Counts the math in the current slide that MathJax has not typeset.
UNTYPESET_MATH = """() => {
  const slide = Reveal.getCurrentSlide();
  const math = [...slide.querySelectorAll(".math")];
  return { slide: slide.id, math: math.length,
           raw: math.filter((m) => !m.querySelector("mjx-container")).length };
}"""


def check_presenter_math(browser: Browser, base: str) -> Check:
    """Presenter previews typeset math when opened from a slide other than the first.

    Reveal rewrites its `.aria-status` text copy of the slide while MathJax is
    typesetting; a slow page makes that race show, so both windows run on a
    throttled CPU.
    """
    slow = {"rate": 6}
    with deck(browser, f"{base}/{DECK_MATH}#/field-basis") as (page, errors):
        page.context.new_cdp_session(page).send("Emulation.setCPUThrottlingRate", slow)
        with page.expect_popup() as popup:
            page.click("#askr-slides-speaker")
        window = popup.value
        window.context.new_cdp_session(window).send(
            "Emulation.setCPUThrottlingRate", slow
        )
        window.on("pageerror", lambda error: errors.append(str(error)[:200]))
        window.wait_for_timeout(15000)
        previews = [frame.evaluate(UNTYPESET_MATH) for frame in window.frames[1:]]
        audience = page.evaluate(UNTYPESET_MATH)
        status = page.evaluate("document.querySelector('.aria-status').textContent")
    passed = (
        len(previews) == 2
        and all(p["math"] > 0 and p["raw"] == 0 for p in previews)
        and audience["raw"] == 0
        and "Terminal basis" in status
        and not errors
    )
    return Check(
        "presenter previews typeset math from a later slide",
        passed,
        {
            "previews": previews,
            "audience": audience,
            "status": status[:60],
            "errors": errors,
        },
    )


def check_language_switch(browser: Browser, base: str) -> Check:
    """Switching language loads the other deck at the same slide, with its own labels, running."""
    with deck(browser, f"{base}/{DECK}#/timeline") as (page, errors):
        with page.expect_navigation():
            page.select_option("#askr-slides-language", "zh-TW")
        page.wait_for_function("window.Reveal && Reveal.isReady()")
        page.wait_for_timeout(1000)
        seen = state(page) | {
            "lang": page.evaluate("document.documentElement.lang"),
            "first row": page.evaluate(
                "document.querySelector('.askr-timeline svg text.tl-label')?.textContent"
            ),
        }
    passed = (
        seen["lang"] == "zh-TW"
        and seen["slide"] == "timeline"
        and seen["figures"]["askr-timeline"] == "running"
        and seen["first row"] == "共用的建置模組"
        and not errors
    )
    return Check(
        "language switch reloads the other deck with running figures",
        passed,
        seen | {"errors": errors},
    )


def check_portable_offline(browser: Browser, site: Path) -> Check:
    """The packaged bilingual deck plays from file:// with no request leaving the file."""
    with tempfile.TemporaryDirectory() as work:
        portable = build_portable(site, Path(work))
        context = browser.new_context(viewport=VIEWPORT)
        page = context.new_page()
        failed, errors = [], []
        page.on("requestfailed", lambda request: failed.append(request.url[:120]))
        page.on("pageerror", lambda error: errors.append(str(error)[:200]))
        page.goto(portable.as_uri())
        page.wait_for_timeout(3500)
        frame = next(
            f
            for f in page.frames
            if f.evaluate("!!(window.Reveal && Reveal.isReady && Reveal.isReady())")
        )
        seen = {}
        for slide in ("step-stage", "scripted-figure", "timeline"):
            frame.evaluate(
                f"Reveal.slide(Reveal.getIndices(document.getElementById('{slide}')).h, 0, 99)"
            )
            page.wait_for_timeout(1200)
            seen[slide] = frame.evaluate(STATE) | {
                "hl-1": frame.evaluate(
                    "getComputedStyle(document.querySelector('mjx-container .askr-hl-1')).color"
                )
            }
        context.close()
    passed = (
        seen["scripted-figure"]["figures"]["phasor"] == "running"
        and seen["timeline"]["figures"]["askr-timeline"] == "running"
        and not failed
        and not errors
    )
    return Check(
        "portable file plays offline from file://",
        passed,
        seen | {"failed requests": failed, "errors": errors},
    )


def build_portable(site: Path, work: Path) -> Path:
    """Package the examples deck with the commands in slides/authoring-advanced.qmd."""
    rendered = {}
    for locale, source in (
        ("en", ROOT / "slides/motion-examples"),
        ("zh-TW", ROOT / "zh-TW/slides/motion-examples"),
    ):
        project = work / locale
        (project / "_extensions").mkdir(parents=True)
        (project / "_extensions/askr").symlink_to(
            ROOT / "_extensions/askr", target_is_directory=True
        )
        (project / "_quarto.yml").write_text(
            f"project:\n  type: default\nlang: {locale}\n", encoding="utf-8"
        )
        subprocess.run(
            [
                "cp",
                "-R",
                str(ROOT / "slides/motion-examples/assets"),
                str(project / "assets"),
            ],
            check=True,
        )
        text = (
            (source / "index.qmd")
            .read_text(encoding="utf-8")
            .replace(
                '<link rel="alternate" ', '<link rel="alternate" data-external="1" '
            )
        )
        (project / "index.qmd").write_text(text, encoding="utf-8")
        flags = [
            "--to",
            "askr-revealjs",
            "--no-execute",
            "-M",
            "embed-resources:true",
            "-M",
            "self-contained-math:true",
        ]
        subprocess.run(
            ["quarto", "render", "index.qmd", *flags],
            cwd=project,
            check=True,
            capture_output=True,
        )
        rendered[locale] = project / "index.html"
    subprocess.run(
        [
            sys.executable,
            str(ROOT / "_scripts/prepare_slides_assets.py"),
            "--quarto-site",
            str(site),
            "--out",
            str(work / "assets"),
        ],
        check=True,
        capture_output=True,
    )
    output = work / "askr-motion-examples.html"
    subprocess.run(
        [
            sys.executable,
            str(ROOT / "_scripts/package_slides.py"),
            "--en-html",
            str(rendered["en"]),
            "--zh-tw-html",
            str(rendered["zh-TW"]),
            "--speaker-shell",
            str(site / "site_libs/revealjs/plugin/notes/speaker-view.html"),
            "--wrapper-js",
            str(ROOT / "_extensions/askr/slides-portable.js"),
            "--assets-dir",
            str(work / "assets/assets"),
            "--licenses-dir",
            str(work / "assets/licenses"),
            "--deck-id",
            "askr-motion-examples",
            "--starting-locale",
            "en",
            "--output",
            str(output),
        ],
        check=True,
        capture_output=True,
    )
    return output


SCENARIOS: list[Callable[[Browser, str], Check]] = [
    check_still_at_build,
    check_redraw_after_theme_change,
    check_contents_leave_and_return,
    check_live_recolour,
    check_reduced_motion,
    check_timeline_controls,
    check_milestone_list_scroll,
    check_touch_scrub,
    check_slider_swipe,
    check_print_pages,
    check_print_fade_out_step,
    check_overview,
    check_scroll_view,
    check_presenter_previews,
    check_presenter_math,
    check_language_switch,
]


def report(checks: list[Check]) -> None:
    for check in checks:
        print(f"{'PASS' if check.passed else 'FAIL'}  {check.name}")
        if not check.passed:
            print(f"      seen: {json.dumps(check.seen, ensure_ascii=False)}")
    failed = sum(not check.passed for check in checks)
    print(f"{len(checks) - failed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
