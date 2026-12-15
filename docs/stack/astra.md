# Astra

**Version** the site’s own code, `src/astra/` (from Astra’s repository at c34ad4b4: its commit a9405ee with its elevation switches and air tables), on the site’s own `three` · **Page owner** `src/astra/` · **Decision** [Astra is the site’s own code](../decisions/2026-12-15-astra-is-the-sites-own-code.md) (after [Astra’s source is vendored at a pin](../decisions/2026-12-14-astras-source-is-vendored-at-a-pin.md))

## What it is, and why it is here

Astra is the owner’s planet renderer: a generated world drawn per pixel, from orbit down to the ground, with its catalogue, its generator, its navigation and its terrain’s height on the CPU. It is no package and no longer a repository the site pins to: its source (89 files) is the site’s, in `src/astra/`, worked on only here. It is here because the route chosen on 2026-12-14 is that Astra draws a generated planet and the site plays on it, and the owner’s word of 2026-12-15 that generated worlds are Astra’s alone.

## Where it is used

- `scripts/astra-hosted-orbit.mjs` serves `src/astra/` to a host page (`scripts/astra-host/`) and shoots what it draws, from orbit and on the ground.
- `src/lib/space/world.js` is the one way into a generated world: Astra's planet or moon at an address (an old generated id through `oldIds.js`), its height (`terrain.js`'s `terrainHeight`) and its climate (`climate.js`'s `climateAt`, at the world's real size).
- `src/lib/land/flight/hosted.js` and `astraSpec.js` make a generated planet's flight from that world: its spec, its ground on Astra's height in the terrain worker and in Node; `src/components/expanse/flight/hosted/` draws it with Astra's renderer on the flight's own (`render.js`'s `renderer`). <!-- planet flight -->
- The standalone explorer under `public/astra/explorer/` is a bundled build of Astra at a9405ee, made by `scripts/astra-explorer.mjs` from a checkout of Astra's repository; it does not read `src/astra/` and is not rebuilt.

## How the site uses it

- Through `src/astra/render.js`’s `renderer(canvas, host)`: the host hands over its own `WebGLRenderer` (`host.gl`), Astra leaves the canvas’s size alone, gives back tone mapping, `autoClear` and the render target after each draw, and calls `host.beforeResolve` before its edge resolve, where a host draws its own things into the frame. `host.noEarth` stands 1 x 1 maps in for the Earth grids.
- Astra’s lifted picture is behind switches, every one off by default (`src/astra/elevate.js`): a host sets `globalThis.__ASTRA_ELEVATE__` to the list it wants before Astra’s modules load (`scripts/astra-host/index.html`, by the site’s level). The first is `air`: per-planet transmittance and multiple scattering tables (`airtables.js`, `airatlas.js`), checked against a path-traced sky. The second is `cover` (`cover.js`): the near ground per pixel from a rule table of slope, height, shore, wetness and tree cover over six scanned layers in one texture array (rock, scree, soil, grass, snow, sand; one sampler, `public/astra/cover/`, 2048 px on Mid and up, 1024 on Low: 256 MB and 64 MB with mips, in place of the 179 MB forest pair it does not load), joined by height (`proofs/Proofs/CoverJoin.lean`), its snow where the far ground has frost, its near ground dry where the region under the camera is desert; plants ask the same table on the CPU where they can stand (`grove.js`, `ecology.js`). Low and Mid draw the same layers with fewer jittered samples (1 and 4 against 9) and no parallax steps. Its hand-over is Astra’s `docs/elevate/handover-cover.txt` on its old branch; its pictures wait for the parity measure. `lava` traces flows from each vent on the CPU ground and cools them (`lavaflow.js`, its constants `lavafamilies.js`, its shading `lavashade.js`), held by `tests/lavaflow.mjs`. `plates` builds a world's ground on one set of tectonic plates (`plates.js`): mountain belts, island arcs and rifts on their boundaries, ranges that follow the belt (`ranges.js`) and a snow line by latitude, height and the wet side; it moves the ground, so it changes `terrainVersion()` ([its pictures](../superpowers/evidence/astra-plates/README.md)). Another is `clouds` (`cloudpass.js`, `cloudgate.js`, fenced lines in `air.js`, `shader.js` and `render.js`): the planet program leaves the scene before the air, with log2 of the ground's distance in alpha, in a half-float target; the air and cloud march runs for 1 pixel in 16 a frame on a 4 x 4 order, and a full-size resolve carries last frame's result to where it is now, clips it to this frame's marches (Playdead's `clip_aabb`, MIT, in `CREDITS.md`; proved in `proofs/Proofs/AstraCloudClip.lean`) and falls back to a depth-aware blend, or a clear-air march at a ground edge nothing covers; a last pass applies the film. The cloud has a flat base at one height, rounded tops, powder and sky light shaded by the tower above, and casts its own shadow on the ground (`cloudShadow`). Levels change only steps (40 + 120 q²), sun taps (2, 3, 6) and shadow taps. Under `air`, desert dust, rain and the humid air over forest are aerosol in the march, not a blend toward a flat colour (visibility tested in `tests/air-tables.mjs`). A device without half-float targets keeps the baseline march (`cloudgate.js`). `relief` adds the ground's detail from 6 km down to 0.75 m, the same function underfoot and at the horizon (`relief.js`), and gives the cover and weather passes its slope (`trReliefSlope`, and `reliefSlope` on the CPU); it moves the ground too ([its pictures](../superpowers/evidence/astra-relief/README.md)). `drainage` builds a river network per generated ocean world, a priority flood on a cube-sphere grid, and cuts its valleys; its table rides in the `uDEM` unit, which only Earth's grid reads, and it moves the ground ([its pictures](../superpowers/evidence/astra-drainage/README.md)).

## What the site does not use, and why

Astra’s own page (`main.js`, panels, UI, sound) is in the folder with the rest but no host loads it. Astra’s `assets/` are not copied: the site ships the pictures it needs under `public/astra/`, and its tests read the explorer’s copies (`public/astra/explorer/assets/`).

## Rules

- `src/astra/` is the site’s code: changed here, by pull request, like any other folder. Astra’s repository is not worked on.
- With every switch off, Astra is its commit a9405ee: `src/astra/tests/elevate-baseline.mjs` holds the assembled shader text and the CPU ground to the record it made at that commit, and must not be recorded again. A change to the picture goes behind a switch until it has been shown; the parity measure ([#2544](https://github.com/tilakpatell/tilakpatell.com/pull/2544)) measures the picture against a9405ee.
- Astra’s suite (`src/astra/tests/`, node’s test runner) runs in `npm test` through `src/astra/tests/suite.test.js`, which also fails on a test file it does not name. `tests/erosion.mjs` and `tests/reference.py` are run by hand, as they were.
- The folder is linted, but for the five rules `eslint.config.js` names for it; a rule comes off that list once the folder holds to it.
- Code adapted from others keeps its notice in `src/astra/CREDITS.md` (Bruneton’s Precomputed Atmospheric Scattering, BSD, among it).

## Upgrading

There is no upgrading: nothing comes in from Astra’s repository any more. A change is made in `src/astra/` with its test; a lifted picture behind its switch, its baseline held.

## Gotchas

- A catalogue asset ending `.gz` is inflated by a dev server’s HTTP stack, so the host page and the tests read the explorer’s `.bin` copies of the same bytes.
- Astra maps tone itself (ACES filmic) inside its pass; a host’s post chain must not tone-map the frame a second time (`docs/superpowers/HANDOFF-orbit-planets.md`).
- `tests/elevate-baseline.mjs` reads every `.js` straight under `src/astra/`: a file put there is hashed with Astra’s, so the suite’s own runner lives in `tests/`.
