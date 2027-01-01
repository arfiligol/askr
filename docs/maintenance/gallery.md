# Gallery site

| Path | Role |
| --- | --- |
| `_quarto.yml` | Site config: render list, navbar and sidebars, `post-render`, `resources`; the `askr-html` theme list and Gallery-only `gallery-assets.scss` |
| `index.qmd`, `components.qmd`, `credits.qmd`, `license.qmd`, `notebook-output.qmd`, `404.qmd` | Top-level pages |
| `home.css`, `home.js`, `home-opening.js` | The homepage's layout, its interactive wave, and the opening that turns one note into a document, a story and slides. Gallery only |
| `documents/` | The Documents area: how to write a document, create a story and create slides, the reading sample (`reading.qmd`) and the wave article (`waves.qmd`) |
| `stories/` | The Stories area: `waves.qmd` is the scroll-driven story that teaches the pattern; its script, styles and figures in `stories/assets/` belong to that example, not to the extension |
| `usage/` | How consumers adopt Askr, one feature per page |
| `components/` | One page per Askr component (headings, callouts, code, tables, viewers, ...), with `images/` and `references.bib` |
| `slides/` | Slides area, in four parts: overview (`index.qmd`, with the write-by-deliver matrix) and examples (`examples.qmd`, a wall of one card per deck, and `examples/<deck>.qmd`, one page per deck; see [Add a Slides example](#add-a-slides-example)); writing (`authoring.qmd`, `authoring-quarto.qmd`, `authoring-html.qmd`, `authoring-layout.qmd`, `authoring-motion.qmd`, `authoring-bilingual.qmd`, `authoring-charts.qmd`); delivery (`delivery.qmd` compares formats, `delivery-site.qmd`, `delivery-portable.qmd` holds all packaging and offline content, `delivery-artifact.qmd` for Claude Artifacts and `delivery-sites.qmd` for ChatGPT Sites; each follows when to use, how to make it, limits, how to check); presenting (`controls.qmd`). A renamed page keeps its old URL through `aliases`; `floating-2q1c/` is the bilingual 2Q1C lesson deck and its assets; `motion-examples/` is the bilingual deck that runs the examples of `authoring-motion.qmd`; `waves/` is the short deck that pairs with the wave article and story; `ramsey/`, `purcell-filter/`, `s21-linewidth/`, `four-wave-mixing/` and `maxwell-circuit/` are bilingual flagship motion decks with their own figure scripts (`maxwell-circuit/` solves its fields in the page with its own 2D finite-element solver, `assets/field-solver.js`, checked by the by-hand `node slides/maxwell-circuit/check_solver.mjs`), and `deck-kit/` holds the figure helper (`figure-kit.js`: lifecycle, drawing, complex numbers, plot and slider helpers) and stylesheet (`deck.css`, including the predict-then-reveal panel) they share; `agent-round/` is the bilingual flagship time-lapse deck of one agent round, with `build_timeline.py`, the by-hand generator of its JSON from GitHub records; `assets/` holds the example pages' Gallery-only `examples.css`, `examples.js` (the click-to-load preview) and the thumbnails in `assets/examples/` (`build_zh_tw.py` copies the folder into `zh-TW/`) |
| `gallery/` | Layout, rhythm and callout demonstration pages and the long-list page |
| `notebooks/`, `_includes/` | Saved notebook output example and the shared cells pages include |
| `examples/` | Consumer override example (`consumer-override.yml`, `styles.scss`) |
| `docs/images/` | Images used by `README.md` |
| `zh-TW/` | Traditional Chinese copy of the site, with its own `_quarto.yml`; rendered by `build_zh_tw.py`, which also copies the extension into it. Edit its pages by hand; do not edit the copied `zh-TW/_extensions/` |
| `archives/` | Frozen builds of past releases, served under `/vX.Y.Z/`. Never edited. `build_zh_tw.py` publishes their pages but not their offline single-file decks: each is replaced by a page that points to the current version's. To retire a version, delete its folder and its entries in `askr-versions.json` and `usage/versions.qmd`; its tag keeps the source |
| `askr-versions.json` | Single manifest of released versions and their roots; drives the version selector and which archives are copied |
| `CHANGELOG.md` | Release notes per version |
| `THIRD_PARTY.md`, `ASSET_MANIFEST.md` | Provenance and SHA-256 of bundled third-party material, rendered as Gallery pages |
| `PLAN.md`, `VALIDATION.md` | Historical release records up to v0.14.0 (later release evidence lives in PRs); published as Gallery pages, not current rules |
| `README.md` | Installation and maintenance guide for users |
| `.github/workflows/` | `check-gallery.yml` (PRs into `develop` and `main`), `verify.yml` (lint, syntax and consistency checks; PRs into `develop` and `main`, push to `develop`), `issue-structure.yml` (the Issues a PR closes carry `ready` and hang under a Topic; every PR, except `develop` to `main`), `publish-pages.yml` (GitHub Release published, or by hand on `main`: publishes the site, only from the commit its version's tag names and once that npm version is available), `update-askr.yml` (called by projects that use Askr, from their own weekly schedule: opens their update pull request), `publish-npm.yml` (GitHub Release published: publishes `askr-slides`; "Run workflow" dry-runs it); `pull_request_template.md` is the PR body template |

`AGENTS.md` is excluded from the render list in `_quarto.yml` so it does not become a Gallery page.

## Add a Slides example

Each Gallery deck has one example page, `slides/examples/<deck>.qmd`, named after its folder under `slides/`, and a Traditional Chinese twin under `zh-TW/`. `slides/examples/_metadata.yml` (and its twin) gives every page the example styles and preview script. To add a deck:

1. Copy `slides/examples/ramsey.qmd` and its twin. Keep the order: the deck's question as the `description`, one sentence on occasion, length and languages, the preview, the actions (open, download the single file when the deck has one, try the representative slide), the story line, the Askr features and the palette table.
2. Write the story line as one line per section of the deck's header path (`data-askr-header`): the section name as the deck shows it, then its second-level names, or its slide titles when it has none. Link each feature to the Write page that teaches it.
3. Add a card with the deck's folder name as its `id` to `slides/examples.qmd` and its twin, and the page to the Examples section of the Slides sidebar in `_quarto.yml` and `zh-TW/_quarto.yml`.
4. Add the deck and its representative slide to `EXAMPLES` in `_scripts/build_example_thumbnails.py`. The representative slide is the one the page's try button opens and the card shows, so pick a slide with a vivid figure. Render, run the script and commit the eight new thumbnails: `<deck>-slide-*` for the card and `<deck>-cover-*` for the preview poster.

`check_consistency.py` fails while a deck folder misses its example pages, cards, sidebar entries, `EXAMPLES` entry or thumbnails, and names the file that lacks it.

The preview loads the deck only when clicked, in the site's light or dark mode, and follows the site's toggle through the deck's own light/dark button (`#askr-slides-mode`), checking that the mode took and trying again when one of the deck's dialogs closes. A single file ignores `?theme=` and `?mode=` and opens on its first slide, so its page explains its toolbar instead of a palette table.
