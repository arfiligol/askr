# Askr

`_extensions/askr/` is the Quarto extension. Its `_extension.yml` declares
`askr-html`, `askr-revealjs` and two shortcodes. The bilingual Gallery uses
the extension and publishes to GitHub Pages. `_scripts/` builds and checks
the site, offline decks and the npm distribution in `packages/askr-slides/`.
`README.md` is for people installing Askr.

## Repository map and verification

Start with the [source checks and Gallery build](docs/maintenance/verification.md).
Run the fast checks first. For SCSS, filters or scripts, compare rendered
`_site` files before and after the change.

| Task | Where to look and what to check |
| --- | --- |
| HTML layout, Pages, Areas, Sections or viewers | [Documents](docs/maintenance/documents.md) covers full-width navigation, filters and browser checks. |
| Motion, hints, presenter, offline slides or PDF | [Slides](docs/maintenance/slides.md) covers model rules and the manual browser checks for each change. |
| Gallery pages, decks or thumbnails | [Gallery](docs/maintenance/gallery.md) includes the bilingual example checklist and workflow map. Edit translated pages by hand. Leave generated `zh-TW/_extensions/` and frozen `archives/` untouched during development. |
| Build, packaging or CI | [Scripts](docs/maintenance/scripts.md) lists each tool, its inputs and who runs it. |
| Version bump, npm, publication or consumer updates | [Release checklist](docs/maintenance/release.md) covers these steps. The authorization rules below apply. |

`_scripts/check_consistency.py` checks the links above and the repository
map across these guides. Keep the guides outside the extension and Gallery
render list.

## Naming

`qdk` is the historical name ("Quarto Design Kit"): `qdk.scss`, `qdk-dark.scss` and the `--qdk-*` custom properties. Consumers override them, so they are a public surface. New code keeps existing names and never renames them; new names in the extension use the `askr` prefix.

`qdk.scss` and `slides.scss` start with a section index in `//` comments. Sass drops `//` comments, so they never reach compiled CSS; do not use `/* */` for an index.

## Branches and delivery

- `develop` is the integration branch and the default branch. Each Issue gets one branch and one PR into `develop`.
- A release is a version-bump PR into `develop`, then a `develop` to `main` promotion PR, then the GitHub Release with its tag `vX.Y.Z` on that `main` commit. Publishing the release publishes the npm package (`publish-npm.yml`) and the site (`publish-pages.yml`); merging into `main` publishes nothing. A published tag never moves, because npm refuses a version twice: a correction is the next patch release, and the weekly update of projects relies on that. The promotion PR carries only changes already merged and is exempt from the Issue-link rule (P-1). Merge it with a merge commit, never squash: a squashed promotion leaves `main` with a commit `develop` does not contain, and the next promotion conflicts on every file both releases touched.
- Codex reviews a PR when it is marked ready, so a later rebase or force-push can leave the review on a head that no longer exists (#159, #166). After rebasing or force-pushing an open PR, set it to draft and back to ready (`gh pr ready <N> --undo`, then `gh pr ready <N>`), and merge only once the Codex review names the current head.
- Promotion to `main`, tags and releases are the Human's decisions unless the Human explicitly authorizes otherwise.
- Work follows Agent-Workflow-Harness `github-flow`: Issues in Traditional Chinese; PRs, commits and reviews in English.

## Codebase Architecture

The standing Topic is #94 `[Topic] Codebase Architecture`. A round runs after each Topic that changed code closes, and at least once a month, counted from the last round's close.

## Code Review Rules

- Review against the Issue named on the PR's `Issue:` line; a PR with no
  readable Issue has unverified acceptance.
- Review in two stages. First look for counterexamples from the change's
  normal entry points, including combinations that break assumptions (two
  valid inputs paired wrongly, two calls writing one output target, a result
  that passes quality but exceeds a limit the caller set). Then weigh each
  against the Issue, the public docs and the callers you can see.
- Each finding states the condition that reproduces it, what the code does,
  the code or assumption that causes it, and a proposed disposition with its
  basis: `fix` (a supported use breaks a promised behavior), `document` (the
  formal flow guarantees a precondition nothing states) or `observe` (no
  known caller reaches it). "Callers outside this repository not checked" is
  a valid basis.
- Flag as P1: a supported use breaking an acceptance criterion, a public
  contract, data or security, or Human-confirmed UI; an out-of-scope input
  that silently produces a plausible but wrong result; a test double
  standing in for the result being claimed (a real solver, database,
  authorization or integration). A counterexample outside the supported use
  is not P1 by itself.
- Test doubles that isolate dependencies are fine; call counts are fine when
  the count is the contract. Do not ask for checks the Issue does not need.
- A CI change must say in the PR what runs when, before and after, the
  expected time change and what could break.
