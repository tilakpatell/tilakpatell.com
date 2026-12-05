# A living page fits one read: the map in parts, what landed in records

## Context

Every session learns the site from the docs, and its sessions are Claude’s. Claude reads a page with one call of its Read tool, which hands back 25,000 tokens at most; past that the page is refused whole and has to be read in slices, and a session pressed for room reads the first slice and takes it for the page. On 2026-12-05 the pages a session is told to read first were past that: `docs/architecture.md` at 87 KB (about 29,000 tokens at three bytes a token), the universe’s hand-off at 199 KB, the worlds’ at 97 KB, Invincible’s lane at 91 KB and the galaxy’s at 65 KB. Most of each hand-off was its history: the universe’s “Landed” was 152 KB of its 199, the part a session searches but never needs whole. The owner asked for the docs to be “structured for Claude”.

## Decision

A living page fits one read: 60,000 bytes, about 20,000 tokens, counted by the measure’s `doc-size` at a budget of 0. The architecture map is an index (`docs/architecture.md`) and six parts under `docs/architecture/`, cut along its groups, every entry kept as it was. A hand-off holds what is open; what landed is moved, verbatim, to the area’s record, `docs/superpowers/landed/<area>.md`, a third kind of page beside the living and the dated: added to at its end, never rewritten, searched rather than read. `CLAUDE.md` and `AGENTS.md` carry a short table of where to look, and the tree check holds them to saying the same.

## Consequences

- The pages a session reads first are read whole: the largest part of the map is 25 KB, the largest hand-off 49 KB.
- A page that grows past a read fails CI until it is split; `docs/DOCUMENTING.md` (“A page fits one read”) says where each kind divides.
- A session that landed work writes two places, the hand-off’s “Left” and the record’s end, where it wrote one.
- The records are left out of `doc-paths`, as the dated pages are: a path in one is what was so on its day. Two gone paths left the living count with them, and its budget fell from 5 to 3.
- A branch cut before this that adds an entry to the old single map, or a line to a hand-off’s old “Landed”, meets a conflict when it merges `main`: the index names the part the entry belongs in, and the hand-off names its record.
- 60,000 bytes is an estimate of a token count, not a count. A page in a denser script (more paths and code, fewer words) holds fewer bytes to the token, and may need splitting sooner than the check says.

## Revisit when

- The Read tool’s limit changes, or sessions read with another tool whose limit is different.
- A record grows so large that searching it is slow or noisy, or sessions keep missing what it holds; then a record by year, or by lane, is the next cut.
- A part of the map is split more than once a month, which would say six parts is the wrong grain.
