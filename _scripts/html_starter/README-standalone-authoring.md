# Authoring standalone Askr slides / 編寫獨立 Askr 簡報

This editable Reveal.js starter follows a floating two-qubit, one-coupler circuit (2Q1C) across eight slides. It groups slides in Contents by their header paths, with local Askr controls, MathJax 4, and an interactive Plotly chart. Edit and play the two HTML pages directly.

這份可編輯的 Reveal.js 入門範例以雙量子位元與單一耦合器的浮接電路（2Q1C）為主題。八張投影片依頁首路徑在目錄中分類，附有本機 Askr 簡報控制項、MathJax 4 與互動式 Plotly 圖表。可直接編輯及播放兩個語言的 HTML 頁面。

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

| Pages / 頁碼 | Contents category / 目錄分類 | Slide IDs / 投影片 ID |
|---:|---|---|
| 1–2 | Introduction / 導論 | `title-slide`, `chapter-topology` |
| 3–5 | Theory / 理論基礎 | `circuit-model`, `normal-modes`, `frequency-is-not-field` |
| 6–7 | Method / 研究方法 | `field-basis`, `surface-participation` |
| 8 | Validation / 模擬驗證 | `validation` |

## Header, title, and footer / 頁首、標題與頁尾

Keep Quarto's master markup so Askr recognizes the cover and content layouts. Use `#title-slide` with `h1.title`, `.subtitle`, and `.quarto-title-authors` for the cover and add `.date` if needed. Use `class="slide level3"` and a direct `h3` for each content slide. The starter's extra `askr-html-slide` class sizes its body text and equations for the 16:9 canvas.

沿用 Quarto 的母片標記，讓 Askr 識別封面與內容頁。封面使用 `#title-slide`，包含 `h1.title`、`.subtitle` 和 `.quarto-title-authors`，有日期時再加 `.date`。內容頁使用 `class="slide level3"`，標題放在直屬 `h3`。範例另用 `askr-html-slide` 調整內文與公式字級，使內容適合 16:9 版面。

Set `data-askr-header` to a JSON array of one to three non-empty strings, one per level. Use one or two levels unless a third helps locate the topic. Askr joins levels with ` · ` in English and `．` in Traditional Chinese. Punctuation within a string stays part of that label.

將 `data-askr-header` 設成包含一到三個非空字串的 JSON 陣列，每個字串各代表一層。一般用一到兩層，第三層能幫助定位主題時再加上。Askr 在英文以 ` · ` 連接各層，繁體中文則用 `．`。字串內的標點仍屬於該層標籤。

```html
<section id="field-basis" class="slide level3" data-askr-header='["Method","Electrostatics","Superposition"]'>
  <h3>Mode-Field Reconstruction from Terminal Excitations</h3>
  <p>Weight each electrostatic basis field by its terminal's mode voltage.</p>
  <div class="footer">How do terminal voltages determine the mode field?</div>
  <aside class="notes">Use the same reference convention for every basis field.</aside>
</section>
```

The header shows where the slide fits in the talk. Contents groups consecutive slides by their first-level label, shows the page ranges, and uses the slide titles as links. Give the cover a path such as `["Introduction"]` to include it in the corresponding category.

頁首指出這張投影片在簡報中的位置。目錄依第一層標籤將相鄰的投影片歸類，顯示頁碼範圍，並以各投影片標題作為連結文字。為封面設定路徑，例如 `["導論"]`，即可讓封面加入對應分類。

For a continuous deck like the starter, set the path on each slide that belongs to a category. If you use dividers, add `title-slide slide level2 askr-section center` to each divider, with a direct `h2` followed by a `.askr-slide-kicker` div containing a paragraph. Slides without their own paths inherit the most recent divider's path or its heading.

若製作像入門範例一樣的連續簡報，請為每張要納入分類的投影片設定路徑。若使用分節頁，請加入 `title-slide slide level2 askr-section center`，先放直屬 `h2`，再放含有段落的 `.askr-slide-kicker` div。沒有設定路徑的投影片會沿用前一張分節頁的路徑或標題。

Use the footer for a short guiding question or local context. Askr uses the slide's direct child `.footer` when provided, then the deck footer (`.reveal > .footer`) as the default. Set `data-footer="false"` to hide that slide's footer label. The page number stays on the opposite side.

頁尾適合放簡短的引導問題或背景。Askr 優先使用投影片直屬的 `.footer`，其次使用整份簡報的頁尾（`.reveal > .footer`）。設定 `data-footer="false"` 可隱藏該頁的頁尾標籤，頁碼仍會顯示在另一側。

For bilingual examples from research, teaching, and technical reports, see [Standalone HTML](https://arfiligol.github.io/askr/slides/authoring-html.html) / [獨立 HTML](https://arfiligol.github.io/askr/zh-TW/slides/authoring-html.html).

## Notes and chart / 講者備註與圖表

Write and translate author notes in `<aside class="notes">` for prerequisites and explanations. Speaker View displays the current slide's prewritten notes. Use the separate editable presenter memo to record drafts during playback.

使用 `<aside class="notes">` 撰寫各語言的講者備註，記下先備知識和補充說明。講者檢視會顯示目前投影片上預先寫好的講者備註。播放時可用獨立的講者備忘錄記下臨時筆記。

Slide 5 is a real, local Plotly chart. Its slider changes an exactly isospectral, dimensionless two-coordinate model; it is an explanatory example, not measured device data. Edit the interaction in `assets/plotly-slide.js` and the chart's text and accessible labels in both language pages. Keep the model description and displayed quantities consistent.

第 5 張使用本機 Plotly 圖表。滑桿會改變一個精確等譜、無因次的二座標模型；它是用來解釋概念的範例，不是元件量測資料。請在 `assets/plotly-slide.js` 修改互動，在兩個語言頁面修改說明與無障礙標籤，並保持模型描述與圖表數值一致。

## Mark a difference / 標出差異

Wrap the text of a table cell that differs from the baseline in `<mark>`, for example `<td><mark>16 µm ▲ changed</mark></td>`. The offline theme colors it from the active palette and mode, also inside `.askr-row-guides` and `.askr-soft-bands` tables; no extra CSS is needed. Pair each mark with words or a symbol, because color alone does not reach every viewer. A mark means only "different from the baseline", not better, worse or significant.

將與基準不同的表格儲存格文字包在 `<mark>` 中，例如 `<td><mark>16 µm ▲ 已變更</mark></td>`。離線主題會依目前配色與亮暗模式上色，在 `.askr-row-guides` 與 `.askr-soft-bands` 表格中也一樣，不需要額外 CSS。每個標記都要搭配文字或符號，因為只靠顏色並非所有觀眾都看得出來。標記只表示「與基準不同」，不代表較好、較差或顯著。

## Motion and time-lapse / 動畫與縮時回放

The pages already load Askr's motion runtime and timeline. To build a step stage, put `data-askr-steps=""` on a container in a slide, mark parts with `data-askr-from="1"`, `data-askr-from="2"`, and add one empty `<div class="fragment askr-cue"></div>` per step. For a scripted figure, put `<div data-askr-motion="my-figure"></div>` in a slide and load your script with `<script src="../assets/my-figure.js"></script>` just before `</body>`, after Askr's scripts and without `defer`. For a timeline, put the `askr-timeline/1` record in `<script type="application/json">` inside `<div data-askr-motion="askr-timeline">`; never load it with `fetch`, so the page still plays from a file and after packaging. The Gallery page "Motion and time-lapse" (`slides/authoring-motion.html`) documents the API and every timeline field.

頁面已載入 Askr 的動畫 runtime 與時間軸。要做步驟舞台，在投影片中的容器加上 `data-askr-steps=""`，用 `data-askr-from="1"`、`data-askr-from="2"` 標出各步出現的部分，每一步加一個空的 `<div class="fragment askr-cue"></div>`。要做腳本圖形，在投影片放 `<div data-askr-motion="my-figure"></div>`，並在 `</body>` 前、Askr 的 script 之後以 `<script src="../assets/my-figure.js"></script>` 載入你的程式，不要加 `defer`。要做時間軸，把 `askr-timeline/1` 紀錄放進 `<div data-askr-motion="askr-timeline">` 裡的 `<script type="application/json">`；不要用 `fetch` 讀取，這樣直接開檔與打包後都能播放。Gallery 的「動畫與縮時回放」頁（`slides/authoring-motion.html`）說明 API 與時間軸的每個欄位。

## Preview locally / 本機預覽

Serve the folder over HTTP; do not open the pages with `file://`. The MathJax 4 speech worker uses a local worker script that browsers block when imported from a `file://` URL.

請用 HTTP 提供這個資料夾；不要用 `file://` 開啟。MathJax 4 語音工作程序會載入本機 worker，而瀏覽器會禁止從 `file://` 匯入該檔案。

```sh
cd /path/to/askr-standalone-html-minimal
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/en/` or `http://127.0.0.1:8000/zh-TW/`.

開啟 `http://127.0.0.1:8000/en/` 或 `http://127.0.0.1:8000/zh-TW/`。

Try Contents, keyboard navigation and language switching in either page. Use the toolbar to view the header, title, footer, and page number in light and dark modes, or set `data-askr-palette` and `data-askr-theme` on `<html>` to set the initial palette and mode.

在任一語言頁面試用目錄、鍵盤翻頁與語言切換。使用工具列，在亮暗模式下檢查頁首、標題、頁尾與頁碼。也可在 `<html>` 設定 `data-askr-palette` 與 `data-askr-theme`，選擇初始色盤及亮暗模式。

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
