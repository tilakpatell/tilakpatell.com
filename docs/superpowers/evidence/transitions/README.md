# Transitions: what a frame costs through a jump

The lane's measurements of the tunnels: hyperspace, the great portals' crossings, the jump in and out. Each file beside this one is a dated run.

## 2026-12-16: the map's jump and the Star Wars gate, Low, an X-wing, software GL

`node scripts/tunnel-cost.mjs jump low xwing` and `... gate low xwing` against the dev server (`npx vite --port 5199 --strictPort --host 127.0.0.1`), on `main` (675faa2b) and on `claude/transitions-tunnel-cost`. SwiftShader draws a frame in about a second, so the times are only good for finding the stalls; the draw counts hold on any chip.

**The map's jump (to the Star Wars sector).** Every frame under the overlay drew the map: 95 to 158 draw calls a frame in the dark, against 2 to 8 for the overlay's own tunnel, glow, streaks and flash.

| | frames under the overlay | frames the page drew | page draws | overlay draws |
| --- | --- | --- | --- | --- |
| main | 33 | 33 | 2,660 | 91 |
| branch (a counter of its own, since replaced by main's `unseen`, which does the same) | 23 | 18 | 1,318 | 61 |

On the branch, the frames in the dark draw the map on the first beat and every fourth after that (0 draws on the rest). The frames once the tunnel opens draw it whole.

**The gate's crossing (main).** The page under it barely draws (4 of 304 frames: the map stops for its portal shot). The overlay is the work: 85 draw calls a frame on average and up to 235 while the fire is on (the ride ship, the traffic, the TIEs and their bolts), 25,779 in all. The worst frames:

| frame | ms | the page then | page draws | overlay draws |
| --- | --- | --- | --- | --- |
| 1 | 5,033 | `#/universe` | 42 | 0 |
| 3 | 1,333 | `#/galaxy` | 41 | 0 |
| 2 | 1,183 | `#/galaxy` | 41 | 0 |
| 126 | 1,250 | `#/galaxy/tatooine` | 0 | 19 |
| 175 | 1,233 | `#/galaxy/tatooine` | 0 | 204 |

The longest stall is as the crossing starts, before the overlay has drawn: the page has gone over to the galaxy, and its building holds the main thread. Two more come under the tunnel as Tatooine loads. On a real chip these are the hitches a visitor feels. The draw count is not.

## What is next

- The galaxy's start under a crossing: spread its synchronous building over frames, or begin it before the crossing (`load.js`'s warm-up), so the first frames of the portal are not held.
- A run on the owner's desktop of the same two, at High and Ultra, for real frame times.
