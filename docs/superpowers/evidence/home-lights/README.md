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

## The lamps that move (2026-12-13, what F3 left)

The light’s second lane ([the decision](../../../decisions/2026-12-13-a-moving-lamp-is-a-row-on-the-stations-clock.md)): rows with a `path`, a `pulse` and a `flag` at Projects (the crane’s lamp, the welders’ arcs), the Terminal (the core’s light, red to green and down its column) and Contact (the dish’s beacon). Measured by `node scripts/home-inside-check.mjs --station <id> --quality <level> --no-budget` (Projects with the floor’s four corners, `--at "-22,-12,-0.785;18,-12,0.785;-22,-26,-2.356;22,-26,2.356"`, the views its own evidence uses), 1280 × 800, in this container’s Chromium drawing in software (SwiftShader) on four cores: **every number is software GL’s**, no real chip’s. One run at a time: two at once on four cores shot rooms before their kit had come in, a difference of several calls that was neither side’s. “Before” is `main` at `6e9d4543` in a checkout of its own, “after” this lane’s branch merged with it (`13eeb646`).

The busiest frame a station drew at each level, every pass, beside half the level’s row of `src/lib/budgets.js`. Before was run on low for all three (where Projects and Contact are nearest their rows) and on mid for Contact (below); at mid, high and ultra the lamps’ own meshes stand for before and after (the second list).

| station | level | half its row (calls, triangles) | before: busiest calls, triangles | after: busiest calls, triangles | slowest frame after, ms (software GL) |
| --- | --- | --- | --- | --- | --- |
| projects | low | 175, 400,000 | 155 (the floor from its north-west corner), 331,402 (the floor from its north-west corner) | 155 (the floor from its north-west corner), 331,078 (the floor from its north-west corner) | 961 |
| projects | mid | 250, 750,000 | not run | 168 (the floor from its north-west corner), 527,558 (the floor from its north-west corner) | 320 |
| projects | high | 350, 1,500,000 | not run | 201 (the floor from its south-east corner), 531,486 (the floor from its north-west corner) | 438 |
| projects | ultra | 750, no ceiling | not run | 201 (the floor from its south-east corner), 531,486 (the floor from its north-west corner) | 484 |
| contact | low | 175, 400,000 | 142 (row, looking south), 379,642 (row, looking north) | 145 (row, looking north), 395,838 (row, looking north) | 1,231 |
| contact | mid | 250, 750,000 | 153 (row, looking south), 773,137 (row, looking north) | 153 (row, looking south), 753,121 (row, looking south) | 422 |
| contact | high | 350, 1,500,000 | not run | 180 (row, looking south), 861,667 (row, looking south) | 582 |
| contact | ultra | 750, no ceiling | not run | 180 (row, looking south), 861,667 (row, looking south) | 664 |
| terminal | low | 175, 400,000 | 58 (core, looking south), 244,222 (hall, looking south) | 57 (hall, looking north), 244,224 (hall, looking north) | 731 |
| terminal | mid | 250, 750,000 | not run | 61 (core, looking south), 466,616 (hall, looking north) | 406 |
| terminal | high | 350, 1,500,000 | not run | 85 (plant, looking north), 471,251 (hall, looking south) | 261 |
| terminal | ultra | 750, no ceiling | not run | 84 (plant, looking south), 471,253 (hall, looking north) | 361 |

- **What the lamps draw.** `createHomeLamps` counted its meshes on both trees (a test kept out of the tree): Projects 16 and 16 on every level, Contact 18 and 18; the Terminal 16 and 16 on low, 16 and 17 on mid and up, the one more being the core’s own pool on the deck, red or green as its light is, drawn while the chamber is. None of the four rows draws a fitting, a lens or a cone: their scenes do. The pool is the same lights on both trees, so no shader is made again.
- **Projects on low**, every view the same calls before and after (the floor from its north-west corner 155 of 175 both), and 324 triangles fewer (the welders’ two bulbs, their scene’s bead standing for them). The hand-off’s 170 was before the station’s Meshy pieces.
- **Contact on low**, the hall (where the beacon is) the same before and after, 48 and 49 calls; embassy row swung 4 calls and 16,000 triangles between runs (its couriers in frame or not: no row of this lane is there), its busiest 395,838 of 400,000 as the station’s own record has it.
- **Contact on mid is over half its row on `main`** as well as here: embassy row looking north drew 773,137 triangles before and 753,121 to 753,132 after (750,000). It is the row’s people and pieces, not a lamp: the second after run matches main’s hall exactly (41 calls, 101,917 triangles) and its row-south to the triangle. Left to Contact’s lane (the hand-off’s H5).
- **The Terminal on low**, the chamber a call fewer (57 for 58: its zero-sized bulb gone), the hall the same.
- **The pictures** (mid, software GL, the same view shot a few seconds apart, by `--rooms none --at "<view>;<view>;…"`; the Terminal’s before and after its three breakers, `--use breaker-a,breaker-b,breaker-c`): `moving-projects-crane-1.jpg` and `-2.jpg`, the crane’s pool of light in two places on the floor beside the stack; `moving-projects-welders.jpg`, the build cell, no arc struck at that moment (three shots, none caught one: the welders’ flicker is seen in none, and is tested, `projectsMoves.test.js`); `moving-contact-beacon-away.jpg` and `-in.jpg`, the hall with the beam pointed away and with it in through the glass, a pink band across the floor; `moving-terminal-core-down.jpg`, the chamber red with the core down, and `moving-terminal-core-up-1.jpg` and `-2.jpg`, green once it is up, the second as a pulse passes the deck. The camera stands close behind your lead in the chamber, so the lead is a silhouette there.
- **High and ultra’s numbers above were taken with a fault since F3, fixed in this pull request** (found by lane Z, 2026-12-14): the spot that throws your shadow had its map drawn only while it threw one, so in a room where none did (the bay, the lobby) every lit mesh sampled a depth map never made, which WebGL 2 refuses (“Mismatch between texture format and sampler type”): walls, floor and roof drew nothing and the stars showed through. Its map is now drawn once as it is made (`homeLamps.js`, `caster.shadow.needsUpdate`; `homeLamps.test.js` holds it). Contact’s lobby at high, software GL: `high-lobby-before-the-first-draw.jpg`, 63 calls and 54,037 triangles with nothing of the room in them; `high-lobby-after-the-first-draw.jpg`, 72 calls and 52,996 triangles, the room whole. High and ultra’s busiest frames above are on the floors, where a spot did throw a shadow, but the whole walk at those levels is lane Z’s.
- **Time.** The slowest frame of a run in software GL, for the record only: between runs on one tree these moved by a third. A real chip’s frame times with and without the pool, and with the moving lamps, are owed.

## The pictures

Each from the hall’s south end looking north, before and after: `low-before-hall.jpg`, `low-after-hall.jpg`, `mid-before-hall.jpg`, `mid-after-hall.jpg`, `high-before-hall.jpg`, `high-after-hall.jpg`; `ultra-before-hall.jpg`, `ultra-after-hall.jpg`. `high-after-a-case.jpg`: a case in its spot, the wall behind it washed, the rest of the wall dark. `mid-after-from-the-north.jpg`: the hall from its far end.

What the looking changed:

- The first cut set the three lights low and the hall stayed evenly lit: the hangar’s reflections (bright strips over dark walls, on every material) and the walls’ own strips lit it whatever the lights did. A grade gained `reflections` and `strips`; Experience’s hall has them at 0.16 and 0.02.
- The cones read as sheets where their sides lay along a wall: they now stop short of what they light and are narrower than the light.
- The timeline’s strips lit your lead bright orange at 16 cd a metre above the floor: 3.5.
- Still so: on low and mid your lead is nearly a silhouette in the hall’s middle, between the pools; the hall of roles’ own lane (H2) may want a little more ambient or a row down the nave.

## Meshy

None spent: the fittings are built in code ([the decision](../../../decisions/2026-12-13-a-stations-lamps-are-a-fixed-pool-handed-to-the-nearest.md)). The shared key’s balance read 9,163 as this lane measured (other lanes were spending); the lane’s 300 are unspent.
