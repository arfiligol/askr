local function escape_html(text)
  return (text:gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"):gsub('"', "&quot;"))
end

function Meta(meta)
  local url = pandoc.utils.stringify(meta["mathjax4-url"])
  quarto.doc.include_text("in-header", '<script defer src="' .. escape_html(url) .. '"></script>')
end

-- Quarto's native Reveal template initializes its legacy math plugin. Supply
-- TeX delimiters directly so the pinned MathJax 4 component typesets the slides.
function Math(math)
  local display = math.mathtype == "DisplayMath"
  local start = display and "\\[" or "\\("
  local stop = display and "\\]" or "\\)"
  local class = display and "math display" or "math inline"
  return pandoc.RawInline("html",
    '<span class="' .. class .. '">' .. start .. escape_html(math.text) .. stop .. '</span>')
end
