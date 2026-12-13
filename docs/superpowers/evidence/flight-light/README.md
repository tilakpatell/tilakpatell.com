# The planet flight’s light: before and after

Hoth (ice) and Mustafar (lava) at `tp-quality` high, 1440 × 900, Playwright’s Chromium on SwiftShader, from the same four poses (`low`: 30 m up, side-lit; `high`: 160 m up, looking down across the sun; `back`: 60 m up, the sun behind; `skim`: 8 m up, the sun behind and to one side), 2026-12-13. The full pictures are not committed (over 1 MB each); three pairs are, before on the left and after on the right, shrunk to WebP: `hoth-skim.webp`, `mustafar-skim.webp`, `hoth-high.webp`. The numbers are `renderer.info` a frame, read after each shot. No frame time here is a real chip’s.

Made by a scratch script that sets `window.__FLIGHT__.ship` to each pose and, after, `window.__FLIGHT__.pinLight(true)` (software GL is too slow for the ladder to keep the shadows).

## Numbers

`renderer.info` a frame (draw calls, triangles), the exposure, and after, the light’s state. High’s row (`src/lib/budgets.js`): 700 calls, 3 M triangles. The ship worn differs between the runs (the visit picks it), so the triangles differ by its model too.

| pose | before: calls, triangles, exposure | after: calls, triangles, exposure |
| --- | --- | --- |
| Hoth low | 92, 0.90 M, 1.40 | 107, 1.08 M, 1.01 |
| Hoth high | 84, 0.89 M, 1.40 | 104, 1.11 M, 1.01 |
| Hoth back | 89, 0.94 M, 1.40 | 107, 1.14 M, 1.01 |
| Hoth skim | 85, 0.89 M, 1.40 | 101, 1.09 M, 1.01 |
| Mustafar low | 94, 0.78 M, 1.40 | 107, 0.94 M, 1.40 |
| Mustafar high | 81, 0.75 M, 1.40 | 94, 0.91 M, 1.40 |
| Mustafar back | 85, 0.78 M, 1.40 | 97, 0.94 M, 1.40 |
| Mustafar skim | 84, 0.78 M, 1.40 | 94, 0.91 M, 1.40 |

After: a 2,048 shadow map, 120 m each way; Hoth 280 casters, Mustafar 215; the environment’s gain 0.78 on Hoth and 2 (the cap) on Mustafar, where the sky light keeps the rest. The shadow pass adds 10 to 20 calls and about 0.2 M triangles (the clutter’s pools, drawn whole).

## What the pictures show

- **Hoth.** Before: snow lit evenly near white, the shade a flat lilac, the ship with nothing under it. After: the drifts’ lee sides and the ground under ridges in the land’s own shade, with edges; the Falcon’s shadow on the snow beside it at 8 m; the ice spires’ long shadows under an 11° sun; the snow metered down from 1.4 to 1.01, so its lit side keeps its gradient.
- **Mustafar.** Before: the slopes lit alike whichever way they face. After: a ridge’s shadow across the near ground, the hull warmed by the red sky. The first try let the dome carry all the ambient (a gain of 8) and flooded the ship pink; the gain is now capped at 2 and the sky light keeps the rest.
- Owed: frame times on a real chip (`scripts/perf-probe.mjs`).
