# The Star Destroyer’s paint is drawn in the fleet and on the surface

On 2026-12-16, `claude/destroyer-paint-node` gave the Star Destroyer’s paint layer (its level by the scene’s light, its fields and plates, its grime and its marks) to the scenes that drew the hull without it, a stop darker than the flown one ([the decision](../../../decisions/2026-12-15-the-hull-is-brightened-to-the-owners-viewer-by-the-scenes-light.md) named them). Nothing of the owner’s file or maps changes: the layer is the same one, handed in.

- `src/lib/three/hullPaint.js`: the layer’s numbers, switch, a hull’s light and its marks, pure, shared by both renderers (moved out of `hullSurface.js`, which re-exports them; its own tests unchanged and passing).
- `src/lib/three/hullSurfaceNodes.js`: the layer in TSL, the node renderer’s twin. Its `twin-parity` case (`hull-surface`, a 320 × 480 m slab of his mean paint under the map’s light, with a scorch and a hole) against the GLSL, in Chromium on SwiftShader: 48.3 dB, 0.00 % of pixels more than 16/255 off. Its own test builds it to WGSL: the marks are read once, for the colour and the roughness both.
- The galaxy (classic renderer): its fleet’s near cut, through `createModels({ plate })` and `imperialModel(…, { plate })`, and the flown Destroyer, at the map’s white (0.84, a gain of 1.95).
- The surface (node renderer): the flown hull and every `surfaceShip` (overhead, held aloft), at the site’s own white, its exposure by its sun over π (3 / π = 0.95 at a site’s defaults, a gain of 1.72).

Not seen on a real GPU or on the owner’s chip.
