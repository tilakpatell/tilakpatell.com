# The one-shot descent: before and after

The dive from the universe map onto a generated planet, filmed on 2026-12-14 with `node scripts/descent-film.mjs` in software GL (swiftshader), 1280 × 800. Before is `82c18876`, the commit the work started from; after is the branch merged as #2450 ([the decision](../../decisions/2026-12-14-a-generated-planet-is-come-down-onto-in-one-shot.md)). The film picks the nearest rocky planet, which differed between the runs (Beva before, its neighbour after), so the pairs match the moment of the descent, not the planet or the camera.

| pair | before | after | what to look at |
| --- | --- | --- | --- |
| the dive, about 4 s in | `dive-before.jpg` | `dive-after.jpg` | the ship in its planet’s air |
| the wait | `wait-before.jpg` (21 s) | `wait-after.jpg` (11 s) | before, the loading card, up from 8 s to 52 s; after, the ship held in the planet’s cloud, no card in any look |
| the ground | `ground-before.jpg` (57.5 s) | `ground-after.jpg` (18.6 s) | the flight drawing: 57.5 s after the air took the ship before, 18.6 s after |

Before, the flight’s own way in played once the card went; after, in software GL, it gave up on its 4 s and the ship was flying as the cloud cleared (the universe hand-off’s “Left”).
