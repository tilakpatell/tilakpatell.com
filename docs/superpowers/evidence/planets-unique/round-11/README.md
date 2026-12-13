# No two generated planets alike, round 11: no hole in the ground

Lane P1’s eleventh round, 2026-12-13, with the flying lane’s yes on `groundCore.js`. Every picture is headless software GL’s (SwiftShader), so its timings are relative only. Every count here is exact.

## What the lighter patch on the open sea was

Round ten’s pictures showed, in some loads and not others, a lighter, hard-edged four-sided patch on the open sea beside Sturkskudro’s beach (`e:2,3:7:0@35.5493,-150.3435`, the `out` view). It is a hole in the ground, not a seabed:

- **No ground under the patch.** A probe of every ground leaf under the patch’s pixels found one square, leaf `5:-1:0` (x −512…0, z 0…512), with no mesh at all, shown or hidden, in every load that showed the patch: r13, r15, r17 and r18 to r20. A ray through the patch, hidden meshes included, met the water and then the sky. Through the clear sea (opacity 0.86) a bit of the sky shows there: the lighter quad. The patch against the sea beside it read (47, 102, 141) against (43, 95, 128).
- **Ground there when the patch isn’t.** In the loads without it (r12, r14, r16), `5:-1:0` was there, its seabed 7 to 102 m deep. The ground under the rest of the patch was the same in every load.
- **Why it came and went.** The shot jumps the ship about 1.2 km from where it came down and shoots a few seconds later, with the ground still streaming: 6 leaves flying, 6 waiting to be made, none failed. That square was wanted at the finest depth before the jump and at depth 5 after it, and no leaf had ever been drawn over it. `stream.js` keeps an old leaf drawn until its replacement is in, but there was none to keep. Waiting for the stream to settle (3.4 to 6.7 s after the jump), all four loads had `5:-1:0` and no patch: (41, 92, 125) against (41, 92, 125).
- **In play.** Steady flight never opens a hole: ahead of the ship the ground is always under an older, coarser leaf, drawn until its replacement comes. Arrival does open them: the first frame waits for one leaf (`firstGround.js`, at most 3 s), and the rest stream in on screen. A respawn keeps x and z, so it opens none.

[patch-mid.jpg](patch-mid.jpg): a load with the hole (left) and one after the stream settled (right).

## What changed

- **The ship’s own ground first.** The leaf under the ship and the whole squares a depth up that it and the eight round it lie in, up to 16 leaves, are asked ahead of everything (`groundCore.js`). The ship’s cell comes first, and they go first in the worker pool.
- **Covers for ground nothing has drawn yet** (`stream.js`’s `cover`, `COVER` 3: 2 km squares). Where a whole square has nothing loaded under or over it and a wanted leaf finer than it is out, that square’s leaf is asked ahead of the rest. Where the 2 km square would lie over the ship’s own ground, the finest square over the leaf that doesn’t is asked; where none would do, the leaf itself is asked early. At most two are flying at once.
- **A cover is a stale parent.** It is drawn until every wanted leaf under it is in, then dropped, never with a leaf under it at the same time. It is refused if anything under it came first, and never stood on: the ship’s height and the landing read the real ground or none (`heightUnder`, `depthUnder`).
- **The checks.** `stats()` gives `holes` (wanted leaves with nothing drawn over their ground) and `under`. `flight-shore-shot.mjs` and `flight-sky-shot.mjs` wait for the ground to settle before each shot, at most two minutes, and say so if it doesn’t.

## The arrival, measured

The same pinned arrival (`?at=35.5493,-150.3435`, mid, 1280 × 720, the page’s clock pinned), timed from the first frame. Main’s behaviour is this branch with the cover off and nothing asked first: `stream.js` is then as on main.

| | holes gone | the ground under the ship drawn | the stream settled | mean frame, arriving | mean frame, settled |
| --- | --- | --- | --- | --- | --- |
| main’s | 66.1 / 66.6 / 67.0 s | 46.9 / 47.4 / 47.8 s | 66.1 / 66.6 / 67.0 s | 178.3 / 179.6 / 179.7 ms | 240.9 ms, 99 calls, 1,355,859 triangles |
| coarse first | 34.3 / 34.5 / 34.5 s | from the first frame | 70.2 / 70.3 / 70.3 s | 190.9 ms | 243.7 ms, 98 calls, 1,353,627 triangles |

- **Holes.** Half the time to none. In the samples, main still has 65 holes at 20 s and 40 at 31 s; coarse first has 22 at 21 s and 12 at 30 s.
- **The ground under the ship.** In at once, where main’s comes last (its order is coarse to fine).
- **Settling.** About 3.5 s more for the whole stream: the covers’ own making.
- **The frame.** Arriving costs 7 % more, because the ground is drawn instead of missing. Once settled the two are the same; the covers are gone by then.
- **Two orders tried and left.** Covers alone, the ship’s ground in its turn, closed the holes at 22.3 s but drew the ground under the ship 7 s later than main (52.6 and 52.9 s against 45.5 and 45.8). The ship’s ground first with no cover over its square left 15 holes at 30 s.

[arrival-mid.jpg](arrival-mid.jpg): main’s arrival (left) and coarse first (right), at 10, 20 and 30 s. At 10 s main has no coast where coarse first draws it.

The two arrival frame means of 331 ms in the first set came from the shots being taken during the timing (a screenshot holds the page). They aren’t in the table; the run without shots gave 190.9 against 178.3.

## Tests

- **`stream.test.js`.** The covers are asked first and are a handful for the whole view. No square of the view is a hole once the coarse level is in, before any finer leaf; without the covers the fine ground round the ship still is. A cover is never shown with a leaf under it, and it is gone once they are all in. None is asked where ground is in, and one its leaves beat is refused.
- **`groundCore.test.js`.** The ship’s own ground is asked first, the ship’s cell first, ahead in the pool; then the covers, ahead too and made as `leavesFor` makes them; then the rest coarse to fine at their depth. No hole once the first level is in, with the ship standing on its own ground, a cover’s ground never stood on, and every leaf in at the end.
- **`module.test.js`.** The first ground asked is the ship’s own. The crash rule’s test puts the ship half the clearance up rather than 2.5 of the 3 m: the ground first in under it is now the finest, which falls half a metre over the 4 m the step carries it.
