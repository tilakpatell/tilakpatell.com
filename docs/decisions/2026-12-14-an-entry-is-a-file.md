# An entry is a file: no pull request adds a line to a page another pull request adds to

## Context

The owner, 2026-12-14: “Solve the docs issue for ci cd and to merge things much faster”. That day forty pull requests were open, and landing them took five merge trains built by hand.

Measured that evening, each open head test-merged into `main` (`git merge-tree --write-tree --name-only`, once as GitHub merges, with no merge driver, and once as git does on a machine):

- As GitHub sees them, 19 of the 40 conflicted. The pages that conflicted most were the ones every change adds a line to: `docs/decisions/README.md` (9 pull requests; 18 of the 40 touched it), `docs/superpowers/landed/universe.md` (7; 16 touched it), `landed/runtime.md` (4), `proofs/Proofs.lean` (3).
- With the union merge of [2026-12-09](2026-12-09-append-only-pages-merge-themselves.md), 12 conflicted, none of them on those pages. So the union rule works, but only where git runs: GitHub’s mergeability check ignores it, marks the pull request conflicting, and then runs no checks on it at all. Each landing so marked every other open pull request, and each needed `main` merged into it by hand before CI would even start.
- The same appends filled pages to their cap in the middle of a train: `docs/stack/lean.md` stood at 62,955 of 64,000 bytes with six open pull requests each adding a row.

That decision’s “Revisit when” named this: “the records move to one file an entry, which would end their conflicts another way”.

## Decision

What every change adds one of is a file of its own, in a folder read as one, and no committed page lists them:

- What landed: `docs/superpowers/landed/<area>/<date>-<slug>.md`.
- A decision: its file, and no row. The index is the folder, in date order by name; `node scripts/docs-entries.mjs decisions` prints it with each title.
- A proof: `proofs/Proofs/<Module>.lean`, built because the library is the folder (`globs = ["Proofs.+"]` in `proofs/lakefile.toml`), and its note, `docs/stack/lean/<Module>.md`. No import, no row.
- A new line of what is left: `docs/superpowers/left/<area>/<slug>.md`.

The pages that were added to (the sixteen records `landed/<area>.md`, the table in `decisions/README.md`, `proofs/Proofs.lean`, the rows and lists of `stack/lean.md`) are frozen: they keep what they hold as history and take no more lines. Because `main` no longer changes them, a pull request already open that adds to one is not put in conflict by anything that lands in the new form.

For a week, to 2026-12-21, the docs gate accepts both forms and only says when a change adds to a frozen page; from the day after it refuses it. `node scripts/docs-entries.mjs unshare` converts a branch: its added lines become files and the frozen pages go back to what `main` has.

A page may name a path that another open pull request is writing: followed by “(owed by #<number>)” it is not counted by `doc-paths`, whose budget was otherwise spent by the first two such paths.

## Consequences

- Two pull requests can no longer meet on the last line of a page: a file added by one is not a line the other touched. A clash is two files of one name, which the date and the slug make a coincidence, and which would be the same entry written twice.
- The cap on a living page stops being reached by entries: an entry is its own file, and the records had no cap. `stack/lean.md` and the hand-offs stop growing by a line a change.
- There is no generated index to forget: nothing derived is committed. The cost is that a list is read with a command (`ls`, `grep -rn`, `docs-entries.mjs decisions`) rather than as one page.
- The glob was tried on the pinned toolchain (Lean `v4.37.0-rc2`, a scratch library of two modules and no root file, 2026-12-14): `lake build` built both and failed on the one made wrong, which no file imported. It was not tried against Mathlib here (gigabytes); `proofs/Proofs.lean` stays in place, unused by the build, until the window ends.
- Until the last old-form pull request has landed or been converted, each one that lands still changes a frozen page and so marks the other old-form ones conflicting, as before; `unshare` takes a branch out of that for good.
- Not solved here, and now the largest cause that remains: the parts of the map (`docs/architecture/universe-space.md` in 5 of the 12, `shared.md`, `universe.md` and `universe-flight.md` in 2 each) and the hand-offs’ paragraphs (3). Their entries are lines edited in place, one under the next with no line between, so two pull requests that edit neighbouring entries conflict. A file an entry would end that too, but it rewrites pages thirty open pull requests are editing; it waits for a day with few open.

## Revisit when

The window ends (2026-12-21): `proofs/Proofs.lean` is deleted and the union rule in `.gitattributes` with it. Or the map’s parts are the next thing every train stops on: then an entry of the map becomes a file too. Or GitHub applies merge drivers to pull requests.
