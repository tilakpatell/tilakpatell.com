# The engines from scratch, against the bank: the hybrid kept

2026-12-16, `claude/engines-scratch-compare`. The owner: build from scratch as well as adding to what is there, compare the two, and keep whichever is best. For the engines, the current way is the bank (`lib/three/engineBank.js`: the glow on each nozzle's own faces, one shader light a nozzle that skips the bell's own inside). The from-scratch way is `scripts/preview/engineScratch.js`: each nozzle a real three.js spot light set just aft of its mouth and turned back onto the ship, and a short glowing volume in the mouth sized to the nozzle, its hue kept and capped under white. Both draw the same nozzle tables on the owner's own model files; `scripts/preview/engines.html?renderer=scratch` (and `RENDERER=scratch` for `scripts/engine-shots.mjs`) draws the scratch one in place of the bank's glow and light.

First numbers (software drawing, 640 × 360, close view, the first bell, `LIGHT_SCALE` 1.5):

| ship | state | centre, bank / scratch | hull beside, bank / scratch |
| --- | --- | --- | --- |
| X-wing | idle | 0.06 / 0.08 | 0.003 / 0.22 |
| X-wing | cruise | 0.49 / 0.27 | 0.046 / 0.47 |
| X-wing | boost | 0.77 / 0.45 | 0.12 / 0.58 |
| Destroyer | idle | 0.12 / 0.91 | 0.001 / 0.86 |
| Destroyer | boost | 0.92 / 0.99 | 0.061 / 0.96 |

What they say so far:
- The scratch lights put far more light on the hull beside the engines: what the owner's GPU found missing on all eight ships.
- But a real light set aft of the mouth shines into its own bell, and three.js's lights cannot leave the bell's inside out without a shadow map, so the bell's wall loses its fall from throat to rim, and on the Destroyer (seven big bells close together) everything saturates at any strength tried (0.3 to 60). The bank's shader light skips the inside, which is why its bells fall off properly.

The hybrid, measured (`renderer=hybrid`, the bank's glow with its light on the hull six times as strong), then made the bank's own (`engineBank.js`'s `LIGHT_K` 14 to 84; the Falcon's grille, flush in its hull, at 0.12 through the bank's new `light` option (a third before the light went as the thrust, #3020), since at the full strength the plating beside it bloomed):

| ship | state | centre | hull beside, bank → hybrid | faults, bank → hybrid |
| --- | --- | --- | --- | --- |
| Destroyer | cruise | 0.75 (same) | 0.015 → 0.155 | 3 → 1 |
| Destroyer | boost | 0.92 (same) | 0.061 → 0.368 | |
| X-wing | cruise | 0.49 (same) | 0.046 → 0.085 | 1 → 1 |
| X-wing | boost | 0.77 (same) | 0.122 → 0.205 | |
| Falcon | boost | (same) | 0.108 → 0.166 | 7 → 7 |

Kept: the hybrid. The bank's glow keeps each bell's fall from throat to rim, its light skips the bell's own inside, and the hull beside each engine now takes light the way a real light gave it. The scratch renderer (`scripts/preview/engineScratch.js`, a tool of the stage, not in the site's code) stays as the stage's `renderer=scratch` for a later comparison; the site does not use it.

Left: a cone or shadow for the scratch light (not needed while the hybrid wins); the pair on the owner's GPU (a PICTURE REQUEST on #2900); the hull at idle is still dim (0.009 beside the Destroyer's bells), as an idle engine should be dim.
