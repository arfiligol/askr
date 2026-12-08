<!-- Copy to .github/pull_request_template.md. Reviewers read the Issue from
the line below; keep it even when the PR body also says "Closes". Small,
clear work that skips the Issue (github-flow) deletes this line and the
Closes line. -->
Issue: <https://github.com/arfiligol/askr/issues/N>

<!-- Close the Issue this PR finishes (github-flow
references/issue-structure.md, P-1 to P-7): the Topic when this PR does the
whole Topic, otherwise the sub-issue for the part it does. A PR that does only
part of a Topic never closes the Topic; the Lead opens a sub-issue for that
part first. When sub-issue PRs were merged into the Topic's
branch (P-5), the Topic's PR adds a Closes line for each of their Issues.
GitHub closes Issues only when a PR merges into the default branch; when the
integration branch is another one, follow the repository's AGENTS.md (P-7). -->
Closes #N

## Acceptance

<!-- One box per acceptance criterion of the Issue, ticked with its evidence.
Claude review is opt-in only, including high-risk PRs. Add `claude-review`
only when the Human or the Lead explicitly requests it on the Issue or PR;
carry their explicit Issue request here, never auto-label for risk or size. -->
- [ ] <criterion> — <evidence: test, screenshot, CI run, log line>

## Boundaries

<!-- Review findings answered `document` or `observe` (github-flow Two-stage
findings), one line each, so the Human sees what this PR declares outside the
supported use. Empty if none. -->
- <condition> — document: <where it is stated> | observe: <precondition and evidence; link follow-up if needed>

## CI change

<!-- Only when .github/ or CI config changes. Plain words for the Human:
what runs on which event before and after, the expected time change, and
what could break. -->

## Open decisions

<!-- Anything the Human must decide goes on the closed Issue's panel
(issue-structure P-8); link each item here. Empty if none. -->
