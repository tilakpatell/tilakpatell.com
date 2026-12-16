# The reticle is drawn in the picture

On 2026-12-16, `claude/flight-sight-layer-reticle` moved the reticle and its hit, weak-spot and kill ticks from the overlay into the scene, on both maps, after the pick’s mark, the lead pip and the missile ring ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.1, §3.2 and §4).

`src/runtime/hud/flight/sightLayer.js` draws the reticle at the guns’ meeting point, at its own depth (the record’s `reticle.z`, new), with the same shapes as `FlightHud.jsx`’s svg, whose numbers the test reads: `reticleQuads` makes four arcs of the 13-unit ring, from 14° to 76° in each quarter (the svg’s dash) and the dot, and, when a shot will land, the whole ring at 9 units with four ticks pointing in, in the map’s accent. `tickQuads` makes a hit’s four diagonal ticks, a weak spot’s eight in amber and a kill’s eight, the kill’s over the others. They are two small meshes, rewritten only when “now”, the tick’s kind or the unit changes. In the scene the ticks are there while the record’s flag is up, without the overlay’s going out: the same as with motion reduced. The overlay is marked `data-reticle-layered`, which hides its svg. A world’s `--hud-reticle-line` (the overlay’s stroke) does not reach the scene’s line yet.

Seen in software GL on the universe map, in chase view: the reticle’s arcs and dot at rest, and its “now” in red with the four ticks when a held TIE sat on the nose; the flown ship did not cover it. Not seen from the seat, on the galaxy, or on a real GPU.

Left: the hit arc into the scene, and a world’s reticle line ([the line](../../left/universe-flight/the-sight-in-the-picture-the-rest.md) holds what is left).
