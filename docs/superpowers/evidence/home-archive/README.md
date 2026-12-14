# Evidence: Résumé’s archive, part one

What was built, looked at and measured for the home stations’ insides lane H4 ([the design](../../specs/2026-12-13-home-stations-lived-in-design.md), part E; [the decision](../../../decisions/2026-12-13-the-archives-upper-deck-stands-on-its-book-walls.md); [the map](../../../architecture/universe-home.md#résumé-the-archive)), 2026-12-13, in this container’s Chromium drawing in software (SwiftShader, 1280 × 800). A cloud session draws in software: the counts below are true of any chip, the frame times of none. **Frame times on a real chip, and touch on a supported tablet, are owed.**

## The size

| | before | now |
| --- | --- | --- |
| the hall | 16 × 20 m, 7 m tall: 320 m² | 36 × 20 m, 11 m tall: 720 m², 376 of it walked on the ground and 344 on the galleries 4.4 m up |
| the wings | none | the stacks 22 × 20 m, the vault 12 m across, the print room 14 × 12 m: 721 m² more, all on the upper deck |
| the walk from the lobby’s door to the screen’s | 20 m, round the lectern in its middle | 20 m, straight: nothing stands in the nave (`home/resume.test.js` holds both) |
| models a visitor stops at | 2 kinds (the cabinet, the lectern), 5 placed | 16 kinds (14 new, the cabinet, the lectern), 96 placed, 52 of them bookcases; 6 keepsakes from the worlds |

## The frame

`node scripts/home-inside-check.mjs --station resume --quality <level> --at "-14.6,-14,0;14.6,-22,3.1416;-5,-20,1.2;-22,-18,1.5708;20.5,-18,-1.5708;3,-16,-2.3"`: a whole frame’s draw calls and triangles, every pass, stood in each room, against half the quality level’s row of `src/lib/budgets.js`.

| where | mid: calls | mid: triangles | high: calls | high: triangles |
| --- | --- | --- | --- | --- |
| half the row | 250 | 750,000 | 350 | 1,500,000 |
| the bay (the most of three) | 51 | 65,262 | 53 | 67,664 |
| the lobby | 45 | 14,288 | 43 | 15,627 |
| the reading room, from the lobby’s door | 68 | 245,690 | 70 | 245,692 |
| the reading room, from the screen’s door | 68 | 246,132 | 70 | 246,134 |
| the west gallery | 71 | 242,893 | 73 | 242,895 |
| the east gallery | 71 | 239,421 | 73 | 239,423 |
| by the globe | 72 | 242,796 | 74 | 242,798 |
| at the stairs’ foot | 70 | 236,141 | 72 | 236,143 |
| the screen room | 44 | 22,343 | 46 | 22,345 |
| the stacks (the most of three) | 53 | 220,565 | 55 | 220,567 |
| the vault | 41 | 38,840 | 43 | 38,842 |
| the print room (the most of three) | 50 | 53,298 | 51 | 33,121 |

The most anywhere is 72 calls and 246,132 triangles at mid, 74 and 246,134 at high: under a third of half the row at mid, less at high. (The print room’s count at high is from before it gained a second table, a scroll rack, a cart and a chair, which a last run at mid has: about 20,000 triangles more, and one draw.) Before, the hall drew 46 calls and 35,813 triangles (`lab/home-inside/before`, the same script on `main` that morning).

## What a visit downloads

The archive’s fourteen models, a cut a quality level (`public/models/universe/home/resume/`): 2.3 MB on low, 4.9 MB on mid, 14 MB on high and ultra (Meshy’s 2,048 maps), fetched when you dock at Résumé and at no other station. The six keepsakes are other worlds’ own files, 0.5 MB between them. `/universe`’s `WORLD_MB` is the map’s own opening download and is unchanged; what each station’s visit adds is lane Z’s to total.

## Meshy

Fourteen concept pictures (6 credits each) and fourteen models from them (30 each): **504 credits** of the lane’s 900, every task’s id in `scripts/meshy-home-resume-tasks.json`. The owner’s balance read 10,007 before the first task and 9,163 after the last; the other lanes were spending from it in the same hours, so the difference is not this lane’s alone. Nothing was made twice and no concept was turned down: `concepts.jpg` is the fourteen as Meshy drew them.

## Fixed by looking

- **A way that stopped at the gallery’s door.** The paths took every solid in a room as standing on one floor, so the station’s wall units under a gallery shut the door on the gallery above them: the vault and the print room could not be walked to. `src/lib/rooms/nav.js` now leaves out a solid that says its height and stands on another deck.
- **A grey screen with your back to a wall.** The chase camera stopped 8% of its reach short of a wall, inside the 0.8 m of wall units that stand on it, and showed a unit’s inside. Every room on the spine has a door behind where the check stands you, so it had not been seen; the wings have none. `places/dockScene.js` stops it 1.1 m short (`WALL_CLEAR`, from the Projects lane, which met the same fault and landed first; this lane’s own 0.95 m gave way to it), and the archive’s wall linings are one face each, so a camera behind one sees through it.
- **The vault’s door edge-on.** Its model’s front is its file’s +x; it stands turned a quarter.
- **A chair across a door.** The gallery’s reading chairs stood where the wings’ doors open; they are in the south corners.
- **Dust as squares.** The motes were plain points, square and too big close to; they are soft round dots, smaller.
- **The stand’s page over its frame.** The paper is 1.12 by 1.72 m now, inside the frame’s own panel.

## Part two: the regulars and the lamplight

Measured by `node scripts/home-inside-check.mjs --station resume --quality mid --rooms hall,stacks,vault,print --talk quill --follow flitwick` (software GL, this container’s Chromium: no number here is a real chip’s). The hall now holds 8 people, 5 of them alive on mid. Its busiest frame is 87 calls and 365,668 triangles (half mid’s row is 250 and 750,000); before part two it was 67 and 245,952. The wings, where no one stands, peak at 53 calls and 258,583 triangles. No frame went over and no page error showed. The archivist answered E with its first line, and Flitwick walked 3.26 m of his round in the hall in 560 frames. Pictures: `two-hall-north.jpg`, `two-hall-south.jpg`, `two-archivist.jpg`, `two-walker.jpg`, `two-stacks-north.jpg`.

## Part two: the things to do

Done in a browser by `node scripts/home-inside-check.mjs --station resume --quality mid --rooms vault --use ask,@hall-roles,seal-roles,seal-work,seal-school,seal-skills,print` (software GL). Each step was confirmed in what the browser saved as done (`tp-home-done`):
- E at the desk asked the first question, and standing at the Experience frame then reported `use:archivist-led`.
- Each seal reported `find:seal-<section>`, a deck up in the stacks, the print room and both galleries.
- E at the press reported `use:print` and opened the sheet, the PDF as its first button.

The list read 0/3, then 1/3, then 2/3 once the fourth seal was in, and 3/3 after the press. No frame went over half its row: the most was 94 calls and 372,454 triangles, at the desk. Pictures: `three-ask.jpg`, `three-led.jpg`, `three-seal.jpg`, `three-press.jpg`. Not caught in a picture: the trail itself, which runs behind you from the desk, and the archivist’s answer, which had faded by the shot.

## What part two left, done

Measured by `node scripts/home-inside-check.mjs --station resume` in software GL. No number here is a real chip’s.
- **The vault.** Stood 2 m from its door and walked on, `--use ">-29:-26:0:3,seal-roles,seal-work,seal-school,seal-skills,>-29:-26:0:3,@vault-vault"`. Before the seals the door stayed shut (`four-door-shut.jpg`). After them it stood open on the vault, its ring of sockets lit and the case’s glass lifted (`four-door-open.jpg`, `four-glass.jpg`). The walks moved only half a metre: a walk drawn in software is slow. The door opens to anyone within its reach.
- **People a deck up.** Legolas stands on the west gallery’s floor and says his line (`four-gallery.jpg`). The station now holds 13 people, 5 alive at once on mid.
- **Candles and books.** Forty candles float over the void (`four-candles.jpg`, from the east gallery). The books stir on the galleries too.
- **The archivist.** Asked across the desk (`four-ask.jpg`).
- **The frame.** On mid, the busiest frame is 108 calls and 454,365 triangles, from the east gallery across the void; the hall’s own two shots are 89 calls and about 417,000 triangles. On low, across every room, it is 80 calls and 234,706 triangles. Nothing went over half its row.

## Pictures

`before-hall.jpg` (the hall on `main` that morning); at mid: `mid-hall-north.jpg`, `mid-hall-south.jpg`, `mid-gallery-west.jpg`, `mid-gallery-east.jpg`, `mid-stairs.jpg`, `mid-stacks-north.jpg`, `mid-vault-north.jpg`, `mid-print-north.jpg`, `mid-ladder.jpg` (a ladder come level with you, the shelves’ books eased out); `concepts.jpg`. The rest are remade by the script into `lab/home-inside/`.
