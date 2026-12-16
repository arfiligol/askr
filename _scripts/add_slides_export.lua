function Meta(meta)
  local href = os.getenv("ASKR_PREVIEW_EXPORT_PATH")
  if href == nil then
    return meta
  end
  -- A packaged deck sits in slides/assets/, next to the decks' folders.
  if not href:match("^%.%./assets/[%l%d%-]+%.html$") then
    error("ASKR_PREVIEW_EXPORT_PATH must be a relative ../assets/<name>.html path")
  end

  local includes = meta["header-includes"] or pandoc.MetaList({})
  includes:insert(pandoc.MetaBlocks({
    pandoc.RawBlock("html", '<link rel="askr-portable-html" href="' .. href .. '">')
  }))
  meta["header-includes"] = includes
  return meta
end
