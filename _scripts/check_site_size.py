#!/usr/bin/env python3
"""Fail when the built site is too large for GitHub Pages to publish.

GitHub allows 1 GB for a published site and may stop serving a larger one. The
site keeps a copy of each retained release, so it grows with every new series and
no other check notices. Run it after `quarto render` and
`build_2q1c_portable.py`; it prints the size of each version.
"""

import re
import sys
from collections import Counter

from askr_build import ROOT


# https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
PAGES_LIMIT = 10**9
ARCHIVED_SITE = re.compile(r"v\d+\.\d+\.\d+")


def main() -> int:
    """Print the size of each version in `_site` and compare the total with the limit."""
    site = ROOT / "_site"
    sizes = Counter()
    for path in site.rglob("*"):
        if path.is_file():
            top = path.relative_to(site).parts[0]
            version = top if ARCHIVED_SITE.fullmatch(top) else "current"
            sizes[version] += path.stat().st_size
    if not sizes:
        raise SystemExit(f"No built site in {site}. Run `quarto render` first.")
    for version, size in sizes.most_common():
        print(f"{size / 10**6:8.0f} MB  {version}")
    total = sum(sizes.values())
    print(
        f"{total / 10**6:8.0f} MB  in all; GitHub Pages allows {PAGES_LIMIT / 10**6:.0f}"
    )
    if total > PAGES_LIMIT:
        print(
            "The site is over GitHub Pages' limit. Retire an old version from "
            "askr-versions.json, or find what made the current site grow.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
