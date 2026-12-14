# A generated planet seen from space

The lane of the photoreal push ([the rule](../../health/RULES.md), “Photoreal”; [its decision](../../decisions/2026-12-14-the-universe-is-photoreal.md)) that holds a generated planet from the far map down to the moment the flight’s ground takes over.

## What was asked

The owner, 2026-12-14, of the gaps between the site and Astra (`tilakpatell/astra-universe`): “fix all of those gaps so it matches astra and goes beyond. Astra is baseline we want it tobe even better ventually”; “All textures in the universe should be high res … Also the generated planets”; and of the weaker levels, “Give low everything too just make it work … just increase performance or lower draw distance etc”. So Low and Mid get every feature, sized by resolution and sample count, never a stand-in and never a missing layer.

## What is wrong today

Read in both repositories on 2026-12-14 (the site at `2dca42d4`, Astra at `a9405ee`):

1. **Resolution.** Astra marches the sphere at every pixel against an analytic height (`src/render.js`, `ASTRA_ORBIT`), so its orbit view has no fixed resolution. The site bakes a map (`src/lib/land/flight/orbitMapSize.js`): 256 × 128 on Low and Mid; on High and Ultra 512 × 256 first, 2048 × 1024 once the world is 200 pixels tall, 4096 × 2048 only at 750 or more (`src/components/galaxy/bodies.js`). The sphere is 128 × 96, twice that each way on Ultra.
2. **The orbit shading by level.** The whole Astra orbit shading was High and Ultra’s (`bodies.js`), and its erosion tile was asked for only above 190 pixels on those two (`astraOrbit.js`). Mid and Low had neither.
3. **Giants.** Astra bends its bands round 7 pressure cells (`src/terrain.js`, `uLoops.x`; `src/render.js` sets 7) besides its storm tracks; the site has the 4 tracks (`astraGiantDeck.js`) and a flight volume of 8, 13, 21 and 29 steps by level (`src/components/expanse/flight/astraGiant.js`).
4. **Moons, rings and eclipses.** Astra shadows up to 5 sibling bodies on each other with a penumbra from the star’s size (`src/companions.js`, `occultation`), a ring’s shadow on its planet (`src/shader.js`, `ringShade`) and the planet’s on its rings. The site’s orbit shader has none of these; its eclipses are staged (`src/components/universe/eclipse.js`).
5. **The air.** Astra marches the atmosphere in three ordered intervals, 9 to 42 samples from orbit and up to 57 near the ground (`src/air.js`). The site’s shell takes 7 steps, 14 on Ultra (`bodies.js`’s `createAtmosphere`), and its cloud column 3 samples, 6 on High and Ultra when the world is large (`astraShell.js`).

One line of the audit does not carry over. The site’s terrain is generated in JavaScript on the CPU (`src/lib/land/flight/field.js`), one field shared by the flight, its collision and the orbit bake ([the decision](../../decisions/2026-12-14-astra-planet-fields.md)). A march at every pixel would need that field again in GLSL, two generators to keep agreeing for ever. So the resolution is won by baking more, nearer, and not by marching.

## The design, by pull request

1. **Every level wears the orbit shading.** `bodies.js` gives each generated world `astraOrbit`, whatever the level. `astraOrbit.js`’s `ASTRA_MAPS` names the weather and erosion tile each level reads: the 4096 masters on High and Ultra, `weather-sm` and a 2048² erosion tile on Mid, `weather-sm` and a 1024² tile on Low (`scripts/astra-relief-tiers.mjs` halves the master by the mean of 2 × 2 texels, which keeps the tile toroidal). The tile is asked for at `RELIEF_PX`, where `orbitGrade` leaves zero. One program serves all four levels.
2. **Resolution.** A size table of Low 1024 × 512, Mid 2048 × 1024, High 4096 × 2048 and Ultra 8192 × 4096 where the chip’s largest texture and `src/lib/detail.js` allow, each behind a quick first map. Over it a finer tile baked round the point under the camera and blended in the shader, so a planet filling a 4K screen holds a texel a pixel. The relief kept as height, so a ridge near the terminator casts a shadow (a short march toward the star in the height map, its taps by level). The sphere’s segments raised until its limb is round at 4K.
3. **The air.** The shell’s march in Astra’s three intervals, with a terminator, a limb and a twilight band; samples by level.
4. **Giants.** The 7 pressure cells in the deck, and more steps in the flight’s volume.
5. **Shadows a system casts on itself.** In the orbit shader: up to 5 siblings with a penumbra, the ring’s shadow on the planet and the planet’s on its rings. The traced light (`src/lib/three/light/traced.js`) keeps the Universe map’s shadows; this stays inside the generated planet’s own shader and reads nothing of it.
6. **Past Astra**, each proposed before it is built: city lights on the night side of inhabited worlds, lightning seen in storm systems from orbit, aurora ovals.

Brightness is written in scene-linear units; the film curve and exposure are the map’s (`src/lib/three/filmTone.js`) and nothing here maps tone.

## How it is tested and checked

- Rules and tables beside their files: `src/components/galaxy/astraOrbit.test.js` (each level’s maps, one program for all, the painted worlds untouched), `bodies.test.js` with `bodies.fixture.json` (what a body compiles), `src/lib/land/flight/orbitMaps.test.js` and `src/components/universe/budget.test.js` (the size table, pinned on both sides).
- `node scripts/astra-assets.mjs`: every Astra map’s size, bytes, fingerprint and seams, the smaller erosion tiles among them.
- `node scripts/orbit-planet-shots.mjs --quality <level>`: a rocky world, an ocean world and a giant, each filling the frame and at half phase; shot on `main` and on the branch at High and at Low. The pictures and rows are in `../evidence/orbit-planet/`.

## Not in scope

The hand-made worlds of the Universe map (`src/components/universe/planets.js`, `planetShading.js`, `planetMaps.js`) and their measured maps; the sky and the nebulae; the traced light; the flight’s ground, plants, ocean and sky; the node renderer’s shader stack (`src/components/galaxy/nodes/`), which takes the same map data and keeps its own shading. No frame time is measured here: these containers draw in software.
