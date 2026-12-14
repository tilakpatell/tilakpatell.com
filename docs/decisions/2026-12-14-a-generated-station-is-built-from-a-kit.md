# A generated station is built from a kit in code, the same station on every level

## Context

The owner, 2026-12-14, of his own hangar against the site: “Everything that has low textures and no proper lighting and AAA style like the hangar needs work”, the universe’s exteriors first. A generated station was one whole Meshy model a family and archetype ([the decision of 2026-12-09](2026-12-09-a-generated-station-is-a-whole-meshy-model.md)), which set the docks design’s kit of parts aside because generated parts would not share a scale, a join or a finish.

Looked at from the ship ([the before pictures](../superpowers/evidence/space-exteriors/README.md)), the whole model is what the hangar is not: one soft mesh with its panels, windows and bay painted into a 2,048-pixel colour map, nothing that gives light, a haze quad where a lit bay should be, and on Low another station altogether, a hub and a ring of primitives. The reference’s walls, frames and fittings are crisp pieces with real edges under tiled PBR materials, lit by fixtures that are seen.

The 2026-12-09 objection was to generated parts. Parts built in code share a scale, a join and a finish by construction.

## Decision

- A generated station is built in code from a kit: `src/lib/three/hull/` makes the shapes (chamfered boxes, creased turned profiles, struts, raised plates with real gaps), `places/stationParts.js` the parts (a hab block, a hangar bay, struts, masts, dishes, tanks, cargo racks, floods, running lights) and `places/stationPlans.js` one plan a family and archetype.
- Its surfaces are tiled PBR sets from ambientCG’s CC0 library, a part’s own paint over them: 4,096 on High and Ultra, 2,048 on Mid, 1,024 on Low, as KTX2 (`scripts/space-hull-textures.mjs`).
- Its light is its fixtures’: windows, strips, floods and running lights are geometry whose colour is light, over the bloom’s threshold. The hangar is a room, lit by its own strips, the light baked into its corners by the plan; no light is added to the scene, so it is the same on every level.
- Every level draws the same station: fewer segments and no small parts lower down, a far cut by distance, the level’s maps. The Low stand-in is no longer drawn for a planned station, nor is one shown while a cut is on the way: it eases in whole.
- The plans replace the Meshy models one at a time, each with its before and after picture; a model with no plan yet is drawn as before. A replaced model’s files leave the repository. This reverses the decision of 2026-12-09 for each station as its plan lands.

## Consequences

- A planned station costs a build (tens of milliseconds, in a worker: `places/station.worker.js`) and the kit’s maps, shared by every planned station: about 20 MB of files on Mid and 75 MB on High where a Meshy model was 1 to 2 MB, and about 100 MB on the chip at 4K where the model’s maps were 32 MB. A visit fetches them when it first comes to a planned station.
- A station is 7 or 8 draw calls a cut where the model was 1; the first plan is 60,000 triangles near (the model: 16,000) and 15,000 far.
- The hangar’s mouth is where the plan builds it (`stationPlans.js`’s `planMouth`), not read off a model by eye.
- Two stations of one kind are still one plan turned and tinted apart; a plan can take its seed later.
- The sun casts no shadow of a station on itself: the map’s shadow is the ship’s. Owed, with the lane that owns the map’s shadows.
- Nothing here was seen on a graphics chip: the pictures are software GL.

## Revisit when

- A frame time on a real chip beside several stations says the draws or the maps cost too much: merge slots, or 2,048 maps on High.
- A scanned or modelled kit that beats the code-built parts is in hand.
