# The sky in space: what was looked at

Taken on 2026-12-05 for lane S1 of `docs/superpowers/specs/2026-12-05-worlds-space-sky-free-roam-design.md` and `docs/decisions/2026-12-05-the-stars-are-the-places-own.md`, with `scripts/universe-check.mjs` and `scripts/galaxy-check.mjs` in headless Chromium, which draws in software (SwiftShader). No graphics chip saw any of this: the pictures say what is drawn and where, and the frame times compare only with each other.

“Before” is `main` at `70aeb7cf`, in a checkout of its own with its own dependencies; “after” is this branch. Both at 1280 × 720, the pace held at a step (`--level`). In every picture the before is on the left.

## The pictures

| file | what it shows |
| --- | --- |
| `home.webp` | `far-rim` and `above-core`, high tier. The band and the gas are where they were; the stars are other stars, with a few bright ones and some gold and blue among them. |
| `places.webp` | the sky’s own poses, top to bottom: `heartward`, `heart`, `region-edge`, `region-in`, `region-other`. |
| `stars.webp`, `stars-edge.webp` | a 300 × 220 piece of `region-in` and of `region-edge`, each pixel drawn as nine. Before, an even salt of white points; after, most faint, a few bright, with colour. |
| `stars-2x.webp` | a piece of `region-in` on a 2× screen (`--dpr 2`). Before, the band’s coarser stars are soft discs; after, points. |
| `low.webp`, `stars-low.webp` | the low tier at the step a weak chip settles on (`--level 3`), whole and a piece. |

## The numbers

Draw calls move by the map’s random traffic from run to run (a passing ship is two to sixteen), on both trees. The sky’s own draws are two on both (`--draws` at `region-edge`: the band’s sphere, 3,968 triangles, and one set of points, 12,000 on high).

| tier, step | pose | calls before | calls after | frame before, ms | frame after, ms |
| --- | --- | --- | --- | --- | --- |
| high, 0 | `far-rim` | 27 | 27 | 165.4 | 125.6 |
| high, 0 | `above-core` | 20 | 24 | 145.2 | 141.9 |
| high, 0 | `heartward` | 34 | 33 | 266.1 | 145.4 |
| high, 0 | `heart` | 33 | 28 | 237.7 | 160.3 |
| high, 0 | `region-edge` | 22 | 22 | 147.1 | 162.6 |
| high, 0 | `region-in` | 34 | 20 | 243.9 | 121.4 |
| high, 0 | `region-other` | 30 | 22 | 145.8 | 129.0 |
| low, 3 | `far-rim` | 38 | 38 | 166.9 | 147.1 |
| low, 3 | `region-in` | 31 | 31 | 143.6 | 155.1 |
| high, 0, 2× | `region-in` | 33 | 33 | 900.5, 884.0 | 886.7 |

The frames move by a tenth and more from run to run in software with other work on the machine (the same tree’s `far-rim` read 148.7 and 125.6 an hour apart), and a frame with traffic in it is dearer. Nothing here is dearer after than before beyond that.

The galaxy (`galaxy-check.mjs space`, high): Tatooine 46 calls and 57,574 triangles, Coruscant 43 and 62,984, Ilum 46 and 57,576, on both trees.

## A cruise

A probe put the ship on along its heading at `heartward` by a hop under a leap, so the sky is made again in the open, timed every frame after it and counted every strip of a cube drawn.

| | frames at rest, ms | worst frame after a hop, ms | what was drawn |
| --- | --- | --- | --- |
| `main`, a 59,000-unit hop | 490 mean, 646 worst | 1,836 | six whole faces of gas, 1,270 to 1,836 each |
| this branch, the same hop | 435 mean, 558 worst | 797 | 72 strips of gas, then 48 of the band |
| this branch, three 1,600-unit hops | 466 mean, 694 worst | 843, 685, 657 | 72 and 48 a hop |

A frame that draws a strip of the band is not told from one at rest. A shot taken part way through a making and one taken after it differ only where the ship, the generated stars and the live stars’ own slide differ: no edge at a face or a strip, at a hop forty times the step a cruise takes.

## What this does not show

- A real graphics chip or a phone: the cost of a strip, the stars’ slide on a cruise as the eye sees it, the jump’s hold.
- The galaxy’s sky is not changed, so its pictures are not here; `twin-parity galaxy:sky:` holds it to its twin as before, 48.7 to 51.6 dB.
