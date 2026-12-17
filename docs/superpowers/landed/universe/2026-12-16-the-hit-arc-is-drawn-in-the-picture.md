# The hit arc is drawn in the picture

On 2026-12-16, `claude/flight-sight-layer-arc` moved the hit arc from the overlay into the scene, on both maps, after the reticle ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.7 and §4).

`src/runtime/hud/flight/sightLayer.js`’s `arcQuads` draws the arc as `flight.css` does: seventy degrees round the reticle, centred on the side the last hit came from (the record’s `arc.angle`, 0 ahead, clockwise), at the layout’s 66 px (`HIT_R`, the sheet’s 132 px box, not the sight’s unit: the warning’s place and `scripts/hud-overlap-check.mjs`’s ring are set by it), twice the sight’s line, in the red of what is on you (`WARN`, the sheet’s `--sight-warn`). It fades to nothing at both ends as the sheet’s gradient does (full from 14° to 56°), each stroke’s corners carrying their own alpha. It stands in the reticle’s own place, so a pixel there is a pixel on the screen, and is drawn only while the reticle is drawn in the scene and the record has a hit. The overlay is marked `data-arc-layered`, which hides its own arc; the element keeps its attributes, so `scripts/flight-probe.mjs arc`, which reads its angle and the red in the picture, still reads the same.

A bug found on the way: three’s `Float32BufferAttribute` copies the array it is given, so the arc’s fade written into the original reached nothing and the arc drew with no alpha at all; the colour attribute is now a `BufferAttribute` over the array itself, and the test reads the fade off the mesh.

Seen in software GL on the universe map: a hit’s arc in red under the reticle, fading at both ends. In the scene it is there or not; the overlay’s half-second fade at the end is not carried over yet.
