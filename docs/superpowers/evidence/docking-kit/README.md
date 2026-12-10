# The kit inside a station

2026-12-10, `claude/serene-clarke-f0027p`, lane 3d of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-3.md)). Lane 3c's run, [`../docking/`](../docking/README.md), is the same walk before the kit.

## The run

`node scripts/dock-check.mjs --ship cruiser` at one station of each family, the walk lane 3c's: parked at the mouth, the run in, the lift, out in the bay, the lift lobby, the concourse from behind and in first person, back by the ship, the lift up, the launch, flying again. Chromium draws in software at 1280 × 800; each step is a shot and the whole frame's draw calls and triangles, with the twelve biggest draws by object.

| run | station | family | quality | files |
| --- | --- | --- | --- | --- |
| `--sector 0,0,3` | Dykry Dock, research | the universe's own | high (the full cut) | `report.json`, `sheet.jpg` (every step) |
| `--sector -3,0,0` | Xerkvi Dock, frontier | Rick and Morty | high (the full cut) | `report-rm.json` |
| `--sector 3,0,0 --quality low` | Xogdestski Dock, frontier | Star Wars | low (the light cut) | `report-sw.json` |

`families.jpg`: the bay, the lift lobby, the concourse and first person at each station, the place card’s column cut off.

## What a frame costs

The whole frame at each step (each run's report), with lane 3c's on high before the kit:

| step | 3c, no kit | own, high | Rick and Morty, high | Star Wars, low |
| --- | ---: | ---: | ---: | ---: |
| parked at the mouth | 46 · 442,980 | 45 · 442,968 | 47 · 282,486 | 47 · 260,944 |
| the lift going down | 27 · 197,366 | 27 · 197,366 | 27 · 197,366 | 25 · 197,364 |
| out in the bay | 31 · 198,362 | 38 · 402,509 | 38 · 397,242 | 35 · 286,622 |
| the lift lobby | 27 · 238,961 | 36 · 478,482 | 37 · 502,999 | 33 · 360,857 |
| the concourse | 27 · 238,961 | 29 · 253,502 | 29 · 317,085 | 26 · 179,827 |
| the concourse, first person | 26 · 197,886 | 28 · 212,427 | 28 · 276,010 | 25 · 138,752 |
| back by the ship | 31 · 239,221 | 38 · 443,368 | 38 · 438,101 | 35 · 327,481 |
| the launch | 48 · 442,992 | 40 · 445,441 | 47 · 282,594 | 45 · 249,776 |
| flying again | 47 · 442,980 | 43 · 450,333 | 44 · 240,278 | 43 · 208,516 |

Draw calls · triangles. Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000. Inside on high the heaviest frame, the lobby with the ship in view, is 37 calls (a tenth of the half) and 503,000 triangles (a third). On low, the Star Wars station's heaviest, the lobby, is 33 calls (a fifth of low's half) and 360,857 triangles (nine tenths): its kit, the light cut without the panel row and ribs, is 84,000 to 135,000 triangles, and most of the rest is the ship's crew seated in it, drawn as in flight.

What the kit adds: one instanced mesh a piece (`insideDress.js`), so a frame draws at most twelve more, whatever the station's size, and only for the rooms the rooms library's plan shows (`src/lib/rooms/stream.js`, the Death Star's, moved down). On high its biggest draws in a frame are 190,000 to 270,000 triangles in six to eight draws (the walls, the pillars and ribs, the panels, the door leaves and surrounds, the props). The rest is the ship on its pad, about 196,000 triangles (its hull 15,844 and Rick and Morty seated 82,222, each drawn twice for the toon outline), and Rick on foot, 41,075.

The ship is hidden while the bay is out of sight. In a run at the same station before that (and before the panels were held to one row), the concourse was 35 calls and 449,634 triangles, and in first person 34 and 408,559; now they are 29 and 253,502, and 28 and 212,427.

## What it holds

A family's kit is twelve models, fetched when you dock and not when the map opens (so `WORLD_MB`'s `/universe` is unchanged):

| family | full cut (high, ultra) | light cut (mid, low) |
| --- | --- | --- |
| own | 3.03 MB of files, 34,697 triangles | 1.30 MB, 23,580 triangles |
| Rick and Morty | 2.54 MB, 35,374 triangles | 1.17 MB, 24,803 triangles |
| Star Wars | 3.60 MB, 35,043 triangles | 1.49 MB, 27,828 triangles |

On the GPU, the full cut's pictures (a 1,024 colour map and two 512 maps a model, with their mips) are 96 MB a family; the light cut's, 24 MB. They are let go when the dock ends (`forgetGLTF`): flying again after the own run the page holds 233 textures, against 244 after lane 3c's run without the kit.

In Node, laying out the kit of a big Star Wars station (383 pieces, 73 solids) takes 0.22 ms; a walking step among its solids 17 µs; the plan 2.2 µs, made again only when the room you're in or a door's being ajar changes.

## What the runs found, and fixed

- The pad was out of sight, then flickering: its model's deck stands part of the way up it, so set on the floor it sat under or in it. `scripts/inside-kit.mjs` measures each family's deck height (`DECK`), and the pad is sunk so its deck is 3 cm over the floor.
- The pad ran past a small bay's walls. Its side is now held by the bay and its rail.
- Rows of panels to a hangar's ceiling read as lockers. Now there is one row of panels over the walls, and ribs to the ceiling of a tall room.
- The ship was drawn on its pad from every room. It is hidden while the bay isn't shown.
- Nothing is made on a frame that changes nothing: the plan's key and the walker's solids are made once a walk.
- The Star Wars terminal's concept stood in a corridor, and the model would have kept it. Its image was asked again with nothing behind it.

Not measured here: a real chip's frame times inside (every frame drawn in software is late); the GPU memory on a tablet; the pad and touch at a tablet's size; a dock in the perf probe (lane 3e).
