"""Render a consumer website and follow real drawer links, including over wide figures."""

import shutil
import subprocess
import tempfile
from pathlib import Path

from check_viewer_language import launch
from playwright.sync_api import Page, expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def below_header(page: Page, selector: str) -> None:
    """Check the open drawer against the rendered header, including wrapped notices."""
    page.wait_for_function(
        """selector => {
          const drawer = document.querySelector(selector).getBoundingClientRect();
          const header = document.querySelector('#quarto-header').getBoundingClientRect();
          return drawer.height > 0 && Math.abs(drawer.top - header.bottom) < 1;
        }""",
        arg=selector,
        timeout=3000,
    )


def check_annotations(page: Page) -> None:
    """A margin note must occupy a real row and a caption must follow its image."""
    for selector in ("#fn1", ".margin-aside", ".margin-caption", ".column-margin"):
        note = page.locator("main " + selector).first
        expect(note).to_be_visible()
        assert note.evaluate(
            """el => {
              const box = el.closest('.column-margin') || el;
              return box.clientWidth >= document.querySelector('main').clientWidth / 2
                && box.scrollHeight <= box.clientHeight + 1;
            }"""
        ), selector
    assert page.locator("#fig-line").evaluate(
        """fig => fig.querySelector('figcaption').getBoundingClientRect().top >=
            fig.querySelector('img').getBoundingClientRect().bottom"""
    )


def check_media(page: Page) -> None:
    """Only the wide wrapper should overflow, and its diagram must scroll."""
    assert page.locator(".askr-wide-figure").evaluate(
        """wide => {
          const image = wide.querySelector('img');
          const ordinary = document.querySelector('#ordinary-image');
          wide.scrollLeft = 100;
          return image.naturalWidth === 2000 && image.clientWidth === 2000
            && wide.scrollLeft > 0 && ordinary.clientWidth > 0
            && ordinary.clientWidth <= document.querySelector('main').clientWidth
            && document.documentElement.scrollWidth <= innerWidth;
        }"""
    )


def check(site: Path) -> None:
    """Exercise both drawer navigation and the ordinary article override."""
    shutil.copytree(ROOT / "_extensions/askr", site / "_extensions/arfiligol/askr")
    shutil.copy(ROOT / "askr-versions.json", site)
    (site / "_quarto.yml").write_text("""project:
  type: website
website:
  title: Askr
  announcement:
    content: "This is a preview of the documentation. Check the version before using it."
    dismissable: true
    position: above-navbar
  navbar:
    left: [index.qmd, reference.qmd]
  sidebar:
    - title: Guide
      contents: [index.qmd, details.qmd, ordinary.qmd]
    - title: Reference
      contents: [reference.qmd]
format: askr-html
askr:
  reading-width: full
""")
    (site / "index.qmd").write_text("""---
title: Guide
toc: false
---

::: {.column-screen-inset}
<svg width="100%" viewBox="0 0 1200 300"><path d="M0 0L1200 300" stroke="currentColor"/></svg>
:::

<table style="min-width:1900px"><tr><td>Wide content</td></tr></table>
""")
    (site / "details.qmd").write_text(
        """---
title: Details
reference-location: margin
---

## First

::: {.column-page}
<svg width="100%" height="1100"><path d="M0 0L500 900" stroke="currentColor"/></svg>
:::

## Last

<img id="ordinary-image" src="wide.svg" alt="Fitted signal path">

::: {.askr-wide-figure}
<img src="wide.svg" alt="Scrollable signal path">
:::

A paragraph with a margin footnote.[^1]

[^1]: Readable footnote in the body.

::: {.column-margin}
A note with enough words to wrap in a narrow column.
:::

[An inline aside that should follow the text.]{.aside}

![A readable figure caption.](line.svg){#fig-line fig-cap-location="margin"}

End.
"""
    )
    (site / "wide.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="40">'
        '<path d="M0 0L2000 40" stroke="currentColor"/></svg>'
    )
    (site / "line.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40">'
        '<path d="M0 0L200 40" stroke="currentColor"/></svg>'
    )
    (site / "reference.qmd").write_text("# Reference\n\n## Reference section")
    (site / "ordinary.qmd").write_text(
        "---\ntitle: Ordinary\naskr:\n  reading-width: normal\n---\n\n## Ordinary article"
    )
    subprocess.run(["quarto", "render"], cwd=site, check=True)
    with sync_playwright() as pw:
        browser = launch(pw.chromium.launch)
        page = browser.new_page()
        pages = page.locator(".quarto-btn-toggle").first
        sections = page.locator(".askr-sections-toggle")
        for width in (390, 1440):
            page.set_viewport_size({"width": width, "height": 860})
            page.goto((site / "_site/index.html").as_uri())
            expect(page.locator("#quarto-sidebar")).to_be_hidden()
            expect(sections).to_have_count(0)
            assert page.evaluate("document.body.scrollWidth <= innerWidth")
            if width == 1440:
                page.locator(".quarto-color-scheme-toggle").first.click()
            pages.click()
            below_header(page, "#quarto-sidebar")
            expect(page.locator("#quarto-sidebarnav-toggle")).to_be_hidden()
            page.locator('#quarto-sidebar a[href$="details.html"]').click()
            page.wait_for_url("**/details.html")
            expect(sections).to_be_visible()
            sections.press("Enter")
            expect(page.locator("#TOC a").first).to_be_focused()
            below_header(page, "#TOC")
            page.keyboard.press("Escape")
            expect(sections).to_be_focused()
            sections.click()
            page.evaluate("window.scrollBy(0, 140)")
            page.locator('#TOC a[href="#last"]').click()
            page.wait_for_url("**/details.html#last")
            check_annotations(page)
            check_media(page)
            page.evaluate("window.scrollTo(0, 0)")
            page.locator(".navbar-toggler").click()
            below_header(page, "#navbarCollapse")
            page.locator('#navbarCollapse a[href$="reference.html"]').click()
            page.wait_for_url("**/reference.html")
            if width == 1440:
                page.locator(".askr-announcement-close").click()
                expect(page.locator("#quarto-announcement")).to_be_hidden()
            pages.click()
            below_header(page, "#quarto-sidebar")
            expect(
                page.locator('#quarto-sidebar a[href$="details.html"]')
            ).to_have_count(0)
        page.goto((site / "_site/ordinary.html").as_uri())
        expect(pages).to_be_hidden()
        expect(page.locator("#quarto-sidebar")).to_be_visible()
        # The minimal website has no navbar or header to host the control.
        (site / "_quarto.yml").write_text(
            "project:\n  type: website\nformat: askr-html\naskr:\n  reading-width: full\n"
        )
        subprocess.run(["quarto", "render", "details.qmd"], cwd=site, check=True)
        page.goto((site / "_site/details.html").as_uri())
        expect(page.locator("#quarto-header")).to_have_count(0)
        sections.click()
        page.locator('#TOC a[href="#last"]').click()
        page.wait_for_url("**/details.html#last")
        browser.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        check(Path(directory).resolve())
