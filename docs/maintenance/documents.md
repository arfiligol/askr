# HTML documents

## Full-width navigation

1. Under `_extensions/askr/`, `reading.lua` validates `askr.reading-width`. For
   `full` it emits the head script that adds `askr-reading-full` to the root.
2. In `theme-color.html`, `createDrawerCoordinator` coordinates Pages (the
   sidebar) and Areas (navbar links). Sections moves the live Quarto TOC
   into a popover. Opening it closes the drawers. Check focus and Escape
   here when a control opens the wrong panel or leaves one open.
3. Follow `askr-reading-full` in `qdk.scss` for screen layout. Margin notes
   flow into the text and captions go below figures. Scrollable figures
   keep their intrinsic width. Check normal articles and print separately.

Run the relevant Gallery checks from the repository root. The first renders
a consumer site and follows drawer links, including with a wrapped notice.
The others check viewer language and chart paths.

```bash
uv run --with playwright==1.57.0 playwright install chromium   # once
uv run --with playwright==1.57.0 python _scripts/check_full_page.py
uv run --with playwright==1.57.0 python _scripts/check_viewer_language.py
python3 _scripts/check_chart_paths.py
```

## Format and viewers

`_extension.yml` declares two formats and two shortcodes. Each format loads the
files below; files not named in `_extension.yml` are loaded by a Lua filter
(through `quarto.doc.add_html_dependency`) or by a script.

**Format `askr-html`** (documents)

| Part | Files |
| --- | --- |
| Theme SCSS | `qdk.scss` (light theme; defaults, tokens and all rules), `qdk-dark.scss` (dark overrides, loaded after `qdk.scss`) |
| `include-in-header` | `theme-color.html` (theme-color meta, layout gate, Pages, Areas and Sections, theme runtime), `link-previews.html` (hover preview cards) |
| `include-after-body` | `copy-controls.html` (code and math copy), `viewer-controls.html` (logout link), `graph-view.html` (the concept graph: direct relations in the article, the full graph in a dialog, from site-provided JSON), `footer-links.html` (credit in the footer), `language-controls.html` (language selector behavior) |
| Filters, in order | `mermaid-view.lua` (pre-ast; validates Mermaid blocks), `callout-title.lua` (post-render; drops the duplicate callout title attribute), `viewer-prepare.lua` (captures lightbox settings; registers `image-viewer.js` and `image-viewer.css`), `math-copy.lua` (copy source attributes on math), `link-preview-math.lua` (keeps the MathJax URL for previews), `reading.lua` (`askr.reading-width` and `askr.page-facts`; adds list semantics to `.askr-steps` and `.askr-step`, registers `reading.js`), `footer-credit.lua` (appends the package credit; reads the version from `_extension.yml`), `viewer-config.lua` (post-render; registers rendered figures), `language-config.lua` (post-render; language selector data), `version-config.lua` (post-render; embeds `askr-versions.json` for the version selector) |

**Shortcodes**: `image-view.lua` (`{{< image-view >}}` inline and modal image views), `chart-view.lua` (`{{< chart-view >}}` trusted local HTML charts; registers `chart-viewer.js` and `chart-viewer.css`).

**Viewer JS and CSS** (loaded by the filters above, never by `_extension.yml`): `image-viewer.js` and `image-viewer.css` (one camera for inline and modal images), `chart-viewer.js` and `chart-viewer.css` (chart frame), `reading.js` (focusable regions for scrolling content).

**Assets and licenses**: `assets/fonts/` (IBM Plex Mono, Schibsted Grotesk, Source Sans 3 as woff2) and `assets/icons/` (callout icons) are referenced from `qdk.scss` through `$qdk-assets-root`; `licenses/` holds the original license texts; `LICENSE` is Askr's MIT license; `THIRD_PARTY.md` is the provenance table packaged with the extension (the root copy is the Gallery's page).
