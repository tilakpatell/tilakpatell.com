# Scanned materials in the city’s walls: a first look, 16 Dec 2026

An experiment for the lane’s street step, with nothing committed to the site. The city’s close pose (`--kind mid --alt 45 --back 260 --pitch -0.05 --hour 16.5`, 960 x 540, one ray a pixel, software GL) was drawn by a lab copy of `scripts/city-shot.mjs`. That copy binds three CC0 scans from Poly Haven at 1K: `red_brick_03`, `concrete_wall_008` and `asphalt_02`, each with colour, OpenGL normal and roughness maps.

In the copy, brick walls (the `hue` under 0.3 of `shade.js`’s masonry) and concrete ones take their colour, roughness and relief from the scan. Each is tiled at 2.2 m and 3 m on the wall’s own axes, shifted by the lot’s hash, at a level of detail from the pixel’s footprint. Streets take the asphalt the same way. Frame: `2026-12-16-scanned-materials-first-look.jpg`. Compare it with `2026-12-16-after-close-1630.jpg` (procedural only).

What it shows: brick reads as brick, with mortar, colour between bricks and relief catching the low sun. The concrete gains a cast surface.

What is wrong: the concrete scan is too warm and too saturated against the rest; it needs its colour taken to the wall’s own tone. A 2.2 m tile repeats visibly on a long wall; it needs the macro tone steps over it. One ray a pixel shimmers on the mortar.

To land it on the site, the maps become site assets (KTX2 or WebP at each tier’s size up to the native 8K, credited in `CREDITS.md`). The shot script and, through the agreed call site, Astra’s renderer bind them.
