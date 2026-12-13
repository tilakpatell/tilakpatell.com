# A world’s night side is lit by the sky, in its own shader, never a black disc

## Context

The owner: “Improve the shadow and look of planets that are black bc they face away from the sun etc. Fix the textures as it looks like a black circle.” A world seen from its dark side took almost no light. The generated worlds and the galaxy’s (`src/components/galaxy/bodyShaders.js`) floored their night side at 0.018 of the ground’s colour; the universe map’s fandom worlds (`src/components/universe/planetShading.js`) took the scene’s ambient, about 0.04 of theirs, and the cool fill on their lower half. Measured at the new `inner-night` pose (`scripts/universe-check.mjs`, high, software GL), a generated gas giant’s disc came out at a mean luminance of 0.1 to 0.4 out of 255: black on black. At `middleearth-night` its dark half was 28.

Three ways were open: raise the scene’s ambient and fill (`universe/scene.js`, `universe/lighting.js`), which lights the ships, the stations and the rocks too and takes their dark sides away again (the reason `lighting.js` cut both by a fifth); an environment map for the planets alone; or light the night side in each planet’s own shader.

## Decision

Each planet’s own shader lights its night side: its ground’s own colour, at a seventh of the full sun on that ground, in a cool starlight tint, eased in past the terminator (`src/lib/three/nightSide.js`’s `NIGHT`, `nightOf`; one rule for both shaders, and for the ball a world becomes far off and a generated world’s far disc, `universe/farStars.js`, a rock’s disc excepted). With its star behind it, a world’s air and rim brighten round the limb (`backlitOf`), so its edge is a ring of light. The scene’s lights stay as they were.

## Consequences

- The generated gas giant’s night side measures 14 to 17 out of 255, its bands read; Middle-earth’s dark half 42, on high and on low. Its seas stay dark: their own colour is.
- The galaxy’s worlds share the shader, so their night sides change too.
- Dot Matrix keeps its night the darkest green: the dither takes no starlight.
- Nothing else in the scene changes: ships, stations and rocks keep their dark sides.
- The Star Wars gate’s sphere is hidden, but it was handed to the far layer as a world’s body, so far off it was a dark ball, a black disc on the sky at `far-rim`; only a body that is drawn becomes a ball now (`universe/scene.js`’s `bodyOf`), and the gate fades to its yellow star.
- `nightOf` and `backlitOf` are stated and tested in JS, not yet proved in Lean: the endless universe’s hand-off, “Left”.

## Revisit when

- The scene gets a real sky light (an irradiance from the sky cube) that lights everything’s dark side alike: the planets’ own lift would then double it.
- The owner asks for night sides darker or brighter: `NIGHT.share` is the one number.
