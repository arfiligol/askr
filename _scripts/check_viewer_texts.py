#!/usr/bin/env python3
"""Check that every text of the image and chart viewers has both languages.

The viewers and their shortcodes keep their texts in one table for each file, `texts`,
English and Traditional Chinese side by side. This check stops

- an entry without two texts, or with a language in the other one's place;
- a name that is used but not in the table, or in the table but not used;
- anything else in the file that reads like a text. A string is not allowed unless it is
  plainly technical: no list of the ways to show a text could be complete, so the check
  asks the other way round. Messages for authors, in `Error(`, `fail(` and `invalid(`,
  are not for readers of a page and stay in English.

It reads the source, so it needs no browser. Each run first makes the mistakes listed in
`MISTAKES` in memory and fails if one is not found. A problem is printed as
`path:line: message`.
"""

import re
import sys
from collections.abc import Iterator

from askr_build import ROOT


EXTENSION = "_extensions/askr"
IMAGE, CHART = f"{EXTENSION}/image-viewer.js", f"{EXTENSION}/chart-viewer.js"
IMAGE_LUA, CHART_LUA = f"{EXTENSION}/image-view.lua", f"{EXTENSION}/chart-view.lua"
FILES = (IMAGE, CHART, IMAGE_LUA, CHART_LUA)

TABLE = re.compile(r"^ *(?:const|local) texts = \{\n(.*?)\n *\};?\n", re.DOTALL | re.M)
STRING = r"'((?:[^'\\\n]|\\.)+)'"
ENTRY = re.compile(rf" *(\w+)(?::| =) [\[{{]{STRING}, {STRING}[\]}}],?")
USE = re.compile(r"\bwords\.(\w+)|\bword\('(\w+)'")
CHINESE = re.compile(r"[\u4e00-\u9fff]")
# Comments, regular expressions and strings, whichever comes first.
TOKEN = re.compile(
    r"""(?P<comment>//[^\n]*|/\*.*?\*/|--[^\n]*)
      | (?P<long>\[=*\[(?=[^\]\n]*[A-Za-z\u4e00-\u9fff]{2}[^\]\n]*\]=*\]))
      | (?P<pattern>(?<=[(,=:\[!&|?{};])/(?![/*])(?:[^/\\\n\[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+/)
      | (?P<string>'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)""",
    re.DOTALL | re.VERBOSE,
)
# Chinese, a capitalized word, or two words in a row.
READS_LIKE_TEXT = re.compile(
    r"[\u4e00-\u9fff]|^\W*[A-Z][a-z]+|[A-Za-z]{2,}[,.:;…!?]? +[A-Za-z]{2,}"
)
# Right before a string: it goes to the reader, or only to the author of a page.
FOR_READERS = re.compile(
    r"""(?:(?:textContent|innerText|title|alt|placeholder)\s*=
      |setAttribute\(\s*['"](?:title|alt|placeholder|aria-(?:label|description|roledescription|valuetext|placeholder))['"]\s*,
      |\b(?:button|mermaidButton)\((?:[^()]*,)?
      |\b(?:showStatus|createTextNode|append)\((?:[^()]*,)?)\s*$""",
    re.VERBOSE,
)
FOR_AUTHORS = re.compile(r"\b(?:Error|fail|invalid|assert)\([^()]*$")
# Tags, also cut ones: Lua joins HTML from pieces. What stands between tags stays.
MARKUP = re.compile(r"^[^<>]*>|<[^<>]*(?:>|$)")
TECHNICAL = re.compile(
    r"use strict|xMidYMid meet|DOMContentLoaded|AbortError|Escape|Tab|Enter"
    r"|Arrow(?:Left|Right|Up|Down)?|translate\(px, px\) scale\(\)|(?:askr-[a-z-]+ ?)+"
)

# Each of these has to be found: file, what to replace, and the mistake.
MISTAKES = (
    (IMAGE, "retry: ['Retry', '重試']", "retry: ['Retry']"),
    (IMAGE, "retry: ['Retry', '重試']", "retry: ['Retry', 'Retry']"),
    (IMAGE, "retry: ['Retry', '重試']", "retry: ['  ', '重試']"),
    (IMAGE, "textContent=words.hint", "textContent='Drag to pan'"),
    (IMAGE, "textContent=words.hint", "textContent='drag'"),
    (IMAGE, "button(words.zoomIn,", "button('Zoom in',"),
    (IMAGE, "|| words.viewImage", "|| 'View image'"),
    (IMAGE, "words.failed", "words.broken"),
    (IMAGE, "b.title=label;", "b.title=label; b.setAttribute('title','reset');"),
    (IMAGE, "b.title=label;", "b.title=label; b.setAttribute('title',\n  'reset');"),
    (IMAGE, "b.title=label;", "b.title=label; b.setAttribute('title','Escape');"),
    (IMAGE, "b.title=label;", "b.title=label; const note='Reset the view';"),
    (IMAGE, "b.title=label;", "b.title=label; const note=`重設 ${label}`;"),
    (CHART, "region, words.failed, retry", "region, 'Try again later.', retry"),
    (CHART, "region, words.loading", "region, 'waiting'"),
    (IMAGE_LUA, "{'View image', '檢視圖片'}", "{'View image', 'View image'}"),
    (IMAGE_LUA, "or word('view', meta)", "or 'View image'"),
    (CHART_LUA, "or word('view', meta)", "or 'View chart'"),
    (CHART_LUA, "= word('source', meta)", "= 'Open source chart'"),
    (CHART_LUA, "'</a></div>'", "' Open it</a></div>'"),
    (CHART_LUA, "'</a></div>'", "[[ (open in a new tab)]] .. '</a></div>'"),
    (IMAGE_LUA, "or word('view', meta)", "or [==[View image]==]"),
)
FINE = (
    (IMAGE, "'Retry', '重試'", r"'Can\'t load; retry', '重試'"),
    (IMAGE, "// Every text", "// Don't worry: every text"),
)


def main() -> int:
    sources = {path: (ROOT / path).read_text(encoding="utf-8") for path in FILES}
    problems = [
        f"{path}:{problem}" for path in FILES for problem in problems_in(sources[path])
    ] or list(blind_spots(sources))
    for problem in problems:
        print(problem)
    if problems:
        return 1
    print(
        f"Every text of the viewers has both languages; {len(MISTAKES)} mistakes tried."
    )
    return 0


def blind_spots(sources: dict[str, str]) -> Iterator[str]:
    """Make each known mistake and each allowed change; say where the check is wrong."""
    for changes, wanted in ((MISTAKES, True), (FINE, False)):
        for path, before, after in changes:
            if before not in sources[path]:
                yield f"{path}:1: `{before}` is gone; update this check's own examples"
            elif any(problems_in(sources[path].replace(before, after))) != wanted:
                verdict = "misses" if wanted else "stops"
                yield f"{path}:1: this check {verdict} `{after}`"


def problems_in(source: str) -> Iterator[str]:
    table = TABLE.search(source)
    if not table:
        yield "1: the table `texts` is missing"
        return
    first_line = source[: table.start(1)].count("\n") + 1
    names = set()
    for number, line in enumerate(table[1].splitlines(), first_line):
        entry = ENTRY.fullmatch(line)
        if not entry:
            yield f"{number}: write one entry on a line, 'English' and then '中文'"
            continue
        name, english, chinese = entry.groups()
        names.add(name)
        if not re.search(r"[A-Za-z]", english) or CHINESE.search(english):
            yield f"{number}: `{name}` needs an English text first"
        if not CHINESE.search(chinese):
            yield f"{number}: `{name}` needs a Chinese text second"
    # Keep the line numbers of the rest.
    rest = TABLE.sub(lambda found: "\n" * found[0].count("\n"), source, count=1)
    yield from loose_texts(rest)
    used = {js or lua for js, lua in USE.findall(rest)}
    for name in sorted(used - names):
        yield f"{first_line}: `{name}` is used but not in the table"
    for name in sorted(names - used):
        yield f"{first_line}: `{name}` is in the table but not used"


def loose_texts(source: str) -> Iterator[str]:
    for token in TOKEN.finditer(source):
        line = source.count("\n", 0, token.start()) + 1
        if token["long"]:
            yield f"{line}: write a string in quotes; this check does not read [[…]]"
        if not token["string"]:
            continue
        content = re.sub(r"\$\{[^}]*\}", "", token["string"][1:-1])
        content = MARKUP.sub("", content)
        before = source[max(0, token.start() - 300) : token.start()]
        if FOR_AUTHORS.search(before):
            continue
        # What goes to the reader may not even be a technical word.
        shown = FOR_READERS.search(before) and re.search(r"[A-Za-z]{2}", content)
        text = READS_LIKE_TEXT.search(content) and not TECHNICAL.fullmatch(content)
        if shown or text:
            yield f"{line}: move {token['string']} into the table `texts`"


if __name__ == "__main__":
    sys.exit(main())
