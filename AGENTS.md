# Askr

Askr is a Quarto extension: an HTML theme and a Reveal.js slides theme with a few
small filters and viewers. The product is `_extensions/askr/`. Everything else
in this repository is the Gallery, the documentation site that demonstrates the
product, built by the same Quarto and published to GitHub Pages, plus the scripts
that build the Gallery's offline slide downloads and its Traditional Chinese copy.
`README.md` is for people who install Askr; this file is for people who change it.

## Repository map

### `_extensions/askr/` (the product)

`_extension.yml` declares two formats and two shortcodes. Each format loads the
files below; files not named in `_extension.yml` are loaded by a Lua filter
(through `quarto.doc.add_html_dependency`) or by a script.

**Format `askr-html`** (documents)

| Part | Files |
| --- | --- |
| Theme SCSS | `qdk.scss` (light theme; defaults, tokens and all rules), `qdk-dark.scss` (dark overrides, loaded after `qdk.scss`) |
| `include-in-header` | `theme-color.html` (theme-color meta, layout gate, Areas drawer behavior, theme runtime), `link-previews.html` (hover preview cards) |
| `include-after-body` | `copy-controls.html` (code and math copy), `viewer-controls.html` (logout link), `graph-view.html` (the concept graph: direct relations in the article, the full graph in a dialog, from site-provided JSON), `footer-links.html` (credit in the footer), `language-controls.html` (language selector behavior) |
| Filters, in order | `mermaid-view.lua` (pre-ast; validates Mermaid blocks), `callout-title.lua` (post-render; drops the duplicate callout title attribute), `viewer-prepare.lua` (captures lightbox settings; registers `image-viewer.js` and `image-viewer.css`), `math-copy.lua` (copy source attributes on math), `link-preview-math.lua` (keeps the MathJax URL for previews), `reading.lua` (`askr.reading-width` and `askr.page-facts`; registers `reading.js`), `footer-credit.lua` (appends the package credit; reads the version from `_extension.yml`), `viewer-config.lua` (post-render; registers rendered figures), `language-config.lua` (post-render; language selector data), `version-config.lua` (post-render; embeds `askr-versions.json` for the version selector) |

**Shortcodes**: `image-view.lua` (`{{< image-view >}}` inline and modal image views), `chart-view.lua` (`{{< chart-view >}}` trusted local HTML charts; registers `chart-viewer.js` and `chart-viewer.css`).

**Format `askr-revealjs`** (slides)

| Part | Files |
| --- | --- |
| Theme SCSS | `slides.scss` (slide palette, Reveal canvas, controls toolbar) on top of Quarto's own Reveal layer. No built-in theme (`simple`, `default`) sits in between: each imports web fonts Askr never uses |
| `include-in-header` | `slides-theme-init.html` (reads `?theme=` and `?mode=`, sets the palette) |
| `include-after-body` | `slides-controls.html` (toolbar), `slides-chrome.html` (footer label, slide chrome, and a Reveal re-layout when stretched media loads), `slides-motion.html` (step stages and the `AskrMotion` scripted-figure runtime), `slides-timeline.html` (the `askr-timeline` figure that replays an `askr-timeline/1` record), `slides-contents.html` (contents dialog), `slides-help.html` (help dialog), `slides-laser.html` (laser pointer), `slides-hints.html` (cards that explain a word), `slides-print.html` (the pages of a PDF), `slides-presenter.html` (presenter and receiver windows) |
| Filter | `slides-mathjax.lua` (post-quarto; MathJax 4) |

**Viewer JS and CSS** (loaded by the filters above, never by `_extension.yml`): `image-viewer.js` and `image-viewer.css` (one camera for inline and modal images), `chart-viewer.js` and `chart-viewer.css` (chart frame), `reading.js` (focusable regions for scrolling content).

**Offline runtime**: `slides-portable.js` runs inside an exported single-file presentation; it is read by `_scripts/build_2q1c_portable.py` and `_scripts/package_html_slides.py`, not by Quarto.

**Assets and licenses**: `assets/fonts/` (IBM Plex Mono, Schibsted Grotesk, Source Sans 3 as woff2) and `assets/icons/` (callout icons) are referenced from `qdk.scss` through `$qdk-assets-root`; `licenses/` holds the original license texts; `LICENSE` is Askr's MIT license; `THIRD_PARTY.md` is the provenance table packaged with the extension (the root copy is the Gallery's page).

`qdk.scss` and `slides.scss` start with a section index in `//` comments. Sass drops `//` comments, so they never reach compiled CSS; do not use `/* */` for an index.

### `_scripts/` (build and check tools; none is part of the extension)

| Script | What it does | Who runs it |
| --- | --- | --- |
| `askr_build.py` | Shared module: the checkout path (`ROOT`), every pinned third-party version (MathJax, NewCM, Reveal.js, Plotly, Quarto), the npm packages and assets pinned by hash, where each bundled license notice comes from (`LICENSE_NOTICE_SOURCES`), and the file helpers (hashing, copying, data URIs, listing tracked files) | imported by the other scripts; runs nothing itself |
| `build_zh_tw.py` | Copies archives into `_site`, generates version manifests, copies the extension and shared assets into `zh-TW/`, then renders `zh-TW/` | `_quarto.yml` `post-render`, on full renders only |
| `build_waves.py` | Renders the bilingual wave deck (`slides/waves/`) as a standalone Quarto project, so its page is the deck itself, and zips the matching article, story and deck as `documents/waves.zip` | `build_zh_tw.py` |
| `build_2q1c_portable.py` | After `quarto render`: builds the bilingual offline slide file of each Gallery deck in `DECKS` (2Q1C, Ramsey, agent round, Purcell filter, S₂₁ linewidth, four-wave mixing, fields to a circuit) and the HTML starter zip, and adds the download links to the hosted slide pages | CI (`check-gallery.yml`, `publish-pages.yml`), manual |
| `package_slides.py` | Packs the two Quarto Reveal outputs into one offline bilingual HTML file | `build_2q1c_portable.py`, `package_html_slides.py`, manual |
| `package_html_slides.py` | Normalizes hand-written Reveal HTML pairs, then calls `package_slides.py` | manual (see `slides/delivery-portable.qmd`) |
| `prepare_slides_assets.py` | Stages pinned offline slide assets (Reveal files, fonts, licenses) | `build_2q1c_portable.py`, `prepare_html_starter.py`, manual |
| `prepare_html_starter.py` | Prepares the pinned local browser tree (MathJax, fonts) for the HTML starter | `build_2q1c_portable.py`, manual |
| `build_html_starter.py` | Builds two no-Quarto Reveal pages from `html_starter/` and the prepared assets | `build_2q1c_portable.py`, manual |
| `build_chart_demo.py` | Rebuilds the public Plotly sine-curve demo from a hash-pinned npm tarball | manual (see `THIRD_PARTY.md`) |
| `build_npm_slides.py` | Builds `packages/askr-slides/dist/`: the compiled slide theme and fonts, the ten `slides-*.html` fragments concatenated into `askr-slides.js`, the versioned artifact template, and the notices. Renders a one-slide deck with the pinned Quarto to get the theme | CI (`check-gallery.yml`, `publish-npm.yml`), `check_slide_motion.py`, manual |
| `build_example_thumbnails.py` | After `quarto render` and `build_2q1c_portable.py`: screenshots each deck in its `EXAMPLES` from the real rendered decks, in each language and mode, and writes the WebP thumbnails in `slides/assets/examples/`: the representative slide at its final picture for the card, and the cover for the preview poster | manual, when a cover or a representative slide changes or an example is added (not in CI) |
| `check_consistency.py` | Checks that each slide deck is registered in every place of the Gallery, that this file names each part of the repository, that the archived sites agree with every list of them and stay within the five series kept, that the Askr version, Quarto build version and supported Quarto range agree across metadata, manifest, changelog, workflows, scripts and docs, that `ASSET_MANIFEST.md` hashes match, and that the `askr-slides` package (version, repository, files, license, ignored `dist/`, version-free template) is consistent | CI (`verify.yml`), manual |
| `check_slide_motion.py` | Opens the motion examples deck in headless Chromium and checks the lifecycle of `slides-motion.html` and `slides-timeline.html` (print pages, overview, scroll view, presenter previews, theme changes, touch, language switch, offline package, each Gallery single file in `VIEWER_DECKS` in a sandboxed viewer frame and from `file://`, and the artifact build: the directly authored template in a sandbox with versioned CDN request checks) | manual, optional (not in CI) |
| `check_slide_model.py` | Proves the two rules of the hint cards and the printed pages on a small model: which card is open and drawn, wherever the slides of the two windows are, and which pages a PDF has. Prints the shortest path to a broken promise | CI (`verify.yml`), manual |
| `check_slide_hints.py` | Renders its own small bilingual deck and checks the hint cards of `slides-hints.html` in headless Chromium. It tries every action in every state the deck can reach, in one window and with Presenter View, against the rules of `check_slide_model.py`; then place on the slide, eight themes and touch; `--outputs` adds the offline file and the artifact template | manual, optional (not in CI) |
| `check_slide_print.py` | Makes real PDFs through the links of Presenter files and the E key and compares every page with the screen in the same state: the sample deck, and decks it makes from all combinations of two parts and their steps, of note contents and places, and of late charts in every kind of step, also when charts share an ID or make a slide taller; and decks without steps, centered, or set to the print view | manual, optional (not in CI) |
| `update_project.py` | Opens the pull request that moves a project to the latest Askr release: replaces its copy, names files edited there, quotes the changelog. Reads its state from the files and earlier pull requests, so a missed run needs no repair. Runs with the project's write token, so `update-askr.yml` takes it from the commit the project calls, never from the newest release | `update-askr.yml`, in each project; `--dry-run` by hand |
| `check_update_flow.py` | Walks `update_project.py`'s rule through every order of releases, runs, merges, declined updates and failures, and prints the shortest path to a broken promise | CI (`verify.yml`), manual |
| `check_update_program.py` | Runs `update_project.py` on small releases with real files and Git: a project gets exactly the files of the tagged commit or keeps what it has, whatever the lookup, the release, the clone or an earlier failed run holds | CI (`verify.yml`), manual |
| `check_full_page.py` | Renders a full-width site and follows Pages, Sections and Areas controls in a browser | CI (`check-gallery.yml`) |
| `check_viewer_language.py` | Renders a page with every public form of the image, Mermaid and chart viewers and the copy buttons, goes through their states in a browser and writes down everything a reader sees or hears. All of it has to come from their tables `texts`, which have English and Traditional Chinese for every entry, in the language of the page; and every entry has to be seen | CI (`check-gallery.yml`), manual |
| `check_chart_paths.py` | Renders one page per chart path and checks that `askr-chart-view` shows the file the path opens, or stops the render | CI (`check-gallery.yml`), manual |
| `check_site_size.py` | Prints the size of each version in the built `_site` and fails when the total passes GitHub Pages' 1 GB | CI (`check-gallery.yml`, `publish-pages.yml`), manual |
| `check_js_syntax.py` | Runs `node --check` on Askr's `.js` files and the inline `<script>` bodies of `_extensions/askr/*.html` and `html_starter/` | CI (`verify.yml`), manual |
| `add_slides_export.lua` | Pandoc filter that adds the portable-export link to the hosted slide page | `build_2q1c_portable.py` |
| `html_starter/` | Source of the editable HTML starter: `page.html`, `deck.css`, `slides/`, `README-standalone-authoring.md` | `build_html_starter.py` |
| `slides-licenses/` | The Plotly and Quarto license notices bundled into exported slides; the other notices come from `_extensions/askr/licenses/` through `askr_build.LICENSE_NOTICE_SOURCES` | `package_slides.py`, `prepare_slides_assets.py` |

### `packages/askr-slides/` (the npm package)

`askr-slides` lets a deck load Askr's slide runtime from jsDelivr (`cdn.jsdelivr.net/npm/askr-slides@<version>/dist/`) instead of embedding it, so the deck's HTML holds only its own slides; this is the Claude artifact build (`slides/delivery-artifact.qmd`). Its version is Askr's version.

| Path | Role |
| --- | --- |
| `package.json`, `README.md`, `LICENSE` | The manifest (`repository.url` is exactly `git+https://github.com/arfiligol/askr.git`, with `directory: packages/askr-slides`, which Trusted Publishing matches), the package page, and a copy of the root `LICENSE` that `check_consistency.py` keeps equal |
| `src/artifact-template.html` | The HTML-authoring page, with `{{TOKENS}}` for every version; `build_npm_slides.py` fills them from `askr_build.py` and the extension version |
| `src/field-example.html` | The npm-only field animation page, filled the same way |
| `dist/` | Built by `build_npm_slides.py`; ignored by git, never committed. A committed copy could only go stale: it is compiled from the extension, and its theme file name is a content hash. CI builds it (`check-gallery.yml`, `publish-npm.yml`) and `check_consistency.py` fails if a file under `dist/` is tracked |

`dist/` holds `theme/askr-slides.css` and its fonts, `askr-theme-init.js`, `askr-slides.js` (the same eight fragments the HTML starter pastes into a page, not a second runtime), `artifact-template.html`, `figure-kit.js` and `deck.css` copied from `slides/deck-kit/`, `field-example.html`, and `NOTICES.md` with `licenses/`.

### The Gallery site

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

## Naming

`qdk` is the historical name ("Quarto Design Kit"): `qdk.scss`, `qdk-dark.scss` and the `--qdk-*` custom properties. Consumers override them, so they are a public surface. New code keeps existing names and never renames them; new names in the extension use the `askr` prefix.

## Local verification

CI runs two workflows on each PR into `develop` or `main`. `verify.yml` runs the fast source checks; run them first. They need Python 3.12, Node.js, a Lua 5.4 or later `luac` (CI uses 5.4, as Pandoc does) and Ruff 0.17.6, the version `ruff.toml` requires:

```bash
uvx ruff@0.17.6 check _scripts
uvx ruff@0.17.6 format --check _scripts
git ls-files -z '*.lua' ':(exclude)archives/' | xargs -0 -n1 luac -p
python3 _scripts/check_js_syntax.py
python3 _scripts/check_consistency.py
```

Each check prints a problem as `path:line: message`. A release or a Quarto upgrade changes every copy of a version together, and `check_consistency.py` names each copy still stating the old one. When it flags a sentence that names a past release on purpose, adjust the patterns at the top of the script instead of the sentence. `ruff.toml` lists the findings in older scripts that are not fixed yet; remove an entry when its file is fixed.

`check-gallery.yml` renders the Gallery, then builds the offline slide downloads. Run the same commands:

```bash
python -m pip install jupyter ipykernel pyyaml   # Python 3.12
quarto render                                     # Quarto 1.11.9, as pinned in askr_build.py and the workflows
python3 _scripts/build_2q1c_portable.py
python3 _scripts/check_site_size.py
```

`quarto render` also runs `build_zh_tw.py` (post-render) and executes the notebook cells in the pages. A change to SCSS, filters or scripts is checked by rendering before and after and comparing the files in `_site`.

A change to `slides-motion.html`, `slides-timeline.html` or the motion examples also needs a browser check, which CI does not run. After `quarto render`:

```bash
uv run --with playwright==1.57.0 playwright install chromium   # once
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

A change to `slides-hints.html`, the presenter window or the styles of the cards needs the check of the hint cards. A change to `slides-print.html`, to the cards, the steps or the slide styles needs the check of the printed pages, about five minutes. Both render their own decks, so they need no built site:

```bash
uv run --with playwright==1.57.0 python _scripts/check_slide_hints.py --outputs
uv run --with playwright==1.57.0 --with pypdfium2==5.16.0 --with pillow==13.0.0 python _scripts/check_slide_print.py
```

Which card is open and which pages a PDF has are rules of their own, `asked`, `kept` and `pages` in `check_slide_model.py`. Change a rule there first: the model shows in a second whether it can break a promise, and the browser checks then hold the runtime to it.

## Publishing askr-slides

`publish-npm.yml` publishes the package when a GitHub Release is published. It uses npm Trusted Publishing: the job has `id-token: write`, Node 22.14 or later and npm 11.5.1 or later, and the repository holds no npm token. It builds `dist/`, checks that the release tag is `v<package.json version>`, and runs `npm publish` in `packages/askr-slides`. "Run workflow" (`workflow_dispatch`) runs the same steps with `npm publish --dry-run`. Locally, `python3 _scripts/build_npm_slides.py`, then `cd packages/askr-slides && npm pack --dry-run` lists the files.

The workflow skips the publish, with a log line, when `npm view askr-slides@<version> version` already returns that version, so a re-run or the Human's manual first publish never fails it. Trusted Publishing can only be set for a package that exists, so the order is:

1. The release bump sets `_extensions/askr/_extension.yml` and `packages/askr-slides/package.json` (and every doc `askr-slides@<version>` URL; `check_consistency.py` lists them) to the new version.
2. After the bump merges, the Human runs once, from the npm account `ili-chiu`: `python3 _scripts/build_npm_slides.py && cd packages/askr-slides && npm publish`.
3. On npmjs.com, the Human adds the trusted publisher to the package: GitHub Actions, repository `arfiligol/askr`, workflow `publish-npm.yml`. Add `arfiligol` as an owner with `npm owner add arfiligol askr-slides` once that account is restored.
4. Later releases publish automatically when the GitHub Release is published.

jsDelivr serves a version only after it is published, so publish before announcing a deck that pins it.

## Releasing, and keeping projects up to date

No step depends on one person, agent or session remembering it. Whoever prepares a release follows the list; a skipped step fails a check, or the next run makes up for it.

| What could be forgotten | What catches it |
| --- | --- |
| A version stated in one of about twenty files | `check_consistency.py` names each stale copy |
| A deck, script or folder that no list mentions | `check_consistency.py` |
| Retiring the oldest archived site | `check_consistency.py`: at most five archived series, and the manifest, `archives/` and both version tables agree |
| A site too large for GitHub Pages | `check_site_size.py`, before publishing |
| Publishing the npm package | `publish-npm.yml`, on the GitHub Release |
| A site that names a version before its tag or npm package exists | `publish-pages.yml` runs on the GitHub Release and stops when either is missing |
| Telling projects about a release | `update-askr.yml`: each project compares itself with the latest release every week and opens its own pull request |

Askr keeps no list of the projects that use it and no access to them. A project joins by adding the workflow file in [Add Askr](usage/add-askr.qmd#update), and its own maintainers review and merge the update. When a release needs work in projects, say it first in the changelog entry: `update_project.py` quotes that entry in every pull request.

To prepare a release:

1. In one PR into `develop`: set the version in `_extensions/askr/_extension.yml`, then every copy `check_consistency.py` names; date the changelog's `Unreleased` section.
2. For a new `X.Y` series, copy the published site of the previous one from `gh-pages` into `archives/vX.Y.Z/` without its own archived versions, and delete the oldest archive. Update `askr-versions.json` and both `usage/versions.qmd` pages.
3. Promote, tag and publish as in Branches and delivery.

## Branches and delivery

- `develop` is the integration branch and the default branch. Each Issue gets one branch and one PR into `develop`.
- A release is a version-bump PR into `develop`, then a `develop` to `main` promotion PR, then the GitHub Release with its tag `vX.Y.Z` on that `main` commit. Publishing the release publishes the npm package (`publish-npm.yml`) and the site (`publish-pages.yml`); merging into `main` publishes nothing. A published tag never moves, because npm refuses a version twice: a correction is the next patch release, and the weekly update of projects relies on that. The promotion PR carries only changes already merged and is exempt from the Issue-link rule (P-1). Merge it with a merge commit, never squash: a squashed promotion leaves `main` with a commit `develop` does not contain, and the next promotion conflicts on every file both releases touched.
- Codex reviews a PR when it is marked ready, so a later rebase or force-push can leave the review on a head that no longer exists (#159, #166). After rebasing or force-pushing an open PR, set it to draft and back to ready (`gh pr ready <N> --undo`, then `gh pr ready <N>`), and merge only once the Codex review names the current head.
- Promotion to `main`, tags and releases are the Human's decisions unless the Human explicitly authorizes otherwise.
- Work follows Agent-Workflow-Harness `github-flow`: Issues in Traditional Chinese; PRs, commits and reviews in English.

## Codebase Architecture

The standing Topic is #94 `[Topic] Codebase Architecture`. A round runs after each Topic that changed code closes, and at least once a month, counted from the last round's close.

## Code Review Rules

- Review against the Issue named on the PR's `Issue:` line; a PR with no
  readable Issue has unverified acceptance.
- Review in two stages. First look for counterexamples from the change's
  normal entry points, including combinations that break assumptions (two
  valid inputs paired wrongly, two calls writing one output target, a result
  that passes quality but exceeds a limit the caller set). Then weigh each
  against the Issue, the public docs and the callers you can see.
- Each finding states the condition that reproduces it, what the code does,
  the code or assumption that causes it, and a proposed disposition with its
  basis: `fix` (a supported use breaks a promised behavior), `document` (the
  formal flow guarantees a precondition nothing states) or `observe` (no
  known caller reaches it). "Callers outside this repository not checked" is
  a valid basis.
- Flag as P1: a supported use breaking an acceptance criterion, a public
  contract, data or security, or Human-confirmed UI; an out-of-scope input
  that silently produces a plausible but wrong result; a test double
  standing in for the result being claimed (a real solver, database,
  authorization or integration). A counterexample outside the supported use
  is not P1 by itself.
- Test doubles that isolate dependencies are fine; call counts are fine when
  the count is the contract. Do not ask for checks the Issue does not need.
- A CI change must say in the PR what runs when, before and after, the
  expected time change and what could break.
