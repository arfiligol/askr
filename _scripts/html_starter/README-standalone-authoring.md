# Authoring standalone Askr slides / 編寫獨立 Askr 簡報

This bilingual starter is an editable, multi-file Reveal.js presentation. It demonstrates eight slides, Askr's local presentation controls, MathJax 4, and a working Plotly chart. It does not require Quarto to play or edit the HTML pages.

這份雙語範例是可編輯的多檔案 Reveal.js 簡報，包含八張投影片、Askr 簡報控制項、MathJax 4 與可操作的 Plotly 圖表。播放或編輯 HTML 頁面不需要 Quarto。

## Files / 檔案

```text
en/index.html                 English deck / 英文簡報
zh-TW/index.html              繁體中文簡報
assets/plotly-slide.js        chart behavior / 圖表互動邏輯
assets/plotly-basic-3.1.0.min.js
assets/floating-topology.svg
assets/deck.css
site_libs/revealjs/           Reveal.js 5.1.0 and Notes / 播放器與講者備註
mathjax/                      MathJax 4.0.0 and speech maps / 公式引擎與語音對照
mathjax-fonts/                New Computer Modern 4.0.0 / 數學字型
```

## Edit the slides / 編輯投影片

Edit the `<section>` elements in both `en/index.html` and `zh-TW/index.html`. Give each slide a unique HTML `id` and reuse that `id` for the corresponding slide in both language files. Askr uses the HTML `id` to keep the current slide and its presenter memo when changing languages, and to pair the slides when packaging them offline.

請直接編輯 `en/index.html` 與 `zh-TW/index.html` 的 `<section>`。每張投影片使用唯一的 HTML `id`，兩個語言檔的對應投影片共用相同的 `id`。Askr 會以 HTML `id` 在切換語言時保留目前頁面與講者備忘錄，也用來配對離線版的投影片。

The current eight-slide sequence is:

1. Title — `title-slide`
2. Topology divider — `topology-to-modes`
3. Circuit topology — `circuit-model`
4. Normal modes — `normal-modes`
5. Isospectral regional weights and interactive Plotly — `frequency-is-not-field`
6. Field basis — `field-basis`
7. Regional participation — `surface-participation`
8. Validation — `validation`

## Keep the Quarto slide-master contract / 沿用 Quarto 投影片母片的標記契約

The HTML source uses the same section classes and heading levels as Quarto-generated Reveal.js slides. Keep these structural markers so the compiled Askr theme applies its existing cover, divider, content, chapter-label, footer, and page-number rules. Do not add a second set of author selectors for these masters.

HTML 原始碼沿用 Quarto 產生的 Reveal.js 投影片 class 與標題層級。請保留以下結構標記，讓編譯後的 Askr 主題套用既有封面、分節頁、內容頁、章節標籤、頁尾與頁碼樣式。不要另外建立一組作者選擇器來重做這些母片。

```html
<section id="title-slide" class="quarto-title-block center">
  <h1 class="title">Presentation title</h1>
  <p class="subtitle">Presentation subtitle</p>
  <div class="quarto-title-authors">Author name</div>
  <p class="date">2026-12-08</p>
</section>
<section id="section-id" class="title-slide slide level2 askr-section center">
  <h2>Section title</h2>
  <div class="askr-slide-kicker"><p>Section context</p></div>
</section>
<section id="content-id" class="slide level3 askr-html-slide">
  <h3>Content slide title</h3>
  <!-- slide content -->
</section>
```

`askr-html-slide` is a starter-only class that sizes body text and equations for this example's 16:9 content area. When writing a different deck, retain the Quarto contract (`slide level3` and direct `h3`) and adjust body sizing to fit its content.

`askr-html-slide` 是此範例專用的 class，用來調整本文與公式大小，使內容適合 16:9 投影片。編寫其他簡報時，請保留 Quarto 標記契約（`slide level3` 與直屬 `h3`），再依內容調整本文大小。

封面使用 `#title-slide`、`h1.title`、`.subtitle` 與 `.quarto-title-authors`，有日期時放進 `.date`。分節頁使用 `title-slide slide level2 askr-section center`，先放直屬 `h2`，再放含有段落的 `.askr-slide-kicker` div。內容頁使用 `slide level3`，標題為直屬 `h3`。所有投影片 section 都需要穩定且唯一的 `id`；同一張投影片在英文與繁體中文頁面要使用相同 `id`。

The cover uses `#title-slide`, `h1.title`, `.subtitle`, and `.quarto-title-authors`. Use `.date` when the cover includes a date. A divider uses `title-slide slide level2 askr-section center`, with a direct `h2` followed by a `.askr-slide-kicker` div containing a paragraph. A content slide uses `slide level3` and a direct `h3` for its title. Every slide section needs a stable, unique `id`; use the same `id` for the corresponding slide in both language pages.

目前八張投影片依序為：封面、拓撲章節頁、電路拓撲、正規模態、等譜區域權重與互動 Plotly 圖表、場基底、區域參與率、驗證。

Slide 5 is a real, local Plotly chart. Its slider changes an exactly isospectral, dimensionless two-coordinate model; it is an explanatory example, not measured device data. Edit the interaction in `assets/plotly-slide.js` and the chart's text and accessible labels in both language pages. Keep the model description and displayed quantities consistent.

第 5 張使用本機 Plotly 圖表。滑桿會改變一個精確等譜、無因次的二座標模型；它是用來解釋概念的範例，不是元件量測資料。請在 `assets/plotly-slide.js` 修改互動，在兩個語言頁面修改說明與無障礙標籤，並保持模型描述與圖表數值一致。

Use `<aside class="notes">...</aside>` for speaker notes. The native Reveal Notes view and Askr Presenter controls read those notes. Theme controls use the existing palette tokens; set `data-askr-palette` and `data-askr-theme` on `<html>` to choose a palette and `light` or `dark` mode.

講者備註使用 `<aside class="notes">...</aside>`。Reveal Notes 與 Askr Presenter 會讀取這些備註。主題控制項沿用既有色彩 token；在 `<html>` 設定 `data-askr-palette` 與 `data-askr-theme`，選擇色盤及 `light` 或 `dark` 模式。

## Preview locally / 本機預覽

Serve the folder over HTTP; do not open the pages with `file://`. The MathJax 4 speech worker uses a local worker script that browsers block when imported from a `file://` URL.

請用 HTTP 提供這個資料夾；不要用 `file://` 開啟。MathJax 4 語音工作程序會載入本機 worker，而瀏覽器會禁止從 `file://` 匯入該檔案。

```sh
cd /path/to/askr-standalone-html-minimal
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/en/` or `http://127.0.0.1:8000/zh-TW/`.

開啟 `http://127.0.0.1:8000/en/` 或 `http://127.0.0.1:8000/zh-TW/`。

## Build a single-file export / 打包成單一 HTML

The packaging tools turn paired HTML sources into one portable bilingual HTML file. `prepare_slides_assets.py` verifies and stages pinned files and license notices; use a new or empty staging directory. With exact npm archives already cached, pass `--npm-cache`; otherwise the preparation step downloads pinned packages and checks their integrity.

打包工具可將兩個語言的 HTML 合併成一個可攜式雙語 HTML。`prepare_slides_assets.py` 會驗證並準備固定版本的檔案與授權聲明；請指定新的空資料夾。若已有精確版本的 npm 壓縮檔，可加上 `--npm-cache`；否則準備步驟會下載固定版本套件並驗證完整性。

Run from the Askr checkout:

```sh
STARTER=/path/to/askr-standalone-html-minimal
STAGE=/tmp/askr-html-assets

python3 _scripts/prepare_slides_assets.py \
  --reveal-dir "$STARTER/site_libs/revealjs" \
  --out "$STAGE"

python3 _scripts/package_html_slides.py \
  --en-html "$STARTER/en/index.html" \
  --zh-tw-html "$STARTER/zh-TW/index.html" \
  --speaker-shell "$STARTER/site_libs/revealjs/plugin/notes/speaker-view.html" \
  --assets-dir "$STAGE/assets" \
  --licenses-dir "$STAGE/licenses" \
  --asset-root "$STARTER" \
  --output "$STARTER/floating-2q1c-portable.html" \
  --deck-id floating-2q1c \
  --starting-locale en
```

Use `--starting-locale zh-TW` to open the exported file in Traditional Chinese. `--deck-id` should be a short stable identifier for the presentation. `package_html_slides.py --help` and `prepare_slides_assets.py --help` list all options.

若要以繁體中文開啟匯出檔，將 `--starting-locale` 設為 `zh-TW`。`--deck-id` 請使用簡短且穩定的簡報識別碼。完整選項請參閱 `package_html_slides.py --help` 與 `prepare_slides_assets.py --help`。

The single-file export embeds the local runtime and authored resources. It does not execute Quarto code or recreate notebook calculations; chart data and interactions must already be included in the HTML sources and local assets.

單一 HTML 匯出會內嵌本機執行環境與作者素材。它不會執行 Quarto 程式碼或重新計算 Notebook；圖表資料與互動邏輯必須已包含在 HTML 與本機素材中。
