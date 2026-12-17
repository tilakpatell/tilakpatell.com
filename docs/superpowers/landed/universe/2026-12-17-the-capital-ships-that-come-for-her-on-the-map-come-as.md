# The capital ships that come for her on the map come as a line

**The capital ships that come for her on the map come as a line** (2026-12-17, `claude/capital-map-line`, built on `claude/capital-deploy`). The other side’s capital ships that come for the flown Destroyer on the universe map (`src/components/universe/capitalRoam.js`) are laid by `src/lib/capital/line.js`’s `layLine` at their true lengths and widths, in place of two fixed slots on her beam 1.4 lengths apart.

- **Files.** `src/components/universe/roamLine.js` (new, tested: `lineAgainst`, `frameToward`, `placeIn`); `capitalRoam.js` lays and keeps its foes by it; `capitalRoam.test.js`.
- **What it does.** The side is laid largest first and the most that come (`ROAM.most`, two) are its heaviest that can be laid; each keeps its place in the line’s own frame (across her bearing, toward her, up), so as she turns the line comes round with her, its guide still closing to the stand-off on her beam. A kind with no parts row does not come.
- **The change in who comes.** The Rebellion’s and the New Republic’s flagship is the Mon Calamari cruiser, which has no parts row yet, so against the Empire’s ships her side’s next heaviest come in her place until her row lands (`claude/ship-parts-moncal`).
- **Tests.** `roamLine.test.js` (5), `capitalRoam.test.js` (14, its fixture’s flagship now one with a row, with a case for a kind without one and one for the heaviest coming first). In a browser (software GL, the Destroyer flown, `__universeDebug.capitalRoam.soon()`): two came and kept their places, no page error.
