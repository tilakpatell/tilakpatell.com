# Every change leaves its page, and every session ends in a merged pull request

## Context

The docs were already the only memory a session has: an architecture map, hand-offs, decisions, a page a library. What they lacked was a rule that kept them so. Measured on 2026-12-05: 24 of the 72 folders of code under `src/` had no entry in `docs/architecture.md` (the music room, Scranton, the Caribbean and the Hangar among them), the living docs named 12 files that were no longer there, 9 of the 61 decisions were missing from their index, and nothing failed when code changed and no page did. The entry file was Claude’s alone (`CLAUDE.md`), so a Codex session started with no rules at all, and how a session reaches `main` was written only in the autopilot’s skill and a pick-up prompt.

## Decision

A change and its page travel in one pull request, and a script refuses the silent change: `scripts/docs-check.mjs` fails a pull request whose code changed with no doc changed and no `Docs: none, <why>` line. `docs/DOCUMENTING.md` says which page each kind of change writes and the one shape each page keeps; `docs/SESSION.md` is the one way to `main` for every agent: a branch from today’s `main`, the checks, a pull request, a merge commit once every check is green. `AGENTS.md` carries the same pointers as `CLAUDE.md`, and a `SessionStart` hook prints the brief. Two measures join the ratchet: `doc-map` (a folder of `src/` with no entry, budgeted at 0) and `doc-paths` (missing files the living docs name, which may only fall).

## Consequences

- A new folder, a new dependency and a new file under `docs/` each fail CI until they are written down; the map cannot fall behind the tree again.
- A small fix costs one honest line (`Docs: none, …`). The check cannot tell a true page from a token edit: that stays the session’s care and the reviewer’s.
- Pull requests opened before this landed meet the `Docs` check on their next push, and say their line or write their page then.
- The check reads the pull request’s body, so the workflow runs on an edit to it: a few seconds, no install.
- Hand-offs older than the shape keep their headings until they are next reworked; only decisions are held to their four sections by a test, with the eleven older ones listed as they are.

## Revisit when

- The waiver is most of what the check sees (sessions writing `Docs: none` by habit): then the check should ask for the entry of the folder that changed, not any page.
- A second tool needs its own entry file that `AGENTS.md` does not serve.
- `doc-paths` reaches 0: budget it there and drop “may only fall”.
