# Evidence: the Projects station’s foundry, part one

What was looked at and measured for lane H3’s first part ([the hand-off](../../HANDOFF-home-insides.md), [the design](../../specs/2026-12-13-home-stations-lived-in-design.md), part E; [the decision](../../../decisions/2026-12-13-the-foundry-moves-by-the-clock-and-is-dressed-from-poly-haven.md)), 2026-12-13, in this container’s Chromium drawing in software (SwiftShader, 1280 × 800). Frame times here say nothing of a real chip’s: those are owed, with touch on a supported tablet.

## The frame, a room at a time

`node scripts/home-inside-check.mjs --station projects --quality <level>` lands, stands you at each end of each room and counts one whole frame, every pass. The rows are in `report-before-mid.json` (the workshop as it was), `report-mid.json` and `report-high.json`; the pictures are remade by the same command into `lab/home-inside/`.

| where | before, mid: calls, triangles | mid: calls, triangles | high: calls, triangles |
| --- | --- | --- | --- |
| the bay, looking north | 51, 60,737 | 49, 60,023 | 51, 62,425 |
| the lobby | 47, 13,850 | 47, 14,510 | 45, 15,659 |
| the floor (the hall), looking north | 47, 34,427 | 133, 243,923 | 135, 243,925 |
| the floor, looking south | 51, 40,424 | 128, 265,207 | 130, 265,209 |
| the floor, from its south-west corner across it (−22, −12) | | 164, 386,667 | |
| the floor, from its south-east corner across it (18, −12) | | 167, 388,693 | |
| the test range | | 51, 33,017 | 53, 33,019 |
| the arcade | | 52, 138,894 | 54, 138,896 |
| the fabricator | | 50, 22,736 | 52, 22,626 |
| the screen room | 46, 21,649 | 44, 21,863 | 46, 21,865 |
| **half the level’s row** (`src/lib/budgets.js`) | 250, 750,000 | 250, 750,000 | 350, 1,500,000 |

The most a frame draws is 167 calls and 388,693 triangles at mid, two thirds of the calls and half the triangles it may; no frame is over at either level, and no page error.

## What a visit downloads

| what | files | bytes |
| --- | --- | --- |
| twenty-three of Poly Haven’s models, three cuts each (`public/models/universe/home/projects/`, `index.json` has each) | 69 | 4,185,136 the high cuts, 2,834,920 the mid, 1,698,440 the low |
| by their URL, already in the repository: the space kit’s rover (`public/kit/space/rover.glb`), C-137’s two cabinets (`public/models/c137/arcade.glb`, `roy-cabinet.glb`) | 3 | 329,288 + 374,172 + 233,100 |
| the station’s Meshy pieces, as before (the handheld, the workbench, the sofa, the bay) | | unchanged |

A visit takes one cut: 2.83 MB of new models at mid and 0.94 MB by URL, where the workshop took its three Meshy pieces alone. `/universe`’s `WORLD_MB` is not raised here: it is lane Z’s, once the six stations are in ([the hand-off](../../HANDOFF-home-insides.md)).

## The walk to the screen

The hall is 20 m deep, as the workshop was, and the lane down its middle (x from −2 to 2) holds no solid (`home/projectsMoves.test.js`), so the way from the ship to the screen is the same length, straight ahead; the old hall had the console on its plinth standing in that line.

## Meshy

No credit spent. The session could not store the owner’s key (the write was refused), so no task was sent and the balance was not read. `scripts/meshy-home-projects.mjs` holds the ten pieces’ words (ten at 36 credits is 360 of the lane’s 900).

## Fixed by looking

- **A room a blur from its far end.** Stood 3 m from the range’s south wall, looking north, the picture was a grey blur: the walk’s camera stopped 8 hundredths of its line short of the wall’s slab, which is inside the kit’s wall units (0.6 to 0.82 m out). The halls never showed it because the check stands you before their door. The camera keeps 1.1 m off now (`places/dockScene.js`, `WALL_CLEAR`).
- **The lamp’s cone a white wedge.** The crane’s cone was drawn at one strength down its length and its pool a flat disc; the cone is a third as strong and the pools fade from their middle to nothing at their rim.
- **Grain like wood on the press.** The metal grain at three repeats and 0.6 drew waves on a 2 m box; it is at four and 0.22.
- **Small things on big desks.** The benches’ models were cut at about 1 m; they are 1.1 to 1.5 m, drawn bigger than life so each reads from the lane.
- **Heavy for what they showed.** A games console (279 KB, 25,000 triangles that would not simplify), a crate, a boombox and the hoist’s scan came out; the hoist, the crates and the cabinets’ corner are built in code or borrowed.
- **A check run while files were moved.** One mid pass ran while the new models were briefly out of the tree and drew the floor without them (67 calls); it was thrown away and run again.

## The light, 2026-12-13 (part two’s first piece)

The foundry’s `lights` and `grade` on `places/homeLights.js`, measured the same way (`report-lit-mid.json`, `report-lit-high.json`, `report-lit-low.json`). The pool of real lights is fixed by the level and the lamps’ looks are a few draws a room, so the frame barely moves:

| where | mid: calls, triangles | high | low |
| --- | --- | --- | --- |
| the floor, looking north | 131, 236,171 | 141, 240,088 | 129, 171,058 |
| the floor from its south-west corner (−22, −12) | 164, 360,933 | 174, 364,850 | 164, 266,780 |
| the floor from its south-east corner (18, −12) | | | 167, 270,380 |
| the arcade | 51, 132,411 | 61, 136,328 | 50, 126,650 |
| **half the level’s row** | 250, 750,000 | 350, 1,500,000 | 175, 400,000 |

No frame over, no page error. Low’s busiest view is 167 calls of 175: the regulars to come want the floor’s props thinned there first.

Looked at: each bench stands in its own cold pool under its plaque; the build cell is lit from over the rover, the welders’ orange on the arms; the range’s three targets each under their spot, the firing line’s cyan along the floor; the arcade dark and violet under the console’s green. The crane’s lamp still moves as a glow, cone and pool; it is not one of the light system’s lamps, which stand still.

