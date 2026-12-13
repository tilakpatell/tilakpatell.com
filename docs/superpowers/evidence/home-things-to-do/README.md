# Evidence: things to do in a home station

What was looked at and measured for lane F2 of [the home stations’ insides](../../HANDOFF-home-insides.md) ([the design](../../specs/2026-12-13-home-stations-lived-in-design.md), part C; [the decision](../../../decisions/2026-12-13-a-station-says-its-things-to-do-and-one-store-counts-them.md)), 2026-12-13, at the Terminal, by `node scripts/home-do-check.mjs --station terminal --quality <level> --at "0,-18,0;-4.5,-28.5,-2.36"` in this container’s Chromium drawing in software (SwiftShader, 1280 × 800). A frame here takes about a second, so **frame times on a real chip are owed**, and so is the shell’s sheet by touch on a supported tablet.

## What the check did, and what it found

It lands, stands you at each of the five use spots facing it, and presses E on the keyboard: the three breakers, the shell (types `about`, Enter, then Esc), the board in the lobby (the list opens, Esc); then opens the three exhibits the logs’ row names. Both runs passed.

| | mid | high |
| --- | --- | --- |
| rows done | 3 of 3 | 3 of 3 |
| paid | 240 credits: 4 prizes of `homeDone`’s 60 (the breakers’ row pays 2) | the same |
| paid on pressing every spot a second time | 0 | 0 |
| the save, `tp-home-done` | every thing seen, three rows paid | the same |
| page errors | 0 | 0 |

## The frame

The whole frame, every pass (`renderer.info`, the check’s way), against half the quality level’s row of `src/lib/budgets.js`.

| view | mid: draw calls, triangles | high: draw calls, triangles |
| --- | --- | --- |
| the aisle between the racks, looking north at the core | 58, 75,319 | 60, 75,321 |
| from the hall’s north-west corner, back at the core and the racks | 59, 78,684 | 61, 78,686 |
| at breaker A | 48, 61,495 | 50, 61,525 |
| at the shell | 46, 16,371 | 48, 16,373 |
| at the board in the lobby | 49, 9,457 | 51, 9,459 |
| half the row | 250, 750,000 | 350, 1,500,000 |

What this lane added to the hall, counted from the scene it builds (`home/terminalScene.js`): 13 draws (three boxes and three levers, one instanced mesh for the three lamps, the core’s housing, column, three rings and floor pool) and about 9,000 triangles on mid (three boxes of 2,500); the lobby’s board is 3 draws. Nothing was measured before this lane at these views, so there is no before; the frame is under a quarter of half the row at every view. Textures on the chip 330 (mid) and 346 to 349 (high), geometries 631 and 643. No light was added: everything the scene draws that glows is unlit.

## What ships

| what | bytes |
| --- | --- |
| `public/models/universe/home/do/breaker.glb` (mid, 2,500 triangles, 1,024 maps) | 175,232 |
| `public/models/universe/home/do/breakerhq.glb` (high and ultra, 2,048 maps) | 542,444 |
| `public/models/universe/home/do/breakerlo.glb` (low, 1,500 triangles, 512 maps) | 73,472 |

Fetched when you dock at the Terminal, one cut by the quality level: under a megabyte at most, so `/universe`’s `WORLD_MB` stands.

## Meshy

One concept picture (6 credits) and one model from it (30), by `scripts/meshy-home-do.mjs`: 36 credits. The balance read 9,199 before and 9,163 after (`https://api.meshy.ai/openapi/v1/balance`; other lanes spend from the same key). The three cuts are from the one model task.

## Fixed by looking

- **A board in the bay could not be read.** E within 13 m of the pad is the way back aboard (`places/dockScene.js`’s `BOARD`), and a board by the lobby’s door is inside it. The board is on the lobby’s east wall.
- **A breaker behind your lead’s back.** Faced square on from 1.3 m, the box was hidden by the figure the camera follows. The boxes hang at 1.15 m and are drawn 1.3 times their made size, and you stand 0.8 m along the wall from each (`home/terminal.js`’s `ASIDE`), so the lever and the lamp show beside the shoulder (pictures 2 and 3).
- **A breaker behind a rack.** At 20 m along the walls the camera stood inside a rack. A and B are at 22.2 m, south of the rows.
- **The page’s pill under a sheet.** “Open the Terminal page” stayed up under the shell; it is hidden while a sheet is.

## The pictures

High quality, in software.

1. `1-view-1-before.jpg`: the core down, red and still, the list at 0/3.
2. `2-breaker-a-at.jpg`: at breaker A, its lamp red, its lever up.
3. `3-breaker-a-used.jpg`: E pressed: the lever down, the lamp green.
4. `4-view-1-after.jpg`: all three in: the core up, its rings turning, the floor under it lit, the list at 3/3.
5. `5-view-2-after.jpg`: the core over the hall from the north-west.
6. `6-shell-sheet.jpg`: the shell in its sheet, `about` typed, the commands as buttons under it.
7. `7-board-list.jpg`: the board on the lobby’s wall, and the same list on the HUD.
8. `8-the-breaker-from-meshy.png`: the box as Meshy made it, its slot empty for the lever.
