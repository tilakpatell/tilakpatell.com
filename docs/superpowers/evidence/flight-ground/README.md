# The flight’s ground, before and after pull request #2438

The pictures for “Astra terrain stays covered, grass grows and Ultra keeps its detail in flight” (2026-12-14, pull request #2438, [the record](../../landed/universe.md); what is left is in [the endless universe’s hand-off](../../HANDOFF-endless-universe.md), “Flight ground and rocks”).

## The pictures

Each pair is the same route, the same step of the same script and the same level (High, 1280 × 720). “Before” is `main` at `5693db7b`, the commit ahead of the merge; “after” is the merge commit, `d0fd7e50`. Software rendering (Chromium on SwiftShader), so the light and the edges are the software’s, not a chip’s.

| pair | what to look at |
| --- | --- |
| [selimo-fly-before.jpg](selimo-fly-before.jpg), [selimo-fly-after.jpg](selimo-fly-after.jpg) | `/fly/e:1,0:0:1`, 45 s into the flight. Before, the ground ends a few hundred metres out and the rest of the world is missing: 48 tiles drawn, 110 wanted tiles uncovered. After, 167 tiles reach the horizon with none uncovered, and the forest stands: 4,043 trees, rocks and plants placed against 341. |
| [selimo-landed-before.jpg](selimo-landed-before.jpg), [selimo-landed-after.jpg](selimo-landed-after.jpg) | The same flight set down. Before, 83 tiles still uncovered. After, none, and the hills carry on behind the trees. |
| [selimo-walk-before.jpg](selimo-walk-before.jpg), [selimo-walk-after.jpg](selimo-walk-after.jpg) | On foot beside the ship. Before, a painted lawn with a few flowers. After, 230 clumps of grass blades near the walker and 952 further out, and the woodland trees with their bark. |
| [vaemalo-fly-after.jpg](vaemalo-fly-after.jpg), [vaemalo-walk-after.jpg](vaemalo-walk-after.jpg) | `/fly/e:1,0:0:6`. There is no “before” to show: on `main` this flight stopped at its loading cover with a shader that could not compile (a camp’s fire gave the classic renderer a node material). After, it flies and lands, with the strata scans on the ground under the walker. |

What got worse: the frame draws more. At Selimo the flight went from 59 draw calls and 2.16 million triangles to 110 and 2.94 million, and on foot from 72 and 2.64 million to 121 and 3.30 million. Frame times on a real chip are owed (the hand-off’s line). On High a tile or two at the far edge was uncovered for a few software frames while the ship moved (2 at most, against 176 before). The walker in the pictures is its stand-in capsule: the figure’s shaders had not finished compiling in software.

Made by a Playwright script that opens `/?quality=high#/fly/<route>`, waits for the flight to come on, waits 45 s, calls `window.__FLIGHT__.landing.land()`, then `.out()`, with a screenshot and `window.__FLIGHT__.stats()` at each step, against `npx vite` on each commit.
