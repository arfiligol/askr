#!/usr/bin/env python3
"""Check that every text of the image and chart viewers has both languages.

`image-viewer.js` and `chart-viewer.js` keep their texts in one table, English and
Traditional Chinese side by side, and use them as `words.<name>`. This check stops

- an entry without two texts, or with a language in the other one's place;
- a name that is used but not in the table, or in the table but not used;
- a text for readers that is written anywhere else in the script.

It reads the source, so it runs without a browser. Each problem is printed as
`path:line: message`.
"""

import re
import sys
from collections.abc import Iterator

from askr_build import ROOT


VIEWERS = ("_extensions/askr/image-viewer.js", "_extensions/askr/chart-viewer.js")
TABLE = re.compile(r"  const texts = \{\n(.*?)\n  \};\n", re.DOTALL)
ENTRY = re.compile(r"    (\w+): \['([^']+)', '([^']+)'\],?")
CHINESE = re.compile(r"[\u4e00-\u9fff]")
# A text that goes straight to the reader, or stands in for a missing label.
LOOSE_TEXT = re.compile(
    r"""(?:textContent\s*=|\.title\s*=|'aria-label',|\bbutton\(|createTextNode\()"""
    r"""\s*['"`][^'"`$]*[A-Za-z\u4e00-\u9fff]{2}"""
    r"""|\|\|\s*['"`](?:[A-Z][a-z]|[\u4e00-\u9fff])"""
)


def main() -> int:
    problems = [problem for path in VIEWERS for problem in problems_in(path)]
    for problem in problems:
        print(problem)
    if problems:
        return 1
    print(f"Every text of {len(VIEWERS)} viewers has English and Traditional Chinese.")
    return 0


def problems_in(path: str) -> Iterator[str]:
    source = (ROOT / path).read_text(encoding="utf-8")
    table = TABLE.search(source)
    if not table:
        yield f"{path}:1: the table `const texts` is missing"
        return
    first_line = source[: table.start(1)].count("\n") + 1
    names = set()
    for number, line in enumerate(table[1].splitlines(), first_line):
        entry = ENTRY.fullmatch(line)
        if not entry:
            yield f"{path}:{number}: write `name: ['English', '中文'],` on one line"
            continue
        name, english, chinese = entry.groups()
        names.add(name)
        if CHINESE.search(english) or not CHINESE.search(chinese):
            yield f"{path}:{number}: `{name}` needs English first, then Chinese"
    # Keep the line numbers of the rest.
    rest = TABLE.sub(lambda found: "\n" * found[0].count("\n"), source)
    used = set()
    for number, line in enumerate(rest.splitlines(), 1):
        used |= set(re.findall(r"\bwords\.(\w+)", line))
        if LOOSE_TEXT.search(line):
            yield f"{path}:{number}: move this text into the table `texts`"
    for name in sorted(used - names):
        yield f"{path}:{first_line}: `words.{name}` is not in the table"
    for name in sorted(names - used):
        yield f"{path}:{first_line}: `{name}` is not used"


if __name__ == "__main__":
    sys.exit(main())
