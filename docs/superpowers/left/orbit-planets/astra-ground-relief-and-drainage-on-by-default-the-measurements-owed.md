# Astra's ground: relief and drainage on by default, the measurements owed

`relief` and `drainage` are merged and off (`src/components/expanse/flight/hosted/levels.js` names no switch at any level). Both move the ground, so turning one on changes `terrainVersion()`: a saved visit names the ground it stood on, and the map, the landing planner and collision read the same `terrainHeight`, so they move together.

What is measured (512 x 288, software GL): `relief` adds no draw call and no triangle (the grassland from 2 km is 5 calls and 6 triangles with and without); its cost is all in the ground program's arithmetic, which only a graphics chip can time. Its shimmer from 2 km over open ground is 20% against 14% without (limit 25%).

Owed before either goes into a level's row, each a desktop run of `scripts/astra-cover-proof.mjs` (through the desktop's proof job, `--serve none`):

1. `relief`: seven angles old and new, frame time by level. The alpine, glacier and desert shimmer the judge found (93, 74, 58%) is bare ground and is not yet placed: this run's `alpine-from-60km` and the 2 km frames say whether relief's finest octaves or the baseline's are in it.
2. `drainage` (old is `relief`, new is `relief,drainage`), after #2745 has landed, which re-keys and refines the river table.
3. `together` (`cover,plants,relief`): the set proposed as every level's default, against the baseline.

The rule for the decision: a level takes a switch when its picture is Ultra's and its frame time stays inside that level's budget with the switch on; a level that cannot afford it gets the same picture with fewer steps, never the baseline's ground under Ultra's plants.
