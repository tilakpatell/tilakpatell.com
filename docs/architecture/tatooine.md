# Architecture: Tatooine

Tatooine is the example custom world: a standalone, photoreal world built from scratch. It has its own page, scene, renderer setup, ground, light and air, and reuses none of the site's code except Astra's world-generation functions (the owner's ruling, #3001 comment 7775362922). Three lanes build it: the land (the lead), the assets, and the light, air and life. Open work is on the coordination issue, #3001, until the world has a hand-off of its own.

## Where things live

### The world

- `src/pages/Tatooine.jsx` — the route, `#/tatooine`: a page that is the world's canvas and nothing else, with the site's footer left off (`src/App.jsx`).
  - Phones never reach it: it is one of `UNLISTED_WORLDS` (`src/components/universe/online/whereKey.js`), so `handheld/rules.js` holds it to the big-screen rule.
  - The address names a viewpoint: `?view=pan|near|km|crest|orbit`, overridden by `x`, `z`, `eye` (metres above the ground), `yaw`, `pitch` and `q=ultra|high|mid|low`. These are the land's proof views.
- `src/tatooine/` — the standalone world. `fence.test.js` fails on any import from outside three.js, `src/tatooine/` and Astra's generator modules (`src/astra/*.js`). The land lane owns the scene, the route, the ground and the fence ([its design](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7775388731)).
- `src/tatooine/land/` — the ground.
  - `ground.js` (tested): `tatooineGround(x, z)` returns `[height, nx, ny, nz]`, the ground everything stands on, the same for every player (seed 1977). `tatooineHeight(x, z)` is the height alone, for the light lane's `light.setGround`. `groundAllows(kind, x, z)` is its herds' `allowed`, decided by slope until the bake's masks arrive. It is the height field plus the detail the vertices carry, from 24 m down to 0.75 m. The shader adds finer detail, down to about 5 cm, to the normal alone.
  - `bake/` (tested): what the bake (slice 2) grows the land from, run ahead of time and the same for everyone.
    - `dunes.js` is Werner's cellular dune model. Slabs hop downwind, settle in the 15° wind shadow, and slump to the angle of repose. One wind grows barchans, two winds grow linear dunes, and winds from every side grow star dunes. It is seeded, and it keeps its sand.
    - `sculpt.js` smooths the slabs into a surface and cuts the slip faces: walking downwind past a crest, the lee falls at 32° to the floor between dunes, and the windward back is left as it grew. The tests hold the lee at 30–32° and the back under 8°.
  - `field.js` (tested): the height field. It covers 24,576 m square at 2,049² samples, read by a Catmull-Rom bicubic with its gradient, and past its edge it eases to its rim's height.
  - `noise.js` (tested): value noise with an analytic gradient on a 32-bit integer hash, and its octave sums. Each has a GLSL twin that hashes the same way.
  - `lod.js` (tested): a CDLOD quadtree. Patches are 16 m at level 0, up to a 65,536 m root, with level `l` reaching 48·2^l m. Vertices morph to the parent's grid over the last 30% of a level's reach. The tests hold that the patches tile the root, that neighbours are within one level, and that the morph is whole at a level's edge, so no crack.
  - `groundMesh.js`: the drawing.
    - One grid patch is instanced over the chosen patches: 64 cells on Ultra and High (0.25 m at the camera), 48 on Mid, 32 on Low. Patches outside the frustum are culled.
    - It is lifted in the vertex shader from an R32F texture of the field. The shadow pass lifts the same vertices.
    - The normal comes from the true surface at each pixel, never from the triangles. Albedo is mixed from `albedo.js` by distance and slope.
  - `albedo.js` (tested): the ground's linear albedos (pan and hardpan, sand, old sand, soft rock), pale and low in saturation after the owner's reference pictures. Also `GROUND_MEAN_ALBEDO`, about 0.49, which the light lane meters for.
  - `testLand.js` (tested): slice 1's stand-in land until the bake replaces it. It has a hardpan with mounds and a berm at the landing, linear dunes past 5 km with slip faces at 32°, and mesas to the north-east.
- `src/tatooine/world/` — the scene.
  - `world.js` is `createTatooineWorld({ canvas, view })`: the WebGL2 renderer (reversed depth), the camera (0.1 m to 60 km), the ground, the frame loop and flight by keys and drag.
  - It lights the scene with the light lane's `createTatooineLight`, and peoples it with its `createLife`, when their modules are in the build, found by `import.meta.glob`. Until then a plain sun and sky stand in.
  - Its dev hook is `window.__tatooine__` (`frames`, `patches`, `view`, and `snap()`, which draws a frame and returns it as a PNG data URL). It is set in dev and with `?proof` in the address.
  - `view.js` (tested) holds the named viewpoints, reading a view from the address, and the flight step.
