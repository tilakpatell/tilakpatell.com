# The Star Destroyer’s galleries keep the paint’s level

On 2026-12-16, `claude/destroyer-galleries-level` gave `Service galleries` the paint layer’s level by the scene’s light, and nothing else of the layer (`src/lib/three/hullPaint.js`’s `SURFACE.level`; a material’s `uHsLayer` 0 in `hullSurface.js` and its node twin, `hullSurfaceNodes.js`).

Why: the owner’s 4K frames from his GPU (main 76efe0a052, 0.5 km) showed hundreds of hard-edged pure-black rectangles over the plating, read as holes or missing tiles, the strongest fault close up. They are the galleries’ instanced boxes (32,988 of them). Since #2816 the plating stands at his viewer’s level, gain 1.95 on the map, so his paint’s mean albedo of 0.26 reads about 0.47. The galleries were left at the file’s 0.12 (their map’s median 113 of 255 by the factor of 0.75), about two stops under the paint around them. In his viewer, both stood under one key.

Measured in software GL, on the map’s `plates` view at Ultra and 1280 × 720 (`scripts/destroyer-hull-measure.mjs`’s pose; pixels with no channel over 5 counted, the sky included):

- **Hiding the boxes:** 261,300 near-black pixels fall to 223,347.
- **Shadows are not it:** the boxes taking no shadow gives 256,622; nothing casting, 255,735.
- **The maps are not it:** the galleries’ colour and occlusion maps hold no texel under 10.
- **The fix:** the galleries at the paint’s gain take 255,297 to 227,427, clearing about three quarters of what the boxes drew.

The fields, plates, grime and marks are not drawn on the galleries: their positions are laid out in the hull’s metres, and the boxes are instanced. Their hue is the file’s. Not yet seen on a real GPU.
