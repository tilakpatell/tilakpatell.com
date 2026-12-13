# No two generated planets alike, round 8: siblings past eight

Lane P1’s eighth round, 2026-12-06 ([the design](../../../specs/2026-12-06-planets-unique-round-8-design.md)). The picture is headless software GL’s (SwiftShader), and every count here is exact.

## The picture

[moons-mid.jpg](moons-mid.jpg) shows three planets with nine moons each, every moon in order, before (top) and after (bottom), at mid. It is made by `node scripts/planet-look-sheet.mjs --moons "E:-30,-27:6:3;E:-30,-26:19:0;E:-30,-24:10:0" --systems 0 --tier mid --disc 160`, with the before taken with `main`’s `variety.js` in place.

- **Vouquoue** (`E:-30,-24:10:0`): its ninth moon, icy, was a pale lavender twin of its first. It is now a deeper violet, from the ice band moved down.
- **Viyquo** (`E:-30,-26:19:0`): its ninth moon, rocky, is now a pale pink-grey from the rock band moved up. Beside its own and its siblings’ ice moons it still reads warm, as rock, not as a second pale ice ball: its hue holds where its light moves.
- **Lionmee** (`E:-30,-27:6:3`): its ninth moon, rocky at 0.69, reads a little lighter. Its face (round 2’s strata and tint) carries most of its look.
- Every other moon is unchanged.

## The counts

Over the whole −30…30 grid, before → after:

- sibling moons of one family within colour distance 1: **783 → 0**;
- moons whose colour changed: **1,563**, every one a ninth moon (819 rock, 744 ice).

No planet and no moon 0 to 7 moved.

## The guards

`lib/land/flight/variety.test.js` (the island’s, which tests `lib/space/variety.js` through its re-export):

- sixteen rock moons, sixteen ice moons, and the two together, are pairwise at least 1 apart;
- the first eight of each are pinned to the digest `main` gives (`ca4f0792`).

There is no draw, shader, uniform or texture change. The fingerprint, `ROSTER_LOCK`, the ground hash and the canon looks don’t read a moon’s slot.
