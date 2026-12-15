# The capital ship’s station views in the hull lane’s look

2026-12-15, `src/runtime/imperial/capital/outside.js`. The helm’s and the fighter’s views draw the fleet’s hull by `imperialHull` at the device’s level (the 8,192 px master on High and Ultra) under a copy of the lamps `src/runtime/imperial/exterior.js` had on `main` that day. The owner, the same day: “Make sure its ultra high def and textures and accurate also it needs to have the colors and look and reflections be correct.”

- When #2699 is on `main`, `outside.js` builds the hull with its `loadDestroyer` and `lightDestroyer` (`src/lib/three/destroyer.js`, owed by #2699) and the picture’s sky as the environment, in place of its own lamps and hemisphere, so the stations show the hull exactly as the hull lane lights it, reflections included. No look is decided in this folder.
- On Low the hull is the far cut, with no maps: the hull lane’s to change, not a stand-in to add here.
- A sky of the galaxy’s own (the stars where the ship is) in place of `skyStars`’ even field.
