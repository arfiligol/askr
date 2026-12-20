"""Build the bilingual wave decks and the matching hands-on source packages."""

import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from askr_build import EXTENSION, ROOT, copy_required


def build_waves():
    for locale in ("", "zh-TW"):
        src = ROOT / locale
        dest = ROOT / "_site" / locale
        with tempfile.TemporaryDirectory(prefix="askr-waves-") as directory:
            work = Path(directory)
            copy_required(EXTENSION, work / "_extensions/arfiligol/askr")
            for name in ("index.qmd", "interference.js"):
                copy_required(src / "slides/waves" / name, work / name)
            subprocess.run(
                ["quarto", "render", "index.qmd", "--to", "askr-revealjs"],
                cwd=work,
                check=True,
            )
            for name in ("slides.html", "index_files", "interference.js"):
                copy_required(work / name, dest / "slides/waves" / name)

            # Fallback for the default article link before the deck initializes.
            (dest / "slides/waves/index.html").write_text(
                '<!doctype html><meta charset="utf-8">'
                '<meta http-equiv="refresh" content="0;url=../../documents/waves.html">'
                '<title>Askr</title><a href="../../documents/waves.html">Askr</a>',
                encoding="utf-8",
            )

    # Both downloads contain both decks so switching language keeps the same slide.
    with ZipFile(ROOT / "_site/documents/waves.zip", "w", ZIP_DEFLATED) as package:
        package.writestr(
            "_quarto.yml",
            """project:
  type: website
  render: ["**/documents/waves.qmd", "**/stories/waves.qmd", "**/slides/waves/index.qmd"]
  resources: ["**/stories/assets/", "**/slides/waves/interference.js"]
website:
  title: Askr
  navbar:
    left:
      - documents/waves.qmd
      - stories/waves.qmd
      - href: slides/waves/slides.html
        text: Slides
      - href: zh-TW/documents/waves.qmd
        text: 繁體中文
format: askr-html
""",
        )
        package.writestr("zh-TW/_metadata.yml", "lang: zh-TW\n")
        for locale in ("", "zh-TW"):
            for name in (
                "documents/waves.qmd",
                "stories/waves.qmd",
                "slides/waves/index.qmd",
                "slides/waves/interference.js",
            ):
                path = Path(locale) / name
                package.write(ROOT / path, path)
            for asset in sorted((ROOT / "stories/assets").glob("*")):
                package.write(asset, Path(locale) / asset.relative_to(ROOT))
            for folder in ("documents", "stories"):
                links = (
                    "[文章](../documents/waves.qmd) · [互動故事](../stories/waves.qmd) · [簡報](../slides/waves/slides.html#/motion)"
                    if locale
                    else "[Article](../documents/waves.qmd) · [Story](../stories/waves.qmd) · [Slides](../slides/waves/slides.html#/motion)"
                )
                package.writestr(
                    str(Path(locale) / folder / "_wave-links.qmd"), links + "\n"
                )
    copy_required(
        ROOT / "_site/documents/waves.zip", ROOT / "_site/zh-TW/documents/waves.zip"
    )


if __name__ == "__main__":
    build_waves()
