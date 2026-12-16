# Astra streams: drawn in the picture, a window baked round the eye

`streams` is in the CPU ground (`terrainHeight`), so collision and walking stand on it, but the picture doesn't draw it: `trStreams` (`streams.js`'s `streamsGLSL`) is not called from `terrain.js`'s `trHeight`, and no `uStreams` table is bound in `render.js`.

To do: bake `window(direction, W)` round the eye in a worker, one table of W × 2W × 3 RGBA floats with each level's frame as uniforms (`uStreamCell`, `uStreamC`, `uStreamE1`, `uStreamE2`), and recentre it as the eye moves a quarter of a window. A 64-node window takes about a second of CPU a level; 256 at the 40 m level (about ±5 km) is several seconds. Then call `trStreams` in `trHeight` right after the drainage cut, as the CPU does, and run `node src/astra/tests/streams-gpu.mjs`.

Do it only with `drainage` on. Without it, the 2.5 km level's chains run to the sea and the first question near a long river can take minutes; with it they end on the network's floors within a few nodes. Make `streams` need `drainage` the way `dunes` needs `relief`.

The shader leaves out streams across a cube-face edge (the window is one face's), and eases each level out over the last eighth of its window; the CPU has neither limit. Then a picture on the owner's GPU: the hosted flight over a wet world at 8 m, 100 m, 2 km and 10 km, with and without the switch.
