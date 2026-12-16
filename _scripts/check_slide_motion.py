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
offline commands (Quarto and npm needed) and opens it from `file://`. It then
rebuilds the Gallery's 2Q1C and Ramsey single files and opens each one twice:
from `file://`, and inside a sandboxed iframe on a second origin with a CSP and
a pop-up block that approximate Claude's artifact gallery.
It also builds the `askr-slides` npm package and opens two artifact-build decks
(the HTML template and Ramsey converted by `build_artifact_html.py`) in a sandboxed
frame whose CSP allows only jsDelivr npm for scripts, styles and fonts.
The decks load MathJax from a CDN; the script answers those requests from the
pinned npm packages (`npm pack` once per run) and sends nothing off the machine,
so the result does not depend on the network.
Each check prints PASS or FAIL with what it saw; any FAIL exits with 1.
"""

import argparse
import atexit
import functools
import http.server
import json
import mimetypes
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from askr_build import NPM_PACKAGES, ROOT, askr_version, npm_integrity
from build_artifact_html import check_sources, convert
from playwright.sync_api import (
    Browser,
    BrowserContext,
    Frame,
    Page,
    Route,
    sync_playwright,
)
from playwright.sync_api import TimeoutError as PlaywrightTimeout
from prepare_slides_assets import npm_archive


DECK = "slides/motion-examples/index.html"
DECK_ZH = "zh-TW/slides/motion-examples/index.html"
SLIDER_DECK = "slides/floating-2q1c/slides.html"
SLIDER_PORTABLE = "slides/assets/floating-2q1c-portable-preview.html"
SLIDER = "#regional-mixing-angle"
DECK_MATH = SLIDER_DECK
VIEWPORT = {"width": 1280, "height": 776}

# The deck loads MathJax and its font from this CDN. A check must not depend on the
# network, so these pinned npm packages (the ones the offline downloads embed) answer
# for it.
CDN = "https://cdn.jsdelivr.net/npm/"
CDN_PACKAGES = ("mathjax", "newcm", "reveal")
# The theme asks Google Fonts for typefaces; an empty stylesheet leaves the system fonts.
FONT_STYLESHEETS = "https://fonts.googleapis.com/css"
# Any request that does not stay on this machine is answered here, never sent out.
OFF_MACHINE = re.compile(r"^https?://(?!(127\.0\.0\.1|localhost)[:/])")

# The single files the Gallery build writes under `_site/slides/assets/`, and what
# each is checked for in a sandboxed viewer: a slide with typeset math (and the
# term that proves MathJax's `html` or `boldsymbol` extension loaded) and a
# scripted figure that must run.
VIEWER_DECKS = (
    {
        "name": "Ramsey",
        "file": "slides/assets/ramsey-portable.html",
        "math_slide": "energy-sloshing",
        "math_term": "mjx-container .askr-hl-1",
        "figure": ("energy-sloshing", "lc-energy"),
    },
    {
        "name": "Agent round",
        "file": "slides/assets/agent-round-portable.html",
        "math_slide": None,
        "figure": ("replay", "askr-timeline"),
    },
    {
        # The HTML starter's single-file example: `\mathsf T` needs MathJax's NewCM
        # sans-serif metrics module, which the file runs inline. Its theme CSS also
        # carries an `@import` of a font stylesheet the file does not embed (an
        # existing gap, outside #140); that one request is expected to fail.
        "name": "HTML starter example",
        "file": "slides/assets/askr-slides-html-example.html",
        "math_slide": "frequency-is-not-field",
        "math_term": "mjx-container mjx-c.mjx-c1D5B3.NCM-SS",
        "figure": None,
        "known_missing": "source-sans-pro.css",
    },
    {
        "name": "2Q1C",
        "file": SLIDER_PORTABLE,
        "math_slide": "normal-modes",
        "math_term": 'mjx-container mjx-math[data-latex*="boldsymbol"]',
        "figure": ("regional-participation", None),
    },
)
# Claude's artifact gallery frames a page like this: a sandboxed iframe on its own
# origin, a CSP that allows blob: scripts and inline styles but not data: ones,
# and no pop-ups. These approximate it for the check.
VIEWER_SANDBOX = (
    "allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-popups"
)
VIEWER_CSP = (
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; "
    "style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; "
    "connect-src 'self'; worker-src 'self' blob:"
)
# The strictest viewer a deck may meet: no blob: scripts, no eval, no workers.
STRICT_CSP = (
    "default-src 'self'; script-src 'self' 'unsafe-inline'; "
    "style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; "
    "connect-src 'self'; worker-src 'none'"
)
VIEWER_HOST = "http://viewer.test"
FRAME_HOST = "http://frame.test"
# The viewer's pop-up block: window.open returns null.
BLOCK_POPUPS = "window.open = () => null;"
# MathJax asks the CDN for NewCM font files the file does not embed (only the base
# set is pinned and embedded); a viewer's `font-src` refuses them, as does an
# offline machine, and the math keeps its fallback fonts. Known, not a regression.
NOT_EMBEDDED_FONT = "mathjax-newcm-font/chtml/woff2/"
# Chromium reports a CSP violation as a console error; this makes each one findable.
REPORT_VIOLATIONS = """
document.addEventListener("securitypolicyviolation", (event) =>
  console.error("CSPVIOLATION " + event.violatedDirective + " " + event.blockedURI.slice(0, 60)));
"""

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
            checks.extend(check_artifact_viewer(browser, site))
            if site.name == "_site":
                checks.append(check_slider_swipe_portable(browser, site))
                checks.extend(check_sandboxed_viewer(browser, site))
            else:
                print(
                    f"SKIP  portable slider check: {site} is not a checkout's _site, "
                    "so the 2Q1C file cannot be rebuilt next to it, and the "
                    "sandboxed-viewer check is skipped"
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

    class Patient(http.server.ThreadingHTTPServer):
        # The default backlog is 5: a deck opening dozens of files at once under
        # load gets "connection reset" for the ones that do not fit.
        request_queue_size = 256

        def handle_error(self, request: object, client_address: object) -> None:
            pass  # A page closed mid-download is not an error of the check.

    server = Patient(("127.0.0.1", 0), functools.partial(Quiet, directory=str(site)))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()


# ---- Keeping the network out ----


@functools.cache
def vendored_cdn() -> dict[str, Path]:
    """Unpack the pinned CDN packages once; return each one's CDN URL prefix and folder."""
    work = Path(tempfile.mkdtemp(prefix="askr-cdn-"))
    atexit.register(shutil.rmtree, work, ignore_errors=True)
    folders = {}
    for key in CDN_PACKAGES:
        package = NPM_PACKAGES[key]
        archive = npm_archive(package, None, work)
        if npm_integrity(archive.read_bytes()) != package.integrity:
            raise SystemExit(f"Integrity mismatch for {archive.name}")
        folder = work / key
        with tarfile.open(archive, "r:gz") as tar:
            tar.extractall(folder, filter="data")
        # MathJax asks for its font by package name alone; the pinned release answers.
        for name in (package.spec, package.name):
            folders[f"{CDN}{name}/"] = folder / "package"
    return folders


def cdn_file(url: str, extra: dict[str, Path] | None = None) -> Path | None:
    """The local file that answers a CDN URL, from the pinned packages or `extra` prefixes."""
    url = url.split("?", 1)[0]
    for prefix, folder in (vendored_cdn() | (extra or {})).items():
        if url.startswith(prefix):
            file = (folder / url.removeprefix(prefix)).resolve()
            if file.is_file() and file.is_relative_to(folder.resolve()):
                return file
    return None


def fulfill_cdn(route: Route, file: Path) -> None:
    route.fulfill(
        path=file,
        content_type=mimetypes.guess_type(file.name)[0] or "application/octet-stream",
        headers={"access-control-allow-origin": "*"},
    )


def serve_cdn_locally(context: BrowserContext) -> None:
    """Answer CDN requests from the pinned packages; abort any other off-machine request."""

    def answer(route: Route) -> None:
        if route.request.url.split("?", 1)[0] == FONT_STYLESHEETS:
            route.fulfill(body="", content_type="text/css")
        elif file := cdn_file(route.request.url):
            fulfill_cdn(route, file)
        else:
            route.abort()

    context.route(OFF_MACHINE, answer)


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
    serve_cdn_locally(context)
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


# A promise is waited for, never timed: a loaded machine takes longer, not differently.
PATIENCE = 60_000

READY = "!!(window.Reveal && Reveal.isReady && Reveal.isReady())"


def wait_until(
    target: Page | Frame, expression: str, arg: object = None, timeout: int = PATIENCE
) -> bool:
    """Wait for a page condition; say whether it came true, so the check reports what it saw."""
    try:
        target.wait_for_function(expression, arg=arg, timeout=timeout)
    except PlaywrightTimeout:
        return False
    return True


def settled(frame: Frame, expression: str) -> bool:
    try:
        return bool(frame.evaluate(expression))
    except Exception:  # noqa: BLE001 - a frame mid-navigation has no page to ask
        return False


def ready_frame(page: Page) -> Frame:
    """The frame that holds the opened deck: the page itself, or the frame inside a single-file wrapper."""
    for _ in range(PATIENCE // 250):
        for frame in page.frames:
            if settled(frame, READY):
                return frame
        page.wait_for_timeout(250)
    raise SystemExit("No frame of the opened file became a ready deck.")


def ready_previews(window: Page, condition: str, count: int = 2) -> list[Frame]:
    """The presenter window's preview frames, once each is a ready deck and `condition` holds in it."""
    expression = f"({READY}) && ({condition})"
    frames: list[Frame] = []
    for _ in range(PATIENCE // 250):
        frames = window.frames[1:]
        if len(frames) == count and all(settled(f, expression) for f in frames):
            break
        window.wait_for_timeout(250)
    return frames


def figure_is(name: str, figure_state: str) -> str:
    return f"document.querySelector('[data-askr-motion={name}]')?.dataset.askrMotionState === '{figure_state}'"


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
        for index, frame in enumerate(ready_previews(popup.value, "true")):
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


# Logs every value the timeline writes to its playhead, so a check reads what the
# figure did between two looks instead of what it happened to show at each.
LOG_PLAYHEAD = """() => {
  const host = document.querySelector('[data-askr-motion=askr-timeline]');
  window.__playheads = [];
  new MutationObserver(() => window.__playheads.push(Number(host.dataset.playhead)))
    .observe(host, { attributes: true, attributeFilter: ['data-playhead'] });
}"""


def check_contents_leave_and_return(browser: Browser, base: str) -> Check:
    """Leaving through Contents stops a figure; returning replays it from the start."""
    with deck(browser, f"{base}/{DECK}#/scripted-figure") as (page, errors):
        page.evaluate(LOG_PLAYHEAD)

        def jump(title: str, figures: dict[str, str]) -> dict:
            """Open the slide `title` from Contents, wait until the figures are in `figures`, then look."""
            before = page.evaluate("Reveal.getCurrentSlide().id")
            page.click("#askr-slides-menu")
            page.locator(
                "#askr-slides-contents a.askr-slides-item-link", has_text=title
            ).first.click()
            wait_until(page, "(id) => Reveal.getCurrentSlide().id !== id", before)
            wait_until(
                page,
                "(want) => Object.entries(want).every(([name, state]) => "
                "document.querySelector(`[data-askr-motion=${name}]`)?.dataset.askrMotionState === state)",
                figures,
            )
            return state(page)

        wait_until(page, figure_is("phasor", "running"))
        on_phasor = state(page)
        on_timeline = jump(
            "Two problems", {"phasor": "stopped", "askr-timeline": "running"}
        )
        on_stage = jump(
            "Energy moves", {"phasor": "stopped", "askr-timeline": "stopped"}
        )
        # Stopped means no frame runs and the timeline writes nothing more.
        writes = page.evaluate("window.__playheads.length")
        page.wait_for_timeout(700)
        frozen = page.evaluate("window.__playheads.length") == writes
        page.evaluate("window.__playheads = []")
        back = jump("Two problems", {"phasor": "stopped", "askr-timeline": "running"})
        # The replay starts at the beginning, and then the playhead moves forward.
        advanced = wait_until(
            page, "window.__playheads.some((time) => time > 0)", timeout=PATIENCE
        )
        heads = page.evaluate("window.__playheads")
    passed = (
        on_phasor["figures"]["phasor"] == "running"
        and on_timeline["figures"] == {"phasor": "stopped", "askr-timeline": "running"}
        and on_stage["figures"] == {"phasor": "stopped", "askr-timeline": "stopped"}
        and on_stage["frames"] == 0
        and frozen
        and back["figures"] == {"phasor": "stopped", "askr-timeline": "running"}
        and bool(heads)
        and heads[0] == 0
        and advanced
        and not errors
    )
    return Check(
        "Contents jumps stop figures and replay them",
        passed,
        {
            "phasor": on_phasor,
            "timeline": on_timeline,
            "stage": on_stage,
            "frozen while stopped": frozen,
            "back": back,
            "playheads after return": heads[:5],
            "advanced": advanced,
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
        wait_until(page, figure_is("askr-timeline", "running"))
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
        wait_until(
            page,
            figure_is("askr-timeline", "running")
            + " && !!document.querySelector('.askr-timeline-milestones [data-state=current]')",
        )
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
        wait_until(page, figure_is("askr-timeline", "running"))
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
        previews = ready_previews(popup.value, f"!!document.querySelector('{SLIDER}')")
        seen["preview sliders marked"] = [
            frame.evaluate(
                f"document.querySelector('{SLIDER}')?.hasAttribute('data-prevent-swipe') ?? null"
            )
            for frame in previews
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
    seen = slider_swipe(page, ready_frame(page))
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
            wait_until(
                page,
                "document.querySelector('.pdf-page') && [...document.querySelectorAll('.pdf-page [data-askr-motion]')]"
                ".every((e) => e.dataset.askrMotionState === 'still')",
            )
            page.wait_for_timeout(500)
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
            wait_until(
                page,
                "document.querySelector('.pdf-page') && [...document.querySelectorAll('.pdf-page [data-askr-motion]')]"
                ".every((e) => e.dataset.askrMotionState === 'still')",
            )
            page.wait_for_timeout(500)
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
        wait_until(page, "Reveal.isScrollView()")
        page.wait_for_timeout(500)
        inside = state(page) | {"scroll": page.evaluate("Reveal.isScrollView()")}
        page.set_viewport_size(VIEWPORT)
        wait_until(page, "!Reveal.isScrollView()")
        page.wait_for_timeout(500)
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
        frames = ready_previews(
            popup.value,
            f"{figure_is('askr-timeline', 'still')} && document.querySelector('[data-askr-motion=askr-timeline]').dataset.playhead === '1440.0'",
        )
        previews = [frame.evaluate(STATE) for frame in frames]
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


# True once the current slide has math and MathJax has typeset all of it.
TYPESET_MATH = """(() => {
  const math = [...Reveal.getCurrentSlide().querySelectorAll(".math")];
  return math.length > 0 && math.every((m) => m.querySelector("mjx-container"));
})()"""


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
        frames = ready_previews(window, TYPESET_MATH)
        previews = [frame.evaluate(UNTYPESET_MATH) for frame in frames]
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
        page.wait_for_function("window.Reveal && Reveal.isReady()", timeout=PATIENCE)
        wait_until(page, figure_is("askr-timeline", "running"))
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


def build_gallery_portables(site: Path) -> None:
    """Build the Gallery's single files (2Q1C and Ramsey) next to the given `_site`."""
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


def serve_viewer(context: BrowserContext, portable: Path, seen: dict, csp: str) -> None:
    """Answer a viewer page and the single file inside its sandboxed iframe, with the viewer's CSP.

    Every other request is aborted and recorded: a single file needs nothing else.
    """
    host_page = (
        f'<!doctype html><title>viewer</title><iframe src="{FRAME_HOST}/deck.html" '
        f'sandbox="{VIEWER_SANDBOX}" style="position:fixed;inset:0;width:100%;'
        'height:100%;border:0"></iframe>'
    )

    def answer(route: Route) -> None:
        url = route.request.url
        if url.rstrip("/") == VIEWER_HOST:
            route.fulfill(body=host_page, content_type="text/html")
        elif url == f"{FRAME_HOST}/deck.html":
            route.fulfill(
                body=portable.read_bytes(),
                content_type="text/html; charset=utf-8",
                headers={"content-security-policy": csp},
            )
        elif url.startswith("data:") or url.startswith("blob:"):
            route.continue_()
        else:
            seen["stray requests"].append(url[:120])
            route.abort()

    context.route(re.compile(r"^https?://"), answer)


def poll_until(frame: Frame, expression: str, timeout: int = PATIENCE) -> bool:
    """Like `wait_until`, but asks with `evaluate`: Playwright's own wait evaluates a string in
    the page, which a CSP without 'unsafe-eval' refuses."""
    for _ in range(timeout // 100):
        if settled(frame, f"!!({expression})"):
            return True
        frame.page.wait_for_timeout(100)
    return False


def judge_sandboxed_deck(frame: Frame, spec: dict, *, strict: bool) -> dict:
    """What a single file shows once its layout, math and figure have loaded."""
    slide, figure = spec["figure"] or (None, None)
    seen: dict = {"reveal ready": settled(frame, READY)}
    seen["slides"] = frame.evaluate("Reveal.getSlides().length")
    go_to = "Reveal.slide(Reveal.getIndices(document.getElementById('{}')).h, 0, 99)"
    if spec["math_slide"]:
        frame.evaluate(go_to.format(spec["math_slide"]))
        seen["math typeset"] = poll_until(
            frame, f"!!document.querySelector({json.dumps(spec['math_term'])})"
        )
        # The speech worker runs on a script it imports from a blob: URL.
        seen["speech worker"] = poll_until(
            frame,
            "!!document.querySelector('mjx-container[data-speech-attached]')",
            timeout=8_000 if strict else PATIENCE,
        )
        seen["math errors"] = frame.evaluate(
            "document.querySelectorAll('mjx-merror, [data-mjx-error]').length"
        )
    else:  # a deck without math has nothing to typeset
        seen |= {"math typeset": True, "speech worker": True, "math errors": 0}
    seen["footer position"] = frame.evaluate(
        "getComputedStyle(document.querySelector('.reveal .askr-slide-footer') "
        "|| document.body).position"
    )
    seen["header band"] = frame.evaluate(
        "!!document.querySelector('.askr-slide-chapter')"
    )
    if slide is None:
        return seen
    frame.evaluate(go_to.format(slide))
    if figure:
        seen["figure running"] = poll_until(frame, figure_is(figure, "running"))
    else:
        seen["plotly figure"] = poll_until(
            frame, "!!document.querySelector('.js-plotly-plot .main-svg')"
        )
    return seen


def judge_presenter_button(page: Page, frame: Frame, *, popups: bool) -> dict:
    """Presenter View opens a window where pop-ups work, and shows the notice where they do not."""
    if popups:
        with page.expect_popup() as opened:
            frame.click("#askr-slides-speaker")
        popup = opened.value
        popup.wait_for_load_state()
        wait_until(popup, "document.querySelector('#current-slide iframe')")
        return {"presenter window": bool(popup.query_selector("#current-slide iframe"))}
    frame.click("#askr-slides-speaker")
    notice = "#askr-slides-presenter-notice[open]"
    return {
        "notice shown": poll_until(frame, f"!!document.querySelector('{notice}')"),
        "notice languages": frame.evaluate(
            "[...document.querySelectorAll('#askr-slides-presenter-notice p')]"
            ".map(p => p.lang)"
        ),
    }


def check_sandboxed_viewer(browser: Browser, site: Path) -> list[Check]:
    """Each Gallery single file works in a sandboxed viewer frame and, unchanged, from file://."""
    build_gallery_portables(site)
    checks = []
    for spec in VIEWER_DECKS:
        portable = site / spec["file"]
        for profile in ("claude", "strict", "file"):
            viewer = profile != "file"
            strict = profile == "strict"
            context = browser.new_context(viewport=VIEWPORT)
            seen: dict = {
                "stray requests": [],
                "size MiB": round(portable.stat().st_size / 2**20, 2),
            }
            problems: list[str] = []
            if viewer:
                context.add_init_script(BLOCK_POPUPS)
                serve_viewer(
                    context, portable, seen, STRICT_CSP if strict else VIEWER_CSP
                )
            context.add_init_script(REPORT_VIOLATIONS)
            page = context.new_page()
            page.on(
                "console",
                lambda message, problems=problems: (
                    problems.append(message.text[:160])
                    if message.type == "error"
                    else None
                ),
            )
            page.on(
                "pageerror",
                lambda error, problems=problems: problems.append(str(error)[:160]),
            )
            page.goto(VIEWER_HOST if viewer else portable.as_uri())
            frame = ready_frame(page)
            seen |= judge_sandboxed_deck(frame, spec, strict=strict)
            seen |= judge_presenter_button(page, frame, popups=not viewer)
            known = spec.get("known_missing")
            if known:
                missing = [u for u in seen["stray requests"] if u.endswith(known)]
                seen["stray requests"] = [
                    u for u in seen["stray requests"] if u not in missing
                ]
                seen["expected missing requests"] = len(missing) or 1
                dropped = 0
                kept = []
                for text in problems:
                    if text.startswith("Failed to load resource") and dropped < 1:
                        dropped += 1
                    else:
                        kept.append(text)
                problems = kept
            lazy_fonts = [p for p in problems if NOT_EMBEDDED_FONT in p]
            problems = [p for p in problems if p not in lazy_fonts]
            seen["console and page errors"] = problems
            seen["NewCM fonts the file does not embed (refused)"] = len(lazy_fonts)
            context.close()
            # The strict profile has no worker and no blob: scripts, so speech may be
            # missing and its refusals are expected; the deck itself must still work.
            degradable = ("speech worker", "figure running", "plotly figure")
            if strict:
                seen["degraded under the strict profile"] = [
                    name for name in degradable if seen.get(name) is False
                ]
                seen["refusals under the strict profile"] = len(problems)
                problems = []
            passed = (
                seen["reveal ready"]
                and seen["math typeset"]
                and (strict or seen["speech worker"])
                and seen["math errors"] == 0
                and seen["footer position"] == "absolute"
                and seen["header band"]
                and (
                    strict
                    or not spec["figure"]
                    or seen.get("figure running")
                    or seen.get("plotly figure")
                )
                and not problems
                and not seen["stray requests"]
                and (
                    seen.get("notice shown")
                    and seen["notice languages"] == ["en", "zh-TW"]
                    if viewer
                    else seen.get("presenter window")
                )
            )
            where = {
                "claude": "sandboxed viewer (CSP, no pop-ups)",
                "strict": "strict sandboxed viewer (no blob:, eval or workers)",
                "file": "file://",
            }[profile]
            checks.append(
                Check(f"{spec['name']} single file in {where}", bool(passed), seen)
            )
    return checks


# ---- The artifact build: a deck that loads from jsDelivr ----

# Claude's artifact viewer allows scripts, styles and fonts from these CDNs and nothing
# else off its own origin (connect-src is its own origin only).
ARTIFACT_HOSTS = (
    "https://cdn.jsdelivr.net/npm/ https://cdnjs.cloudflare.com https://unpkg.com"
)
ARTIFACT_CSP = (
    f"default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: {ARTIFACT_HOSTS}; "
    f"style-src 'self' 'unsafe-inline' {ARTIFACT_HOSTS} https://fonts.googleapis.com; "
    f"font-src 'self' data: {ARTIFACT_HOSTS}; img-src 'self' data: blob:; "
    "connect-src 'self'; worker-src 'self' blob:"
)
CDN_PACKAGE = re.compile(rf"^{re.escape(CDN)}((?:@[^/]+/)?[^/]+)/")
SPRING_GLASS_LIGHT_BG = "#FBFFFB"
# The only requests an artifact may make: the viewer, its frame, pinned jsDelivr npm files,
# data: or blob: URLs. Every jsDelivr request must name a version. Anything else is a
# reference the converter or the template missed.
ALLOWED_REQUEST = re.compile(
    rf"^(?:{re.escape(VIEWER_HOST)}|{re.escape(FRAME_HOST)}/deck\.html|"
    rf"{re.escape(CDN)}(?:@[\w.-]+/)?[\w.-]+@\d+\.\d+\.\d+/|data:|blob:)"
)
# Text that only the Reveal.js, tippy or Quarto theme files contain; none may be in an artifact.
LIBRARY_MARKERS = ("reveal.js 5.", "Reveal.initialize = ", "@popperjs", "tippy.js")
ARTIFACT_DECKS = (
    {
        "name": "Artifact template",
        "build": "template",
        "math_slide": "energy",
        "figure": ("phasor", "phasor"),
        "timeline": "timeline",
    },
    {
        "name": "Ramsey converted from a rendered website",
        "build": "website",
        "math_slide": "energy-sloshing",
        "figure": ("energy-sloshing", "lc-energy"),
        "timeline": None,
        "no_library_code": True,
    },
    {
        "name": "Ramsey with every kind of local reference inlined",
        "build": "kinds",
        "math_slide": "energy-sloshing",
        "figure": ("energy-sloshing", "lc-energy"),
        "timeline": None,
    },
    {
        "name": "Ramsey converted by build_artifact_html.py",
        "build": "ramsey",
        "math_slide": "energy-sloshing",
        "figure": ("energy-sloshing", "lc-energy"),
        "timeline": None,
    },
)


def build_artifact_decks(work: Path, site: Path) -> dict[str, Path]:
    """Build the npm package, then the template deck and the converted Ramsey deck."""
    dist = work / "dist"
    run_quietly(
        [sys.executable, str(ROOT / "_scripts/build_npm_slides.py"), "--out", str(dist)]
    )
    project = work / "ramsey-project"
    (project / "_extensions").mkdir(parents=True)
    (project / "_extensions/askr").symlink_to(
        ROOT / "_extensions/askr", target_is_directory=True
    )
    (project / "_quarto.yml").write_text(
        "project:\n  type: default\n", encoding="utf-8"
    )
    shutil.copytree(ROOT / "slides/ramsey", project / "slides/ramsey")
    run_quietly(
        [
            "quarto",
            "render",
            "slides/ramsey/index.qmd",
            "--to",
            "askr-revealjs",
            "--no-execute",
        ],
        cwd=project,
    )
    ramsey = work / "ramsey-artifact.html"
    # The converter that ships in the package, as a Quarto author fetches it.
    run_quietly(
        [
            sys.executable,
            str(dist / "tools/build_artifact_html.py"),
            str(project / "slides/ramsey/index.html"),
            "-o",
            str(ramsey),
        ]
    )
    # The same deck as a Quarto website renders it: libraries in `site_libs/` above the page.
    website = work / "ramsey-website-artifact.html"
    run_quietly(
        [
            sys.executable,
            str(dist / "tools/build_artifact_html.py"),
            str(site / "slides/ramsey/index.html"),
            "-o",
            str(website),
        ]
    )
    kinds = with_fixtures(
        project / "slides/ramsey/index.html",
        "kinds.html",
        "".join(markup for _, markup, _, _ in INLINED),
    )
    kinds_out = work / "kinds-artifact.html"
    run_quietly(
        [
            sys.executable,
            str(dist / "tools/build_artifact_html.py"),
            str(kinds),
            "-o",
            str(kinds_out),
        ]
    )
    return {
        "kinds": kinds_out,
        "dist": dist,
        "template": dist / "artifact-template.html",
        "ramsey": ramsey,
        "website": website,
        "rendered": project / "slides/ramsey/index.html",
    }


def run_quietly(command: list[str], cwd: Path | None = None) -> None:
    result = subprocess.run(command, cwd=cwd, capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(
            f"{' '.join(command[:3])} failed:\n{result.stdout}{result.stderr}"
        )


def serve_artifact_viewer(
    context: BrowserContext, page: Path, dist: Path, seen: dict
) -> None:
    """Answer the viewer page, the sandboxed frame with its CSP, and the CDN from local files.

    `askr-slides@<version>/dist/` is answered from the built `dist/` (the package is not
    published yet); Reveal.js and MathJax from the pinned npm packages. Any other request
    is aborted and recorded.
    """
    host_page = (
        f'<!doctype html><title>viewer</title><iframe src="{FRAME_HOST}/deck.html" '
        f'sandbox="{VIEWER_SANDBOX}" style="position:fixed;inset:0;width:100%;'
        'height:100%;border:0"></iframe>'
    )
    askr = {f"{CDN}askr-slides@{askr_version()}/dist/": dist}

    def answer(route: Route) -> None:
        url = route.request.url
        if url.rstrip("/") == VIEWER_HOST:
            route.fulfill(body=host_page, content_type="text/html")
        elif url == f"{FRAME_HOST}/deck.html":
            route.fulfill(
                body=page.read_bytes(),
                content_type="text/html; charset=utf-8",
                headers={"content-security-policy": ARTIFACT_CSP},
            )
        elif url.startswith(("data:", "blob:")):
            route.continue_()
        elif (file := cdn_file(url, askr)) and (package := CDN_PACKAGE.match(url)):
            seen["loaded from"].add(package.group(1))
            fulfill_cdn(route, file)
        else:
            seen["stray requests"].append(url[:120])
            route.abort()

    context.route(re.compile(r"^https?://"), answer)


def judge_artifact_deck(frame: Frame, spec: dict) -> dict:
    """What an artifact deck shows: styled slides, Reveal, math with `\\class`, motion, timeline."""
    seen: dict = {"reveal ready": settled(frame, READY)}
    seen["slides"] = frame.evaluate("Reveal.getSlides().length")
    seen["theme variables"] = frame.evaluate(
        "getComputedStyle(document.documentElement).getPropertyValue('--askr-slide-bg').trim()"
    )
    seen["footer position"] = frame.evaluate(
        "getComputedStyle(document.querySelector('.reveal .askr-slide-footer') "
        "|| document.body).position"
    )
    seen["header band"] = frame.evaluate(
        "!!document.querySelector('.askr-slide-chapter')"
    )
    seen["toolbars"] = frame.evaluate(
        "document.querySelectorAll('.askr-slides-controls').length"
    )
    seen["toolbar shown"] = poll_until(
        frame,
        "document.querySelector('.askr-slides-controls') && "
        "!document.querySelector('.askr-slides-controls').hidden",
    )
    seen["presenter button hidden"] = frame.evaluate(
        "document.getElementById('askr-slides-speaker').hidden"
    )
    go_to = "Reveal.slide(Reveal.getIndices(document.getElementById('{}')).h, 0, 99)"
    frame.evaluate(go_to.format(spec["math_slide"]))
    seen["class math typeset"] = poll_until(
        frame, "document.querySelector('mjx-container .askr-hl-1')"
    )
    seen["math errors"] = frame.evaluate(
        "document.querySelectorAll('mjx-merror, [data-mjx-error]').length"
    )
    slide, figure = spec["figure"]
    frame.evaluate(go_to.format(slide))
    seen["figure running"] = poll_until(frame, figure_is(figure, "running"))
    if spec["timeline"]:
        frame.evaluate(go_to.format(spec["timeline"]))
        seen["timeline running"] = poll_until(
            frame, figure_is("askr-timeline", "running")
        )
    # The toolbar's theme controls recolour the deck, as in a hosted one.
    frame.select_option("#askr-slides-palette", "coffee-terminal")
    seen["palette switch recolours"] = poll_until(
        frame,
        "getComputedStyle(document.documentElement).getPropertyValue('--askr-slide-bg')"
        f".trim() !== '{SPRING_GLASS_LIGHT_BG}'",
    )
    return seen


def artifact_deck_passes(seen: dict, spec: dict) -> bool:
    return bool(
        seen["reveal ready"]
        and seen["theme variables"].upper() == SPRING_GLASS_LIGHT_BG
        and seen["footer position"] == "absolute"
        and seen["header band"]
        and seen["toolbars"] == 1
        and seen["toolbar shown"]
        and seen["presenter button hidden"]
        and seen["class math typeset"]
        and seen["math errors"] == 0
        and seen["figure running"]
        and (seen["timeline running"] if spec["timeline"] else True)
        and seen["palette switch recolours"]
        and not seen["console and page errors"]
        and not seen["stray requests"]
        and not seen["requests outside the allowlist"]
    )


def check_artifact_viewer(browser: Browser, site: Path) -> list[Check]:
    """Each artifact deck works in a sandboxed viewer whose CSP allows jsDelivr npm only."""
    checks = []
    with tempfile.TemporaryDirectory(prefix="askr-artifact-") as work:
        built = build_artifact_decks(Path(work), site)
        for spec in ARTIFACT_DECKS:
            page = built[spec["build"]]
            sources = sorted(set(check_sources(page, page.read_text(encoding="utf-8"))))
            context = browser.new_context(viewport=VIEWPORT)
            seen: dict = {
                "html bytes": page.stat().st_size,
                "html loads from": len(sources),
                "stray requests": [],
                "loaded from": set(),
            }
            problems: list[str] = []
            context.add_init_script(BLOCK_POPUPS)
            context.add_init_script(REPORT_VIOLATIONS)
            serve_artifact_viewer(context, page, built["dist"], seen)
            browser_page = context.new_page()
            browser_page.on(
                "console",
                lambda message, problems=problems: (
                    problems.append(message.text[:160])
                    if message.type == "error"
                    else None
                ),
            )
            browser_page.on(
                "pageerror",
                lambda error, problems=problems: problems.append(str(error)[:160]),
            )
            requests: list[str] = []
            browser_page.on(
                "request",
                lambda request, seen_urls=requests: seen_urls.append(request.url),
            )
            browser_page.goto(VIEWER_HOST)
            frame = ready_frame(browser_page)
            seen |= judge_artifact_deck(frame, spec)
            context.close()
            seen["console and page errors"] = problems
            seen["requests"] = len(requests)
            seen["requests outside the allowlist"] = [
                url for url in requests if not ALLOWED_REQUEST.match(url)
            ]
            seen["loaded from"] = sorted(seen["loaded from"])
            if spec.get("no_library_code"):
                # Reveal.js and the theme must load from the CDN, not sit in the file.
                html = page.read_text(encoding="utf-8")
                seen["library code inlined"] = [
                    marker for marker in LIBRARY_MARKERS if marker in html
                ]
                seen["size under 400 kB"] = page.stat().st_size < 400_000
            passed = artifact_deck_passes(seen, spec) and not seen.get(
                "library code inlined"
            )
            checks.append(
                Check(
                    f"{spec['name']} in a sandboxed viewer (CSP: jsDelivr npm only)",
                    bool(passed) and seen.get("size under 400 kB", True),
                    seen,
                )
            )
        checks.append(check_converter_references(built["rendered"]))
    return checks


# Every kind of reference a deck can carry, each with what the converter must do. A kind
# the converter misses fails here, not in review.
PIXEL = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000100000000376ef9240000000a"
    "49444154789c6360000000020001e221bc330000000049454e44ae426082"
)
REMOTE = "https://example.com/a.png"
INLINED = (  # (name, markup added to the body, text that must be gone, text that must appear)
    (
        "CSS url(), local",
        "<style>.k1{background:url(assets/dot.png)}</style>",
        "assets/dot.png",
        "base64,",
    ),
    (
        "CSS @import, local",
        '<style>@import "assets/extra.css";</style>',
        "assets/extra.css",
        ".fixture-import",
    ),
    (
        "CSS image-set(), local",
        '<style>.k2{background:image-set("assets/dot.png" 1x)}</style>',
        'image-set("assets',
        "base64,",
    ),
    (
        "style attribute, local",
        '<div style="background:url(assets/dot.png)"></div>',
        "url(assets/dot.png)",
        "base64,",
    ),
    (
        "data-background-image, local",
        '<section data-background-image="assets/dot.png"></section>',
        'data-background-image="assets',
        "base64,",
    ),
    (
        "srcset, local",
        '<img srcset="assets/dot.png 1x, assets/dot.png 2x" alt="">',
        'srcset="assets',
        "base64,",
    ),
    (
        "img src, local",
        '<img src="assets/dot.png" alt="">',
        'src="assets/dot.png"',
        "base64,",
    ),
    (
        "SVG image href, local",
        '<svg><image href="assets/dot.png"/></svg>',
        'href="assets/dot.png"',
        "base64,",
    ),
    (
        "SVG xlink:href, local",
        '<svg><image xlink:href="assets/dot.png"/></svg>',
        'xlink:href="assets/dot.png"',
        "base64,",
    ),
    (
        "other data-* attribute, local",
        '<div data-fixture="assets/dot.png"></div>',
        'data-fixture="assets',
        "base64,",
    ),
    # Parsing edge cases: each is a way a reference can be written.
    (
        "linked stylesheet keeps its media",
        '<link rel="stylesheet" media="print" href="assets/print.css">',
        'href="assets/print.css"',
        '<style media="print">',
    ),
    (
        "CSS url(), quoted with parentheses",
        '<style>.k3{background:url("assets/plot(1).png")}</style>',
        "plot(1).png",
        "base64,",
    ),
    (
        "CSS url(), newlines inside",
        "<style>.k4{background:url(\n  assets/dot.png\n)}</style>",
        "assets/dot.png",
        "base64,",
    ),
    (
        "CSS url(), quoted with spaces around",
        '<style>.k5{background:url( "assets/my image.png" )}</style>',
        "my image.png",
        "base64,",
    ),
    (
        "CSS url(), escaped space",
        "<style>.k6{background:url(assets/my\\ image.png)}</style>",
        "my\\ image",
        "base64,",
    ),
    (
        "CSS URL() in capitals",
        "<style>.k7{background:URL(assets/dot.png)}</style>",
        "assets/dot.png",
        "base64,",
    ),
    (
        "CSS @import url() with media",
        "<style>@import url(assets/extra.css) screen;</style>",
        "assets/extra.css",
        "@media screen",
    ),
    (
        "CSS @import string with a media query",
        '<style>@import "assets/extra.css" (min-width: 1px);</style>',
        "assets/extra.css",
        "@media (min-width: 1px)",
    ),
    (
        "CSS @IMPORT in capitals",
        '<style>@IMPORT "assets/extra.css";</style>',
        "assets/extra.css",
        ".fixture-import",
    ),
    (
        "CSS image-set() url() with type()",
        '<style>.k8{background:image-set(url(assets/dot.png) 1x type("image/png"))}</style>',
        "assets/dot.png",
        'type("image/png")',
    ),
    (
        "CSS image-set() string with type()",
        '<style>.k9{background:image-set("assets/dot.png" 1x type("image/png"))}</style>',
        "assets/dot.png",
        'type("image/png")',
    ),
    (
        "srcset with a data: candidate",
        '<img srcset="data:image/gif;base64,R0lGODlhAQABAAAAACw= 1x, assets/dot.png 2x" alt="">',
        "assets/dot.png",
        "R0lGODlhAQABAAAAACw=",
    ),
    (
        "srcset with sizes",
        '<img srcset="assets/dot.png 480w, assets/dot.png 800w" sizes="(max-width: 600px) 480px, 800px" alt="">',
        'srcset="assets',
        'sizes="(max-width: 600px) 480px, 800px"',
    ),
    (
        "unquoted attribute value",
        '<img src=assets/dot.png alt="">',
        "src=assets/dot.png",
        "base64,",
    ),
    (
        "single-quoted attribute value",
        "<img src='assets/dot.png' alt=''>",
        "'assets/dot.png'",
        "base64,",
    ),
    (
        "capital tag and attribute names",
        '<IMG SRC="assets/dot.png" ALT="">',
        "assets/dot.png",
        "base64,",
    ),
    (
        "entity-quoted url() in a style attribute",
        '<div style="background:url(&quot;assets/dot.png&quot;)"></div>',
        "assets/dot.png",
        "base64,",
    ),
    (
        "numeric entity in a path",
        '<img src="assets/dot&#46;png" alt="">',
        "dot&#46;png",
        "base64,",
    ),
    (
        "query and &amp; after a local path",
        '<img src="assets/dot.png?v=1&amp;w=2" alt="">',
        "assets/dot.png",
        "base64,",
    ),
)
REFUSED = (  # (name, markup added to the body, what the error must name)
    ("CSS url(), remote", f'<style>.x{{background:url("{REMOTE}")}}</style>', REMOTE),
    ("CSS @import, remote", f'<style>@import url("{REMOTE}");</style>', REMOTE),
    (
        "CSS image-set(), remote",
        f'<style>.x{{background:image-set("{REMOTE}" 1x)}}</style>',
        REMOTE,
    ),
    (
        "style attribute, remote",
        f'<div style="background:url({REMOTE})"></div>',
        REMOTE,
    ),
    (
        "data-background-image, remote",
        f'<section data-background-image="{REMOTE}"></section>',
        REMOTE,
    ),
    ("srcset, remote", f'<img srcset="{REMOTE} 1x" alt="">', REMOTE),
    ("img src, remote", f'<img src="{REMOTE}" alt="">', REMOTE),
    ("SVG image href, remote", f'<svg><image href="{REMOTE}"/></svg>', REMOTE),
    ("other data-* attribute, remote", f'<div data-fixture="{REMOTE}"></div>', REMOTE),
    ("script src, remote", f'<script src="{REMOTE}"></script>', REMOTE),
    (
        "local file that does not exist",
        '<img src="assets/missing.png" alt="">',
        "assets/missing.png",
    ),
    (
        "CDN URL without a pinned version",
        '<img src="https://cdn.jsdelivr.net/npm/pkg/a.png" alt="">',
        "https://cdn.jsdelivr.net/npm/pkg/a.png",
    ),
    (
        "local background video",
        '<section data-background-video="assets/clip.mp4"></section>',
        "assets/clip.mp4",
    ),
    (
        "data: URI as a background video",
        '<section data-background-video="data:video/mp4;base64,AAAA"></section>',
        "data:video/mp4;base64",
    ),
    (
        "srcset: remote beside a data: candidate",
        f'<img srcset="data:image/gif;base64,R0lGODlhAQABAAAAACw= 1x, {REMOTE} 2x" alt="">',
        REMOTE,
    ),
    (
        "remote URL with &amp; in a query",
        '<img src="https://example.com/a.png?x=1&amp;y=2" alt="">',
        "https://example.com/a.png?x=1&y=2",
    ),
    (
        "CSS URL() in capitals, remote",
        f"<style>.x{{background:URL({REMOTE})}}</style>",
        REMOTE,
    ),
    (
        "CSS @import string with media, remote",
        f'<style>@import "{REMOTE}" screen;</style>',
        REMOTE,
    ),
    ("CSS @IMPORT url(), remote", f"<style>@IMPORT url({REMOTE});</style>", REMOTE),
    (
        "CSS url(), quoted with parentheses, remote",
        '<style>.x{background:url("https://example.com/plot(1).png")}</style>',
        "https://example.com/plot(1).png",
    ),
    (
        "preload link, remote",
        f'<link rel="preload" href="{REMOTE}" as="image">',
        REMOTE,
    ),
)
KEPT = (  # (name, markup, text that must remain)
    (
        "pinned jsDelivr npm URL",
        '<img src="https://cdn.jsdelivr.net/npm/pkg@1.0.0/a.png" alt="">',
        "https://cdn.jsdelivr.net/npm/pkg@1.0.0/a.png",
    ),
    (
        "data: URI",
        '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="">',
        "data:image/gif",
    ),
    (
        "link to another site",
        '<a href="https://example.com/page">x</a>',
        "https://example.com/page",
    ),
    ("SVG anchor reference", '<svg><use href="#shape"/></svg>', 'href="#shape"'),
    (
        "pinned background videos",
        '<section data-background-video="https://cdn.jsdelivr.net/npm/pkg@1.0.0/a.mp4,https://cdn.jsdelivr.net/npm/pkg@1.0.0/b.webm"></section>',
        "pkg@1.0.0/a.mp4,https://cdn.jsdelivr.net/npm/pkg@1.0.0/b.webm",
    ),
    (
        "URL text inside a CSS comment",
        "<style>/* url(https://example.com/x.png) */.k{}</style>",
        "https://example.com/x.png",
    ),
    (
        "URL text inside a CSS string",
        '<style>.k{content:"url(https://example.com/x.png)"}</style>',
        "https://example.com/x.png",
    ),
)


def with_fixtures(rendered: Path, name: str, markup: str) -> Path:
    """Copy a rendered deck beside itself with `markup` added to its body, and the files it names."""
    (rendered.parent / "assets/dot.png").write_bytes(PIXEL)
    (rendered.parent / "assets/extra.css").write_text(".fixture-import{color:red}\n")
    (rendered.parent / "assets/print.css").write_text(".fixture-print{color:red}\n")
    (rendered.parent / "assets/plot(1).png").write_bytes(PIXEL)
    (rendered.parent / "assets/my image.png").write_bytes(PIXEL)
    page = rendered.with_name(name)
    html = rendered.read_text(encoding="utf-8")
    page.write_text(html.replace("</body>", markup + "</body>", 1), encoding="utf-8")
    return page


def convert_outcome(page: Path) -> tuple[str, str]:
    """Convert and audit a page: ('converted', text) or ('refused', the error)."""
    try:
        text, _ = convert(page, None, None)
        check_sources(page, text)
    except SystemExit as stop:
        return "refused", str(stop)
    return "converted", text


def check_converter_references(rendered: Path) -> Check:
    """The converter inlines, keeps or refuses each kind of reference as the rule says."""
    seen: dict = {}
    for index, (name, markup, gone, present) in enumerate(INLINED):
        outcome, text = convert_outcome(
            with_fixtures(rendered, f"k{index}.html", markup)
        )
        ok = outcome == "converted" and gone not in text and present in text
        seen[name] = "inlined" if ok else f"WRONG: {outcome}: {text[:160]}"
    for index, (name, markup, named) in enumerate(REFUSED):
        outcome, text = convert_outcome(
            with_fixtures(rendered, f"r{index}.html", markup)
        )
        ok = outcome == "refused" and named in text
        seen[name] = (
            "refused, names the URL" if ok else f"WRONG: {outcome}: {text[:160]}"
        )
    for index, (name, markup, remains) in enumerate(KEPT):
        outcome, text = convert_outcome(
            with_fixtures(rendered, f"p{index}.html", markup)
        )
        ok = outcome == "converted" and remains in text
        seen[name] = "kept" if ok else f"WRONG: {outcome}: {text[:160]}"
    passed = all(not value.startswith("WRONG") for value in seen.values())
    return Check(
        "converter inlines, keeps or refuses each kind of reference", passed, seen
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
        frame = ready_frame(page)
        seen = {}
        for slide, figure in (
            ("step-stage", None),
            ("scripted-figure", "phasor"),
            ("timeline", "askr-timeline"),
        ):
            frame.evaluate(
                f"Reveal.slide(Reveal.getIndices(document.getElementById('{slide}')).h, 0, 99)"
            )
            if figure:
                wait_until(frame, figure_is(figure, "running"))
            wait_until(frame, "!!document.querySelector('mjx-container .askr-hl-1')")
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
