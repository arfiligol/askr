#!/usr/bin/env python3
"""Check the syntax of Askr's own JavaScript with `node --check`.

Covers every tracked `.js` file outside `archives/`, and each inline
`<script>` in the HTML fragments that Askr injects into pages
(`_extensions/askr/*.html`) or uses as a page template
(`_scripts/html_starter/**/*.html`). A syntax error in an inline script
fails silently in the browser, and no other check parses these fragments.

Each error is printed as `path:line: message`, with the line counted in the
original file. Minified files (`*.min.js`) are skipped: they are upstream
builds recorded with their hashes in `THIRD_PARTY.md`, not Askr source.
"""

import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML_WITH_SCRIPTS = ("_extensions/askr/*.html", "_scripts/html_starter/*.html")
# Values of <script type> that hold JavaScript; any other type (JSON, an
# import map, a template) is data and is skipped.
CLASSIC_TYPES = frozenset({"", "text/javascript", "application/javascript"})
MODULE_TYPE = "module"


@dataclass(frozen=True)
class InlineScript:
    """The body of one `<script>` element, with the line its body starts on."""

    path: str
    line: int
    source: str
    is_module: bool


def main() -> int:
    """Syntax-check the JavaScript files and the inline scripts, then report."""
    node = shutil.which("node")
    if node is None:
        print(
            "node is not on PATH; install Node.js to run this check.", file=sys.stderr
        )
        return 2
    files = javascript_files()
    scripts = [
        script
        for path in tracked_files(*HTML_WITH_SCRIPTS)
        for script in inline_scripts(path)
    ]
    problems = [
        *(problem for path in files if (problem := check_file(node, path))),
        *(
            problem
            for script in scripts
            if (problem := check_inline_script(node, script))
        ),
    ]
    for problem in problems:
        print(problem)
    if problems:
        print(f"{len(problems)} JavaScript syntax error(s).", file=sys.stderr)
        return 1
    print(
        f"{len(files)} JavaScript files and {len(scripts)} inline scripts parse ({node_version(node)})."
    )
    return 0


def javascript_files() -> list[str]:
    """List Askr's own tracked JavaScript files."""
    return [
        path
        for path in tracked_files("*.js", "*.mjs", "*.cjs")
        if not path.startswith("archives/") and not path.endswith(".min.js")
    ]


def check_file(node: str, path: str) -> str | None:
    """Parse one JavaScript file; return the error, if any."""
    return syntax_error(node, ROOT / path, path)


def check_inline_script(node: str, script: InlineScript) -> str | None:
    """Parse one inline script as a classic script or a module; return the error, if any."""
    # Leading newlines put the body on its original line, so Node's line
    # number is already the line in the HTML file.
    padded = "\n" * (script.line - 1) + script.source
    # Node parses .cjs as a script and .mjs as a module, whatever package.json says.
    suffix = ".mjs" if script.is_module else ".cjs"
    with tempfile.TemporaryDirectory() as directory:
        copy = Path(directory) / f"inline{suffix}"
        copy.write_text(padded, encoding="utf-8")
        return syntax_error(node, copy, script.path)


def syntax_error(node: str, file: Path, shown_as: str) -> str | None:
    """Run `node --check` and turn its report into `path:line: message`."""
    result = subprocess.run(
        [node, "--check", str(file)], capture_output=True, text=True
    )
    if result.returncode == 0:
        return None
    # Node prints `<file>:<line>` first (possibly with the real path of a
    # temporary file), then the source line, a caret and `SyntaxError: ...`.
    location = re.search(rf"^.*{re.escape(file.name)}:(\d+)$", result.stderr, re.M)
    message = re.search(r"^\w*Error\b.*$", result.stderr, re.M)
    line = location.group(1) if location else "1"
    return (
        f"{shown_as}:{line}: {message.group(0) if message else result.stderr.strip()}"
    )


def inline_scripts(path: str) -> list[InlineScript]:
    """Extract the JavaScript bodies of the `<script>` elements in one HTML file."""
    parser = ScriptCollector(path)
    parser.feed((ROOT / path).read_text(encoding="utf-8"))
    parser.close()
    return parser.scripts


class ScriptCollector(HTMLParser):
    """Collect inline `<script>` bodies; scripts with `src` or a data type are skipped."""

    def __init__(self, path: str) -> None:
        super().__init__(convert_charrefs=False)
        self.path = path
        self.scripts: list[InlineScript] = []
        self._open: tuple[int, bool] | None = None
        self._body: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        """Start collecting when a `<script>` holds inline JavaScript."""
        if tag != "script":
            return
        attributes = {name: (value or "").strip().lower() for name, value in attrs}
        kind = attributes.get("type", "")
        if "src" in attributes or (kind not in CLASSIC_TYPES and kind != MODULE_TYPE):
            return
        self._open = (self.getpos()[0], kind == MODULE_TYPE)
        self._body = []

    def handle_data(self, data: str) -> None:
        """Keep the script text exactly, so line numbers stay true."""
        if self._open is not None:
            self._body.append(data)

    def handle_endtag(self, tag: str) -> None:
        """Record the script when its element closes."""
        if tag != "script" or self._open is None:
            return
        line, is_module = self._open
        self.scripts.append(
            InlineScript(self.path, line, "".join(self._body), is_module)
        )
        self._open = None


def node_version(node: str) -> str:
    """Name the Node.js release that ran the check, for the CI log."""
    version = subprocess.run(
        [node, "--version"], capture_output=True, text=True, check=True
    )
    return f"Node.js {version.stdout.strip()}"


def tracked_files(*patterns: str) -> list[str]:
    """List tracked files matching git pathspecs, so build output never counts."""
    listing = subprocess.run(
        ["git", "-C", str(ROOT), "ls-files", "-z", "--", *patterns],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    return sorted(path for path in listing.split("\0") if path)


if __name__ == "__main__":
    sys.exit(main())
