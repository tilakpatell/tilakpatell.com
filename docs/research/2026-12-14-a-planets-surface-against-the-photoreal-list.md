# A planet’s surface against the photoreal list: what reads as a game, view by view

Date: 2026-12-14. The owner’s ask that day: the Universe “photorealistic”, not “like 2010 game”, with the modern Grand Theft Auto games as how the ground should read ([the decision](../decisions/2026-12-14-the-universe-is-photoreal.md)). This note is the planet flight (`/fly`, `src/components/expanse/flight/`) looked at against his list, before the lane’s work, so each pull request has a picture to beat. The list: sunlit colour that is not dull grey; worn surfaces; clutter that gives scale; a sun and sky that move through the day; bounced light and soft shadows, shade never black; weather that wets and reflects; colour, normal, roughness and metalness maps on every surface; layered distance fog, a long draw distance, no pop-in; a grade, a little bloom, occlusion in corners, anti-aliasing.

## How it was looked at

- **In a browser.** `npx vite --port 5188`, then `scripts/flight-survey-shot.mjs` (new with this note): Playwright’s Chromium on SwiftShader at 1280 × 720, `tp-quality` high, the page’s clock pinned (`FREEZE`), the ship put by `window.__FLIGHT__` at three cameras: `high` (2,600 m over the ground, nose 16° down), `low` (38 m, level) and `landed` (hovering 12 m, then the flight’s own Land), each turned 60° off the sun’s bearing. The hour is the spot whose sun is that high (`noon`, `dusk`). Over Selimo’s sea the Land press did not set the ship down, so its `landed` view is the hover. `main` at `96fa4710`, which has the physical look (#2456).
- **The planets.** Generated, of two kinds, at noon: Selimo (`e:1,0:0:1`, forest, a green sky, its noon spot over a shallow sea) and Vaemalo (`e:1,0:0:6`, desert, a blue sky, dunes). An ice world, a low sun and the night are still to shoot: a view took three to five minutes here, and the first pull request was not held for them. The pictures are remade by the script, not kept.
- **In the code.** The vendored Astra viewer’s shaders (`public/astra/explorer/explorer.mjs`) against what the flight ports of them, section by section, below.
- **Software GL.** Every picture is SwiftShader’s. The counts are true; no frame time here means anything.

## What each view shows

| view | what reads as a game |
| --- | --- |
| Selimo, noon, high | The ground is one flat grey sheet to a hard horizon: three’s linear fog has taken everything past its `near` to one colour, at every height alike. Rain is drawn as lines over a ground that does not darken. 73 calls, 2.48 M triangles. |
| Selimo, noon, low | A bright lime band stands along the horizon under a closed sky: the dome draws no deck within about 3° of the horizon, and the fog’s colour is the clear day’s. The sea is a smeared scan with no waves, no reflection of the sky and no foam; rocks are black blobs with no contact shade. The floating islands are plain cones. 91 calls, 2.64 M triangles. |
| Selimo, noon, landed | The same band; the ship casts no shadow on the water; the ground texture stretches toward the eye (no detail finer than the scan’s tile, no relief). 92 calls, 2.65 M triangles. |
| Vaemalo, noon, high | The dunes are there in the mesh but the ground is one yellow-green wash: no slope or height blend strong enough to read, no rock where it is steep, no macro variation, so the tile repeats. The sky steps in a band above the horizon. Past about 6 km the ground is gone into a wall of fog. Scatter is a few dark arches and white specks, too sparse to give scale. |
| Vaemalo, noon, low | A lawn: one scan under one tint, lit flat (noon, no shadow from the dunes’ own relief), with nothing on it. The horizon is a hard edge of ground against sky, no haze between. The traffic overhead is the only thing with form. |

## The list, item by item

- **Layered fog, long draw, no pop-in.** Missing. The fog is `THREE.Fog`, linear between `near` and `far`, mixed after the tone map toward `houseSky`, a two-colour gradient with a lobe toward the sun. It knows neither height nor colour. First to fix: it is what flattens every far view.
- **Sky and time.** The dome (`sky.js`) is a gradient with Astra’s analytic column laid over it (`asDiffuseAir`), a sun’s disc, a marched deck (4 or 7 steps) and the night’s catalogue. The hour never moves (`skyLook.js`: “the hour is the spot’s own”), and the land’s shade is baked for that one sun (`horizon.js`). Exposure is only ever lowered, for bright ground (`lightRules.js`).
- **Light.** One shadow map 120 m each way round the ship on High and Ultra, the land’s own shade baked a vertex, the dome baked into the environment. No cascade reaches the distance, and nothing occludes the sky’s light under a rock or a ship.
- **Worn ground.** `groundLook.js` blends its palette by height and slope and lays a scan’s detail over it; `astraStone.js` adds Astra’s lattice scan, strata, films of wet, snow and dust. There is no relief finer than the mesh (no parallax), no decal, and the scans on disk are 1K (`public/cc0/galaxy/`), a metre and more a texel as flown. Scatter is the worker’s rows on kit models, sparse and unlit by contact.
- **Weather.** Rain and dust fall, clouds shade the ground by one lookup, and wetness is a film in the stone’s shader. Nothing reflects: no puddle shows the sky.
- **Water.** Three sine modes, a scan’s slope, a fresnel toward a two-colour gradient, depth known inside 128 m.
- **Grade, bloom, occlusion, anti-aliasing.** The flight draws straight to the canvas: the filmic mapper since #2456, the canvas’s own multisampling, no chain, so no bloom, no screen-space occlusion or reflection.

## Astra’s shaders against the port

Astra draws a planet in one full-screen pass: it marches the terrain, shades it, then marches the air (`shadeSurface` → `applyAir` → `film`). The flight draws meshes and patches three’s materials.

| | Astra | the flight today | the gap |
| --- | --- | --- | --- |
| air | a single-scatter march through a curved shell, ground rays included, Rayleigh and a forward aerosol lobe, an analytic Chapman column to the sun | the same column on the dome only (`astraAir.js`); linear fog on the ground | no depth, height or colour in the ground’s fog |
| ground | a marched height field with a displaced metre-scale patch, a rotated scan lattice, strata, catchment snow, GGX over the sun’s disc, puddles that reflect the clouds | palette by height and slope, the scan lattice as triplanar, strata, films of wet, snow and dust | no relief under the mesh, no reflecting puddle, three’s own BRDF |
| clouds | volumes inside the air’s march, four octaves, two taps to the sun; the ground’s shadow a marched column | a marched slab of 4 or 7 steps; the shadow one lookup | no detail octaves, no upper decks, the air under a cloud not shaded |
| sea | a 64-mode spectrum summed into two periodic textures, breakers by the Jacobian, depth-limited surf, GGX widened by sub-pixel slope, the sky and clouds reflected | three sine modes, a fresnel to a gradient, shore froth | no spectrum, no whitecaps by compression, no reflected cloud or sun’s path |
| light | a ridge march to the sun, contact taps, a tree depth map, spectral sky light, an ACES fit | the baked horizon, one near shadow map, the dome as environment, three’s filmic mapper | the bake is a vertex coarse; nothing reaches the distance |
| scatter | boulders in three sizes on a hashed lattice, tilted to the slope, with contact decals and wet, lichen and snow on them | the worker’s rows on kit pools | no tilt, no contact, no weathering on the rocks |

## The order of work

One pull request each, the rule first and tested: the air’s fog (this note’s branch: [the decision](../decisions/2026-12-14-the-flights-fog-is-its-airs-depth.md)); a day that moves, with the exposure a camera would choose; shadows that reach the distance and a sky light that is occluded; the ground worn, on 2K and 4K scans with relief near the eye; weather that wets and reflects; a sea with a spectrum. What is left of each is in [the flight’s light hand-off](../superpowers/HANDOFF-flight-light.md).
