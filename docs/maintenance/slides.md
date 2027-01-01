# Reveal.js lifecycle

Start in `_extensions/askr/`. Quarto loads the runtime in the order in
`_extension.yml`. The HTML starter and npm build use `SLIDE_FRAGMENTS`
in `_scripts/askr_build.py`.

For explanatory animation, start with `.agents/skills/askr-slide-motion/SKILL.md`
and the bilingual `slides/authoring-motion.qmd`. The examples in
`slides/motion-examples/choices.qmd` share `assets/choices.js` with the
Traditional Chinese deck.

## Hint cards, Presenter View and print

For a card missing in an offline deck, follow `slides-hints.html` and
`slides-presenter.html` into the packaged deck. In `check_slide_hints.py`,
`check_offline_file` opens the file offline, clicks a word in its frame
and drives the presenter popup. The same `--outputs` run checks the artifact
template. For a missing PDF page, follow `slides-print.html`.

Which card is open and which pages a PDF has are rules of their own, `asked`, `kept` and `pages` in `check_slide_model.py`. Change a rule there first: the model shows in a second whether it can break a promise, and the browser checks then hold the runtime to it.

```bash
python3 _scripts/check_slide_model.py
uv run --with playwright==1.57.0 playwright install chromium   # once
```

A change to `slides-hints.html`, the presenter window or the styles of the cards needs the check of the hint cards. A change to `slides-print.html`, to the cards, the steps or the slide styles needs the check of the printed pages, about five minutes. Both render their own decks, so they need no built site:

```bash
uv run --with playwright==1.57.0 python _scripts/check_slide_hints.py --outputs
uv run --with playwright==1.57.0 --with pypdfium2==5.16.0 --with pillow==13.0.0 python _scripts/check_slide_print.py
```

## Motion and timeline

A change to `slides-motion.html`, `slides-timeline.html` or the motion examples also needs a browser check, which CI does not run. After `quarto render`:

```bash
uv run --with playwright==1.57.0 python _scripts/check_slide_motion.py --portable
```

The check opens `slides/motion-examples/` in headless Chromium. It checks each lifecycle promise of the runtime and the timeline:

- print pages;
- overview and scroll view;
- presenter previews;
- theme changes;
- touch;
- language switch.

`--portable` also packages the deck and opens it from `file://`; this needs Quarto and npm.

The check does not use the network for the deck: it answers the MathJax requests to `cdn.jsdelivr.net` from the pinned npm packages (fetched once per run with `npm pack`, integrity-checked) and aborts any other off-machine request. Each wait is for a condition, not a delay, so a loaded machine gives the same result.

## Runtime files

**Format `askr-revealjs`** (slides)

| Part | Files |
| --- | --- |
| Theme SCSS | `slides.scss` (slide palette, Reveal canvas, controls toolbar) on top of Quarto's own Reveal layer. No built-in theme (`simple`, `default`) sits in between: each imports web fonts Askr never uses |
| `include-in-header` | `slides-theme-init.html` (reads `?theme=` and `?mode=`, sets the palette) |
| `include-after-body` | `slides-controls.html` (toolbar), `slides-chrome.html` (footer label, slide chrome, and a Reveal re-layout when stretched media loads), `slides-motion.html` (step stages and the `AskrMotion` scripted-figure runtime), `slides-timeline.html` (the `askr-timeline` figure that replays an `askr-timeline/1` record), `slides-contents.html` (contents dialog), `slides-help.html` (help dialog), `slides-laser.html` (laser pointer), `slides-hints.html` (cards that explain a word), `slides-print.html` (the pages of a PDF), `slides-presenter.html` (presenter and receiver windows) |
| Filter | `slides-mathjax.lua` (post-quarto; MathJax 4) |

**Offline runtime**: `slides-portable.js` runs inside an exported single-file presentation; it is read by `_scripts/build_2q1c_portable.py` and `_scripts/package_html_slides.py`, not by Quarto.
