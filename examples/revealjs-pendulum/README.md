# 單擺的週期從哪裡來？

這個 Quarto 網站從同一份 [index.qmd](index.qmd) 產生 Askr 文章與六張 Reveal.js 投影片。兩種輸出共用受力圖、正規化響應曲線、公式與推導。文章有「以投影片開啟」連結，投影片右上角可返回文章或切換深色模式。

## 重現

使用 Quarto 1.10.18。從 Askr 的原始碼目錄執行以下命令，擴充套件只安裝在這個範例專案內。

```sh
cd examples/revealjs-pendulum
quarto add arfiligol/askr@v0.16.0 --no-prompt
quarto render .
python3 -m http.server 8041 --bind 127.0.0.1 --directory _site
```

開啟 [文章](http://127.0.0.1:8041/index.html) 或 [投影片](http://127.0.0.1:8041/slides.html)。在投影片上用方向鍵或兩側箭頭換頁。若部署在文件站子目錄，請一起部署 `_site/` 的內容，兩個 HTML 檔與各自資源使用相對路徑。

從 [列印版](http://127.0.0.1:8041/slides.html?print-pdf) 開啟瀏覽器的列印功能，選擇橫向、無邊界並啟用背景圖形，再儲存成 PDF。等公式與圖片顯示後再列印。預覽和列印初始排版時，瀏覽器需要能載入 MathJax 4.0.0 的 CDN 資源。匯出的 PDF 可離線閱讀。

## 編輯內容與佈局

| 要調整的部分 | 位置 |
| --- | --- |
| 教材、公式與圖說 | `index.qmd`，每個二級標題對應一張內容投影片 |
| 文章多說明一步 | `when-format="revealjs"` 的 `.content-hidden` 區塊 |
| 圖文並排 | Quarto 的 `.columns` 與 `.column`，用 `width` 分配欄寬 |
| 獨立公式 | `.equation-focus` 讓推導或結論在投影片中央獨立成段 |
| 投影片畫布與字級 | YAML 的 `width`、`height` 和 `slides.scss` |
| 手機文章與投影畫面 | 文章窄版將圖文堆疊。Reveal.js 縮放 16:9 畫布，手機橫放時較易閱讀 |

Quarto 原生的 `output-file: slides.html` 讓兩種 HTML 輸出各有檔名。投影片採用獨立 SCSS，沿用 Askr 的克制配色、細分隔線及清楚的焦點樣式，這樣可以維持網頁閱讀和投影兩種佈局。若需要局部精細對齊，可在同一張投影片的欄位內調整寬度及間距，並同時重檢視窗縮放和 PDF 分頁。

文章透過 Quarto 的 `html-math-method` 載入 MathJax 4。Reveal.js 的原生模板仍會啟動舊數學外掛，直接改為 v4 URL 會觸發舊的 `MathJax.Hub.Config` 呼叫。範例的 [Lua filter](reveal-mathjax.lua) 在 Quarto 建置時保留 TeX 並載入同一個 MathJax 4 元件。

參考：[Quarto 多輸出格式](https://quarto.org/docs/output-formats/html-multi-format.html) · [Reveal.js 主題](https://quarto.org/docs/presentations/revealjs/themes.html) · [列印 PDF](https://quarto.org/docs/presentations/revealjs/presenting.html#print-to-pdf) · [MathJax 4 元件](https://docs.mathjax.org/en/v4.0/web/start.html)
