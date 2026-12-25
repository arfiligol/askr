#!/usr/bin/env python3
"""Check that a PDF of a deck shows what the screen shows, whatever is on the slides.

This script owns the checks for `_extensions/askr/slides-print.html`. A printed page is
the slide in one state of a talk, a step and a note that is open or not, so there is one
promise: the page is the picture of the screen in that state. Errors sit in combinations
of content that nobody thought of, so the script makes the combinations itself:

- **steps**: slides with two parts of every kind, in every order of steps, with a note
  each or one for both. Every element on the page has to be where and as it is on the
  screen, the real PDF has to hold the same text, and the pages have to be those of the
  proven rule in `check_slide_model.py`;
- **notes**: every size and kind of content, with the word at nine places, on plain and
  stacked slides. In the real PDF the note has to be whole, down to its last letter, and
  clear of the number;
- **charts**: a chart that draws late, in every kind of step, and different charts that
  share an ID by mistake; and a late chart that makes its slide taller prints like one that
  was there from the start, over more sheets and on centered slides too;
- **settings** of Reveal that change its print view: a deck without steps, a centered deck,
  and a deck that asks for the print view itself;
- **the sample deck** of `check_slide_hints.py`, rendered by Quarto, also with the E key.

Every PDF is made from the links in the menu of Presenter files, as they are, and read
with pdfium, the engine of Chrome's PDF viewer. The check does not run in CI; run it by hand when `slides-print.html`, the cards, the steps or the slide
styles change. It takes a few minutes:

    uv run --with playwright==1.57.0 playwright install chromium   # once
    uv run --with playwright==1.57.0 --with pypdfium2==5.16.0 --with pillow==13.0.0 \\
        python _scripts/check_slide_print.py

It leaves out browsers other than Chromium, and content that an author's own script draws
late into an element by its ID; `AskrMotion` figures and Plotly charts are covered.
"""

import re
import sys
import tempfile
from collections import Counter
from collections.abc import Callable, Sequence
from concurrent.futures import ProcessPoolExecutor
from functools import reduce
from io import BytesIO
from itertools import combinations_with_replacement, product
from pathlib import Path

from askr_build import ROOT
from check_slide_hints import (
    EVERY_STEP,
    ONE_PER_SLIDE,
    printed,
    render_sample,
)
from check_slide_model import pages
from check_slide_motion import Check, deck, report, serve, wait_until
from PIL import ImageChops, ImageFilter
from PIL.Image import Image
from PIL.Image import open as open_image
from playwright.sync_api import Browser, Page, sync_playwright
from pypdfium2 import PdfDocument


SLIDE = {"width": 1280, "height": 720}
WINDOW = {"width": 1280, "height": 776}  # the toolbar takes 56
PLOTLY = ROOT / "slides/floating-2q1c/assets/plotly-basic-3.1.0.min.js"
SHEET = (0, 0, 1280, 719)  # Reveal's printed page is 1 px shorter than the slide
FORMS = ("every step", "one per slide")
STILL = """addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend",
  "<style>* { transition: none !important; animation: none !important; }</style>"))"""
Links = dict[str, str]  # for each form, what its link in the menu adds to the address


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="askr-print-") as name:
        site = render_sample(Path(name) / "sample")
        links = print_links(site)
        jobs = [
            (check_sample, site, links),
            (check_shortcut, site, links),
            (check_print_setting, site, links),
            (check_without_steps, site, links),
            (check_centered, site, links),
            (check_sample_pages, site, links),
            *((check_charts, site, links, part) for part in range(3)),
            (check_late_height, site, links),
            *((check_notes, site, links, part) for part in range(2)),
            *((check_steps, site, links, part) for part in range(4)),
        ]
        with ProcessPoolExecutor(max_workers=4) as pool:
            running = [pool.submit(in_browser, *job) for job in jobs]
            checks = [job.result() for job in running]
    report(checks)


def print_links(site: Path) -> Links:
    """Read the two links from the menu of a presenter window."""
    with serve(site) as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        with deck(browser, f"{base}/index.html") as (page, _):
            with page.expect_popup() as popup:
                page.click("#askr-slides-speaker")
            window = popup.value
            menu = "#askr-presenter-files-toggle"
            window.wait_for_selector(menu)
            window.evaluate(f"document.querySelector('{menu}').click()")
            addresses = window.eval_on_selector_all(
                "a.askr-presenter-files-pdf",
                "(links) => links.map((link) => link.href)",
            )
        browser.close()
    queries = [address.partition("?")[2] for address in addresses]
    return dict(zip(FORMS, queries, strict=True))


def in_browser(
    check: Callable[..., Check], site: Path, links: Links, *part: int
) -> Check:
    with serve(site) as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        result = check(browser, site, base, links, *part)
        browser.close()
    return result


# ---- Decks made of combinations ----


def with_setting(html: str, name: str, value: str) -> str:
    """Change a setting in the deck's `Reveal.initialize`."""
    html, count = re.subn(rf"(?m)^( *{name}: )[^,\n]+", rf"\g<1>{value}", html)
    if count != 1:
        raise SystemExit(f"The deck sets `{name}` {count} times, not once.")
    return html


def write_deck(site: Path, name: str, slides: Sequence[str], **settings: str) -> str:
    """Put the slides into the sample deck in place of its own; return the page."""
    html = (site / "index.html").read_text(encoding="utf-8")
    for setting, value in settings.items():
        html = with_setting(html, setting, value)
    start = html.index('<section id="title-slide"')
    end = html.rindex("</section>") + len("</section>")
    page = f"{name}.html"
    (site / page).write_text(html[:start] + "".join(slides) + html[end:], "utf-8")
    return page


def word(note: str, classes: str = "", step: str = "") -> str:
    return f'<a class="askr-preview {classes}" href="#{note}"{step}>word</a>'


def note_with(name: str, content: str) -> str:
    return f'<div id="{name}" class="askr-link-summary">{content}</div>'


def cues(steps: int) -> str:
    return "".join(
        f'<div class="fragment askr-cue" data-fragment-index="{step}"></div>'
        for step in range(1, steps + 1)
    )


FRAGMENTS = (
    "",
    "fade-out",
    "current-visible",
    "fade-in-then-out",
    "fade-in-then-semi-out",
    "semi-fade-out",
    "fade-up",
    "highlight-red",
)
PARTS = [
    ("plain", "", 1),
    *product(("stage", "own style"), ("",), (1, 2)),
    *product(("block", "word"), FRAGMENTS, (1, 2)),
]


# A deck may show a step with a style of its own, here by opacity and with a transition.
OWN_STYLE = """<style>.own-1, .own-2 { opacity: 0; transition: opacity .3s; }
  [data-askr-step="1"] .own-1, [data-askr-step="2"] :is(.own-1, .own-2) { opacity: 1; }</style>"""


def part_of_slide(kind: str, fragment: str, step: int, note: str) -> str:
    """One paragraph with a word: always there, or shown, hidden or changed by a step."""
    index = f' data-fragment-index="{step}"'
    if kind == "word":
        return f"<p>Its {word(note, f'fragment {fragment}', index)}.</p>"
    paragraph = f"<p>A {word(note)} in a sentence.</p>"
    if kind == "stage":
        return f'<div data-askr-from="{step}">{paragraph}</div>'
    if kind == "own style":
        return f'<div class="own-{step}">{paragraph}</div>'
    if kind == "block":
        return f'<div class="fragment {fragment}"{index}>{paragraph}</div>'
    return paragraph


# ---- Steps: every element where and as it is on the screen ----

# What can be seen of a slide: each text and the open card, with place, size and color.
SEEN = """(slide) => {
  const origin = slide.getBoundingClientRect(), seen = [];
  const look = (element, opacity) => {
    if (element.matches("script, style, template, aside, .slide-number")) return;
    const style = getComputedStyle(element);
    if (style.display === "none") return;
    opacity *= Number(style.opacity);
    const text = [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim());
    if (style.visibility === "visible" && opacity > 0 && (text || element.matches("[data-askr-card]"))) {
      const box = element.getBoundingClientRect();
      const top = element.closest(".askr-slide-footer") ? box.bottom - origin.bottom : box.y - origin.y;
      seen.push([element.textContent.trim().slice(0, 24), box.x - origin.x, top, box.width, box.height,
        opacity * 10].map((value) => typeof value === "number" ? Math.round(value) : value)
        .concat(style.color, style.borderBottomStyle).join(" "));
    }
    for (const child of element.children) look(child, opacity);
  };
  look(slide, 1);
  return seen.join("\\n");
}"""
# The text that can be read on a slide, for a comparison with the text of the PDF.
TEXT = """(slide) => {
  const words = [];
  const read = (element, opacity) => {
    if (element.matches("script, style, template, aside, .slide-number")) return;
    const style = getComputedStyle(element);
    opacity *= Number(style.opacity);
    if (style.display === "none") return;
    for (const node of element.childNodes) {
      if (node.nodeType === 1) read(node, opacity);
      else if (node.nodeType === 3 && opacity > 0 && style.visibility === "visible") words.push(node.data);
    }
  };
  read(slide, 1);
  return words.join(" ");
}"""
OPACITY = """const opacity = (part) => part ? Number(getComputedStyle(part).opacity) * opacity(part.parentElement) : 1;
  const visible = (word) => getComputedStyle(word).visibility === "visible" && opacity(word) > 0;"""
# Go to a state as a person does: step by step, then open the note.
GO = """([slide, step, note]) => {
  OPACITY
  AskrHints.close();
  const { h, v } = Reveal.getIndices(document.getElementById(slide));
  Reveal.slide(h, v, -1);
  for (let shown = 0; shown < step; shown += 1) Reveal.nextFragment();
  const words = [...document.querySelectorAll("a[data-askr-hint]")];
  if (note) AskrHints.show(words.findIndex((word) => word.getAttribute("aria-controls") === note && visible(word)));
}""".replace("OPACITY", OPACITY)
# The notes whose words each step of each slide shows, read from the running deck.
SHOWN = """() => {
  OPACITY
  return [...document.querySelectorAll(".slides section")].filter((slide) => !slide.querySelector("section")).map((slide) => {
    const { h, v } = Reveal.getIndices(slide), steps = [];
    Reveal.slide(h, v, -1);
    do steps.push([...slide.querySelectorAll("a[data-askr-hint]")].filter(visible)
      .map((word) => word.getAttribute("aria-controls")));
    while (Reveal.nextFragment());
    return [slide.id, steps];
  });
}""".replace("OPACITY", OPACITY)
PRINTED = """() => {
  const steps = {};
  return [...document.querySelectorAll(".pdf-page")].map((page) => {
    const slide = page.querySelector("section");
    const note = page.querySelector("[data-askr-open]")?.id ?? null;
    if (!note) steps[slide.id] = (steps[slide.id] ?? -1) + 1;
    return [slide.id, steps[slide.id], note];
  });
}"""


def check_steps(
    browser: Browser, site: Path, base: str, links: Links, part: int
) -> Check:
    """Two parts of every kind on a slide, with a note each or one for both."""
    chosen = PAIRS[part::4]
    page = write_deck(site, f"steps-{part}", slides_with(chosen))
    count, faults = compare_forms(browser, f"{base}/{page}", links, chosen)
    name = f"steps {part + 1} of 4: {len(chosen)} slides, {count} pages of real PDFs"
    return Check(name, not faults, faults[:6])


def check_without_steps(browser: Browser, site: Path, base: str, links: Links) -> Check:
    """With `fragments: false` a talk shows every part all the time; so does the PDF."""
    chosen = PAIRS[::12]
    page = write_deck(site, "no-steps", slides_with(chosen), fragments="false")
    count, faults = compare_forms(browser, f"{base}/{page}", links, chosen)
    name = f"a deck without steps: {len(chosen)} slides, {count} pages of real PDFs"
    return Check(name, not faults, faults[:6])


def check_centered(browser: Browser, site: Path, base: str, links: Links) -> Check:
    """`center: true` moves nothing on an Askr slide, on the screen or on paper."""
    chosen = PAIRS[::24]
    page = write_deck(site, "centered", slides_with(chosen), center="true")
    count, faults = compare_forms(browser, f"{base}/{page}", links, chosen)
    name = f"a centered deck: {len(chosen)} slides, {count} pages of real PDFs"
    return Check(name, not faults, faults[:6])


PAIRS = list(product(combinations_with_replacement(PARTS, 2), (False, True)))


def slides_with(chosen: Sequence[tuple]) -> list[str]:
    slides = []
    for number, ((one, two), shared) in enumerate(chosen):
        notes = [f"n{number}a", f"n{number}a" if shared else f"n{number}b"]
        parts = part_of_slide(*one, notes[0]) + part_of_slide(*two, notes[1])
        slides.append(
            f'<section id="s{number}" class="slide level3"><h3>Slide</h3>'
            f'<div data-askr-steps="">{parts}{cues(2)}</div>'
            + "".join(note_with(name, f"<p>{name}.</p>") for name in sorted({*notes}))
            + "</section>"
        )
    slides[0] = slides[0].replace("<h3>", f"{OWN_STYLE}<h3>", 1)
    return slides


def compare_forms(
    browser: Browser, url: str, links: Links, chosen: Sequence[tuple]
) -> tuple[int, list[str]]:
    """Hold both forms of the PDF to the screen; return the number of pages and faults."""
    faults, count = [], 0
    with deck(browser, url, viewport=WINDOW, init=STILL) as (screen, errors):
        every = [
            (slide, step, note)
            for slide, steps in screen.evaluate(SHOWN)
            for step, note in pages(steps)
        ]
        last = {slide: step for slide, step, _ in every}
        wanted = {
            "every step": every,
            "one per slide": [(slide, step, None) for slide, step in last.items()],
        }
        for form, expected in wanted.items():
            count += len(expected)
            printed_pages = read_pages(browser, f"{url}?{links[form]}")
            if form == "one per slide":
                plain = "a[data-askr-hint] { border: 0 !important; }"
                screen.add_style_tag(content=plain)
            shown = [(slide, note) for slide, note, *_ in printed_pages]
            if shown != [(slide, note) for slide, _, note in expected]:
                faults.append(f"{form}: other pages than the rule")
                continue
            for state, (*_, look, text) in zip(expected, printed_pages, strict=True):
                screen.evaluate(GO, list(state))
                slide = f"document.getElementById('{state[0]}')"
                there = screen.evaluate(f"({SEEN})({slide})")
                letters = letters_of(screen.evaluate(f"({TEXT})({slide})"))
                case = f"{form}, {chosen[int(state[0][1:])]}, {state}"
                if there != look:
                    faults.append(f"{case}: {look!r} not {there!r}")
                if letters != text:
                    missing, extra = letters - text, text - letters
                    faults.append(f"{case}: the PDF lacks {missing}, adds {extra}")
        faults += errors
    return count, faults


def read_pages(browser: Browser, address: str) -> list[tuple]:
    """Print; return each page as (slide, note, how it looks, the letters in the PDF)."""
    with deck(browser, address) as (page, _):
        wait_for_pages(page)
        sheets = ".pdf-page section"
        looks = page.evaluate(
            f"() => [...document.querySelectorAll('{sheets}')].map({SEEN})"
        )
        states = page.evaluate(PRINTED)
        pdf = PdfDocument(page.pdf(prefer_css_page_size=True, print_background=True))
        texts = [letters_of(sheet.get_textpage().get_text_range()) for sheet in pdf]
        return [
            (slide, note, look, text)
            for (slide, _, note), look, text in zip(states, looks, texts, strict=True)
        ]


def letters_of(text: str) -> Counter:
    """Count the letters. A PDF has no words, only letters at places."""
    return Counter("".join(text.split()))


def wait_for_pages(page: Page) -> None:
    wait_until(page, "document.querySelectorAll('.pdf-page').length > 0")
    page.wait_for_timeout(800)


# ---- Pictures of the real PDF ----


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
    return open_image(BytesIO(png)).convert("RGB").crop(SHEET)


def real_pages(page: Page) -> tuple[list[Image], list[Image], list[str]]:
    """Print; return the pages of the PDF, the same pages in the browser, and faults."""
    pdf = PdfDocument(page.pdf(prefer_css_page_size=True, print_background=True))
    in_pdf = [sheet.render(scale=96 / 72).to_pil().convert("RGB") for sheet in pdf]
    in_pdf = [picture.crop(SHEET) for picture in in_pdf]
    sheets = page.query_selector_all(".pdf-page")
    in_browser = [picture_of(sheet.screenshot()) for sheet in sheets]
    if len(in_pdf) == len(in_browser):
        return in_pdf, in_browser, []
    return in_pdf, in_browser, [f"{len(in_pdf)} pages for {len(in_browser)} sheets"]


# Letters and thin lines are drawn up to 93 of 255 apart by the two engines, thin letters
# of code on white up to 115; a missing page number makes 151.
def pdf_difference(in_pdf: Image, in_browser: Image) -> str | None:
    return difference(in_pdf, in_browser, near=2, more_than=120)


# ---- Notes: every size, content and place ----

SENTENCES = " ".join(["Some words of a note."] * 200)
SUM = "+".join
NOTES = {
    "short": "<p>Short.</p>",
    "half a page": f"<p>{SENTENCES[:1300]}</p>",
    "more than a page": f"<p>{SENTENCES[:4000]}</p>",
    "wide equation": f"<p>$$x={SUM(f'a_{{{i}}}' for i in range(16))}$$</p>",
    "equation wider than the slide": f"<p>$$x={SUM(f'a_{{{i}}}' for i in range(45))}$$</p>",
    "code": f"<pre><code>x = {SUM(f' value_{i} ' for i in range(14))}</code></pre>",
    "wide table": "<table><tr>"
    + "".join(f'<td style="white-space:nowrap">column {i}</td>' for i in range(14))
    + "</tr></table>",
    "one long word": f"<p>{'w' * 150}</p>",
    "list": f"<ul>{''.join(f'<li>Point {i}</li>' for i in range(12))}</ul>",
}
SPOTS = list(product((48, 560, 1150), (70, 330, 640)))
# What is wrong with an open card, for a reader of the page or, without one, of the screen.
JUDGE = """(sheet) => {
  const scope = sheet ?? document, box = (element) => element.getBoundingClientRect();
  const note = [...scope.querySelectorAll("[data-askr-open]")].find((card) => card.getClientRects().length);
  if (!note) return ["no card"];
  const card = box(note), area = box(sheet ?? document.querySelector(".slides"));
  const meets = (other) => card.bottom > other.top + 1 && card.top < other.bottom - 1 &&
    card.right > other.left + 1 && card.left < other.right - 1;
  const faults = [];
  if (card.left < area.left - 1 || card.right > area.right + 1 || card.top < area.top - 1 ||
    card.bottom > area.bottom + 1) faults.push("leaves the slide");
  if (meets(box(note.closest("section").querySelector(".askr-slide-page-number")))) faults.push("covers the number");
  if (!sheet && meets(box(scope.querySelector("a[aria-expanded=true]")))) faults.push("covers its word");
  if (sheet && (note.scrollHeight > note.clientHeight + 1 || note.scrollWidth > note.clientWidth + 1 ||
    [...note.querySelectorAll("*")].some((part) => box(part).width &&
      (box(part).right > card.right + 1 || box(part).bottom > card.bottom + 1)))) faults.push("is cut off");
  return faults;
}"""


# Where the last letter of the open note and the number of the slide have to be.
ENDS = """(sheet) => {
  const origin = sheet.getBoundingClientRect(), note = sheet.querySelector("[data-askr-open]");
  const letters = document.createTreeWalker(note, NodeFilter.SHOW_TEXT, (node) =>
    node.data.trim() && node.parentElement.getClientRects().length ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT);
  let last;
  while (letters.nextNode()) last = letters.currentNode;
  const range = document.createRange(), end = last?.data.trimEnd().length;
  if (last) { range.setStart(last, end - 1); range.setEnd(last, end); }
  const signs = note.querySelectorAll("mjx-math mjx-c");  // an equation has no text
  const letter = signs.length ? signs[signs.length - 1] : range;
  return [letter, sheet.querySelector(".askr-slide-page-number")].map((part) => {
    const box = part.getBoundingClientRect();
    return [box.left - origin.left, box.top - origin.top, box.right - origin.left, box.bottom - origin.top];
  });
}"""


def has_ink(picture: Image, box: Sequence[float]) -> bool:
    """Say whether something is written in this place."""
    left, top, right, bottom = box
    place = (int(left), int(top), int(right) + 1, int(bottom) + 1)
    darkest, lightest = picture.crop(place).convert("L").getextrema()
    return lightest - darkest > 60


def check_notes(
    browser: Browser, site: Path, base: str, links: Links, part: int
) -> Check:
    """A note of any size is whole and in its place, on paper and on the screen."""
    cases = list(product(SPOTS, NOTES, (False, True)))[part::2]
    slides = []
    for number, ((left, top), content, stacked) in enumerate(cases):
        place = f"position:absolute; left:{left}px; top:{top}px; margin:0"
        slide = (
            f'<section id="s{number}" class="slide level3"><h3>Slide</h3>'
            f'<p style="{place}">{word(f"n{number}")}</p>'
            f"{note_with(f'n{number}', NOTES[content])}</section>"
        )
        below = f'<section id="b{number}" class="slide level3"><h3>B</h3></section>'
        slides.append(f"<section>{slide}{below}</section>" if stacked else slide)
    url = f"{base}/{write_deck(site, f'notes-{part}', slides)}"
    with deck(browser, f"{url}?{links['every step']}") as (page, errors):
        wait_for_pages(page)
        in_pdf, in_browser, faults = real_pages(page)
        states = page.evaluate(PRINTED)
        sheets = page.query_selector_all(".pdf-page")
        for (slide, _, note), sheet, paper, browser_page in zip(
            states, sheets, in_pdf, in_browser, strict=False
        ):
            wrong = sheet.evaluate(JUDGE) if note else []
            if note:
                letter, number = sheet.evaluate(ENDS)
                wrong += ["the PDF lacks the end"] * (not has_ink(paper, letter))
                wrong += ["the PDF lacks the number"] * (not has_ink(paper, number))
            if where := pdf_difference(paper, browser_page):
                wrong.append(f"the PDF {where}")
            if wrong:
                faults.append(f"PDF, {cases[int(slide[1:])]}: {', '.join(wrong)}")
        faults += errors
    with deck(browser, url, viewport=WINDOW, init=STILL) as (page, errors):
        for number, case in enumerate(cases):
            page.evaluate(GO, [f"s{number}", 0, f"n{number}"])
            if wrong := page.evaluate(JUDGE):
                faults.append(f"screen, {case}: {', '.join(wrong)}")
        faults += errors
    name = f"notes {part + 1} of 2: {len(cases)} sizes and places"
    return Check(name, not faults, faults[:6])


# ---- Charts: late, in every kind of step ----

# A deck draws on the slides themselves, also when the pages were made before.
DRAW = """() => {
  const slides = new Map();
  for (const slide of document.querySelectorAll(".slides section[id]")) if (!slides.has(slide.id)) slides.set(slide.id, slide);
  const hosts = [...slides.values()].flatMap((slide) => [...slide.querySelectorAll("[id^=chart]")]);
  return Promise.all(hosts.map((host) => Plotly.newPlot(host, [{ type: "bar", y: JSON.parse(host.dataset.y ?? "[3, 1, 2]") }],
    { width: 420, height: 240, margin: { t: 20 } })));
}"""


def check_charts(
    browser: Browser, site: Path, base: str, links: Links, part: int
) -> Check:
    """A chart that draws after the pages were made is on each page that shows it."""
    kinds = [part for part in PARTS if part[0] != "word"]
    cases = list(product(kinds, (False, True)))[part::3]
    slides = []
    for number, ((kind, fragment, step), itself) in enumerate(cases):
        state = {
            "plain": "",
            "stage": f'data-askr-from="{step}"',
            "own style": f'class="own-{step}"',
            "block": f'class="fragment {fragment}" data-fragment-index="{step}"',
        }[kind]
        host = f'<div id="chart{number}" {state if itself else ""}></div>'
        chart = host if itself else f"<div {state}>{host}</div>"
        slides.append(
            f'<section id="s{number}" class="slide level3"><h3>Slide</h3>'
            f'<p>{word(f"n{number}")}</p><div data-askr-steps="">{chart}{cues(2)}</div>'
            f"{note_with(f'n{number}', '<p>Note.</p>')}</section>"
        )
    # Charts that share an ID, on two slides and on one, still print their own numbers.
    for charts in ("[1, 2, 3]",), ("[3, 2, 1]",), ("[1, 3, 1]", "[2, 0, 2]"):
        hosts = "".join(f'<div id="chart-same" data-y="{y}"></div>' for y in charts)
        cases.append(("one ID for different charts", charts))
        slides.append(
            f'<section id="s{len(slides)}" class="slide level3"><h3>Slide</h3>'
            f'<div style="display:flex">{hosts}</div>{cues(1)}</section>'
        )
    slides[0] = slides[0].replace("<h3>", f"{OWN_STYLE}<h3>", 1)
    url = f"{base}/{write_deck(site, f'charts-{part}', slides)}"
    with deck(browser, f"{url}?{links['every step']}") as (page, errors):
        wait_for_pages(page)
        states = page.evaluate(PRINTED)
        page.add_script_tag(path=PLOTLY)
        page.evaluate(DRAW)
        in_pdf, in_browser, faults = real_pages(page)
        faults += errors
    with deck(browser, url, viewport=WINDOW, init=STILL) as (page, errors):
        page.add_script_tag(path=PLOTLY)
        measure = "document.body.toggleAttribute('data-all')"  # Plotly measures letters
        show_all = "[data-all] .slides > section { display: block !important; }"
        page.add_style_tag(content=show_all)
        page.evaluate(measure)
        page.evaluate(DRAW)
        page.evaluate(measure)
        for state, paper, sheet in zip(states, in_pdf, in_browser, strict=False):
            page.evaluate(GO, state)
            screen = picture_of(page.screenshot(clip={"x": 0, "y": 0} | SLIDE))
            case = f"{cases[int(state[0][1:])]}, {state}"
            if where := pdf_difference(paper, sheet):
                faults.append(f"{case}: the PDF {where}")
            if where := difference(sheet, screen, near=1, more_than=60):
                faults.append(f"{case}: the page {where}")
        faults += errors
    name = f"charts {part + 1} of 3: {len(cases)} slides, {len(states)} pages"
    return Check(name, not faults, faults[:6])


# The printed pages whose chart goes on below their last sheet.
CUT_CHARTS = """() => [...document.querySelectorAll(".pdf-page")].flatMap((page, index) =>
  [...page.querySelectorAll("[id^=chart]")].filter((chart) =>
    chart.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom).map(() => index + 1))"""


def check_late_height(browser: Browser, site: Path, base: str, links: Links) -> Check:
    """A late chart changes how tall its slide is; the PDF is the same as with its place kept.

    Reveal counts the sheets of a slide and centers it before the chart is there. The other
    deck keeps the place of each chart free, so Reveal gets it right by itself.
    """
    classes = ("slide level3", "center")  # an Askr slide, and a plain centered one
    cases = list(product(classes, (1, 9, 13), ("", 'data-askr-from="1"')))
    # A deck can also give a chart no place at all before its step.
    own = """<style>[data-askr-step="0"] [style="own"] { display: none; }</style>"""
    faults, counts = [], []
    printed_pages = {}
    for name, place in (("late", ""), ("kept", "height:240px"), ("no place", "own")):
        slides = [
            f'<section id="s{number}" class="{classes}"><h3>Slide</h3>'
            f"<p>{word(f'n{number}')}</p>{'<p>A line.</p>' * lines}"
            f'<div data-askr-steps=""><div id="chart{number}" {step} style="{place}"></div>'
            f"{cues(1) if step else ''}</div>{note_with(f'n{number}', '<p>Note.</p>')}</section>"
            for number, (classes, lines, step) in enumerate(cases)
        ]
        slides[0] = slides[0].replace("<h3>", f"{own}<h3>", 1)
        url = f"{base}/{write_deck(site, name, slides)}?{links['every step']}"
        with deck(browser, url) as (page, errors):
            wait_for_pages(page)
            page.add_script_tag(path=PLOTLY)
            page.evaluate(DRAW)
            pdf = PdfDocument(
                page.pdf(prefer_css_page_size=True, print_background=True)
            )
            printed_pages[name] = [
                sheet.render(scale=96 / 72).to_pil().convert("RGB") for sheet in pdf
            ]
            counts.append(len(pdf))
            if cut := page.evaluate(CUT_CHARTS):
                faults.append(f"{name}: the chart is cut off on the pages {cut}")
            wrappers = page.locator(".pdf-page").count()
            faults += errors
    del printed_pages["no place"]  # Reveal keeps no place for it either
    if counts[0] != counts[1]:
        faults.append(f"{counts[0]} sheets with late charts, {counts[1]} without")
    if counts[1] <= wrappers:
        faults.append("no slide goes on over a second sheet, so the case is not tried")
    for number, (late, kept) in enumerate(zip(*printed_pages.values(), strict=False)):
        if where := difference(late, kept, near=0, more_than=8):
            faults.append(f"sheet {number + 1} {where}")
    name = f"late charts on {len(cases)} short and tall slides, {counts[0]} sheets"
    return Check(name, not faults, faults[:6])


# ---- The sample deck, rendered by Quarto ----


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


def check_sample_pages(browser: Browser, _site: Path, base: str, links: Links) -> Check:
    """The real PDF is the screen, page by page, in both forms.

    Only a note that scrolls on the screen is left out there, because print shows all of
    it. A real chart draws late in both decks, after the pages were made.
    """
    url = f"{base}/index.html"
    scrolls = ("note-long", "note-wide")
    lines = {"every step": EVERY_STEP, "one per slide": ONE_PER_SLIDE}
    faults, sheets = [], {}
    for form, expected in lines.items():
        with deck(browser, f"{url}?{links[form]}") as (page, errors):
            wait_for_pages(page)
            page.add_script_tag(path=PLOTLY)
            page.evaluate(CHART)
            in_pdf, sheets[form], wrong = real_pages(page)
            faults += wrong + errors
        for line, paper, sheet in zip(expected, in_pdf, sheets[form], strict=False):
            if where := pdf_difference(paper, sheet):
                faults.append(f"{form}, {line}: the PDF {where}")
    with deck(browser, url, viewport=WINDOW, reduced=True) as (page, errors):
        page.add_script_tag(path=PLOTLY)
        page.evaluate(SHOW, ["stage", 1, "-"])
        page.evaluate(CHART)
        for form, expected in lines.items():
            if form == "one per slide":
                plain = "a[data-askr-hint] { border-color: transparent !important; }"
                page.add_style_tag(content=plain)
            for line, sheet in zip(expected, sheets[form], strict=False):
                slide, _, steps, note, *_ = line.split()
                if note in scrolls:
                    continue
                page.evaluate(SHOW, [slide, int(steps), note])
                page.wait_for_timeout(300)
                screen = picture_of(page.screenshot(clip={"x": 0, "y": 0} | SLIDE))
                if where := difference(sheet, screen, near=1, more_than=60):
                    faults.append(f"{form}, {line}: the page {where}")
        faults += errors
    return Check("the sample deck's PDF is the screen", not faults, faults[:6])


def check_shortcut(browser: Browser, _site: Path, base: str, _links: Links) -> Check:
    """The E key of a Quarto deck opens a print view of its own; it has the same pages."""
    with deck(browser, f"{base}/index.html") as (page, errors):
        with page.expect_navigation():
            page.keyboard.press("e")
        address = page.url.partition("?")[2]
        seen = printed(page)
    return Check(
        f"the E key prints every step and note ({address})",
        seen == EVERY_STEP and not errors,
        {"pages": seen, "errors": errors},
    )


def check_print_setting(
    browser: Browser, site: Path, base: str, _links: Links
) -> Check:
    """A deck can ask for the print view in `Reveal.initialize`, without an address."""
    html = (site / "index.html").read_text(encoding="utf-8")
    (site / "print.html").write_text(with_setting(html, "view", "'print'"), "utf-8")
    with deck(browser, f"{base}/print.html") as (page, errors):
        seen = printed(page)
        tools = page.locator(".askr-slides-controls:visible").count()
    return Check(
        "a deck set to the print view prints every step and note",
        seen == EVERY_STEP and not tools and not errors,
        {"pages": seen, "toolbars": tools, "errors": errors},
    )


def check_sample(browser: Browser, _site: Path, base: str, links: Links) -> Check:
    """Print has a page for all that a talk can show, or one page per slide without notes.

    The deck on the screen keeps its slides either way.
    """
    url = f"{base}/index.html"
    seen, faults = {}, []
    slides = (
        "[...document.querySelectorAll('.slides section')].map((slide) => slide.id)"
    )
    with deck(browser, url) as (page, errors):
        seen["screen"] = page.evaluate(slides)
        faults += errors
    with deck(browser, f"{url}?{links['every step']}") as (page, errors):
        seen["every step"] = printed(page)
        faults += errors
    with deck(browser, f"{url.replace('index', 'untitled')}?print-pdf") as (page, _):
        seen["without a title slide"] = printed(page)
    with deck(browser, f"{url}?{links['one per slide']}") as (page, errors):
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


if __name__ == "__main__":
    sys.exit(main())
