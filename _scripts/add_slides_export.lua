function Meta(meta)
  local href = os.getenv("ASKR_PREVIEW_EXPORT_PATH")
  if href == nil then
    return meta
  end
  if not href:match("^%.%./assets/floating%-2q1c%-portable%-preview%.html$") then
    error("ASKR_PREVIEW_EXPORT_PATH must be the relative 2Q1C preview path")
  end

  local includes = meta["header-includes"] or pandoc.MetaList({})
  includes:insert(pandoc.MetaBlocks({
    pandoc.RawBlock("html", '<link rel="askr-portable-html" href="' .. href .. '">')
  }))
  meta["header-includes"] = includes
  return meta
end
