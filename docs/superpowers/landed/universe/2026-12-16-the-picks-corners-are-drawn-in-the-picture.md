# The pick’s corners are drawn in the picture

On 2026-12-16, `claude/flight-sight-layer` moved the first of the sight’s marks from the overlay into the scene, on both maps ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §4: “Spec it, prove it on one mark, then the rest”).

The pick’s four corners on a foe on the screen are now eight quads in the map’s own scene (`src/runtime/hud/flight/sightLayer.js`, new, tested): one draw call and sixteen triangles, white at the sheet’s 0.86, unlit and under the film’s white, through the map’s post chain like everything else. They are placed through the camera’s own projection from the record’s point and depth (the universe map frames its ship off the middle of the view, so the lens is not centred), half the mark’s size nearer than the target, so its own hull never covers its mark, and depth-tested, so a nearer hull or a cockpit strut does. Their size is the sheet’s (`--side`, `--arm`, `--sight-line` at the HUD’s scale, a quarter more by touch); `sightLayer.test.js` reads the sheet so the two cannot part. The HUD’s writer places the layer beside the overlay and marks the overlay `data-layered`, which puts the overlay’s corners away; the tag, the ring, a friend’s and a neutral’s marks and the arrow at the edge stay the overlay’s. Each `scene.js` gains its three lines (the import, the layer made beside the HUD’s writer and handed to it, and its disposal), as agreed with the combat session.

Found on the way: a thing hung at the universe map’s scene root is not drawn there (a plain box six units ahead of the camera was not, the same box in the `map` group was), so the layer hangs in `map` and is placed in its parent’s frame. On the galaxy the overlay’s tag stood about 27 px off the TIE while the layer’s corners sat on it. My reading, not proven: the overlay projects with the camera from a frame before.

Seen in software GL on both maps, a held TIE at 12 to 14 units: the corners on the TIE and in front of it. Not seen on a real GPU, in the seat, by touch, or with a strut in front.

Left: [the rest of the sight in the picture](../../left/universe-flight/the-sight-in-the-picture-the-rest.md).
