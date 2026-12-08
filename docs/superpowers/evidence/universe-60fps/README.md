# The universe map at 60 frames a second: the evidence

`claude/focused-edison-064ekw`, 2026-12-06, the owner’s “regardless of bots or spawning from one place to another or jumping it never goes below 60fps scaled with the quality and the system”. The before is `main` at `77a7e282`.

## How it was measured

`node scripts/perf-probe.mjs universeStress` flies the map at its busiest, a phase each: `settle` and `cruise`; `bots`, three packs of six hunters on the ship with the director’s battle, meteors and escort called, the guns held; `jump`, a hyperspace jump to Ember, and `arrive:ember`; `teleport`, the ship put 61,000 east into the Expanse; `respawn`, a death and the ship back, and `after`. Each row gives the frame times’ spread, the hitches (frames over 50 and 100 ms) and what the worst frames waited on: shaders linked, pictures uploaded, buffers sent. `PROFILE=keep` writes each phase’s CPU profile beside the report.

In the cloud container the browser draws in software (SwiftShader), a few frames a second at 1280 × 800, so its frame times say how fast the CPU rasterises, not what a real chip does. What it does tell is the page’s own main-thread work, by function, from the profiles: the runs here are at 480 × 300 (`CAP=on VIEW=480x300@1 QUALITY=high PROFILE=keep`), where the rasteriser’s share is small. On the owner’s M3 Pro, `node scripts/perf-probe.mjs universeStress` with no settings drives Chrome on Metal, uncapped, at 1470 × 956 on a retina screen: the real frame times.

## The main thread, before

Busy main-thread time a frame, from the profiles (software GL, the container’s CPU; a fast laptop is roughly two to three times quicker):

| phase | frames | busy ms a frame | the places round the ship (`scenePlaces.update`) | of it, `placesAround` | of that, the companions’ hash |
| --- | --- | --- | --- | --- | --- |
| bots | 247 | 10.5 | 2.6 | 1.6 | 1.0 |
| respawn | 139 | 13.8 | 6.5 | 4.5 | 2.8 |

The hunters themselves were small (0.13 ms a frame for eighteen of them). `placesAround` runs every quarter second, so its cost lands as a spike every fifteenth frame at 60, not spread.

## What changed, and what it measured

| the change | measured |
| --- | --- |
| whether a system’s seed draws a companion is kept on the system (`expanse/gen/companions.js`), not hashed again on every list: 27 sectors hold about 6,900 systems, past any count a seed-keyed memo could hold | `placesAround` in Node, 27 sectors loaded: 11.5 → 5.3 ms a call; `aimStars` 3.5 → 1.6 ms |
| distances in the per-frame loops (`places/`, `aim.js`) by square roots, not `Math.hypot`; the stations far off told by their squares before any root | in the same runs |
| the runtime’s pace holds 60 for the map (`lib/three/pace.js`’s `target`, the module’s `pace`): a run slower than 60 or the screen’s beat, its two slowest frames left out, two runs in a row, is a step softer through the post, and a run with room climbs back. Before, frames had to fall under about 45 a second to move it, a 120 Hz screen at 50 never did, and it never climbed back | `pace.test.js`: a 120 Hz screen at 50 steps down where it held before; a hitch now and then never moves it; a 60 Hz screen dropping one frame in five steps down within two runs |
| the frames drawn under a jump’s dark go unjudged (`lib/screenCover.js`, `timeline.js`’s `coveredAt`): the arrival made there stepped the map softer as each jump landed | `runtime.test.js`, `quality.test.js` |
| the hyperspace overlay’s empty frame, which linked its four shaders on the spot as each jump began, drawn only where shaders are checked (development) | the probe’s jump rows: 110 to 170 ms of `getProgramParameter` and `getUniforms` in the overlay’s first frame before |
| a ship’s hit shape made in a worker (`lib/combat/hullBuilds.js`, `hull.worker.js`), number for number | in Node: a capital ship’s 64,000 triangles to 16,000, 150 ms of hull and tree, out of the page; gathering the triangles stays, 7 ms |
| the built ships made ahead for a fight made again as they are taken (`glbFleet.js`’s `taken`) | a second pack is not built in its first frames (2 to 12 ms a ship in the container) |
| spheres straight into typed arrays (`lib/three/sphere.js`), three’s to the byte | in Node, warmed: 128 × 96, 8 → 0.3 to 1.3 ms; 320 × 200, 22 → 3.4 ms |
| in a jump’s dark the gas sky’s ease is ended, so its next sky is made a face a frame, never six faces in the frame the jump lets go (`sky/gasPass.js`) | `gasPass.test.js` |

## After, the same run

The same probe on the branch’s last commit, the same settings (`CAP=on VIEW=480x300@1 QUALITY=high PROFILE=keep`), software GL. The frame times are the rasteriser’s as much as the page’s, so read the shape (the long frames, the long tasks, the time blocked), not the frame rate:

| phase | busy ms a frame, before → after | p95 ms | p99 ms | frames over 50 ms | long tasks (`loafs`) | ms blocked |
| --- | --- | --- | --- | --- | --- | --- |
| bots | 10.5 → 6.6 | 84.3 → 73.5 | 258 → 176 | 78 → 48 | 18 → 5 | 28 → 23 |
| jump | | 216 → 79 | 1165 → 1326 | 22 → 16 | 7 → 4 | 252 → 29 |
| teleport | | 78.5 → 55.7 | 165 → 122 | 45 → 25 | 12 → 3 | 198 → 30 |
| respawn | 13.8 → 6.9 | 112 → 82.6 | 483 → 355 | 68 → 14 | 11 → 5 | 258 → 108 |

The places round the ship in the respawn: 6.5 → 2.3 ms a frame. The jump’s one long frame is the arrival under the overlay’s dark (a 3 MB map sent, the sky’s faces), where nothing is seen and the pace now judges nothing; its overlay no longer stops the page to link its shaders. The settle’s 21 ms of `hulls.js`’s `build` is gone from the page (the worker’s now).


## The aim, its names and a jump’s stars (2026-12-07)

The owner, 2026-12-07: “reduce lag when jumping and aiming at them etc and when they load”. Measured in Node with `node scripts/sky-aim-perf.mjs [checkout]` (a full star book, 29,478 stars at the high tier’s reach; 3,000 of the sky’s stars to aim at, 2,000 systems round the ship, 5,030 targets in all), `main` against the branch in one container, three runs each, medians in ms:

| what | runs | main | after |
| --- | --- | --- | --- |
| the sky’s stars to aim at (`sky/stars.js`’s `targets()`) | each 500 units flown, and as each answer comes in after a jump (about ten) | 6.7, 5.8, 7.2 | 2.2, 3.9, 4.1 |
| the systems round the ship to aim at (`places/around.js`’s `aimStars`) | once a second | 1.3, 1.4, 1.2 | 1.2, 1.5, 1.2 |
| the star the nose is on (`aim.js`’s `aimFrom`) | every flying frame | 0.07, 0.08, 0.14 | 0.08, 0.06, 0.08 (not changed) |

`targets()` passes over a star too faint at its distance before working out its light: about half the time, or less. `aimStars` takes the same time within the container’s noise, but writes over one row a system where it made 2,000 new ones a second, for the collector. The output is the same: the same ids in the same order, the brightness within 1.2e-15.

Loading: the deep-space names’ atlas falls from 19 rows (1024 × 2432, about 13 MB with its mipmaps) to the portals’ 2 (1024 × 256, about 1.4 MB), 17 fewer names painted as the map loads ([the decision](../../../decisions/2026-12-07-every-name-on-the-sky-is-a-tag.md)).

In the browser (the dev server, low quality, software GL, 1280 × 720), profiled with sampling over 12 teleports that change the aim against 12 that keep it: an aim change costs about 3 ms of React in the dev build, plus about 10 ms of the dev build’s own element checks (`jsxDEV`), which production does not run; finding the highlight’s light, under 0.1 ms. While the nose is on a generated star (or on nothing hand-made), `aimFrom` works through every target each frame, about 0.2 to 0.4 ms a frame there. The jump’s long frames in software GL are the rasteriser’s, not the script’s.
