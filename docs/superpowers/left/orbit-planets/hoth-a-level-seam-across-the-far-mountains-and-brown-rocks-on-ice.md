# Hoth: a level seam across the far mountains, and brown rocks on ice

Seen on the owner's graphics chip (desktop run 49700442944, main at a61f7815, Ultra 3,840 x 2,160, `scripts/flight-survey-shot.mjs`, views `low` and `landed`):

1. **A seam.** A dead-level line across the whole frame about a fifth to a third of the way down, where the near snowfield stops and a flatter, hazier band of far mountains begins, cutting peaks off along a ruler line. A line level across the full width on level ground is a cut at one camera depth, not a quadtree tile's edge (`src/lib/land/flight/quadtree.js`; a tile's edge lies at an angle unless faced square). Ruled out: a second depth pass (the flight draws once, `src/components/expanse/flight/scene.js`) and the sky dome. Still to check: the fog (`scene.fog`, linear in depth, `weathering.js`'s `visibility`; Hoth is not an `astra` spec, so its ground streams to 24.6 km and fogs by its spec's `fog`) against the coarse root leaves (16,384 m, unsplit past 1.6 tile widths), and whether those leaves take another material or no fog.
2. **Rocks.** Brown boulders scattered on white ice, the wrong rock for the world, some seeming to sit above the snow (`src/components/expanse/flight/kitClutter.js`, `rockKit.js`). Snow lying on their tops is this lane's to add in the rock kit; snow as a material (`src/lib/three/groundLook.js`) and Hoth's palette (`src/lib/land/flight/planetTables.js`) are the Astra snow and weather lane's.

A software shot here (`QUALITY=ultra node scripts/flight-survey-shot.mjs hoth --views low`, the dev server on port 5188) had not finished streaming after 120 s and does not show the seam from where it spawns: the camera of the desktop's frame is needed, or a longer settle.

Wanted: the seam's cause and its fix first, then the rocks, each with an old-and-new sheet (software drawing, said so) under `docs/superpowers/evidence/`.
