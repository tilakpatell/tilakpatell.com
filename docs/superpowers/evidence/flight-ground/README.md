# The flight’s ground, before and after

The pictures and numbers behind the flight-ground lane’s changes (the owner, 2026-12-14: the ground of a generated planet to match Astra’s and go past it, on every level). Each section is one pull request. All of it is software GL (SwiftShader) in a container with no graphics chip: the pictures, draw calls, triangles and textures are real; a frame’s time is the software rasteriser’s, good for one run against another on the same machine and for nothing else. **No frame time here was taken on a real chip.**

Every pair is made by `scripts/flight-ground-shots.mjs` against two dev servers, the left of `main` and the right of the branch, the same planet, the same spot (`@day`: the sun a third of the way down), the page’s clock pinned (`FREEZE=1765700000000`), 1280 × 720:

```sh
OUT=lab/ground LABEL=after QUALITY=low FREEZE=1765700000000 node scripts/flight-ground-shots.mjs e:1,0:0:1@day --views low,foot,feet
```

## The Astra ground on every level (2026-12-14)

`main` at 8debe452 against `claude/flight-ground-every-level`. Selimo (`e:1,0:0:1`, a forest world). On `main` Low drew none of the Astra ground and Mid drew it without its scans; both now draw all of it, from the masters’ own mips.

Low, from 70 m: the bare palette, then the moss, soil and stone of the Astra patch.

![Low from 70 m: main, the branch](every-level-low-low.jpg)

Low, out of the walker’s eyes, looking down: green noise, then the forest floor’s scan at 512.

![Low at the walker’s feet: main, the branch](every-level-feet-low.jpg)

Mid, the same look down: the galaxy’s grass scan, then the forest floor’s scan at 1024 (the plant in the left frame is a kit plant that had come in for that run; the ground is the comparison).

![Mid at the walker’s feet: main, the branch](every-level-feet-mid.jpg)

What a level fetches for the ground, from the files (`ls -l public/astra/`):

| level | the pair | bytes, the heaviest pair |
| --- | --- | --- |
| High, Ultra | the 4096 masters, as before | 19,007,666 (the molten pair) |
| Mid, and any level by touch | `-md`, 1024 | 1,308,528 (the forest pair) |
| Low | `-sm`, 512 | 305,846 (the forest pair) |

The frame, `main` then the branch, the median of sixty frames, each run twice on an idle machine and the two agreeing to the millisecond:

| view | draw calls | triangles | textures | software GL, a frame |
| --- | --- | --- | --- | --- |
| Low, 70 m | 97 → 97 | 1,121,425 → 1,121,425 | 16 → 18 | 250 → 367 ms |
| Low, the feet | 41 → 40 | 978,948 → 971,640 | 16 → 18 | 167 → 417 ms |
| Mid, the feet | 49 → 49 | 1,535,374 → 1,535,374 | 30 → 36 | 300 → 717 ms |

So no draw call and no triangle is added; the cost is in the ground’s pixels: the scan’s nine reads a projection (three of the noise that turns each cell, six of the pair). Software GL makes a texture read far dearer against the rest of a frame than a graphics chip does, so the 2.4 to 2.5 times on the closest view is an upper bound of a kind, not a forecast. High and Ultra are as they were (the same maps, the same range): not shot again.

Not measured: any real chip. Owed: Low and Mid on an integrated chip and a tablet, walking, with `scripts/perf-probe.mjs`.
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
