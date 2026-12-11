# Decisions

Why the site works the way it does.

## The shape

- One file per decision: `YYYY-MM-DD-<slug>.md`, dated the day it was made.
- Four sections, in this order: **Context** (the question and what was measured), **Decision** (what was chosen, in a sentence or two), **Consequences** (what follows, good and bad), **Revisit when** (the facts that would reopen it).
- Under 80 lines. Link the spec that holds the long version rather than copying it.
- Never edited after a week. A change of mind is a new entry that links the old one; the old one stays as it was, so the record shows what was known when.
- Written when a session makes or touches a choice, not retroactively.
- Start from `_template.md` and append the new row in date order, at the end of its month’s piece of the index (`index-YYYY-MM.md`, below; a new month starts a new piece, and its link here). `scripts/docs-tree.mjs` (run by `docs/docs.test.js`, CI and the deploy) holds every entry to the four sections, to its row and to that order; the entries older than the test that have other headings are listed in it, and that list only shrinks.

## Entries

The index is split by month, oldest first, so each piece fits one read ([DOCUMENTING.md](../DOCUMENTING.md), “A page fits one read”):

- [October 2026](index-2026-10.md)
- [November 2026](index-2026-11.md)
- [December 2026](index-2026-12.md)
