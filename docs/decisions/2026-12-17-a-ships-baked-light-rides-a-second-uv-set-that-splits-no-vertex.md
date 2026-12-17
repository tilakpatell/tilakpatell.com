# A ship’s baked light rides a second UV set that splits no vertex, baked in Cycles on the card

## Context

On 17 December the owner asked the Star Destroyer’s lane to “render in ultra and make it fully photorealistic with lighting shadows bake. If we need to bring to blender and houdini or whatever to maek ti photorealistic”. The hull’s colour sheet is laid about 13 times across it, so its first UVs give one texel to many places and cannot carry the shade. Today’s shade is one byte a corner (`scripts/destroyer-ao.mjs`), too coarse for the creases at panel scale. The formats were agreed with the Destroyer’s lane on the coordination issue (7796471224).

Measured on the owner’s file (`public/models/imperial/star-destroyer.glb`, `main` at 4661aac76):
- **The hull:** 50,105 triangles in 26,777 islands that share no corner with each other, none over 30 triangles, 5.17 km² in all.
- **Flatness:** 99.4% of that area lies in islands flat to within 2.6°.
- **Planar unwraps:** laid flat, every island maps with no seam of its own and no vertex added.
- **Packing:**
  - by rectangles, 0.45 m a texel at 8,192², since the charts fill only 53% of their rectangles (the great decks are triangles);
  - by each chart’s own shape on a 2-texel grid, 0.35 m a texel, 62% of the square filled and no texel claimed twice, in about seven minutes for three tries; 0.33 m did not fit.
- **Blender’s own packer:** 0.44 m, with 1.78 million texels claimed by two charts.

## Decision

- **The unwrap.** A ship whose islands are flat takes a second UV set (`TEXCOORD_1`) made by laying each island on its own plane, with coplanar islands that touch joined into one chart. Nothing else in the file changes: no vertex is split, so the vertex order, the per-vertex bake and its signature stay valid. A fingerprint of the rest of the file proves it (`scripts/ship-light-bake.test.mjs`).
- **The packing.** The charts are packed by their own shapes, 8 texels apart at the finest size: 0.35 m a texel for the Destroyer at 8,192².
- **The bake.** Ambient occlusion, contact occlusion, sky visibility and the bent normal are baked on that set with Cycles on the card. Direct sun is not baked: the ship turns under it.
- **The lighter levels.** Each is cut from the 16-bit masters, averaged over baked texels only, with its gutter filled again at its own size.
- **The tool:** `scripts/ship-light-bake.mjs`, its pure parts in `scripts/lib/ship-bake.mjs`, Blender’s half in `scripts/blender/ships/bake_ship_light.py`.

## Consequences

- **Good:**
  - The light that does not move costs nothing at run time.
  - Every level is the same bake, only smaller.
  - The tool takes any ship by a row in its table.
- **Cycles, not Karma:** Cycles bakes straight to a mesh’s second UV set. Karma has no texture bake of its own, so it would need a second path for the same result.
- **Costs:**
  - About 13 MB of maps on the bucket for the Destroyer at Ultra.
  - A second UV set in each near cut (about 0.8 MB before compression).
  - About two minutes of the processor for each packing try, once per model.
- **Curved islands:** a ship whose islands are curved (an X-wing’s fuselage, the Destroyer’s reactor bell) needs an unwrap with seams, and so new vertices. That is a different file, and its own decision when it comes.

## Revisit when

- A ship’s islands are not flat.
- A packer places charts by shape in seconds.
- The owner’s model changes, which needs a new bake under a new name.
