# A station’s lamps are a fixed pool of lights handed to the nearest, and a lamp’s look costs no light

## Context

Lane F3 of [the home stations’ design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md) (part D): a room should have lamps of its own. A station’s inside was lit by the scene’s three lights alone, the same in every room. Read from three r186’s node renderer (`node_modules/three/build/three.webgpu.js`, the one the map draws with, over WebGL 2 in a cloud session): a material’s shader is made for the lights its frame has. `LightsNode.customCacheKey` hashes each light’s `id` and whether it casts a shadow; the renderer gathers the lights by walking what is visible, so a hidden light is not in the set; a light at nought still is. So a light added, taken away, shown, hidden or told to cast as you walk makes every lit material again, in the frame that first draws it. The map’s own lights (the home sun is under the map’s group) already drop out as the dock hides the map, so the inside’s set was never the map’s.

The ways weighed: a real light a lamp (a museum with twelve spots is twelve lights on every fragment of every room, and a station with more lamps costs more on every level); lights turned on by room (each room’s first frame makes its materials again); baked light maps (the rooms are generated and their kit is instanced: no second UV set to bake into); or a fixed pool.

## Decision

- **A fixed pool, by quality level** (`places/homeLights.js`’s `POOL`: 2 spots and 1 point on low, 3 and 2 on mid, 5 and 2 on high, 8 and 3 on ultra; fewer where a station has fewer lamps of a kind, none where it has none). It is made with the station’s inside and stands in the scene itself, visible exactly while the dock hides the map (the lift, the rooms, the rise), so those three have one set of lights. The build’s shaders are made once the lift has hidden the map (`dockScene.js`’s `readyBuild` waits for it), so they are made once, for that set.
- **Handed to the nearest, with nothing seen to switch.** Each frame the pool goes to the lamps nearest you (`pickLamps`). A lamp’s light is scaled by how much nearer it is than the first lamp left out, over 2.5 m, so a lamp leaves the pool at nought; a lamp of the room beyond a door is held off by that room’s share of the light, so it comes in from far. The grade of the room (the three lights’ strengths and colours, the exposure, the haze) eases through a door by the same share: half in the doorway, nothing 3 m away. Proved in `proofs/Proofs/HomeLights.lean`.
- **A lamp’s look costs no light.** Its fitting, its lens past white for the bloom, its cone in the air and its pool on the floor are drawn for every lamp, merged a room at a time into four meshes, whether or not the pool has a light on it. A far case still stands in its pool of light.
- **Your shadow from what already casts.** The roof’s key already casts on mid and up (the ship’s own shadow, `spaceLight.js`); on high and ultra its box is drawn in round your lead. The pool’s first spot casts from the day it is made (one 1,024 map), given to the spot nearest you and faded by how clear that spot is of the next, its map drawn only while it throws something.
- **The fittings are built in code** (a can on a stem): the kit has no lamp, and a spot’s can is a dozen triangles under a 7 m roof. None of the lane’s 300 Meshy credits was spent. A station that wants a lamp to look at (a desk lamp, a chandelier) places a model as a prop and a row beside it with `fitting: false`.
- **No fog.** The haze is how much a lamp’s cone shows. The scene has no fog and the house look owns that slot; a fog put on for a room would change every material’s shader as the lights do.

## Consequences

- A station adds lamps as rows (`lights`) and a grade a room (`grade`) in its own file, and draws nothing: `homeLamps.js` does. A scene’s own moving light (the crane’s lamp, the core’s pulse) is not a row yet: rows are still.
- Lights do not shadow each other and pass through walls: a lamp lights only while you are in its room or near its door, and a spot aimed at a wall-side case lights that wall’s other face only while you stand at the door.
- On mid three cases are really lit and the rest stand in drawn pools; from one end of a long hall the far cases are flatter than the near ones.
- Receiving shadows is part of a material’s shader: the rooms’ lit meshes are told so before the build’s shaders are made, on high and ultra only.
- A station with lamps has more lights on every fragment than one without: measured in [the evidence](../superpowers/evidence/home-lights/README.md), in software; a real chip’s frame times are owed.

## Revisit when

- three’s clustered lighting runs on the WebGL 2 backend (it is a compute pass today: `src/lib/three/light/placed.js`), which would lift the pool to every lamp.
- A station needs a light that moves or flickers (a row with a path or a pulse, or the scene given a slot of the pool).
- A real chip shows the pool too dear on mid, or cheap enough to grow.
