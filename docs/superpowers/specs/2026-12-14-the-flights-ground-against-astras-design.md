# The flight’s ground against Astra’s

2026-12-14. The owner, of the ground of a generated planet in flight and on foot: “fix all of those gaps so it matches astra and goes beyond. Astra is baseline we want it tobe even better ventually”; the same day, “Give low everything too just make it work … just increase performance or lower draw distance etc” and “I dont want it low poly slop i want it so it looks high definition”. Astra is the owner’s `astra-universe`; its ground is `src/terrain.js` and `src/erosion.js`.

Written after the lane’s first pull request and before the rest: the order of work was sent to the push’s orchestrator before any code, and this page is its record. The standing rule is Photoreal (`docs/health/RULES.md`).

## What is different today, checked in the code

| | Astra | the site |
| --- | --- | --- |
| the ground’s shape | marched per pixel: a patch in 73 to 118 steps (`terrain.js:755`), the sphere in 25 to 141 (`terrain.js:862`), so detail has no fixed size | a quadtree of meshes, 256 m leaves (`lib/land/flight/quadtree.js`), 4 m between vertices on High and Ultra, 8 m on Mid and Low (`groundCore.js`’s `gridFor`) |
| close relief | seven octaves under the patch | the scans’ normals only (`astraStone.js`: “No displacement is applied here”) |
| erosion | the 12.288 km tile at 3 m a texel, a bump at the surface (`terrain.js:1408`, `erosion.js`) | from orbit only (`galaxy/astraOrbit.js`; on every level since #2475), never in flight |
| the levels | one shader, its steps by a quality number | Low drew none of the Astra ground, Mid and tablets none of its scans |

Measured before designing (heights read every 0.25 m along 8 km of six generated worlds): a mesh at 4 m is off the generator by 1 to 3 cm rms, at 8 m by 3 to 11 cm, the worst crease 0.2 to 2 m. **The generator holds nothing under the mesh’s spacing.** A finer mesh would draw the same surface. What is missing is relief that does not exist yet, and it is added per pixel.

## The design, in the order it lands

1. **Every level wears the Astra ground.** The gates go. Low, Mid and tablets draw the same patch and the same scans from the masters’ own mips (1024 and 512, `lib/detail.js`’s sizes), ending sooner. (#2513.)
2. **Astra’s erosion field in the flight ground**, `expanse/flight/astraErosion.js`. The tile is laid on the planet’s own sphere (found per pixel from the chart, so it stays put on the planet whichever spot is flown from) at Astra’s true size, with Astra’s weights: a bump from its height, bare rock, silt and wet channels from its masks, in from 220 to 870 m as in Astra. Read through a cubic filter so a coarse copy leans the light in curves. Each level reads the map the orbit view holds for it (4096 on High and Ultra, 2048 on Mid, 1024 on Low: #2475’s copies), so a planet seen from orbit and then flown is one texture. Why Astra’s metres and not the orbit view’s: [the decision](../../decisions/2026-12-14-the-grounds-erosion-keeps-astras-metres.md).
3. **Relief per pixel up close.** Parallax occlusion with a shadow toward the sun, the height the scans’ own: Poly Haven publishes the measured displacement of both ground scans (Rocks Ground 06, Forest Ground 01, CC0), registered with the normals the site ships (their slopes agree 0.63, measured); the molten scan carries its height in its red. Depth is measured down from the mesh and capped, so walking, landing and rubble still meet the worker’s triangles. Steps and range by the level; the same feature on all four. The scans are 1.3 to 2 mm a texel on High (1 to 1.6 cm on Low), so no made-up octaves are needed under them.
4. **The far edge.** On worlds with air the fog ends before the leaves do at every level (seen at 3,500 m on High and Low); the pop that is left is a newly wanted tile showing bare for a few frames while the ship moves. The next ring is asked for ahead of the ship.

## Past Astra, proposed and not started

Sent to the orchestrator, built only on its word: (a) the ground’s baked shade (`horizon.js`) on Mid and Low, and occlusion from the relief’s own hollows; (b) wetness that fills the relief’s low points first; (c) the relief as real geometry near the eye; (d) footprints and skid marks pressed into snow, sand and mud; (e) the erosion field as real geometry in the worker, valleys a ship can fly through, which moves contact heights, landing pads, the orbit map and `TERRAIN_VERSION`.

## Tested, and checked

Each part’s rules are tested beside it (`astraSurface.test.js`, `astraErosion.test.js`); its maths is in `proofs/Proofs/` (`Erosion.lean`). `scripts/astra-assets.mjs` holds every map’s size and SHA-256. `scripts/flight-ground-shots.mjs` shoots a planet from high flight, 600 m, low flight and on foot at a chosen level, a layer off and on from the one frame; the pictures and numbers are in [the evidence](../evidence/flight-ground-astra/README.md).

## Not in scope, and not measured

The sky, air, weather, water, plants, rocks and light are other lanes’. This lane works in a container with no graphics chip: every frame time in its evidence is software GL’s, good for one run against another and no more. Frame times on an M-series Mac and an RTX card are owed for each part.
