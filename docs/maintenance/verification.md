# Local verification

`verify.yml` runs the fast source checks; run them first. They need Python 3.12, Node.js, a Lua 5.4 or later `luac` (CI uses 5.4, as Pandoc does) and Ruff 0.17.6, the version `ruff.toml` requires:

```bash
uvx ruff@0.17.6 check _scripts
uvx ruff@0.17.6 format --check _scripts
git ls-files -z '*.lua' ':(exclude)archives/' | xargs -0 -n1 luac -p
python3 _scripts/check_js_syntax.py
node --test slides/deck-kit/figure-kit.test.mjs
python3 _scripts/check_consistency.py
python3 _scripts/check_slide_model.py
python3 _scripts/check_update_flow.py
python3 _scripts/check_update_program.py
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
