#!/usr/bin/env python3
"""Screenshot each Slides example for the Gallery's card wall and example pages.

This script owns the thumbnails in `slides/assets/examples/`, two kinds per
deck, each in light and dark and in each language:

- `<name>-slide-<locale>-<mode>.webp`: the deck's representative slide (its
  `slide` in `EXAMPLES`), shown on its card in `slides/examples.qmd`;
- `<name>-cover-<locale>-<mode>.webp`: the deck's cover, the poster of the
  click-to-load preview on `slides/examples/<name>.qmd`.

Every thumbnail is a screenshot of the real rendered deck; nothing is drawn
by hand. It does not run in CI. Run it by hand after the Gallery build when a
cover or a representative slide changes, or an example is added:

    quarto render
    python3 _scripts/build_2q1c_portable.py   # builds the academic talk's file
    uv run --with playwright==1.57.0 playwright install chromium   # once
    uv run --with playwright==1.57.0 python _scripts/build_example_thumbnails.py

Each deck opens with reduced motion, so a scripted figure shows its resting
frame, and the representative slide is shot with every fragment shown: the
slide's final picture. The deck is switched to the thumbnail's mode with its
own light/dark button. The shot is the slide alone: the deck docks its
toolbar below the slide, and the window is one toolbar taller than the
1280 x 720 slide so the slide keeps its full size. MathJax requests are
answered from the pinned npm packages (fetched with `npm pack`, so npm is
needed) and nothing else leaves the machine, as in `check_slide_motion.py`.
Chromium then encodes the screenshot as a small WebP.
"""

import base64
from dataclasses import dataclass
from pathlib import Path

from askr_build import ROOT
from check_slide_motion import serve, serve_cdn_locally
from playwright.sync_api import Page, sync_playwright


THUMBNAILS = ROOT / "slides/assets/examples"
LOCALES = ("en", "zh-TW")
MODES = ("light", "dark")
# Askr decks are 1280 x 720 (`_extension.yml`) and dock a 56 px toolbar below
# the slide at this width (`--askr-slides-dock-height` in `slides.scss`).
SLIDE_SIZE = {"width": 1280, "height": 720}
WINDOW_SIZE = {"width": 1280, "height": 720 + 56}
# A card shows its thumbnail about 300 px wide, a preview poster about 630 px;
# each size covers a 2x display.
THUMBNAIL_SIZES = {
    "slide": {"width": 640, "height": 360},
    "cover": {"width": 960, "height": 540},
}
WEBP_QUALITY = 0.8
# A busy machine loads a large single file slowly; wait for a condition, not a delay.
PATIENCE = 120_000


@dataclass(frozen=True)
class ExampleDeck:
    """One Slides example: its page name, its English deck under `_site`, and its representative slide.

    `name` is the example page `slides/examples/<name>.qmd` and the prefix of
    its thumbnails. The Traditional Chinese deck is the same path under
    `zh-TW/`. `slide` is the id of the representative slide: the card shows
    it, and the page's "try" button opens the deck there.
    """

    name: str
    deck: str
    slide: str

    def page(self, locale: str) -> str:
        return self.deck if locale == "en" else f"zh-TW/{self.deck}"

    def thumbnail(self, kind: str, locale: str, mode: str) -> Path:
        return THUMBNAILS / f"{self.name}-{kind}-{locale}-{mode}.webp"


EXAMPLES = (
    ExampleDeck("waves", "slides/waves/slides.html", "motion"),
    ExampleDeck("ramsey", "slides/ramsey/index.html", "phase-becomes-population"),
    ExampleDeck("agent-round", "slides/agent-round/index.html", "replay"),
    ExampleDeck("purcell-filter", "slides/purcell-filter/index.html", "zero-on-qubit"),
    ExampleDeck("s21-linewidth", "slides/s21-linewidth/index.html", "guess-cable"),
    ExampleDeck("maxwell-circuit", "slides/maxwell-circuit/index.html", "dielectric"),
    ExampleDeck(
        "four-wave-mixing", "slides/four-wave-mixing/index.html", "two-endings"
    ),
    ExampleDeck(
        "floating-2q1c", "slides/floating-2q1c/slides.html", "regional-participation"
    ),
    # The academic talk is hosted only as the HTML starter's packaged single
    # file, which has no slide links; its card shows its topology figure.
    ExampleDeck(
        "academic-talk", "slides/assets/askr-slides-html-example.html", "circuit-model"
    ),
    ExampleDeck(
        "motion-examples", "slides/motion-examples/index.html", "scripted-figure"
    ),
)

# A packaged single file draws its deck inside its own audience frame; a Quarto
# deck is the page itself. Each script below starts by finding the deck.
FIND_DECK = """const nested = document.querySelector("#askr-slides-audience iframe");
  const deck = nested ? nested.contentWindow : window;"""

# The deck's mode once it is ready to shoot.
DECK_READY = f"""() => {{
  {FIND_DECK}
  if (!deck?.Reveal?.isReady?.() || deck.document.fonts.status !== "loaded") return null;
  if ([...deck.document.images].some(image => !image.complete)) return null;
  return deck.document.documentElement.dataset.askrTheme || null;
}}"""

# A single file ignores `?mode=`. The deck's own light/dark button runs the
# toolbar's setter, the same one the example pages use.
SWITCH_MODE = f"""() => {{
  {FIND_DECK}
  deck.document.getElementById("askr-slides-mode").click();
}}"""

# Go to a slide with every fragment shown (Reveal shows each fragment whose
# index is at most the one asked for), so step stages reach their last step.
SHOW_SLIDE = f"""(id) => {{
  {FIND_DECK}
  const slide = deck.document.getElementById(id);
  if (!slide) return false;
  const {{ h, v }} = deck.Reveal.getIndices(slide);
  deck.Reveal.slide(h, v, Number.MAX_SAFE_INTEGER);
  return deck.Reveal.getCurrentSlide() === slide;
}}"""

# Typeset math and drawn Plotly charts, then two frames so figures that redraw
# on a slide or theme change have painted.
SETTLED = f"""async () => {{
  {FIND_DECK}
  await deck.MathJax?.startup?.promise;
  await deck.document.fonts.ready;
  const charts = [...deck.Reveal.getCurrentSlide().querySelectorAll(".js-plotly-plot")];
  while (charts.some(chart => !chart.querySelector(".main-svg"))) {{
    await new Promise(done => setTimeout(done, 50));
  }}
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
}}"""

# Where the slide is drawn: the deck's Reveal viewport, in page coordinates.
SLIDE_AREA = """() => {
  const nested = document.querySelector("#askr-slides-audience iframe");
  const deck = nested ? nested.contentDocument : document;
  const offset = nested ? nested.getBoundingClientRect() : { x: 0, y: 0 };
  const area = deck.querySelector(".reveal-viewport").getBoundingClientRect();
  return { x: offset.x + area.x, y: offset.y + area.y, width: area.width, height: area.height };
}"""

ENCODE_WEBP = """async ({ png, width, height, quality }) => {
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  const url = canvas.toDataURL("image/webp", quality);
  return url.slice(url.indexOf(",") + 1);
}"""


def main() -> None:
    site = ROOT / "_site"
    require_rendered_decks(site)
    THUMBNAILS.mkdir(parents=True, exist_ok=True)
    with serve(site) as origin, sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        context = browser.new_context(viewport=WINDOW_SIZE, reduced_motion="reduce")
        serve_cdn_locally(context)
        deck_page = context.new_page()
        encoder = context.new_page()
        for example in EXAMPLES:
            for locale in LOCALES:
                for mode in MODES:
                    url = f"{origin}/{example.page(locale)}?mode={mode}"
                    open_deck(deck_page, url, mode)
                    shots = {"cover": screenshot_slide(deck_page, url)}
                    show_slide(deck_page, url, example.slide)
                    shots["slide"] = screenshot_slide(deck_page, url)
                    for kind, png in shots.items():
                        target = example.thumbnail(kind, locale, mode)
                        target.write_bytes(encode_webp(encoder, png, kind))
                        print(
                            f"{target.relative_to(ROOT)}: {target.stat().st_size} bytes"
                        )
        browser.close()


def require_rendered_decks(site: Path) -> None:
    for example in EXAMPLES:
        for locale in LOCALES:
            deck = site / example.page(locale)
            if not deck.is_file():
                raise SystemExit(
                    f"Missing {deck}. Run `quarto render` and "
                    "`python3 _scripts/build_2q1c_portable.py` first."
                )


def open_deck(page: Page, url: str, mode: str) -> None:
    """Open a deck on its cover, in `mode`."""
    page.goto(url)
    deck_mode = page.wait_for_function(DECK_READY, timeout=PATIENCE).json_value()
    if deck_mode != mode:
        page.evaluate(SWITCH_MODE)
        page.wait_for_function(f"() => ({DECK_READY})() === {mode!r}", timeout=PATIENCE)


def show_slide(page: Page, url: str, slide: str) -> None:
    if not page.evaluate(SHOW_SLIDE, slide):
        raise SystemExit(f"{url}: no slide with id {slide!r}; fix EXAMPLES.")


def screenshot_slide(page: Page, url: str) -> bytes:
    """Return a PNG of the slide on screen, once its math, charts and figures have settled."""
    page.evaluate(SETTLED)
    area = page.evaluate(SLIDE_AREA)
    if (area["width"], area["height"]) != (SLIDE_SIZE["width"], SLIDE_SIZE["height"]):
        raise SystemExit(
            f"{url}: the slide is {area['width']} x {area['height']}, not 1280 x 720; "
            "check the toolbar height in WINDOW_SIZE."
        )
    return page.screenshot(clip=area)


def encode_webp(page: Page, png: bytes, kind: str) -> bytes:
    """Scale a PNG to the size for its kind and encode it as WebP in Chromium."""
    encoded = page.evaluate(
        ENCODE_WEBP,
        {
            "png": base64.b64encode(png).decode("ascii"),
            "quality": WEBP_QUALITY,
            **THUMBNAIL_SIZES[kind],
        },
    )
    return base64.b64decode(encoded)


if __name__ == "__main__":
    main()
