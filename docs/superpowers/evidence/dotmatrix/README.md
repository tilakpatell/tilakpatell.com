# Dot Matrix’s gaming world: the evidence

The numbers behind [the design](../../specs/2026-12-15-dot-matrix-gaming-world-design.md)’s ground, measured 2026-12-15 on the cloud container (Node 22, software GL for the browser).

## The ground

| what | number | how |
| --- | --- | --- |
| Astra’s `terrainHeight` on the CPU | 16.7 µs a sample | 20,000 samples of `heightOf` on `u1:mw:0:2`, Node |
| relief over the pinned patch | 132 m (886–1,018 m over the sea) | a 9 × 9 survey of 400 places on Pelara, the gentlest land kept |
| detail finer than the grid | none: heights 4 m apart lie on a line to 1 cm | 17 samples along 64 m |
| the grid, carved and painted, with the far ring | 327 ms, 257 × 257 points and 129 × 129 | `makeGround` in `src/components/dotmatrix/ground/ground.js`, Node |

## The pictures

Taken at `/#/dot-matrix?gaming=1` with Playwright’s Chromium on SwiftShader, through the dev hook `window.__dmGaming__.set(view)`. The views: near the proving stone `{ x: 0, z: 0, yaw: 0.6, pitch: 0.3, dist: 30 }`, high over the patch `{ x: 0, z: 0, yaw: 0.9, pitch: 0.45, dist: 700 }`, and over the river `{ x: -500, z: -150, yaw: -0.4, pitch: 0.2, dist: 60 }`. What they showed: the four scans painted by slope and mask, the gravel path and plaza, the river’s sand banks, the stone’s contact shadow, and Astra’s ground to the horizon with no edge. The first run showed two faults that are now fixed. The ground was grey, because the scans are detail centred on one brightness, so each ground now has its own colour (`TINTS` in `ground/draw.js`). The patch also ended in the sky’s underside at 1.5 km, so a far ring, `farGrid` in `ground/patch.js`, now runs to the horizon.

Before: `/#/dot-matrix` is the island alone, unchanged by this work.
