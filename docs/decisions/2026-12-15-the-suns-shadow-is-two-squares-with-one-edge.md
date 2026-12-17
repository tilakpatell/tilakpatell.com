# The sun’s shadow on a planet is two squares, with one soft edge on every level

## Context

The owner, 2026-12-15: every quality level draws Ultra’s picture, made cheaper, never with something left out; and every picture is judged on a 3,840 × 2,160 frame against a photograph.

The flight’s sun cast one shadow map over a square round the ship (160 m each way on Ultra’s 4,096 map, 72 m on Low’s 512). Two things in it could not meet that rule:

- **The edge was a count of texels.** three’s filter blurs by `shadow.radius` texels, so the soft edge was 31 cm on Ultra, 35 on High, 56 on Mid and 84 on Low: a different picture a level, and none of them a photograph’s (the sun is 0.53° across, so an edge thrown from 10 m is 9 cm wide).
- **The texel was too coarse for the frame.** On foot the lens is 3.4 m behind the walker, where a pixel of a 2,160-row frame is 1.9 mm. Ultra’s texel was 7.8 cm, forty of those pixels; Low’s 28 cm.

Three ways were weighed. A smaller square on foot keeps one map and sharpens it, but drops every shadow past its edge, sooner on Low. More samples over the same square softens evenly but cannot add texels. Two squares (cascades), a near one and a far one, put the texels where the lens is and keep the reach; three 0.186 ships them in its `SunLight` add-on, drawn into one map side by side by `WebGLRenderer` itself.

## Decision

Where the flight’s sun casts shadows it is three’s `SunLight` with our own placing of its two squares (`components/expanse/flight/flightSun.js`, `sunShadowRules.js`) and our own filter (`flightShade.js`):

- The near square holds the first 16 m of the view, the far one the rest out to 160 m, on every level. Each is the device row’s map size (4,096, 2,048, 1,024, 512).
- The edge is 5 cm to each side on the ground (`PENUMBRA`) wherever the texel allows it, which the near square does on every level: the filter’s disc is worked out from the square’s own texel, never a count of texels.
- A level pays in texels (0.96, 1.9, 3.9 and 7.7 cm near; 9.6, 19, 39 and 77 cm far) and in samples a pixel (16, 8, 5 and 4), not in reach and not in softness near the lens.
- three’s own split of the view is not used: it ends the near square at a quarter of the reach (40 m), which is a 3 cm texel on Ultra and 24 cm on Low.

## Consequences

- On foot the walker’s own shadow and what stands near them are drawn about eight times finer than before on every level, and Low has the same edge as Ultra there.
- Past 16 m the edge widens with the level (5 cm on Ultra, 15, 30 and 60 cm below it): a far shadow on Low is softer, never missing.
- The shadow pass draws its casters twice, once a square. The counts are in [the evidence](../superpowers/evidence/flight-light/2026-12-15-the-suns-shadow-on-every-level.md).
- Ultra’s map is 8,192 × 4,096 texels (two tiles), twice what it was; High’s 4,096 × 2,048, Mid’s 2,048 × 1,024, Low’s 1,024 × 512.
- The squares follow the lens, so nothing has to say where the walker is; from high up the far square reaches further (`reachOf`) so the ship’s shadow is kept.
- The second sun of a binary stays a directional light with no shadow, as it was.
- A software renderer still gets none of it (`shadowPlan`’s `why`), the floor the Multiplayer checks need.

## Revisit when

- A real chip’s frame times are in (the lane’s hand-off, “Frame times on a real chip”): the samples a pixel and the map sizes are set by them.
- three’s shader moves to three or more squares, or its `SunLight` changes its uniforms: `flightShade.js` names the lines it changes and falls back to three’s own filter when they move.
- A contact shadow in screen space lands: it may take the first centimetres and let the near square reach further.
