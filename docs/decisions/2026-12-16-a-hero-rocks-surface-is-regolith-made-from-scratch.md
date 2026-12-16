# A hero rock's surface is regolith made from scratch

## Context

The owner, 2026-12-16, through the orchestrator: photoreal, "like AAA games"; "rip apart the current stuff and see from scratch vs adding to current and compare to see what's best". The belt's hero rocks are measured shapes (Eros, Itokawa, Bennu and a generated fragment, `heroRocks.js`) with baked normal and occlusion maps, lit by an airless law (Lunar-Lambert with Hapke's opposition surge at the S-type's numbers, `lib/three/airless.js`). Over them `rock.js`'s shader laid finer cracks (thin dark lines where a noise crossed nought) and grit. The airless law is physics and stays. The surface on top was the open question.

Two ways, drawn side by side on the same rocks in the same light (`scripts/rock-look-compare.mjs` at commit `21c5dc1ca`, software GL, Low; the key light right, #3043):

- **Adding to the current.** The noise's cracks and grit over the baked maps.
- **From scratch.** `rockHook`'s `regolith`: what the missions' close pictures of small bodies show. Craters at three scales with power-law sizes, each a bowl a fifth as deep as it is wide with a raised rim, the newest few brighter inside (fresh rock not yet weathered). Boulders lying on it. The colour all but even. No cracks.

Measured on the rock where it sits in the frame (0 to 255, sRGB): mean, 95th percentile, surface detail (the mean step to the next pixel).

| view | current | from scratch |
| --- | --- | --- |
| plain rock, front-lit | 26.4 / 45 / 2.68 | 26.2 / 45 / 2.61 |
| plain rock, 60° phase | 27.1 / 50 / 2.68 | 26.8 / 50 / 2.60 |
| boulder, 60° phase | 59.5 / 104 / 4.34 | 59.6 / 105 / 4.28 |

The two match in light and in the amount of detail, within 3%. They differ in what the detail is. The current one draws a painted dark line across a plain rock, and an even "orange peel" of bumps at 60°. No asteroid photograph has either. The from-scratch one draws crater bowls with lit rims you can pick out one by one on the boulder, and craters with smoother ground between on the plain rock, as the pictures of Itokawa, Eros and Bennu show.

## Decision

A hero rock wears the regolith (`heroMaterial`, every level, the belt's and a meteor storm's). The noise's pits, cracks and grit are not drawn on hero rocks. The pushed shapes that stand in until the hero files come keep the current surface, as they are seen for a second at most (#3019).

## Consequences

- The surface reads as a small body's, not as a lump of painted stone.
- A pixel of a close hero rock costs three octaves of a 27-cell crater search and one of boulders, against the noise's two lookups. Each octave is skipped once its craters are under a couple of pixels, so a far rock pays nothing for it. The cost on a graphics chip is not measured yet: the owner's desktop draws it (a PICTURE REQUEST on #2900).
- The development key that switched between the two for the comparison, and the comparison script, are gone with the choice. The script is at `21c5dc1ca` to run again.

## Revisit when

The desktop's frame times show the crater search over budget on Low, or a look at Ultra on a graphics chip shows the craters tiling or sparkling.
