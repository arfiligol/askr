#!/usr/bin/env python3
"""Check that the viewers and copy buttons speak the language of their page.

Source can put a text on a page in more ways than a check of the source can know. So this
one looks at the result: Quarto renders a page with every public form of the image,
Mermaid and chart viewers, a browser goes through their states, and everything a reader
sees or hears of them is written down, also what is there only for a moment. There are
three ways for a text to reach a reader, and all are read: text of the page, spoken names
and tooltips, and text that a style adds.

- Everything that was written down is a text of the tables `texts`, in the language of the
  page: `zh-TW` or `ZH-TW`, or English. Every entry of a table has both languages, so a
  text with only one language has no way to a reader.
- Every text of the tables was seen, in both languages, at the place that its table is for.
  So a state that the walk does not reach, or a control that is gone, shows up as a text
  that nobody saw, and the walk grows with the viewers.
- Every link and button of a viewer has a name.

It needs Quarto and a browser: Google Chrome when it is installed, as on GitHub's runners,
or Playwright's Chromium.

    uv run --with playwright==1.57.0 python _scripts/check_viewer_language.py
"""

import json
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


# Each file with a table, and where its texts are shown. Two tables can have the same text,
# such as the link to the source of a chart on the page and in the dialog.
VIEWERS = {
    "image-viewer.js": ".askr-viewer, .askr-viewer-dialog, .askr-image-entry, [class*=askr-mermaid]",
    "chart-viewer.js": ".askr-chart-dialog, .askr-chart-open-button",
    "image-view.lua": ".askr-image-view",
    "chart-view.lua": "[class*=askr-chart]:not(.askr-chart-dialog, .askr-chart-dialog *)",
    "copy-controls.html": "[class*=askr-copy], .askr-math-source",
}
TABLE = re.compile(r"^ *(?:const|local) texts = \{\n(.*?)\n *\};?\n", re.DOTALL | re.M)
STRING = r"'((?:[^'\\\n]|\\.)+)'"
ENTRY = re.compile(rf" *\w+(?::| =) [\[{{]{STRING}, {STRING}[\]}}],?")
CHINESE = re.compile(r"[\u4e00-\u9fff]")
# In a Chinese text only names and places to fill in have Latin letters.
NAMES = re.compile(r"Mermaid|LaTeX|HTTPS?|\{\w+\}")
LETTERS = re.compile(r"[A-Za-z\u4e00-\u9fff]")
# The label that Quarto gives a figure is not a viewer's. Where file names tell capitals
# apart, as on Linux, Quarto finds no words for `ZH-TW` and takes the English one.
QUARTO_LABEL = re.compile(r"(?:Figure|圖)\s\d")
REFUSAL = "Permissions check failed"  # what the browser says when it refuses fullscreen


# Every public form of the viewers. The content of the page has only signs and digits, so
# every word is a viewer's.
SAMPLE = """---
title: "1"
lang: LANGUAGE
format: askr-html
lightbox: auto
---

![1](a.svg){#fig-one}

{{< askr-image-view target="fig-one" >}}
{{< askr-image-view target="fig-one" label="5" >}}
{{< askr-image-view src="a.svg" >}}
{{< askr-image-view src="a.svg" label="6" >}}

{{< askr-image-view src="a.svg" mode="inline" >}}

![2](a.svg){#fig-two}

{{< askr-image-view target="fig-two" mode="inline" >}}

![3](a.svg){group="g"}

![4](missing.svg){group="g"}

![](a.svg)

{{< askr-chart-view src="chart.html" mode="button" >}}

{{< askr-chart-view src="chart.html" mode="button" label="7" >}}

{{< askr-chart-view src="chart.html" mode="inline" >}}

:::: {.askr-mermaid-view}
```{mermaid}
flowchart LR
  a["1"] --> b["2"]
```
::::

:::: {.askr-mermaid-view view-label="8"}
```{mermaid}
flowchart LR
  a["3"] --> b["4"]
```
::::

```python
1
```

$$1 + 1$$
"""
PICTURE = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 5"><path d="M0 0h9v5z"/>'
    "</svg>"
)
# Write down each text of the viewers from the first moment on.
RECORD = (
    f"""
  const places = {json.dumps(VIEWERS)};"""
    """
  window.heard = Object.fromEntries(Object.keys(places).map((file) => [file, new Set()]));
  const parts = Object.values(places).join(", ");
  const spoken = ["title", "aria-label", "aria-description", "aria-valuetext", "alt", "placeholder"];
  const note = (element, text) => {
    if (!text?.trim()) return;
    for (const file in places) if (element.closest(places[file])) heard[file].add(text.trim());
  };
  const hear = (node) => {
    const element = node.nodeType === 3 ? node.parentElement : node;
    if (!element?.closest || !element.closest(parts) || element.closest("pre, svg, script, style, mjx-container")) return;
    for (const child of element.childNodes) if (child.nodeType === 3) note(element, child.data);
    for (const name of spoken) note(element, element.getAttribute(name));
    for (const side of ["::before", "::after", "::marker"]) {
      const added = getComputedStyle(element, side).content;
      if (added.includes('"')) note(element, added);
    }
  };
  new MutationObserver((changes) => {
    for (const { target, addedNodes } of changes) {
      hear(target);
      for (const node of addedNodes) { hear(node); node.querySelectorAll?.("*").forEach(hear); }
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: [...spoken, "class", "open", "hidden"] });
  // A control without a name is written down too; no table has such a text.
  window.nameControls = () => {
    for (const control of document.querySelectorAll(":is(a, button, summary)")) {
      if (!control.closest(parts) || !control.getClientRects().length) continue;
      const alt = Array.from(control.querySelectorAll("img"), (picture) => picture.alt);
      const name = [control.textContent, control.ariaLabel, control.title, ...alt].join("").trim();
      if (!name) note(control, `a control without a name: ${control.cloneNode().outerHTML}`);
    }
  };
"""
)
REFUSE_FULLSCREEN = f"""Element.prototype.requestFullscreen =
  () => Promise.reject(new Error("{REFUSAL}"));"""
CLIPBOARDS = {
    "works": "writeText: () => Promise.resolve()",
    "refuses": "writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError'))",
    "fails": "writeText: () => Promise.reject(new Error('Broken'))",
    "missing": "",
    "insecure": "",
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
        english, chinese = map(as_shown, entry.groups()) if entry else ("", "")
        mixed = re.search(r"[A-Za-z]{2}", NAMES.sub("", chinese))
        one_each = english.strip() and not CHINESE.search(english)
        if one_each and CHINESE.search(chinese) and not mixed:
            texts.append((english, chinese))
        else:
            wrong.append(f"write 'English', '中文' on one line: {line.strip()}")
    return texts, wrong


def as_shown(text: str) -> str:
    """Return a string of the source as a reader sees it."""
    text = re.sub(r"\\u([0-9a-fA-F]{4})", lambda code: chr(int(code[1], 16)), text)
    return re.sub(r"\\(.)", r"\1", text)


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
            # {reason} and {label} are filled in, so look for what is around them.
            texts = {
                name: {
                    part
                    for entry in entries
                    for part in re.split(r"\{\w+\}", entry[chinese])
                    if LETTERS.search(part)
                }
                for name, (entries, _) in tables.items()
            }
            allowed = set().union(*texts.values(), () if chinese else (REFUSAL,))
            for name, own in heard.items():
                seen, strange = made_of(own, allowed)
                problems += [f"{page}.html shows {text!r}" for text in strange]
                problems += [
                    f"{page}.html never showed {text!r} of {name}"
                    for text in sorted(texts[name] - seen)
                ]
        browser.close()
    return problems


def made_of(heard: set[str], texts: set[str]) -> tuple[set[str], list[str]]:
    """Return the texts of the tables in what a reader saw, and what is not made of them.

    The longest text comes first: a sentence can contain the words of a button.
    """
    seen, strange = set(), []
    for text in sorted(heard):
        rest = QUARTO_LABEL.sub("", text)
        for part in sorted(texts, key=len, reverse=True):
            if part.strip() in rest:
                seen.add(part)
                rest = rest.replace(part.strip(), "")
        if LETTERS.search(rest):
            strange.append(text)
    return seen, strange


def launch(start: Callable[..., Browser]) -> Browser:
    try:
        return start(channel="chrome")
    except Error:
        return start()


# ---- The states of the viewers ----


def walk(browser: Browser, url: str) -> dict[str, set[str]]:
    """Go through every state; return what was shown or said at the place of each table."""
    heard = {name: set() for name in VIEWERS}
    for clipboard, answer in CLIPBOARDS.items():
        page = browser.new_page()
        page.add_init_script(RECORD)
        page.add_init_script(REFUSE_FULLSCREEN)
        page.add_init_script(
            f"Object.defineProperty(navigator, 'clipboard', {{ value: {{ {answer} }} }});"
            f"Object.defineProperty(window, 'isSecureContext', {{ value: {str(clipboard != 'insecure').lower()} }});"
            "document.execCommand = () => false;"
        )
        page.route("**/missing.svg", lambda route: route.abort())
        page.goto(url)
        page.wait_for_selector(".askr-mermaid-control:not([disabled])")
        page.evaluate("nameControls()")
        use_copy_buttons(page)
        if clipboard == "works":
            look_at_images(page)
            look_at_the_diagram(page)
            look_at_charts(page)
        for name, own in heard.items():
            own |= set(page.evaluate("(name) => [...heard[name]]", name))
        page.close()
    return heard


def use_copy_buttons(page: Page) -> None:
    """Copy a diagram, code and an equation, and a diagram whose source is gone."""
    page.locator(".askr-mermaid-source summary").first.click()
    page.locator(".askr-mermaid-source summary").last.click()
    page.evaluate(
        """() => { [...document.querySelectorAll(".askr-mermaid-view")].at(-1).dataset.askrMermaidSource = " "; }"""
    )
    # Two diagrams, the code and the equation; each gets its button when it is ready.
    page.wait_for_function(
        "document.querySelectorAll('.askr-copy-button').length === 4"
    )
    page.evaluate(
        """async () => {
          for (const button of document.querySelectorAll(".askr-copy-button")) button.click();
          await new Promise((done) => setTimeout(done, 500));
        }"""
    )


def look_at_images(page: Page) -> None:
    for link in page.locator(".askr-image-view").all():
        link.click()
        page.locator(".askr-viewer-dialog[open] img").wait_for()
        page.evaluate("nameControls()")
        page.keyboard.press("Escape")
        page.locator(".askr-viewer-dialog[open]").wait_for(state="hidden")
    page.locator('a.askr-image-entry[href*="a.svg"]').first.click()
    controls = page.locator(".askr-viewer-dialog .askr-viewer-toolbar button")
    controls.nth(4).click()  # fullscreen, which the browser refuses
    page.wait_for_function(
        "document.querySelector('.askr-viewer-dialog .askr-viewer-status').textContent"
    )
    page.keyboard.press("Escape")
    page.locator('a.askr-image-entry[href*="missing"]').click()
    page.locator(".askr-viewer-dialog .askr-viewer-stage button").wait_for()  # retry
    page.evaluate("nameControls()")
    page.keyboard.press("Escape")


def look_at_the_diagram(page: Page) -> None:
    page.locator(".askr-mermaid-control").first.click()
    page.locator(".askr-viewer-dialog[open] img").wait_for()
    page.evaluate("nameControls()")
    page.keyboard.press("Escape")


def look_at_charts(page: Page) -> None:
    # Seen by the eye, and by its name for a screen reader.
    name = re.compile("^(Open source chart|開啟原始圖表)$")
    source = page.get_by_role("link", name=name)
    source.and_(page.locator(".askr-chart-view *")).wait_for()
    opener = page.locator(".askr-chart-open-button")
    opener.last.click()
    page.locator(".askr-chart-dialog[open] iframe").wait_for()
    source.and_(page.locator(".askr-chart-dialog[open] *")).wait_for()
    page.evaluate("nameControls()")
    page.keyboard.press("Escape")

    def gone(route: Route) -> None:
        route.fulfill(status=404, body="")

    page.route("**/chart.html", gone)
    opener.first.click()
    page.locator(".askr-chart-dialog .askr-chart-status button").wait_for()  # retry
    page.evaluate("nameControls()")
    page.keyboard.press("Escape")


if __name__ == "__main__":
    sys.exit(main())
