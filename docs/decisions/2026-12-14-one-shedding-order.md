# One shedding order

## Context

Once High and Ultra stopped scaling under load ([the decision](2026-12-14-high-and-ultra-draw-every-pixel.md)), the runtime’s level did not move on them at all: the pace was frozen, so a world’s `lowerQuality` was never called and a capable machine that ran late shed nothing and lost frames at once. The ladders that did shed each had an order of their own: the lit post chain’s (`src/lib/three/light/post.js`: bounce, reflections, rays, occlusion), the classic stage’s (`src/lib/three/stageLadder.js`: occlusion, bloom, sharpness, shadows), and a rung or two in each world. The owner’s rule, “Photoreal”: “scale it properly but it should be photorealisitc regardless”.

## Decision

One order, written once as a pure table, `src/lib/shed.js` (tested): the dearest extras first, each lighter before anything is off (the ray-marched volumes’ steps, the screen-space bounce, reflections, rays, occlusion, the shadow map’s size and cascades, bloom, multisampling); then density (grass, props, reach); the shadows themselves last. It has no row for the resolution, the materials’ maps, the tone map or the light model (`KEPT`), and its test fails if one is added.

On a device that holds sharp the pace now walks its levels at a scale of 1 (`src/lib/three/pace.js`’s `steady`), so the runtime tells a world each level and the world sheds by it. `post.js`’s groups and the stage ladder’s rungs on such a device are read from the table. The worlds whose level was also a softer picture keep their pixels there: Cybertron’s post, C-137’s stage, Middle-earth’s stage, the pages’ world.

## Consequences

- A capable machine that runs late sheds effects a level at a time, climbs back when frames come on time, and only with everything shed loses frames. It is never drawn softer.
- Still late at the last level, a card at Ultra is held at High from then on (`src/lib/detail.js`’s `strained`), as before the photoreal change: fewer and lighter things, the same kind of picture.
- A calibrated step is a level to shed by, no longer a softer start.
- The table’s shares (`keep`: half the steps, half the shadow map’s side) are read by no ladder yet: the ladders that exist turn a thing off at its row. The volumes’ steps, the shadow map’s size and the density rows are owed, world by world.
- A world’s own `lowerQuality` still has its own order inside it (the universe map’s blasts and relief, the flight’s ground tier); each moves onto the table as it is touched.
- Not measured on a graphics chip.

## Revisit when

A frame time on a real chip shows a row costs little and reads as a loss (it moves down), or a world needs a row the table lacks.
