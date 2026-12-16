#!/usr/bin/env python3
"""Screenshot the cover of each Slides example for the Gallery's example pages.

This script owns the thumbnails in `slides/assets/examples/`. The card wall
(`slides/examples.qmd`) and the preview poster on each example page
(`slides/examples/<name>.qmd`) show them, in light and dark and in each
language. Every thumbnail is a screenshot of the real rendered deck; nothing
is drawn by hand. It does not run in CI. Run it by hand after the Gallery
build when a cover changes or an example is added:

    quarto render
    python3 _scripts/build_2q1c_portable.py   # builds the academic talk's file
    uv run --with playwright==1.57.0 playwright install chromium   # once
    uv run --with playwright==1.57.0 python _scripts/build_example_thumbnails.py

Each deck opens with reduced motion, so a scripted cover shows its resting
frame, and in the mode the thumbnail is for. The shot is the slide alone: the
deck docks its toolbar below the slide, and the window is one toolbar taller
than the 1280 x 720 slide so the slide keeps its full size. MathJax
requests are answered from the pinned npm packages (fetched with `npm pack`,
so npm is needed) and nothing else leaves the machine, as in
`check_slide_motion.py`. Chromium then encodes
the screenshot as a small WebP.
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
THUMBNAIL_SIZE = {"width": 960, "height": 540}
WEBP_QUALITY = 0.8
# A busy machine loads a large single file slowly; wait for a condition, not a delay.
PATIENCE = 120_000


@dataclass(frozen=True)
class ExampleDeck:
    """One Slides example: its page name and its English deck under `_site`.

    `name` is the example page `slides/examples/<name>.qmd` and the prefix of
    its thumbnails. The Traditional Chinese deck is the same path under `zh-TW/`.
    """

    name: str
    deck: str

    def page(self, locale: str) -> str:
        return self.deck if locale == "en" else f"zh-TW/{self.deck}"

    def thumbnail(self, locale: str, mode: str) -> Path:
        return THUMBNAILS / f"{self.name}-{locale}-{mode}.webp"


EXAMPLES = (
    ExampleDeck("ramsey", "slides/ramsey/index.html"),
    ExampleDeck("agent-round", "slides/agent-round/index.html"),
    ExampleDeck("floating-2q1c", "slides/floating-2q1c/slides.html"),
    # The academic talk is hosted only as the HTML starter's packaged single file.
    ExampleDeck("academic-talk", "slides/assets/askr-slides-html-example.html"),
    ExampleDeck("motion-examples", "slides/motion-examples/index.html"),
)

# A packaged single file draws its deck inside its own audience frame; a Quarto
# deck is the page itself. The value is the deck's mode once it is ready to shoot.
DECK_READY = """() => {
  const nested = document.querySelector("#askr-slides-audience iframe");
  const deck = nested ? nested.contentWindow : window;
  if (!deck?.Reveal?.isReady?.() || deck.document.fonts.status !== "loaded") return null;
  if ([...deck.document.images].some(image => !image.complete)) return null;
  return deck.document.documentElement.dataset.askrTheme || null;
}"""

# A single file ignores `?mode=`; T is the deck's documented light/dark key
# (`slides/controls.qmd`), the same one the example pages press.
PRESS_T = """() => {
  const nested = document.querySelector("#askr-slides-audience iframe");
  const deck = nested ? nested.contentDocument : document;
  deck.dispatchEvent(new KeyboardEvent("keydown", { key: "t", bubbles: true }));
}"""

# Where the slide is drawn: the deck's Reveal viewport, in page coordinates.
SLIDE_AREA = """() => {
  const nested = document.querySelector("#askr-slides-audience iframe");
  const deck = nested ? nested.contentDocument : document;
  const offset = nested ? nested.getBoundingClientRect() : { x: 0, y: 0 };
  const area = deck.querySelector(".reveal-viewport").getBoundingClientRect();
  return { x: offset.x + area.x, y: offset.y + area.y, width: area.width, height: area.height };
}"""

# Two frames let figures that redraw on `askr:theme-change` paint before the shot.
NEXT_PAINT = "() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))"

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
                    png = screenshot_cover(deck_page, url, mode)
                    target = example.thumbnail(locale, mode)
                    target.write_bytes(encode_webp(encoder, png))
                    print(f"{target.relative_to(ROOT)}: {target.stat().st_size} bytes")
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


def screenshot_cover(page: Page, url: str, mode: str) -> bytes:
    """Open a deck on its cover in `mode` and return a PNG of the slide."""
    page.goto(url)
    deck_mode = page.wait_for_function(DECK_READY, timeout=PATIENCE).json_value()
    if deck_mode != mode:
        page.evaluate(PRESS_T)
        page.wait_for_function(f"() => ({DECK_READY})() === {mode!r}", timeout=PATIENCE)
    page.evaluate(NEXT_PAINT)
    area = page.evaluate(SLIDE_AREA)
    if (area["width"], area["height"]) != (SLIDE_SIZE["width"], SLIDE_SIZE["height"]):
        raise SystemExit(
            f"{url}: the slide is {area['width']} x {area['height']}, not 1280 x 720; "
            "check the toolbar height in WINDOW_SIZE."
        )
    return page.screenshot(clip=area)


def encode_webp(page: Page, png: bytes) -> bytes:
    """Scale a PNG to the thumbnail size and encode it as WebP in Chromium."""
    encoded = page.evaluate(
        ENCODE_WEBP,
        {
            "png": base64.b64encode(png).decode("ascii"),
            "quality": WEBP_QUALITY,
            **THUMBNAIL_SIZE,
        },
    )
    return base64.b64decode(encoded)


if __name__ == "__main__":
    main()
