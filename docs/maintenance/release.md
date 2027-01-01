# Releases and project updates

## `packages/askr-slides/` (the npm package)

`askr-slides` lets a deck load Askr's slide runtime from jsDelivr (`cdn.jsdelivr.net/npm/askr-slides@<version>/dist/`) instead of embedding it, so the deck's HTML holds only its own slides; this is the Claude artifact build (`slides/delivery-artifact.qmd`). Its version is Askr's version.

| Path | Role |
| --- | --- |
| `package.json`, `README.md`, `LICENSE` | The manifest (`repository.url` is exactly `git+https://github.com/arfiligol/askr.git`, with `directory: packages/askr-slides`, which Trusted Publishing matches), the package page, and a copy of the root `LICENSE` that `check_consistency.py` keeps equal |
| `src/artifact-template.html` | The HTML-authoring page, with `{{TOKENS}}` for every version; `build_npm_slides.py` fills them from `askr_build.py` and the extension version |
| `src/field-example.html` | The npm-only field animation page, filled the same way |
| `dist/` | Built by `build_npm_slides.py`; ignored by git, never committed. A committed copy could only go stale: it is compiled from the extension, and its theme file name is a content hash. CI builds it (`check-gallery.yml`, `publish-npm.yml`) and `check_consistency.py` fails if a file under `dist/` is tracked |

`dist/` holds `theme/askr-slides.css` and its fonts, `askr-theme-init.js`, `askr-slides.js` (the same fragments the HTML starter pastes into a page, not a second runtime), `artifact-template.html`, `figure-kit.js` and `deck.css` copied from `slides/deck-kit/`, `field-example.html`, and `NOTICES.md` with `licenses/`.

## Publishing askr-slides

`publish-npm.yml` publishes the package when a GitHub Release is published. It uses npm Trusted Publishing: the job has `id-token: write`, Node 22.14 or later and npm 11.5.1 or later, and the repository holds no npm token. It builds `dist/`, checks that the release tag is `v<package.json version>`, and runs `npm publish` in `packages/askr-slides`. "Run workflow" (`workflow_dispatch`) runs the same steps with `npm publish --dry-run`. Locally, `python3 _scripts/build_npm_slides.py`, then `cd packages/askr-slides && npm pack --dry-run` lists the files.

The workflow skips the publish, with a log line, when `npm view askr-slides@<version> version` already returns that version, so a re-run or the Human's manual first publish never fails it. Trusted Publishing can only be set for a package that exists, so the order is:

1. The release bump sets `_extensions/askr/_extension.yml` and `packages/askr-slides/package.json` (and every doc `askr-slides@<version>` URL; `check_consistency.py` lists them) to the new version.
2. After the bump merges, the Human runs once, from the npm account `ili-chiu`: `python3 _scripts/build_npm_slides.py && cd packages/askr-slides && npm publish`.
3. On npmjs.com, the Human adds the trusted publisher to the package: GitHub Actions, repository `arfiligol/askr`, workflow `publish-npm.yml`. Add `arfiligol` as an owner with `npm owner add arfiligol askr-slides` once that account is restored.
4. Later releases publish automatically when the GitHub Release is published.

jsDelivr serves a version only after it is published, so publish before announcing a deck that pins it.

## Releasing, and keeping projects up to date

No step depends on one person, agent or session remembering it. Whoever prepares a release follows the list; a skipped step fails a check, or the next run makes up for it.

| What could be forgotten | What catches it |
| --- | --- |
| A version stated in one of about twenty files | `check_consistency.py` names each stale copy |
| A deck, script or folder that no list mentions | `check_consistency.py` |
| Retiring the oldest archived site | `check_consistency.py`: at most five archived series, and the manifest, `archives/` and both version tables agree |
| A site too large for GitHub Pages | `check_site_size.py`, before publishing |
| Publishing the npm package | `publish-npm.yml`, on the GitHub Release |
| A site that names a version before its tag or npm package exists | `publish-pages.yml` runs on the GitHub Release and stops when either is missing |
| Telling projects about a release | `update-askr.yml`: each project compares itself with the latest release every week and opens its own pull request |

Askr keeps no list of the projects that use it and no access to them. A project joins by adding the workflow file in [Add Askr](../../usage/add-askr.qmd#update), and its own maintainers review and merge the update. When a release needs work in projects, say it first in the changelog entry: `update_project.py` quotes that entry in every pull request.

To prepare a release:

1. In one PR into `develop`: set the version in `_extensions/askr/_extension.yml`, then every copy `check_consistency.py` names; date the changelog's `Unreleased` section.
2. For a new `X.Y` series, copy the published site of the previous one from `gh-pages` into `archives/vX.Y.Z/` without its own archived versions, and delete the oldest archive. Update `askr-versions.json` and both `usage/versions.qmd` pages.
3. Promote, tag and publish as in [Branches and delivery](../../AGENTS.md#branches-and-delivery).
