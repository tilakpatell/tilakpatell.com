# A friend’s and a neutral’s marks are drawn in the picture

On 2026-12-16, `claude/flight-sight-layer-sides` moved the pick’s mark into the scene for every side, after the foe’s corners ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §4).

`src/runtime/hud/flight/sightLayer.js`’s `markQuads` draws the mark’s side by its shape as `flight.css` does: a foe’s four corners (8 quads), a friend’s four arcs (a quarter ring a corner, along the line’s middle, 6 strokes each: 24 quads) and a neutral’s four flat ticks at the middles of its sides (4 quads), in the side’s ink (`SIDE_INK`: white, `--hud-friend`’s green, `--hud-neutral`’s grey; the test reads the sheet for the two tokens). One draw call still. The quads and the colour are rewritten only when the side or the size changes, and the key is one whole number, so a frame makes nothing. The overlay now puts all its marks away while the layer draws (`data-layered`), whatever the side.

Seen in software GL on the universe map: a wingman picked, held 14 units ahead, wears four green arcs in the scene round it, with the overlay’s tag. Not seen on the galaxy, for a neutral in a scene, or on a real GPU.
