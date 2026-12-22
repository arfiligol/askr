#!/usr/bin/env python3
"""Check which chart paths `askr-chart-view` accepts, by rendering each one.

The shortcode puts a local HTML file on the page. It must show the file the path
opens or stop the render, never show another file. Each case renders one page of a
small project with the installed Quarto and the extension of this checkout.

    python3 _scripts/check_chart_paths.py
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from askr_build import EXTENSION


# The `src` a page writes, and what must come of it: the file in the chart frame, or
# the shortcode's reason to stop. Each reason is the one for that path, so a case
# cannot pass because its sample files are wrong.
CASES = {
    "figures/b.html": "figures/b.html",
    "figures/../other/c.html": "other/c.html",
    "figures/./b.html": "figures/b.html",
    "figures/a.html/../b.html": "goes up (..) from something that is not a folder",
    "locked/../figures/b.html": "does not open: locked/../figures/b.html",
    "missing/../figures/b.html": "could not verify that chart source path components",
    "figures/missing.html": "could not verify that chart source path components",
    "../outside.html": "must remain inside the Quarto project",
}


def main() -> int:
    if os.geteuid() == 0:
        raise SystemExit("Run this as an ordinary user: root can enter every folder.")
    with ThreadPoolExecutor(max_workers=4) as pool:
        problems = [problem for problem in pool.map(case_problem, CASES) if problem]
    for problem in problems:
        print(problem)
    if problems:
        return 1
    print(f"{len(CASES)} chart paths show the file they open, or stop the render.")
    return 0


def case_problem(source: str) -> str | None:
    """Render one path and describe a result other than the expected one."""
    expected = CASES[source]
    with tempfile.TemporaryDirectory(prefix="askr-chart-") as work:
        project = write_project(Path(work) / "project", source)
        locked = project / "locked"
        locked.chmod(0o400)  # Quarto can list it, but no path leads through it
        try:
            result = subprocess.run(
                ["quarto", "render", "index.qmd"],
                cwd=project,
                capture_output=True,
                text=True,
            )
        finally:
            locked.chmod(0o700)
        if result.returncode:
            found = refusal(result.stderr)
            passed = expected in found
        else:
            found = shown_chart(project / "index.html")
            passed = found == expected
    return None if passed else f"{source}: expected {expected!r}, found {found!r}"


def refusal(stderr: str) -> str:
    """Return the shortcode's own message, or the end of another error."""
    message = re.search(r"askr-chart-view: (.+)", stderr)
    return message.group(1) if message else f"another error: {stderr.strip()[-200:]}"


def write_project(project: Path, source: str) -> Path:
    # A copy where `quarto add` puts it: the theme looks for its fonts there.
    shutil.copytree(EXTENSION, project / "_extensions/arfiligol/askr")
    (project / "_quarto.yml").write_text("project:\n  type: default\n")
    for chart in ("figures/a.html", "figures/b.html", "other/c.html"):
        (project / chart).parent.mkdir(exist_ok=True)
        (project / chart).write_text(f"<!doctype html><title>{chart}</title>")
    (project / "locked").mkdir()
    (project.parent / "outside.html").write_text("<!doctype html><title>x</title>")
    shortcode = f'{{{{< askr-chart-view src="{source}" label="Chart" >}}}}'
    (project / "index.qmd").write_text(
        f"---\ntitle: Chart\nformat: askr-html\n---\n\n{shortcode}\n"
    )
    return project


def shown_chart(page: Path) -> str:
    """Return the file the page puts in its chart frame."""
    frame = re.search(
        r'<iframe class="askr-chart-frame" src="([^"]+)"',
        page.read_text(encoding="utf-8"),
    )
    return frame.group(1) if frame else "no chart"


if __name__ == "__main__":
    sys.exit(main())
