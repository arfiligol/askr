#!/usr/bin/env python3
"""Check that the image, Mermaid and chart viewers speak the language of their page.

Source can put a text on a page in more ways than a check of the source can know. So this
one looks at the result: Quarto renders a small page with every viewer, a browser goes
through their states, and everything a reader sees or hears of the viewers on the way is
written down, also what is there only for a moment.

- On a Chinese page, `zh-TW` or `ZH-TW`, nothing of it is English.
- On an English page, nothing of it is Chinese.
- Every text in the table `texts` of a viewer was seen, in both languages. A text of a
  state that the walk does not reach fails here, so the walk grows with the viewers.

It needs Quarto and a browser: Google Chrome when it is installed, as on GitHub's runners,
or Playwright's Chromium.

    uv run --with playwright==1.57.0 python _scripts/check_viewer_language.py
"""

import re
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path

from askr_build import ROOT
from check_slide_motion import serve
from playwright.sync_api import Browser, Error, Page, Route, sync_playwright


VIEWERS = ("image-viewer.js", "chart-viewer.js", "image-view.lua", "chart-view.lua")
TABLE = re.compile(r"^ *(?:const|local) texts = \{\n(.*?)\n *\};?\n", re.DOTALL | re.M)
STRING = r"'((?:[^'\\\n]|\\.)+)'"
ENTRY = re.compile(rf" *\w+(?::| =) [\[{{]{STRING}, {STRING}[\]}}],?")
CHINESE = re.compile(r"[\u4e00-\u9fff]")
ENGLISH = re.compile(r"[A-Za-z]{2,}")
# The same in both languages, and the label that Quarto gives a figure: where file names
# tell capitals apart, as on Linux, Quarto finds no words for `ZH-TW` and takes English.
NAMES = re.compile(r"Mermaid|HTTPS?|Figure(?=\s\d)")

# The content of the page has only signs and digits, so every word is a viewer's.
SAMPLE = """---
title: "1"
lang: LANGUAGE
format: askr-html
lightbox: auto
---

![1](a.svg){#fig-one}

{{< askr-image-view target="fig-one" >}}

![2](a.svg){#fig-two}

{{< askr-image-view target="fig-two" mode="inline" >}}

![3](a.svg){group="g"}

![4](missing.svg){group="g"}

![](a.svg)

{{< askr-chart-view src="chart.html" mode="button" >}}

{{< askr-chart-view src="chart.html" mode="inline" >}}

:::: {.askr-mermaid-view}
```{mermaid}
flowchart LR
  a["1"] --> b["2"]
```
::::
"""
PICTURE = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 5"><path d="M0 0h9v5z"/>'
    "</svg>"
)
# Write down each text and spoken name of the viewers from the first moment on.
RECORD = """
  window.heard = new Set();
  const parts = ".askr-viewer, .askr-viewer-dialog, .askr-image-view, .askr-image-entry, [class*=askr-mermaid]," +
    "[class*=askr-chart], [class*=askr-copy]";
  const spoken = ["title", "aria-label", "aria-description", "aria-valuetext", "alt", "placeholder"];
  const hear = (node) => {
    const element = node.nodeType === 3 ? node.parentElement : node;
    if (!element?.closest || !element.closest(parts) || element.closest("pre, svg, script, style")) return;
    for (const child of element.childNodes) if (child.nodeType === 3 && child.data.trim()) heard.add(child.data.trim());
    for (const name of spoken) if (element.getAttribute(name)?.trim()) heard.add(element.getAttribute(name).trim());
  };
  new MutationObserver((changes) => {
    for (const { target, addedNodes } of changes) {
      hear(target);
      for (const node of addedNodes) { hear(node); node.querySelectorAll?.("*").forEach(hear); }
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: spoken });
"""
REFUSE_FULLSCREEN = """Element.prototype.requestFullscreen =
  () => Promise.reject(new Error("Permissions check failed"));"""
CLIPBOARDS = {
    "works": "writeText: () => Promise.resolve()",
    "refuses": "writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError'))",
    "fails": "writeText: () => Promise.reject(new Error('Broken'))",
}


def main() -> int:
    tables = {name: texts_of(name) for name in VIEWERS}
    problems = [
        f"_extensions/askr/{name}: {problem}"
        for name, (_, wrong) in tables.items()
        for problem in wrong
    ]
    if not problems:
        with tempfile.TemporaryDirectory(prefix="askr-viewers-") as name:
            problems = problems_on_pages(render(Path(name)), tables)
    for problem in problems:
        print(problem)
    if problems:
        return 1
    count = sum(len(texts) for texts, _ in tables.values())
    print(f"The viewers speak the language of their page; all {count} texts were seen.")
    return 0


def texts_of(name: str) -> tuple[list[tuple[str, str]], list[str]]:
    """Return the table of a viewer as (English, Chinese), and what is wrong with it."""
    source = (ROOT / "_extensions/askr" / name).read_text(encoding="utf-8")
    table = TABLE.search(source)
    if not table:
        return [], ["the table `texts` is missing"]
    texts, wrong = [], []
    for line in table[1].splitlines():
        entry = ENTRY.fullmatch(line)
        if entry and entry[1].strip() and CHINESE.search(entry[2]):
            texts.append(tuple(text.replace("\\'", "'") for text in entry.groups()))
        else:
            wrong.append(f"write 'English', '中文' on one line: {line.strip()}")
    return texts, wrong


def render(project: Path) -> Path:
    shutil.copytree(ROOT / "_extensions/askr", project / "_extensions/arfiligol/askr")
    (project / "_quarto.yml").write_text("project:\n  type: website\n")
    for picture in ("a.svg", "missing.svg"):
        (project / picture).write_text(PICTURE)
    (project / "chart.html").write_text("<!doctype html><title>1</title><p>1</p>")
    for page, language in (("index", "en"), ("zh", "zh-TW"), ("upper", "ZH-TW")):
        text = SAMPLE.replace("LANGUAGE", language)
        (project / f"{page}.qmd").write_text(text, encoding="utf-8")
    command = ["quarto", "render", "--to", "askr-html"]
    done = subprocess.run(command, cwd=project, capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(done.stderr[-2000:])
    return project / "_site"


def problems_on_pages(site: Path, tables: dict) -> list[str]:
    problems = []
    with serve(site) as base, sync_playwright() as playwright:
        browser = launch(playwright.chromium.launch)
        for page, chinese in (("index", False), ("zh", True), ("upper", True)):
            heard = walk(browser, f"{base}/{page}.html")
            foreign = ENGLISH if chinese else CHINESE
            problems += [
                f"{page}.html shows {text!r}"
                for text in sorted(heard)
                if foreign.search(NAMES.sub("", text))
            ]
            everything = "\n".join(heard)
            for name, (texts, _) in tables.items():
                for text in (pair[chinese] for pair in texts):
                    fixed = text.partition("{")[0]  # {reason} is filled in
                    if fixed not in everything:
                        problems.append(f"{name}: {page}.html never showed {text!r}")
        browser.close()
    return problems


def launch(start: Callable[..., Browser]) -> Browser:
    try:
        return start(channel="chrome")
    except Error:
        return start()


# ---- The states of the viewers ----


def walk(browser: Browser, url: str) -> set[str]:
    """Go through every state; return everything the viewers showed or said."""
    heard = set()
    for clipboard in CLIPBOARDS:
        page = browser.new_page()
        page.add_init_script(RECORD)
        page.add_init_script(REFUSE_FULLSCREEN)
        page.add_init_script(
            "Object.defineProperty(navigator, 'clipboard', { value: { %s } });"
            % CLIPBOARDS[clipboard]
        )
        page.route("**/missing.svg", lambda route: route.abort())
        page.goto(url)
        page.wait_for_selector(".askr-mermaid-control:not([disabled])")
        copy_the_source(page)
        if clipboard == "works":
            look_at_images(page)
            look_at_the_diagram(page)
            look_at_charts(page)
        heard |= set(page.evaluate("[...heard]"))
        page.close()
    return heard


def copy_the_source(page: Page) -> None:
    page.click(".askr-mermaid-source summary")
    page.click(".askr-copy-mermaid")
    page.wait_for_function(
        "document.querySelector('.askr-mermaid-source .askr-copy-status').textContent"
    )


def look_at_images(page: Page) -> None:
    page.locator('a.askr-image-entry[href*="a.svg"]').first.click()
    controls = page.locator(".askr-viewer-dialog .askr-viewer-toolbar button")
    controls.nth(4).click()  # fullscreen, which the browser refuses
    page.wait_for_function(
        "document.querySelector('.askr-viewer-dialog .askr-viewer-status').textContent"
    )
    page.keyboard.press("Escape")
    page.locator('a.askr-image-entry[href*="missing"]').click()
    page.locator(".askr-viewer-dialog .askr-viewer-stage button").wait_for()  # retry
    page.keyboard.press("Escape")


def look_at_the_diagram(page: Page) -> None:
    page.click(".askr-mermaid-control")
    page.locator(".askr-viewer-dialog[open]").wait_for()
    page.keyboard.press("Escape")


def look_at_charts(page: Page) -> None:
    opener = page.locator(".askr-chart-open-button")
    opener.last.click()
    page.locator(".askr-chart-dialog[open] iframe").wait_for()
    page.keyboard.press("Escape")

    def gone(route: Route) -> None:
        route.fulfill(status=404, body="")

    page.route("**/chart.html", gone)
    opener.first.click()
    page.locator(".askr-chart-dialog .askr-chart-status button").wait_for()  # retry
    page.keyboard.press("Escape")


if __name__ == "__main__":
    sys.exit(main())
