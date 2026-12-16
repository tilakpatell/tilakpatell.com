# The lead pip is drawn in the picture

On 2026-12-16, `claude/flight-sight-layer-pip` moved the lead pip from the overlay into the scene, on both maps, after the pick’s mark ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.4 and §4).

`src/runtime/hud/flight/sightLayer.js`’s `pipQuads` draws the pip as `flight.css` does: two half rings of five of the sight’s units, each pushed out from the middle by (1 − q) × 6 units, in six strokes each (the chords a hair inside the circle, within 2%), at the lead’s own depth (the record’s `lead.z`, new). Its closing is the writer’s eased value (`lead.eased`, from `flightHud.js`’s `approach` at `PIP_RATE`), so the halves breathe as they did; its place is the rules’ lead, never eased. A second small mesh, so a second draw call (12 quads), rewritten only when the closing or the unit changes. The writer now places the layer at the end of a frame, once the overlay’s record is whole, and marks the overlay `data-pip-layered`, which puts the overlay’s halves away.

Seen in software GL on the universe map: a held TIE picked, its pip two open halves to its left at the rules’ lead. A held target has no steady way, so its quality is nought and the pip is wide open: the closed form is not pictured. Not seen on the galaxy or on a real GPU.
