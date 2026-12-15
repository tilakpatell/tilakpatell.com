# Deep space: the nebulae’s march

The pictures and numbers behind the deep-space lane’s pull requests, the newest at the end. Every picture is 1280 × 720 from headless Chromium drawing in software GL (this lane had no GPU), so a time here compares only with the other times here and a run repeats to about a tenth.

## The nebulae marched in Astra’s steps (2026-12-14)

`before` is `main` at `af4f52e4`, `after` the branch `claude/deep-space-nebula-march`, the same pose and the same held clock, by `node scripts/nebula-look.mjs --quality <high|low> --radii 2,1.3 --frames 2` (the Cradle, a nursery) and `--nebula veil --radii 3.6 --inside no` (the Veil, a remnant’s shell).

| view | High | Low | what to look at |
| --- | --- | --- | --- |
| the Cradle whole, from two radii | `nebula-cradle-whole-before.jpg`, `-after.jpg` | `nebula-cradle-whole-low-before.jpg`, `-low-after.jpg` | Low was a green haze with slanted lines across it and is now the cloud High draws. On High the dark lanes are shadows now, cast away from the stars inside, and the gas is in threads |
| the Cradle close, from 1.3 radii | `nebula-cradle-close-before.jpg`, `-after.jpg` | `nebula-cradle-close-low-before.jpg`, `-low-after.jpg` | at the pixel, `main` has a cross-hatch weave over all the gas, and its thin bright lines are the 32 steps’ slices; after, the threads are sheets of the gas itself, and stay put as the eye moves |
| inside the Cradle | `nebula-cradle-inside-before.jpg`, `-after.jpg` | `nebula-cradle-inside-low-before.jpg`, `-low-after.jpg` | the threads round the ship, teal in the cavity and cream at the fronts; on Low the gas has its lit fronts for the first time |
| the Veil’s shell, from 3.6 radii | `nebula-veil-shell-before.jpg`, `-after.jpg` | `nebula-veil-shell-low-before.jpg`, `-low-after.jpg` | filaments in the shell’s rim; the holes in it have harder edges |

Low beside Ultra, the same camera, for the owner’s rule that every level shows Ultra’s picture: `nebula-cradle-close-low.jpg` and `nebula-cradle-close-ultra.jpg` (1.3 radii), `nebula-cradle-far-low.jpg` and `nebula-cradle-far-ultra.jpg` (four radii). The same cloud, colours and threads; Low is blockier, its target under a third of the frame each way.

A frame’s milliseconds with the nebulae shown less the same frame with them hidden, `main` then the branch:

| view | High | Low |
| --- | --- | --- |
| the Cradle from two radii | 1,957 → 2,302 | 305 → 294 |
| the Cradle from 1.3 radii | 2,310 → 2,518 | 235 → 365 |
| inside the Cradle | 5,254 → 5,829 | 665 → 758 |
| the Veil from 3.6 radii | 561 → 500 | 58 → 82 |

Ultra, the branch only: the Cradle from 1.3 radii 3,704, from four radii 968.

What each level marches a near cloud in, `main` then the branch, beside Astra (`tilakpatell/astra-universe` at `a9405ee`):

| | Astra | Low | Mid | High | Ultra |
| --- | --- | --- | --- | --- | --- |
| steps through a near cloud (`nebula.js:97`) | 51 to 146 by quality (146 at 1, 107 at its Auto’s 0.59, 72 at its Eco’s 0.22) | 12 → 36 | 20 → 107 | 32 → 146 | 32 → 146 |
| their spacing (`nebula.js:108`) | cubic, packed at the heart | even → Astra’s | even → Astra’s | even → Astra’s | even → Astra’s |
| steps from a star to the eye (`nebula.js:152`) | 24 | none → 24 | 12 → 24 | 12 → 24 | 12 → 24 |
| the gas (`nebula.js:49`) | ionisation fronts | a plain cloud → Astra’s | Astra’s | Astra’s | Astra’s |
| steps toward the lighting star, for shadows | none | none → 1 | none → 2 | none → 2 | none → 4 |
| threads in the gas | none | none → two fifths of its light, in sheets | the same | the same | the same |
| the share of the frame’s pixels a near cloud is marched at, each way | 1 | 1 → 0.3 | 1 → 0.36 near, 0.5 whole | 1 → 0.37 near, 0.55 whole | 1 → 0.6 near, 0.8 whole |

Not closed by this: Astra’s 3,480 stars in a cloud (the map shows 16 to 96), Astra’s steps for every cloud in view (only the nearest one or two have them), and Low’s 36 steps against Astra’s least, 72. Not shot: Mid; the map beside Astra’s own page; a photograph of a real nebula beside it.

`node scripts/nebula-check.mjs --quality high`: parallax 150.4 px against 148 predicted (`main` 149.2; the check allows 14.8), roll 30° of 30°, inside 0.995. The check lets the sky settle after each pose before it shoots: without that it read 162.9 on this branch and 147.1 on `main`, the sky’s own gas arriving between a measure’s two shots and this cloud’s darker rim entering the difference on one side.

## Flying into the gas: no edge, no wash (2026-12-15)

The owner: “Going near and inside the nebula gases causes a few bugs visually”. `before` is `claude/deep-space-nebula-march` at `4b25cbff`, `after` the branch `claude/deep-space-nebula-faults`, the Cradle flown into along one line by `node scripts/nebula-look.mjs --quality <high|low> --radii 1.2,1.05,0.97,0.85,0.6,0.3 --frames 1`.

| view | High | Low | what to look at |
| --- | --- | --- | --- |
| just inside the edge, 0.85 radii | `nebula-edge-before.jpg`, `-after.jpg` | `nebula-edge-low-before.jpg`, `-low-after.jpg` | before, a milky white wash over the left of the frame and the gas gone flat under it: the fog’s layers round the ship. After, the same threads as from outside |
| near the heart, 0.3 radii | `nebula-heart-before.jpg`, `-after.jpg` | `nebula-heart-low-before.jpg`, `-low-after.jpg` | the march from the eye: threads near and far, the dust lanes and the stars behind showing through the glowing gas |

What was found, flying the edge and the inside at High and Low, and what became of it:

1. Inside, the near gas was the fog’s two to six flat layers: a milky wash from 0.85 radii in. The fog is gone; the march starts at the eye.
2. The march started at the fog’s end, and the gas beyond it was drawn half as thick: a jump as the camera crossed in. Gone with the fog.
3. The march never read the scene’s depth: a ship or a rock in a cloud was veiled by the whole chord. A slot’s rays now end at the frame target’s depth.
4. Without the fog, the inside turned pale: the march coupled the gas’s glow to its opacity (a thick gas saturates to its own colour) and made it 2.6 times as opaque as Astra’s. The ionised forms now take Astra’s light, which is the physics: the gas glows by its density, hides almost nothing (0.27 a unit), and the dust hides (3.4).
5. Even so, inside a cloud the gas glows from every side and the tone curve went white. The eye adapts to the glow round it (`rules.js`’s `adaptGain`, by the gas’s column averaged over the sky): unchanged far off, a half at the heart.
6. A slot changed size at one step count: now smoothly.
7. Still open (the hand-off): Low’s 32-cubed volume shows its texel grid as fine hatching; a nursery’s embedded clusters draw as grainy purple patches; forms 3 and 4 keep the old light.

`scripts/nebula-check.mjs` has a fourth measure, `edge`: the Cradle flown into from 1.04 radii to 0.76 in even steps, failing if one step changes the picture more than one and a half times the middle step. On Low (mean luminance change a step, of 255): before, 16.3, 12.8, 18.3, 10.7, 10.6, 10.5, 10.2, the jump at 0.96 to 0.92 radii 1.72 times the middle step (fails); after, 17.3, 13.5, 14.0, 14.0, 14.8, 14.6, 15.2, the most 1.18 times it (passes). Parallax, roll and inside pass on both.

A frame’s milliseconds with the nebulae shown less the same with them hidden, before then after (the fog’s draw gone, the near steps the same):

| view | High | Low |
| --- | --- | --- |
| 0.85 radii | 5,277 → 4,596 | 674 → 511 |
| 0.3 radii | 5,162 → 4,587 | 696 → 482 |
| inside (the in-nebula pose) | 5,225 → 4,492 | 775 → 517 |
