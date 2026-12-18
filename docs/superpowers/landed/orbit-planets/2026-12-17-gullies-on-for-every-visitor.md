# Gullies on for every visitor

**Gullies on for every visitor** (2026-12-17, `claude/gullies-on`). The owner decided how planets are made (#3001, the DECISION of 2026-12-17): named worlds are made in Houdini, and generated worlds are drawn by Astra at the same detail, from existing assets. #3158's `gullies` switch, which cuts water channels into the relief only where the ground falls, improves those generated worlds' terrain, so it went on with every other switch (`src/lib/space/astraSwitches.js`'s `ELEVATE`).

- **The ground moved.** `gullies` is in `TERRAIN_ELEVATIONS`, so every solid generated world's heights change. `TERRAIN_VERSION` went from 13 to 14: `planetSpec.test.js`'s `GROUND[14]` and `worldPrint.test.js`'s `PRINTS[14]`, all seven printed worlds' heights new, no orbit map changed. What is built on version 13 is put back on 14, as for every bump.
- **History.** #3158 came into main inside the merge train #3450 and was taken out of it again; this change restores its code (a revert of that revert) and turns it on.
