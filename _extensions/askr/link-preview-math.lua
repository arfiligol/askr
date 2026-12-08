-- Keep the resolved Quarto MathJax URL available on math-free pages too.
-- In particular, this preserves a site's pinned version and custom URL.
function Pandoc(doc)
  local method = PANDOC_WRITER_OPTIONS.html_math_method
  if not method or method.method ~= 'mathjax' or not method.url then
    return doc
  end

  local url = tostring(method.url)
    :gsub('&', '&amp;')
    :gsub('"', '&quot;')
    :gsub('<', '&lt;')
    :gsub('>', '&gt;')
  quarto.doc.include_text('in-header', '<meta name="askr-mathjax-url" content="' .. url .. '">')
  return doc
end
