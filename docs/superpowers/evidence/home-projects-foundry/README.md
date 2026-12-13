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


## Part two: the regulars and the things to do, 2026-12-13

Measured in a cloud session’s software GL (SwiftShader), so every time below is software’s and no real chip’s. `node scripts/home-inside-check.mjs --station projects --quality <level> --at "<views>"`, each room from both ends and the floor from its four corners (`-22,-12,-0.785`, `18,-12,0.785`, `-22,-26,-2.356`, `22,-26,2.356`); the frame’s calls and triangles over every pass.

| where | low: calls, triangles | mid | high |
| --- | --- | --- | --- |
| main before this lane’s part two, the floor looking north | 133, 178,688 | | |
| the floor looking north | 130, 241,474 | 152, 387,959 | 194, 391,774 |
| the floor from its south-west corner | 154, 300,824 | 182, 481,627 | |
| the floor from its south-east corner | 170, 358,318 | 196, 551,401 | |
| the floor from its north-west corner | 168, 372,952 | 194, 576,269 | |
| the floor from its north-east corner | 162, 351,034 | 188, 546,777 | |
| the arcade | 57, 205,225 | 59, 228,704 | 69, 232,621 |
| the fabricator | 55, 54,195 | 57, 59,440 | 67, 64,029 |
| **half the level’s row** | 175, 400,000 | 250, 750,000 | 350, 1,500,000 |

High was measured before the power droid left (its busiest frame then 194 calls, 474,090 triangles: within the row by far). A frame took 0.9 to 1.2 s on low’s floor and 0.34 to 0.46 s on mid’s in software; nothing to set beside a chip.

- **Low, before it was thinned.** With the regulars in, the floor’s corners drew 190 and 206 calls on low (and 204 and 220 on mid, within its row). A count of what was drawn (the scene’s visible meshes by name, in a copy of the check kept out of the tree) found about two calls an object, and the power droid’s model eleven objects, a material each. The droid left the cast; on low the two resting crates, the crane’s amber end lamps and the welders’ sparks were left out and the rover on the turntable built into the table’s mesh (the space kit’s rover is five). Low’s busiest frame is now 170 of 175.
- **The regulars.** Low draws five of the nine (`homeCast.js`’s thinning, the three core kept), mid and high all nine, two or three alive at once. `--talk ratchet` at mid: “E Talk · Ratchet”, then his first line. Bumblebee was placed first and seen at high with his arms straight out: his file stands in its rig’s T, so an outpost hand has his place.
- **The things to do.** `node scripts/home-do-check.mjs --station projects --quality mid`: the board, the three demo consoles (each sheet open: the Translator’s Claude stage, DevSpace’s shared editor, awesome-copilot’s merge), the mend’s three steps in turn (the beacon out and the belt running after the third), the printer and the cabinet (the Game Boy playing); all four rows done, five prizes paid (300 credits), nothing paid on a second press, the save kept. The cabinet’s Game Boy at the stage’s full size ran off the foot of an 800-pixel sheet; it is shown at its front-page size now and a sheet’s body scrolls.
- **Meshy.** The balance read 8,026 at 19:50 UTC and 7,768 before this lane’s first call; that call (`images`, the ten pieces’ concept pictures) was answered 402, “Insufficient funds”, so nothing was made or spent.

## The station’s own pieces, from Meshy, 2026-12-13

Ten pieces from `scripts/meshy-home-projects.mjs`, a concept image each (6 credits) and a model from it (30), one at a time: 360 credits, the balance 6,280 before and 5,920 after. Run with `MESHY_API_KEY=msy_placeholder NODE_USE_ENV_PROXY=1` (the network proxy holds the key; without the flag Node’s fetch goes round the proxy, and the first attempt’s 402 was that). Fetched three cuts each:

| piece | triangles (full, light) | bytes: high, mid, low |
| --- | --- | --- |
| translator | 6,000, 3,600 | 790 KB, 296 KB, 131 KB |
| devspace | 6,000, 3,600 | 1,079 KB, 357 KB, 150 KB |
| copilot | 6,000, 3,598 | 1,019 KB, 341 KB, 142 KB |
| fusefs | 5,000, 3,928 | 878 KB, 336 KB, 172 KB |
| shell | 6,000, 3,772 | 963 KB, 319 KB, 149 KB |
| finance | 6,000, 3,600 | 885 KB, 310 KB, 134 KB |
| summarizer | 5,778, 5,245 | 1,073 KB, 417 KB, 223 KB |
| gpu | 6,000, 3,596 | 824 KB, 237 KB, 110 KB |
| arcadecab | 7,000, 4,200 | 792 KB, 266 KB, 111 KB |
| keepsake | 3,000, 1,800 | 596 KB, 136 KB, 52 KB |

Against the eight stand-ins they replace, a visit takes 1.90 MB more at mid (3.09 MB for 1.19), 7.05 MB more at high and 0.66 MB more at low; the whole visit at mid is about 10.2 MB in 42 files (the station’s props, its scene’s models and its cast, summed from the files), under the Contact station’s, so `/universe`’s `WORLD_MB` is not raised.

`node scripts/home-inside-check.mjs --station projects`, each room from both ends and the floor from its four corners, software GL:

| level | busiest calls | busiest triangles | half the row |
| --- | --- | --- | --- |
| low | 159 (was 170) | 354,540 (was 372,952) | 175, 400,000 |
| mid | 185 (was 196) | 563,267 (was 576,269) | 250, 750,000 |
| high | 207 | 567,184 | 350, 1,500,000 |

Each piece is one material where its stand-in was two, so the floor draws fewer calls at every level. Looked at through your own eyes (`--eyes`) from three metres before each bench at high: every piece stands square on its desk facing the room; the cabinet that plays faces out from the arcade’s north wall, its marquee lit. The GPU’s frosted case came out as a solid pale frame, not glass.

