# The X-wing cut into its parts

**The X-wing cut into its parts** (2026-12-17, `claude/models-mends`; [the asset](../../../assets/hero-ships.md#the-parts)). The ships lane's order (#3001, 7800807672), so the wings can turn and the ship can break into the same pieces. What landed:

- `scripts/xwing-parts.mjs` (tested, `scripts/xwing-parts.test.mjs`) regroups `hero/xwing.glb` and `hero/xwing.lo.glb` into one node a part, named by `shipParts.js`'s ids: the body, the cockpit, the droid, four `foil-…` each carrying its `engine-…`, `gun-…` and `foil-…-inner`. No part's node has a transform of its own, so every part keeps the file's origin and frame; the hinge stays `HINGE` in `foils.js`. Faces go a whole piece at a time by the ships lane's `src/lib/flight/foilSplit.js` (brought in unchanged from #3386).
- Measured: every triangle kept (620,145 and 165,979), no corner's place in two parts of one mesh; drawn shut from six sides, 4 of 2.9 million pixels differ on the full cut and 10 on the light cut. Each file gains 54 KB of header (Mid's arrival 9.18 MB, under its 9.2). Cutting a cut file gives the same file, so it runs again after #2989.
