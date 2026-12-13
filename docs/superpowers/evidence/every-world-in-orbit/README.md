# Every world in orbit: the numbers

The draw calls and triangles for `docs/decisions/2026-12-06-every-world-goes-round-a-sun.md`, taken 2026-12-06. `scripts/universe-check.mjs --quality high --frames 3`, headless Chromium drawing in software (SwiftShader), 1280 × 720. The before is `main` at 906c1a0c; the after is this branch. Frame times are slow here and relative. Calls and triangles are one frame’s, with the traffic passing, so two runs of one tree can differ by a few calls.

## Every pose, the worlds where they are at one time

`--at 1800000000`: a world that goes round is drawn where it is then, and the pose is worked out from there. On `main` six worlds went round; here all 32 do, so a pose at a world that was held now looks at it from where it is on its ring, against another part of the sky.

| pose | before: calls, triangles | after |
| --- | --- | --- |
| overview | 101, 583,269 | 83, 581,826 |
| rickmorty | 42, 144,649 | 41, 144,475 |
| gaming | 42, 123,991 | 41, 123,973 |
| middleearth | 38, 142,923 | 38, 142,927 |
| chorus | 35, 77,626 | 26, 76,712 |
| wanderer | 33, 87,666 | 37, 95,116 |
| veil-side | 26, 63,618 | 22, 59,948 |
| schism | 37, 72,425 | 37, 72,245 |

The overview again: 80 calls and 575,908 triangles before, 77 and 578,156 after. The draws that differ (`--draws`) are the traffic (a shuttle before, a TIE bomber after) and one far mesh fewer. The picture has the same sun, belt and giants, the giants elsewhere on their rings. The phone outside the home system is turned another way: it turns by the scene’s own seconds, not the worlds’ clock (`phone.js`).

## The two that went up

**At their laid places** (`--at` left off: every world where it was laid), with `--draws`:

- Middle-earth: 38 calls before and after; 142,923 and 142,925 triangles. Every draw is the same: 43 draws and 145,971 triangles summed on both. The 2 between the totals are two counted frames.
- The Wanderer: 31 calls before, 54 after; 87,758 and 92,699 triangles. The difference is the bloom and the traffic:
  - The bloom is the lens’s chain, 13 passes. The pace dropped it on `main`’s run while frames ran long (`post.js`’s `lite`) and kept it on this one.
  - The traffic was an interceptor before, three X-wings after, with their engines and exhausts.
  - Without them, 28 calls on both; 84,539 and 84,541 triangles.

**The Wanderer at 1,800,000,000 s**, three more runs:

- Before: 29 calls twice; 84,820 and 84,806 triangles.
- After: 29, 33 and 33 calls; 91,484, 94,288 and 95,128 triangles.

Every draw of 2,000 triangles or more was recorded by its place on the map, on both trees. The world (12,096 and 7,520 triangles), the ship (11,076 and 27,429) and the sky round them are the same draws on both, at the world’s new place: [29,454, −700, −27,014] against [−5,400, −700, −39,600] where it was laid. What the after adds is:

- three meshes at the home sun’s own place (4,160, 2,640 and 3,200 triangles), 40,000 off and in view from where the world now is, where they are out of view from its laid place;
- a freighter passing (2,944).

Nothing of the world is left behind or drawn twice.

## Not a measure

`--at none` is read as a number, so it held the worlds at a time that is not one (NaN), and every pose on the branch drew a blank canvas. It now means the laid places, as the script’s own comment says.
