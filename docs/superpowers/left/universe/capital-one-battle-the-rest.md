# One battle: the rest of piece 4

`src/lib/capital/engagement.js` holds one engagement for each place, and the tour’s fight is its view. Left:

- **The tour’s loop** (`src/runtime/imperial/tour.js`, the inside builder’s) steps the fight by `fight.step(dt)`. Wanted: `fight.tick(stamp)` with the frame’s own timestamp, so that the tour and the map, mounted together, step one battle once.
- **The map’s flown capital and the map’s battles** (`src/components/universe/capitalRoam.js`, `battleCapitals.js` with `wars.js`’s `TURRETS`; the map builder’s): to become views of an engagement of their place. Their foes, bolts and hits become the engagement’s, and they draw it × `MAP_METRE`.
- **The strike rules** (`damageRules.js`’s `strikes`, `takeHit`, `sensorReach`, `gunnery.js`): still in the tour’s folder, reading the watch. They move into `src/lib/capital/` when the map needs them, as the design’s §1 table says.
- **The visitor as a fighter** (`engagement.join`), the place’s group, and `engaged(hull)` come with the answer ladder (piece 6b).
