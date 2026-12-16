# The engines from scratch, against the bank

2026-12-16, `claude/engines-scratch-compare`. The owner: build from scratch as well as adding to what is there, compare the two, and keep whichever is best. For the engines, the current way is the bank (`lib/three/engineBank.js`: the glow on each nozzle's own faces, one shader light a nozzle that skips the bell's own inside). The from-scratch way is `lib/three/engineScratch.js`: each nozzle a real three.js spot light set just aft of its mouth and turned back onto the ship, and a short glowing volume in the mouth sized to the nozzle, its hue kept and capped under white. Both draw the same nozzle tables on the owner's own model files; `scripts/preview/engines.html?renderer=scratch` (and `RENDERER=scratch` for `scripts/engine-shots.mjs`) draws the scratch one in place of the bank's glow and light.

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

Left, in order:
1. Give each scratch light a shadow map (or a cone that starts past the lip) so it leaves its own bell out, then measure again on all eight flown ships.
2. Try the hybrid: the bank's glow with the scratch light's reach and strength on the hull.
3. Ask the owner's desktop session for the pair from the same cameras (a PICTURE REQUEST on #2900), and keep whichever is best.
