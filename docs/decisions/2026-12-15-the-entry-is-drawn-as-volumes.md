# The way into a planet's air is drawn as volumes: a shell of the hull's own meshes and a marched cloud

## Context

The owner, 2026-12-15: “Make sure the launch and animation/film IS AAA photorealistic and baked and fully nice and amazing. No horrible 2d and lighting”, and “I want everything to be filmic, movie quality”. The way into a planet's air (`src/components/universe/reentry.js`, played by the map's dive and the landing on foot) was two cone shells round the nose whatever the ship, ninety camera-facing streaks, puffs of a canvas picture on cards, four flat veils behind the ship for the murk, and a white sheet in front of the lens for the white-out. Each card was lit by nothing but a lighter top; none took the sun or the sky.

Three ways were weighed for each half.

- The plasma: a better cone (cheap, but the same shape on a fighter and a freighter); a raymarched field round the ship (true volume, but a march a pixel over much of the screen, on top of the cloud's); or shells made of the hull's own meshes, stood off and swept back by the flow in the vertex shader, sharing the model's geometry, emitting as a thin hot layer does (its glow times the path seen through it). The last is shaped to every hull for nothing on the chip and a draw or two a part.
- The plasma's light on the hull: a three.js point light at the nose, or the light computed onto the hull's faces by a skin of the same shell. The map counts its lights into every shader, a level at a time (Low draws none: `spaceLight.test.js`), so a light added as the burn starts compiles every program again, the stall the owner forbids (“no lag spikes or freezes”); one kept on all the time costs every frame of the map.
- The cloud: better puffs (still cards), or a medium marched through a shell round the planet from baked 3D grain, lit by the sun through the cloud and the sky in its shade, the murk and the white-out the same medium thicker.

## Decision

The plasma is shells of the ship's own hull (`entryShell.js`), glowing at Planck's colour for their heat, with a skin for its light on the hull and no three.js light. The cloud deck, the murk and the white-out are one marched medium (`entryCloud.js`, its grain `cloudNoise.js`), in two passes: past the ship, depth-tested so the ship stays clear, and between the eye and the ship over everything, so the white-out still covers the ship at the hand-off. Every level draws the same; cheaper levels march fewer steps and wrap fewer parts in fewer layers.

## Consequences

- No sprite, card, billboard or sheet is left in the entry. A ship model's own shape shows through its plasma, and the cloud is lit as the planet is.
- The draws while it plays are two a hull part wrapped (at most 24 parts, 10 on a touch screen) and the cloud's two passes; the cloud costs a march a pixel while it is on screen (`MARCH`: 20 to 56 steps past the ship, 6 to 12 before it).
- The grain is baked once a page in a few tens of milliseconds, as the show is made under the map's loading.
- The plasma's light reaches the hull and the cloud round the ship, not the ground: a burn high in the air lights nothing else in reach.
- The streaks and sparks shed off the sheath are gone; the wake of the swept shell takes their place.

## Revisit when

- The universe map moves to the node renderer: the three shaders get their node twins.
- A frame time on a real chip shows the cloud's march over budget at a level: fewer steps, or the march at half size and composited.
- The planet flight's own arrival and climb (`src/components/expanse/flight/arrive/`) draw an entry: they take these two, fed by `src/lib/land/flight/entry.js`'s `entryAt`.
