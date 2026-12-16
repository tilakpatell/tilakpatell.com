# Astra snow: nothing falls under a tree

**Astra snow: nothing falls under a tree** (2026-12-16, `claude/astra-weather-cover`, on #3031). The weather research's fifth gain (`research/weather-in-photoreal-games.md`): Astra's rain and snow were stopped only by the terrain's relief (`weather.js`'s `contactField`), so they fell through trees. The Astra coordinator's ruling (b) gave this lane one new pass in `render.js`, behind its switch.

- `src/astra/weathercover.js`: the grove's own scene (`grove.scene`, in grove.js's frame: the ground under the camera, `up` along the eye) drawn from straight above into a 256-square depth target, 64 m each way, 60 m over the ground to 20 m under it, every fourth frame, every material swapped for depth (OpenMW's method, merge request 1328). `coverFrame` turns the weather's east and across onto the grove's two level axes. Nothing in grove.js changes.
- `src/astra/weather.js`, under `weather`: a drop, flake or grain whose place in that map is under a canopy is not drawn. `src/astra/render.js`, under `weather`: the pass runs before the weather draw where there are woods.
- Tested in `src/astra/tests/weathercover.mjs` (the frames' turn is a rotation in the ground's plane); the switched-on weather shaders compile in WebGL2; with every switch off the shader text is the baseline's (`elevate-baseline.mjs`).
- Not in the map yet: the rocks (`rocks.js` keeps its scene to itself) and the ship (drawn by the flight's own scene). Not yet seen in a picture.
