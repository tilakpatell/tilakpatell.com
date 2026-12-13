# Evidence: a home station’s light (lane F3)

What was looked at and measured for [the design](../../specs/2026-12-13-home-stations-lived-in-design.md)’s part D on 2026-12-13, at Experience, by `node scripts/home-inside-check.mjs --station experience --quality <level>` (after: with `--at "-4.4,-17.3,1.2;0,-12,0;3,-36,2.4"`), 1280 × 800, in this container’s Chromium drawing in software on four cores. “Before” is `main` at `a6dff316` in a checkout of its own with the script’s timing added; “after” is this lane’s branch. One run at a time for low, mid and high.

## The frame, before and after

The whole frame, every pass. Half the quality level’s row of `src/lib/budgets.js` is what an inside is held to.

| level | half its row (calls, triangles) | where | before: calls, triangles, ms | after: calls, triangles, ms |
| --- | --- | --- | --- | --- |
| low | 175, 400,000 | the hall, looking north | 45, 28,679, 461 | 49, 30,459, 542 |
| low | | the hall, looking south | 46, 28,713, 484 | 50, 30,493, 566 |
| low | | the bay, looking north | 50, 57,089, 519 | 50, 57,089, 613 |
| low | | the screen room | 44, 15,871, 394 | 44, 15,871, 467 |
| mid | 250, 750,000 | the hall, looking north | 46, 40,865, 350 | 50, 42,645, 385 |
| mid | | the hall, looking south | 47, 40,899, 341 | 51, 42,679, 395 |
| mid | | the bay, looking north | 51, 60,713, 380 | 51, 60,713, 401 |
| mid | | the screen room | 45, 21,625, 279 | 45, 21,625, 297 |
| high | 350, 1,500,000 | the hall, looking north | 48, 40,867, 369 | 60, 46,562, (see below) |
| high | | the hall, looking south | 49, 40,901, 394 | 61, 46,596, (see below) |
| high | | the bay, looking north | 53, 63,115, 477 | 61, 67,030, (see below) |
| high | | the screen room | 47, 21,627, 318 | 55, 25,542, (see below) |
| ultra | 750, no ceiling | the hall, looking north | 47, 31,102, not timed | 60, 46,562, not timed |
| ultra | | the bay, looking north | 54, 40,388, not timed | 61, 67,030, not timed |

- **Counts.** A lit room adds four draws (its lamps’ fittings, glows, floor pools and cones) and about 1,800 triangles. High adds eight to twelve more for the two shadow passes (your lead, and the ship while the bay is in sight). Every frame is under a fifth of half its row.
- **Time, in software.** The pool’s lights are on every lit fragment of every room while you are in, so a room with no lamp in it pays too: about 18 % on low (2 spots and a point) and 5 to 15 % on mid (3 spots, 2 points), on a renderer that shades on the processor. These are single runs a level, a figure to set beside its neighbour, not a real chip’s.
- **High’s times are not comparable.** The after run on high read 40 to 370 ms a frame from one view to the next (the bay 44 ms, the hall 155, the last view 368), against 300 to 480 before: the frame’s own pace was changing what it drew between readings, so no figure is given. Ultra’s two runs were not timed (they ran beside other work).
- **Owed:** frame times on a real chip at each level, with and without the pool; your lead’s shadow seen in a picture (it is tested, `homeLamps.test.js`, but no shot here stands the lead in a spot’s beam with the floor in view).

## The pictures

Each from the hall’s south end looking north, before and after: `low-before-hall.jpg`, `low-after-hall.jpg`, `mid-before-hall.jpg`, `mid-after-hall.jpg`, `high-before-hall.jpg`, `high-after-hall.jpg`; `ultra-before-hall.jpg`, `ultra-after-hall.jpg`. `high-after-a-case.jpg`: a case in its spot, the wall behind it washed, the rest of the wall dark. `mid-after-from-the-north.jpg`: the hall from its far end.

What the looking changed:

- The first cut set the three lights low and the hall stayed evenly lit: the hangar’s reflections (bright strips over dark walls, on every material) and the walls’ own strips lit it whatever the lights did. A grade gained `reflections` and `strips`; Experience’s hall has them at 0.16 and 0.02.
- The cones read as sheets where their sides lay along a wall: they now stop short of what they light and are narrower than the light.
- The timeline’s strips lit your lead bright orange at 16 cd a metre above the floor: 3.5.
- Still so: on low and mid your lead is nearly a silhouette in the hall’s middle, between the pools; the hall of roles’ own lane (H2) may want a little more ambient or a row down the nave.

## Meshy

None spent: the fittings are built in code ([the decision](../../../decisions/2026-12-13-a-stations-lamps-are-a-fixed-pool-handed-to-the-nearest.md)). The shared key’s balance read 9,163 as this lane measured (other lanes were spending); the lane’s 300 are unspent.
