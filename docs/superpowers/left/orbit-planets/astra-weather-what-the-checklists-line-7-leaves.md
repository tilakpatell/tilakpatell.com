# Astra weather: what the world generation checklist's line 7 leaves

Against the world generation checklist's line 7 (#3075) (the forecast's weather drawn; snow falling, lying, drifting and blowing; rain that darkens and wets the ground until it shines; dust where dry; nothing falling under a tree, rock or ship), as of 2026-12-16, in the order to take them:

1. Nothing falling under a rock or the ship: #3078 holds back what is under a tree only. `src/astra/rocks.js` keeps its scene to itself (it needs to expose `scene` and `cam` as `grove.js` does, its owner's word first); the hosted ship is drawn by the flight's own scene (`src/components/expanse/flight/hosted/hook.js`), so its footprint would be handed to `weathercover.js` as a box round the camera.
2. Rain that darkens and wets the ground until it shines: not started. A wetness that rises with the rain's rate and dries with sun, wind and warmth (the weather's numbers, this lane's), read by `cover.js`'s `soak` (Astra ground up close's) as darker albedo and lower roughness, and puddles in its hollows.
3. Snow lying with glint and wind relief on Astra's ground: #3068's `snowlook.js` is written, not yet called from `cover.js`'s `snow` role (ground up close's line).
4. Lightning lighting cloud and ground in every rain storm: `src/astra/storms.js` flashes only in cyclones.
5. Spindrift plumes off ridges and cornices: not started (`weather.js`).
