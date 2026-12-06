# Scranton office rendering

The walkable office was compared on 5 December 2026. Each capture uses Chromium with software WebGL, an 848 × 511 viewport and a fixed camera. The high tier updates its shadow map on alternate frames. Calls and triangles come from the scene’s `renderer.info` after the cast has loaded and the camera has settled.

| Low-tier camera | Draw calls, before → after | Triangles, before → after |
| --- | ---: | ---: |
| Dwight’s desk | 160 → 159 | 212,592 → 216,760 |
| Bullpen partition | 215 → 212 | 340,621 → 345,565 |

In the isolated low-tier blind test at Dwight’s desk, mipmapped slat coverage reduced 752 triangles to 32 at the same three draws, including the rails. Looking through Michael’s partition no longer produces broad curved bands across his office.

For a matching capture, start Vite on port 5173, then run the following with an existing output directory. The default capture includes the HUD. `CLEAN=1` captures the game artwork.

```sh
W=848 H=511 CLEAN=1 OUT=/tmp/scranton CHROME=/usr/bin/chromium node scripts/office-shots.mjs high desks michael sales car lot
```
