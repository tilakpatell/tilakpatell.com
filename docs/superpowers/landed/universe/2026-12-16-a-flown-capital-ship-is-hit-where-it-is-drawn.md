# A flown capital ship is hit where it is drawn

**A flown capital ship is hit where it is drawn** (2026-12-16, `claude/combat-flown-size`). The capital lane found this in the flight hand-off ("The Star Destroyer flown as Vader"). A flown Star Destroyer, drawn 3.5 ship lengths long, still met a ram and the hunters' bolts as a fighter's ball, because `SHIP.radius` and `hunterRules.js`'s `SHIP_R` were one number for every ship. Now your body is `scene.js`'s `flownR()`: `SHIP.radius` times the hull's drawn size (`state.model.size`, at least 1).
- `shipHits` reads its `radius` as a function each sweep.
- The ship handed to the hunters' `update` carries `hitR` when it is bigger than a fighter.

Fighters are unchanged. Tested beside each: a bolt 1 unit off misses a fighter and hits a ship with `hitR` 1.2; a body 1 unit off is met once the radius read is 1.
