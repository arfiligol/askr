# Changelog

User-visible package changes are recorded here. PR and GitHub Release summaries
derive from these entries; an Unreleased entry is not a published release.

## 0.27.0 — 2027-01-01

### Added

- Write numbered procedures with `.askr-steps` and `.askr-step`. Four named
  role labels keep the same meaning in headings and Mermaid diagrams (#27).
- Use `--askr-slide-fill-1` through `--askr-slide-fill-4` to distinguish
  ordered regions across all four slide themes in light and dark modes (#158).
- Choose an animation by what the audience needs to understand. The
  repository skill and bilingual guide show eight techniques, including
  a garden whose perimeter changes while its area stays fixed (#217).

### Fixed

- The homepage slider and reveal button wait for their diagrams to load
  before accepting input (#171).
- The bilingual HTML starter instructions now rebuild the starter from one
  Reveal render without running the Gallery notebooks (#157, #82).

### Maintenance

- The contributor guide routes document, slide and publishing tasks to
  focused maintenance notes. Verify checks the links and inventory (#94).

## 0.26.0 — 2027-01-01

### Added

- Set `askr.reading-width: full` on a page or across a site to give figures
  and other wide content the available width (#43). Prose keeps a readable
  line length and wide tables scroll within their containers. The compact
  header has separate controls for site areas, the current area's page
  list, and the current page's table of contents when present.

## 0.25.0 — 2026-12-28

### Added

- `askr-slides` ships `figure-kit.js` and `deck.css`, so a CDN-only page can
  draw the same figures as the Gallery's flagship decks (#216). The package
  also includes `field-example.html`, a field animation that loads only those
  files.
- FigureKit can tween a numeric state from step to step, plot a vector field
  on a regular grid, and draw an oblique floor with a vector, its drop and a
  right-angle mark. See [Motion and time-lapse](https://arfiligol.github.io/askr/slides/authoring-motion.html#figure-kit).
  The Motion pages show each of these tools, in English and Traditional Chinese.
- A step stage accepts `data-askr-to`, `data-askr-at` and `data-askr-focus`:
  a part can leave after a step, appear on one step, or stay bright on the
  step that names it. `?askr-time=` freezes a moving figure at one second of
  the current step.

## 0.24.0 — 2026-12-25

### Added

- Slides can explain a word on demand (#204). Link a word to a note on the same
  slide with the `.askr-preview` and `.askr-link-summary` syntax of documents.
  Click or tap the word, or press I, to open the note as a card; both windows of
  Presenter View show it. See
  [Explain a word on demand](https://arfiligol.github.io/askr/slides/authoring-quarto.html#hint-cards).
  A deck that already used this syntax showed its notes on the slide; they are
  cards now.
- **Presenter files** offers two PDFs (#204): one with a page for every step and
  explanation, in the order of a talk, or one page per slide without
  explanations. See
  [Export a PDF](https://arfiligol.github.io/askr/slides/controls.html#pdf).

### Changed

- `?print-pdf` prints a page for every step of a slide in `askr-revealjs` decks
  (#204). It used to print one page per slide with all steps shown, so an existing
  deck with steps gets a longer PDF. For the old form choose **One page per
  slide**, or set `pdf-separate-fragments: false` under `askr-revealjs`. The slides
  of the talk and their numbers stay the same.

### Fixed

- A PDF of a deck has no black line under the header band any more (#204).
- A PDF with one page per slide shows each slide as it is after its last step
  (#204). Content that a step takes away used to stay on the page.
- A chart that draws late and makes its slide taller goes on over more sheets in the PDF
  (#204). It used to be cut off at the edge of the page.
- A slide with `center: true` or the class `.center` stands in the PDF where it stands on
  the screen (#204). It used to be printed lower, and long content was cut off.
- The image and Mermaid viewer speaks Traditional Chinese on a page whose
  language starts with `zh` (#207): buttons, tooltips, the hint, names for screen
  readers, loading and error messages. So do the default labels `View image`,
  `View diagram` and `View chart`. A label you write yourself stays as it is, and
  English pages do not change.

## 0.23.2 — 2026-12-23

### Security

- The weekly project update no longer runs code from a release the project has
  not reviewed (#200). Its update program now comes from the version of the
  workflow the project calls, and a newer release is only files for the pull
  request. A release lookup that fails, or a release with symbolic links, stops the
  update before it changes anything. If a project added the workflow with 0.23.1,
  change `@main` to `@v0.23.2` or to that release's commit.

### Fixed

- `askr-chart-view` stops when the path as written does not open a file, such as
  `a.html/../b.html`, instead of showing another chart under its label (#201).

## 0.23.1 — 2026-12-22

### Added

- A project can keep its copy of Askr up to date by itself. One workflow file
  checks for a release every week and opens a pull request with the new files,
  the changes since the installed version and any file edited in place. See
  [Add Askr](https://arfiligol.github.io/askr/usage/add-askr.html#update).

### Removed

- The documentation sites before 0.18 are retired (#191). The remaining
  archived sites keep their pages; their offline single-file decks now point
  to the current version's. The published site had passed GitHub Pages' 1 GB
  limit. Release tags are unchanged. Update regularly: an old version's
  documentation does not stay online.

### Changed

- An offline single-file deck is less than half its former size: the Gallery's
  went from 18–20 MB to 7–8 MB (#189). Both languages share one copy of the
  fonts, MathJax, the theme and the deck's scripts, and the EOT and TrueType
  copies that browsers never read are gone. The slides are unchanged.

### Fixed

- Slides no longer request Lato and News Cycle from Google Fonts, which Askr
  never used (#188). A deck opens without waiting for that request, including
  on networks that block it. Mermaid diagrams on slides now use the slide font.
- The offline packager accepts a deck whose own CSS reads `--askr-slide-bg`
  (#154), and an HTML deck that already links its packaged file with
  `rel="askr-portable-html"` (#155).

## 0.23.0 — 2026-12-20

### Added

- Follow one question about wave interference from the bilingual homepage
  to a technical article, an interactive story and a playable slide deck.
  Download the source project to adapt all three examples (#183).
- Learn to plan a story, choose between reading before playback and
  automatic playback, and connect an interactive diagram to the text.

### Changed

- The Documents sidebar now starts with four tasks. Slide tutorials group
  writing, design and interaction, and publishing. Choose an offline HTML
  file, a Quarto site, Claude Artifacts or ChatGPT Sites before writing.
- Keep the v0.22.0 documentation available in the version selector.
  The askr-slides package follows the release version with no runtime changes.

## 0.22.0 — 2026-12-19

### Added

- Explore concept relationships from an article (#177). Start with direct
  prerequisites and follow-ups, then open the full graph to filter by category
  and tool. The browser loads site-provided JSON only when requested. The
  English and Traditional Chinese Figures pages include working examples.

## 0.21.1 — 2026-12-19

### Fixed

- Preview the definition selected by a same-page link, including equations.
  Authors can link the same symbol to different definitions by giving each
  `.askr-link-summary` its own ID and using `.askr-preview` on the link (#175).
- Render Mermaid diagrams inside initially collapsed callouts at their full
  size. Expanding the callout or opening the diagram in the Viewer now shows
  the diagram. With scripting disabled, readers can inspect the source (#176).

## 0.21.0 — 2026-12-17

### Added

- Add the Gallery's third flagship motion deck "A notch where the qubit lives",
  in English and Traditional Chinese (`slides/purcell-filter/`). Its 18 slides
  and one backup explain the interferometric Purcell filter: why a faster
  readout shortens the qubit's T₁, how a bandpass filter reshapes the
  resonator's loss rate, how two paths make a transmission zero, and when a
  notch beats a bandpass filter. Every figure is computed from SCQ Design
  knowledge-base equations or from derivations given in the speaker notes,
  four slides take audience input with sliders, and every slide has speaker
  notes. The hosted deck links its single-file bilingual download, which plays
  offline. The deck has its card on the Slides examples page and its own
  example page in the Examples group of the Page List, in both languages, with
  thumbnails of its cover and of "Put the zero on ω_q". (#151)
- Add the Gallery's fourth flagship motion deck "Reading a resonance", in
  English and Traditional Chinese (`slides/s21-linewidth/`). Its 19 slides and
  one backup read one VNA sweep of a superconducting resonator: what S₂₁
  compares, how a cable delay winds the data, how the normalised circle gives
  the resonance, the linewidth and the split into coupling and internal loss,
  why a tilted resonance needs the circle and not the magnitude alone, how
  much noise a fit tolerates, and how a dark-matter haloscope uses the same
  measurement. Magnitude, phase and IQ plane follow one shared frequency
  cursor; every data point is synthetic, generated from the SCQ Design
  knowledge-base model plus noise and fitted in the browser; seven slides take
  audience input with sliders; every slide has speaker notes. The hosted deck
  links its single-file bilingual download, which plays offline. The deck has
  its card on the Slides examples page and its own example page in the
  Examples group of the Page List, in both languages, with thumbnails of its
  cover and of "Guess the cable". (#161)
- Add the Gallery's fifth flagship motion deck "Borrowing from the pump", in
  English and Traditional Chinese (`slides/four-wave-mixing/`). Its 18 slides
  and one backup explain Josephson parametric amplification by four-wave
  mixing: why the first amplifier sets a readout chain's noise, how the
  junction's negative quartic turns two pump photons into a signal–idler pair,
  why a resonant amplifier trades bandwidth for gain, how gain builds up along
  a line of junctions as a chain of phasors, and why the gain stays small,
  even with energy conserved, until resonant phase matching cancels the Kerr
  mismatch. The phasor chain and the matched and mismatched growth are
  computed from the coupled-mode model; every number is illustrative and every
  formula outside the SCQ Design knowledge base is traced in the speaker notes
  to a paper's equation or to a derivation there; six slides take audience
  input with sliders or a switch; every slide has speaker notes. The hosted
  deck links its single-file bilingual download, which plays offline. The deck
  has its card on the Slides examples page and its own example page in the
  Examples group of the Page List, in both languages, with thumbnails of its
  cover and of "Same pump, two endings". (#165)
- Add the Gallery's sixth flagship motion deck "From fields to a circuit",
  in English and Traditional Chinese (`slides/maxwell-circuit/`). Its 19
  slides and one backup follow a chip layout from Maxwell's equations to
  circuit parameters: why εA/d misses almost all of a coplanar pad's
  capacitance, how fringing fields and the substrate add to it, how one solve
  per conductor fills the Maxwell capacitance matrix and how to read its
  branch capacitors, how floating metal is eliminated, how a finite-element
  mesh converges and where it must be fine, and which of the electrostatic,
  eigenmode and driven solvers answers which design question. The fields and
  capacitances on its slides are solved in the page by the deck's own small 2D
  finite-element solver (`assets/field-solver.js`), with adaptive refinement;
  `node slides/maxwell-circuit/check_solver.mjs` checks it against εA/d for
  wide plates, the (ε_r+1)/2 substrate factor, a coplanar-waveguide formula
  from the SCQ Design knowledge base and mesh convergence. Four slides ask the
  room before they answer, three of them with sliders, and every slide has
  speaker notes. The hosted deck links its single-file bilingual download,
  which plays offline. The deck has its card on the Slides examples page and
  its own example page in the Examples group of the Page List, in both
  languages, with thumbnails of its cover and of "A dielectric pulls the field
  in". (#163)

### Changed

- The Gallery site's page lists now open only the group that holds the current
  page; every other group starts collapsed, in both languages. (#150)
- The flagship decks share one figure helper and one stylesheet in
  `slides/deck-kit/` (`figure-kit.js`, global `FigureKit`, and `deck.css`). The
  Ramsey deck now loads them from there and looks and behaves as before.
  `build_zh_tw.py` copies the kit into `zh-TW/`, and `build_2q1c_portable.py`
  copies it into each portable build. (#151)
- The Gallery's Slides examples page is a wall of cards, one per deck: a
  thumbnail of its representative slide that follows light and dark, the
  question the deck answers, and the Askr features it uses. Each deck (Ramsey,
  agent round, Floating 2Q1C, the academic talk and the motion examples) has
  its own page in an Examples group of the Page List, in both languages. A
  page has a preview that loads the deck only when clicked and follows the
  site's light or dark mode, the deck's actions, its story line, its features
  linked to the Write pages, and the palette links that were on the examples
  page. The old anchors such as `examples.html#ramsey` land on the matching
  card. `_scripts/build_example_thumbnails.py` screenshots the thumbnails from
  the rendered decks. (#149)
- `slides/deck-kit/` gains the helpers a second deck needed: complex numbers,
  plot axes and planes, dot series, arrows, and the cover's notes. The
  predict-then-reveal panel moves into `deck.css` as `rf-ask-split`,
  `rf-ask-panel`, `rf-ask`, `rf-ask-answer`, `rf-control-grid`, `rf-readouts`
  and `rf-vote`. The Purcell filter deck now uses them and looks and behaves as
  before. (#161)

### Fixed

- The offline single file now renders every formula in its own font with no
  network. It embeds every MathJax NewCM font range (pinned and hash-checked)
  instead of the few ranges it carried before, so rarely used symbols no
  longer fall back to another font. Files grow by about 5 MB;
  past 16 MiB the packager only warns, and the gallery needs the Claude
  artifact build. (#146)

## 0.20.0 — 2026-12-17

### Added

- Author a Claude artifact directly from `askr-slides`’ HTML template. The
  template loads the shared Askr theme and runtime, Reveal.js and MathJax from
  pinned jsDelivr URLs. The bilingual guide explains how to plan separate
  deliverables and compare them slide by slide. Claude artifacts require a
  network connection and omit Presenter View and MathJax speech and braille.
- Make slides move when motion explains a change. `askr-revealjs` and the
  standalone starter gain step stages (`data-askr-steps`, `data-askr-from` and
  empty `.askr-cue` fragments), scripted figures through
  `AskrMotion.define(name, factory)`, highlight tokens `--askr-slide-hl-1` to
  `-4` (also as `\class{askr-hl-n}{…}` in MathJax) and motion tokens.
  - Leaving a slide stops its motion, and returning replays it.
  - Print, reduced motion and presenter previews show a still resting frame.
  - Fragments keep Reveal's 0.2 s fade, now through `--askr-motion-fast`,
    which drops to 0 ms in print and with reduced motion.
- Replay a record of work with the built-in `askr-timeline` figure.
  - It reads inline `askr-timeline/1` JSON, so a deck still plays from a
    local file and as portable HTML.
  - It shows one row per problem, labelled with what the work solves, and
    gives times in the record's own time zone.
  - Play, pause, scrub, jump to milestones, live counters, and a milestone
    list that marks what has happened.
- The new page "Motion and time-lapse" has live examples, documents every
  timeline field, and shows how to write labels. (#128)

- Add the Gallery's flagship motion deck "From LC levels to Ramsey fringes",
  in English and Traditional Chinese. Its 18 slides and one backup follow a
  single Ramsey experiment from an LC circuit to the fringe. Every figure is
  computed rather than drawn, and every slide has speaker notes. The deck is
  the first example on the Slides examples page, with a single-file bilingual
  download that plays offline. `build_2q1c_portable.py` now packages every
  Gallery deck listed in its `DECKS`. (#129)

- Add the Gallery's second flagship motion deck "One agent round, replayed", in
  English and Traditional Chinese. It replays the real record of one round of
  this repository's work (Issues, pull requests, check runs, Codex reviews and
  history comments) with the `askr-timeline` figure, then adds up working,
  waiting and fix rounds per problem, groups the review findings, lists what is
  left and shows how to make one. `slides/agent-round/build_timeline.py` is the
  reference generator: it only reads GitHub with `gh api`, runs by hand and
  never at render or in CI. The deck sits after Ramsey on the Slides examples
  page with a single-file bilingual download. (#137)

- Choose the palette and light or dark mode a portable single-file deck opens
  with, using `--starting-palette` and `--starting-mode` on `package_slides.py`
  and `package_html_slides.py`. The default stays Spring Glass Light, and later
  viewer choices are kept. (#118)

- Style `<mark>` (Quarto `[text]{.mark}`) on slides from the active palette and
  mode, in the Quarto theme and the standalone starter, so a table can mark the
  cells that differ from a baseline. Text on the mark reaches 4.5:1 contrast in
  all four palettes in light and dark. The authoring pages explain when to use
  it and that a mark means "different", not better, worse or significant.
  (#114, #116)

### Changed

- The Quarto 2Q1C example and the Quarto project guide start from per-slide
  header paths, footer labels, the native page number and a classified cover,
  and state exactly how offline delivery and its bilingual-pair requirement
  work. (#115)

### Fixed

- Typeset math in footer labels of portable files; they showed raw TeX
  before.
- Open the portable single-file presentation inside sandboxed viewers such as
  Claude's artifact gallery as well as standalone. The packager writes each
  stylesheet as an inline `<style>`, runs the MathJax extensions inline (no
  fetch) and starts the speech worker from a `blob:` URL, so layout,
  `\boldsymbol` and `\class` highlights work where `data:` stylesheets and
  scripts are blocked. Without worker support, math is still typeset but has no
  spoken description.
  Where pop-ups are blocked, Presenter View shows a notice in both languages
  and the deck stays usable. The packager fails if the output still loads a
  `data:` or `blob:` stylesheet or a `data:` script, and warns when the file is
  over 16 MiB, the viewer's per-file limit.
- Show typeset math in the presenter previews when the presenter view opens
  on any slide but the first. MathJax also typeset Reveal's `aria-status`
  text copy of the slide, Reveal rewrote it mid-typeset, and the first pass
  aborted, leaving raw TeX in the previews. `askr-revealjs` and the standalone
  starter now have MathJax skip that region. (#132)
- Use only the HTML document title for the portable HTML title; `<title>`
  elements inside inline SVG no longer leak into it. (#119)
- Lay out an auto-stretched slide image again once it loads. A jump through
  Contents, a link or the URL to a slide whose image had not loaded yet left
  the image 0 px high until the next slide change. (#117)
- Keep a touch drag on a slider from also changing the slide. `askr-revealjs`
  now adds `data-prevent-swipe` to every `input[type=range]` and every control
  with `data-askr-presenter-sync` when the deck loads, so existing decks need
  no edit; custom drag controls still set it themselves. (#133)

### Documentation

- Split the Slides documentation into how you write and how you deliver.
  - New delivery section: "Choose a delivery format" compares the offline single
    file (the recommended default), a Quarto site, Claude Artifacts and ChatGPT Sites.
    Both platforms have bilingual publishing guides. ChatGPT Sites reuses
    the offline file unchanged. Each
    delivery page follows when to use it, how to make it, its limits and how to check it worked.
  - The overview has a write-by-deliver matrix. "Advanced integration" is now
    "Bilingual decks and interactive charts" and keeps its old URL through an
    alias. All packaging and offline text moved to "Offline single file"; the
    Quarto and HTML tutorials and the controls page link to it. (#142)

## 0.19.0 — 2026-12-10

### Added

- Author a one- to three-level slide header path and an independent footer
  label. Contents groups slides by the first header level, including decks
  without section dividers. The bilingual academic example is available as
  an editable starter and a single-file HTML presentation. (#108)

### Fixed

- Restore continuous dragging and audience synchronization for range
  controls in the portable presenter preview after a language switch. (#109)

## 0.18.4 — 2026-12-09

### Fixed

- Align the standalone HTML starter's cover, section dividers, and content
  slides with the Quarto slide masters in both languages. Content footers
  stay at the bottom with the label on the left and the page number on the
  right. (#88)

## 0.18.3 — 2026-12-09

### Changed

- No change to the theme, components, slides or their rendered output. The
  Gallery's build scripts now share one module for pinned versions, license
  sources and file helpers, and the duplicate license texts are removed. (#96)
- Every pull request now runs lint, syntax and version-consistency checks
  for the extension and its build scripts. (#97)

### Documentation

- Add a repository map for contributors in `AGENTS.md` and section indexes
  in the theme stylesheets. (#95)

## 0.18.2 — 2026-12-09

### Fixed

- Align unlinked section rows with linked page rows and keep keyboard focus
  indicators within their row bounds in the sidebar. (#90)

### Documentation

- Keep only the latest patch documentation site for each Askr minor release.

## 0.18.1 — 2026-12-09

### Fixed

- Match cover subtitles and section labels to the PowerPoint presentation
  accent across all four slide themes in light and dark mode. Use the
  master text color for the cover byline and the muted color for the date.

## 0.18.0 — 2026-12-08

### Added

- Export the bilingual 2Q1C deck as a single offline HTML file from the
  Presenter files menu. The exported deck includes the Reveal.js player,
  MathJax 4, figures, Plotly, and the four light and dark theme pairs. (#82)
- Add a downloadable bilingual HTML and Reveal.js starter with instructions
  for editing the deck directly, previewing it, and packaging it as a single
  file. (#82)

### Changed

- Keep the audience and presenter windows synchronized in offline decks. The
  presenter preview's arrow keys, laser pointer, and supported Plotly controls
  also work in the exported file. (#82)
- Share presenter memos between matching slides in paired languages. Dismiss
  the import summary after five seconds and ask before closing or reloading
  with memos still in the session. (#82)
- Organize the English and Traditional Chinese Slides areas into Overview,
  Tutorial, Examples, and Presentation controls. The Tutorial sidebar lists
  separate pages for Quarto, standalone HTML, and advanced integrations. (#82)

## 0.17.1 — 2026-12-08

### Fixed

- Give Quarto 1.11's collapsible page-list section buttons the full row on
  narrow screens, so short labels stay readable beside their chevrons. (#80)
- Group the three actions on the English and Traditional Chinese Slides landing
  pages and use theme colors that keep their labels legible at rest, including
  in dark mode. (#80)

### Documentation

- Preserve the published English and Traditional Chinese v0.17.0 Gallery in
  the version menus.

## 0.17.0 — 2026-12-08

### Added

- Add the `askr-revealjs` presentation format with four light/dark theme pairs,
  reusable slide layouts, MathJax 4, and presentation controls with a separate
  speaker view. (#41)
- Add a bilingual Slides Area with template previews, a floating 2Q1C article
  and deck with an interactive Plotly chart, and instructions for building
  both outputs from the same source. (#41)
- Pair English and Traditional Chinese decks with same-slide language switches
  that carry the selected theme and appearance. (#41)
- Match the presentation contents and chapter navigation to the active theme,
  with a thumbnail overview available from the same dialog. (#41)
- Move the presentation controls to the connected presenter window and relay
  the laser trail between its current-slide preview and the audience. Keep the
  same presenter window and timer when switching between paired translations.
  Add localized help for single-window and two-window presentations. Keep the
  layout controls clear of the upcoming slide preview. (#41)
- Show the current chapter, footer text, and page number inside the slide
  canvas. Give the connected presenter window a same-origin address. (#41)
- Add editable per-slide Presenter memos, separate from the author's speaker
  notes. Import and export memos as JSON from Presenter files in the presenter
  toolbar. (#41)
- Open a slides-only print view for the complete deck in the current language
  from Presenter files. (#41)
- Synchronize the floating 2Q1C chart's mixing angle slider between the audience
  slide and the current-slide preview in Presenter View. Mirror the current
  preview's Plotly hover label on the audience chart. (#41)

### Compatibility

- Support stable Quarto 1.11 releases and use Quarto 1.11.9 to build and
  deploy the Gallery. The supported range is `>=1.9.38 <1.12`.

## 0.16.2 — 2026-12-08

### Fixed

- Use Askr colors for Observable Inputs buttons, with a readable label in light
  and dark mode and visible keyboard focus. (#70)
- Open collapsed callouts before scrolling to a linked heading, equation, or
  other target inside them. This also works when opening a URL with a fragment
  directly. (#71)

### Documentation

- Preserve the published English and Traditional Chinese v0.16.1 Gallery in
  the version menu.

## 0.16.1 — 2026-12-08

### Fixed

- Render equations in link summaries and their preview cards with MathJax.
  Load MathJax on demand for previews, including on pages that use another
  Quarto math renderer. (#73)

### Documentation

- Preserve the published English and Traditional Chinese v0.16.0 Gallery in
  the version menu.

## 0.16.0 — 2026-12-07

### Added

- Expose the current appearance, a theme-change event, and a CSS palette for
  live charts on an Askr page. (#64)
- Theme Observable Inputs using Askr's palette, with native keyboard and
  touch controls. (#65)
- Add script-fillable feedback states for Askr cards and a responsive row
  for grouped numeric readouts. (#66)

### Fixed

- Suppress stray Copy controls over OJS output whose code is hidden, so
  chart controls can receive clicks. Visible source still supports Copy. (#63)

### Documentation

- Demonstrate a live analytical chart and native Observable inputs in both
  languages. Preserve the published bilingual v0.15.4 Gallery in the version
  menu.

## 0.15.4 — 2026-12-06

### Fixed

- Center the icon, title, and toggle when a collapsed callout is the final
  block inside another callout. Opening it keeps the same body spacing as
  other nested callouts. (#60)

### Documentation

- Preserve both languages of the published v0.15.3 Gallery in the version menu.

## 0.15.3 — 2026-12-06

### Fixed

- Remove the redundant hover tooltip from titled callouts. Rendered math,
  anchors, cross-references and collapse controls remain available. (#56)
- Give links in callout titles the same tinted background as links in the
  article. Opt-in link previews still work from the title. (#57)

### Documentation

- Preserve both languages of the published v0.15.2 Gallery in the version menu.

## 0.15.2 — 2026-12-03

### Fixed

- Stop rendering when a chart viewer source is outside the Quarto project, or
  outside the document's directory for standalone renders. The check runs
  before Askr reads or stages the HTML export. Use a regular file inside the
  allowed directory. (#53)

### Documentation

- Preserve both languages of the published v0.15.1 Gallery in the version menu.

## 0.15.1 — 2026-12-03

### Fixed

- Let a nested Quarto project use the published site's shared version manifest.
  Version switches keep the language path when that page exists. (#48)
- Land in-page links to table rows, figures, equations, and other non-heading
  targets below the fixed header. (#49)
- Localize copy controls and clipboard feedback for Traditional Chinese pages,
  including accessible labels. (#50)

### Documentation

- Preserve both languages of the published v0.15.0 Gallery in the version menu.

## 0.15.0 — 2026-12-02

### Added

- Opt-in previews for internal links. Open a short target-page summary with
  text, lists, and formulas on hover, focus, or touch. (#44)
- Opt-in same-path language switching. A matched page opens in the selected
  language. When a translation is unavailable, the selector opens that site's
  configured homepage. (#45)
- Searchable inline labels with 20 translucent colors. Authors choose the text
  and color independently. Both component guides show the full palette. (#39)

### Documentation

- Preserve the published v0.14.0 Gallery in English and Traditional Chinese.
  Both language selectors for versions now include v0.14.0 and v0.15.0.

## 0.14.0 — 2026-11-03

### Changed

- Keep the accepted Page List density while serializing mobile Areas and Pages
  disclosures so the last user action wins; Escape and backdrop closure restore
  focus.
- Initialize language and Logout controls after DOM readiness, and seed the
  version selector from the local versions manifest while preserving runtime
  external configuration as the authority.
- Gate the initial main-content reveal on document readiness, fonts, native
  header offsets, responsive Areas, version links, and two stable frames. Show a
  localized status after 180ms and fail open after 1800ms. Keep content visible
  without JavaScript; Quarto retains geometry ownership. Navigation stays
  browser-native full-page navigation.

### Added

- Add `.askr-grid` for paired content: equal columns at viewport widths of at
  least 768px, one column below, and a 1rem gap. (#30)
- Add the opt-in `.askr-figure-fit` wrapper, which fits tall images within 70svh
  while preserving aspect ratio and the native caption. (#29)

### Fixed

- Add keyboard support to the callout control.
- Render nested Mermaid edge labels with a readable background. (#28)
- Preserve configured language codes for the language selector's `lang` and
  `hreflang` attributes. (#31)
- Report Copy failures by cause: HTTP/API failure, permission denied, or source
  unavailable. When copying is denied, show the manual source; retain
  code-only compatibility copying.

### Documentation

- Consolidate the nine historical version sources under `archives/`, retaining
  public `/v*/` URLs and snapshot bytes; rewrite the README for readers.
- Document the new components and behavior in English and Traditional Chinese.

## 0.13.3 — 2026-10-28

### Changed

- Highlight the current Page List link with a theme-aware row tint and
  semibold label.
- Preserve the actual published 0.13.2 documentation site under `/v0.13.2/`.

## 0.13.2 — 2026-10-28

### Added

- Add bilingual License pages and document native footer links for project
  licenses and third-party notices.

### Changed

- Style Quarto filename code blocks with one shared frame, wrapping filenames,
  local source scrolling, and the existing Copy control.
- Document Safari's clipboard limits on HTTP previews. Copy behavior is unchanged.

## 0.13.1 — 2026-10-27

### Fixed

- Remove the extra top space added by shared Copy controls in native code
  blocks, including displayed Mermaid source, while retaining the text button
  and copy feedback.

## 0.13.0 — 2026-10-27

### Added

- Add `askr-chart-view` for trusted local interactive HTML, inline or through a
  button opening a floating window. Charts keep their own controls and colors;
  the Askr frame follows the site theme. Inline and floating states are independent.
  The floating toolbar provides Open source and Close.
- Give static images and interactive charts separate bilingual Component pages,
  retaining the existing Figures image-viewer fragments as links. Group the two
  pages under a native top-level Viewers sidebar section with current-page expansion.
- Include an offline Plotly sine-curve demonstration with an explicit MIT
  license. Plotly is a Gallery asset, not an extension dependency.

### Changed

- Preserve the actual published 0.12.1 documentation as an unmaintained archive
  and retain older release snapshots in the version selector.
- Remove the current standalone CJK specimen pages; the bilingual documentation
  now demonstrates typography through real pages. Historical snapshots remain intact.
- Use a shared text `Copy` control for displayed-math source, Mermaid source
  and native code blocks. A successful copy shows `Copied!` on the button with
  a green outline for about two seconds, then restores `Copy`; native code
  retains Quarto's `code-copy` setting without its icon-and-tooltip control.

### Limits

- Chart exports are trusted same-origin HTML, served over HTTP(S). Companion
  resources require native `project.resources` or a self-contained export.
  Askr does not recolor the chart, synchronize frame state or add chart zoom controls.
- Touch gestures for the Chart viewer have not been exercised.

## 0.12.1 — 2026-10-26

### Fixed

- Keep the mobile Pages button aligned with the navbar when a native site
  announcement appears above it, including wrapped text and dismissal.
- Give Header controls consistent 150ms ease-in-out color, background, border
  and shadow transitions, disabled when reduced motion is requested. The Search
  icon inherits the control color so its visible glyph follows the transition.

### Added

- Support Quarto's native site-wide announcement bar with wrapping content,
  theme-aware colors and an accessible close control.
- Add English and Traditional Chinese announcement guides and a bilingual
  Gallery demonstration using the native `website.announcement` settings.

## 0.12.0 — 2026-10-25

### Added

- Add the CSS-only native Card component using `.askr-card`,
  `.askr-card-body`, and `.askr-card-title` on nested Quarto fenced divs. The
  heading link is primary navigation; the shell has no click handler, and body
  links retain their native destinations.

## 0.11.0 — 2026-10-21

### Added

- Native Mermaid blocks can opt into the floating viewer, with zoom, pan, Fit,
  on-demand source disclosure and Copy from the authored block.

### Fixed

- The current docs selector lists the actual published 0.10.0 and 0.9.0 sites
  and the frozen 0.3.0 site. A full render generates archive-specific manifests
  for the modern 0.10 and 0.9 selectors and the legacy 0.3 selector.
- The generated 0.3.0 manifest marks 0.3.0 as current and links to version
  homepages; the published 0.3.0 HTML and authored snapshot stay unchanged.

### Documentation

- Documented the archived versions as historical, unmaintained sites and the
  next-release step for preserving the then-current published site.

## 0.10.0 — 2026-10-21

### Added

- Optional site-level `askr.languages` adds a current-tab Header language
  selector, independent of Areas, with validated destinations and an explicit
  current-language marker. The selector is absent unless configured; existing
  navbar language links and all other defaults remain unchanged.
- The Gallery source now builds separate English and Traditional Chinese
  websites with their own navigation and search. Both use the optional selector
  to link their homepages, and both render the same three executable examples.

## 0.9.0 — 2026-10-21

### Added

- Site option `askr.reading-width: normal|wide` selects a consistent 630px or
  780px body base across docked, floating and absent sidebars.
- Accessible table scroll regions, `.askr-symbol-table`, `.askr-table-compact`
  and `.askr-table-numeric`, including wrapping-div use with captionless tables.
- Ordered `askr.page-facts` entries with `key` and `label`, reading flat scalar
  page values beneath the title description while preserving native metadata.
- `.askr-wide-figure` preserves intrinsic diagram size inside an accessible
  scroll region, and Mermaid follows Askr's light/dark palette.
- Calm treatments for native theorem-like blocks and proofs.

### Changed

- Display math Copy is compact and supports labelled equations and tight lists.
  Source stays in data attributes; manual-copy text is created only after a
  clipboard failure. Site `askr.math-copy`, flat page `askr-math-copy` and
  per-equation `.no-math-copy` control availability.
- Public border tokens use dedicated Askr Sass sources; text-grade muted colors,
  callout titles, dark important/caution hues and link hover improve contrast.
  Table headers use a 1px decorative rule and a 1.35 line height.
- Documented consumer options `respect-user-color-scheme: true` and
  `smooth-scroll: false`. Reader-toggle controls share Askr's control size,
  border, radius, colors and hover treatment; spacing beside search accounts
  for the reader toggle. Other P1 navigation, headings, native-element, CJK,
  print, root-font, localization and cleanup work is deferred.
- Kept the installation format, normal-width default, enabled math Copy, footer
  credit and Quarto `>=1.9.38 <1.11`. Palette defaults changed as described above.
  Sass border overrides now use `$qdk-border`, and muted text uses
  `$qdk-muted-text`; public CSS property names remain available. Invalid
  reading-width values or malformed page-facts configuration raise render errors.

## 0.8.0 — 2026-10-10

### Changed

- Askr's image viewer now has a shared inline/modal pan-and-zoom engine for
  SVG, PNG and JPEG, with zoom controls, Fit, fullscreen and gallery navigation.
- Existing image buttons remain supported; `mode="inline"` embeds interactive
  controls and preserves the camera when expanded and returned to the article.
- GLightbox runtime is replaced. Its effect, desc-position and css-class options
  are not supported and explicit use is reported during rendering.

### Compatibility and observation limits

- Quarto 1.10.18 remains the release-render environment. `lightbox` eligibility,
  exclusions, groups and the existing button syntax remain supported.
- Native touchscreen pinch and JavaScript-disabled browser operation were not
  exercised. Captions/descriptions are displayed as text. SVG is loaded as an
  image, not parsed as layout geometry; zoom does not increase raster resolution.

## 0.7.0 — 2026-10-09

### Added

- Native Header tools and Footer links receive coordinated icon controls,
  light/dark colors and responsive spacing. Authors retain Quarto configuration.
- Default opt-out Powered by Askr credit uses the installed extension version,
  separate from document versions; existing Footer content is preserved.
- Header and footer links Usage guidance, including accessible native icon links
  and the credit opt-out. Gallery shows a single Powered by Askr credit line,
  without additional descriptive right-side text.

## 0.6.1 — 2026-10-06

### Fixed

- Header Areas use the existing navigation disclosure when the title, Areas
  and controls no longer fit. Long titles retain their accessible name while
  truncating when necessary; resizing does not leave an open overlay behind.
- The Gallery no longer loads Zenscroll alongside Notebook RequireJS output,
  avoiding `Mismatched anonymous define() module`. Native CSS retains smooth
  scrolling and respects reduced-motion preferences. RequireJS is not removed.

### Notes

- No new navigation configuration is required. Mobile Pages behavior remains
  separate from the adaptive Areas menu.
- A consumer that explicitly enables Quarto `smooth-scroll: true` still asks
  Quarto to load Zenscroll; use `false` to avoid that upstream loader conflict.

## 0.6.0

### Added

- Optional Header Logout entry through `askr.logout.href` and `label`, with
  protected-documentation Usage guidance. Askr navigates to the configured
  destination; the identity provider owns sessions and logout scope.
- Quarto native image Lightbox by default, with `askr-image-view` buttons for
  existing figures or button-only image entries, plus Image viewer Usage.
- Viewer styling and focus restoration without a second viewer library.

### Limits

- Public Gallery does not enable Logout. No deployment configuration or real
  identity-provider logout is performed by Askr.
- Lightbox uses the original image; enlargement does not create resolution.
- The published Figures page had the RequireJS/Zenscroll conflict addressed
  in the 0.6.1 entry above.
