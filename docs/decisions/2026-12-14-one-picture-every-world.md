# One picture, every world

## Context

The owner, 2026-12-14: “i want one choesive thing like astra” and “I want it so it makes everything else look amazing”. Astra is one shader: one sun, one light model, one film at a fixed exposure, one sky, nothing lifted by hand. The site had a look a world. Of 43 calls of the house look, 2 were physical; the rest added hemisphere and ambient lights, fill lights, a fog and an exposure of their own ([the survey](../superpowers/specs/2026-12-14-one-picture-design.md)). [The universe is photoreal](2026-12-14-the-universe-is-photoreal.md) said each world moves “by spreading `PHYSICAL` into its look”, which removes the shade colour and leaves every other lift where it was.

Three ways were open: keep `PHYSICAL` and tune each world’s lights by eye; give every world the game-record light stack (`src/lib/three/light/`), which reads Battlefront’s records and runs on the node renderer alone; or one small pipeline of its own that both renderers draw through.

## Decision

One pipeline, `joinPicture` (`src/lib/three/picture.js`, its twin `pictureNodes.js`), on numbers every world shares (`pictureRules.js`, proved in `proofs/Proofs/Picture.lean`). A world gives where its sun is, its colour and cover, the dome it shows, its ground’s colour and how far its air lets it see. The pipeline gives the map’s film at the map’s exposure, the key’s level and its shadow, the dome as the only light in the shade, the ground’s bounce and the air. A world on it keeps no hemisphere, ambient or fill light, no `scene.fog` and no exposure.

The sky is taken as the picture it is drawn as: the light is the film’s inverse of it, so what a visitor sees overhead is what lights the shade.

## Consequences

- A world gets its light by joining, and two worlds at the same hour under the same sky are the same brightness.
- A world’s numbers for its sun and sky light stop meaning anything; its dome’s colours start to matter. A dome brighter than a photographed sky floods the shade and is repainted, not dimmed.
- Night and interiors are as dark as their sky and lamps make them. A room needs lamps that light it.
- Space has no sky but the stars, so a ship’s unlit side is black, as Astra’s is.
- The house look’s path stays until its last caller has moved, then goes.
- Three r186 reads a uniform in the scene’s fog node once unless it is in the render’s group; the node twin puts the air’s there. `src/lib/three/light/fog.js` uses plain uniforms and may be reading its weather once: not checked here, it is another lane’s.
- Not measured on a graphics chip. The sky’s bake is two small cubes and a 32 × 8 read, throttled as `skyEnv.js` throttles its own.

## Revisit when

The owner keeps a drawn look for a world and its light with it; or a frame time on a real chip shows the shadow or the bake costs more than a world can pay.
