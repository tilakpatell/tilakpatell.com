# A station’s inside in Quaternius’s MegaKit, by the keys, a controller and a finger

2026-12-10, `claude/serene-clarke-f0027p`, lane 3f of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-3.md), [the decision](../../../decisions/2026-12-10-a-station-inside-is-dressed-in-the-megakit.md)). Lane 4d's runs, [`../services/`](../services/README.md), are the same walk in the Meshy kit.

## The runs

`node scripts/dock-check.mjs --ship cruiser --input keys|pad|touch` at Dykry Dock (sector 0, 0, 3, the universe's own research station): lane 4d's walk, through the bay, the lobby (the outfitter) and the concourse, to the job board, a stall and its haggle, the bar and the workshop, then back to the ship and up, every room's walls, rows, floor and ceiling tiles, pillars, doorways, leaves, windows, rails, terminals and crates now the MegaKit's. Each ended `dock-check: ok`, no page errors. Chromium draws in software.

| run | hands | quality | files |
| --- | --- | --- | --- |
| `--input keys` | the keys, 1280 × 800 | high (the full cut, 2,048 sheets) | `report-keys.json`, `lobby-keys.jpg`, `concourse-keys.jpg`, `stall-keys.jpg` |
| `--input pad` | a controller, 1280 × 800 | high | `report-pad.json` |
| `--input touch` | a finger, a tablet on its side (1180 × 820) | low, as the device picks (the light cut, 1,024 sheets) | `report-touch.json`, `concourse-touch.jpg` |

`bar-before-after.jpg` and `job-board-before-after.jpg` are lane 4d's pictures (the Meshy kit) beside this run's at the same service, by the keys: the Meshy wall's detail smeared at a few metres, the kit's panels, strips, decals and floor plates sharp.

## What a frame costs

The whole frame inside, the cruiser at Dykry Dock, beside lane 4d's runs in the Meshy kit:

| step | 4d, keys, high | keys, high | controller, high | 4d, touch (low) | touch, the tablet (low) |
| --- | ---: | ---: | ---: | ---: | ---: |
| out in the bay | 22 · 279,055 | 20 · 98,865 | 20 · 98,865 | 31 · 123,558 | 29 · 49,576 |
| the lift lobby | 20 · 314,169 | 17 · 87,314 | 17 · 87,314 | 30 · 195,755 | 28 · 84,175 |
| the outfitter open | 14 · 89,742 | 14 · 46,996 | 14 · 46,996 | 24 · 81,991 | 24 · 46,843 |
| the concourse | 17 · 253,633 | 16 · 67,708 | 16 · 67,708 | 27 · 192,011 | 24 · 57,869 |
| the concourse, your own eyes | 16 · 212,558 | 15 · 25,832 | 15 · 25,732 | 25 · 119,452 | 22 · 16,119 |
| the job board open | 17 · 218,515 | 16 · 57,649 | 16 · 57,649 | 27 · 160,671 | 26 · 52,907 |
| a stall's dialog, a counter made | 17 · 218,515 | 16 · 57,987 | 16 · 58,279 | 27 · 160,671 | 26 · 52,998 |
| the bar open | 15 · 96,245 | 13 · 53,043 | 13 · 53,151 | 26 · 86,159 | 24 · 52,032 |
| the workshop open | 15 · 116,643 | 15 · 47,254 | 15 · 47,154 | 25 · 89,967 | 25 · 46,741 |
| back by the ship (keys, controller) | 21 · 278,911 | 17 · 93,327 | 17 · 93,327 | — | — |
| the menu (touch) | — | — | — | 27 · 199,845 | 24 · 55,686 |
| the lift going up | 14 · 197,353 | 14 · 197,353 | 14 · 197,353 | 25 · 197,364 | 25 · 197,364 |

Draw calls · triangles. Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000. Every step inside draws no more than it did in the Meshy kit, and fewer triangles, from three fifths of them at the bar to an eighth in your own eyes: on high the heaviest is the bay, 20 calls and 98,865 triangles (the walker's figure 41,075 of them); on the tablet at low the bay's 29 calls (a sixth of low's half) and the lobby's 84,175 triangles (a fifth). The frames outside, parked, the launch and flying again, are the sky's traffic at that minute (the launch's extra draws, each run's report says, are the traffic's saucers and patrol ships): no part of them is this lane's.

How: the kit is one `BatchedMesh` a material (`places/insideDress.js`), so its eleven pieces, several materials each, are about ten draws, and only the materials of the instances in view are drawn (the concourse by the keys: the three trim sheets, the dark one and the plain one); its floor and ceiling tiles hide the shell's floors and ceilings (`places/insideScene.js`), two draws fewer. Drawn as the Meshy pieces were, one instanced mesh a part, the first run here had the lobby at 47 calls and the bay at 48.

## What it holds

| the kit | download | on the chip |
| --- | ---: | ---: |
| `kit-own.glb` (high, ultra) | 7.6 MB | 52 MB |
| `kit-ownlo.glb` (mid, low) | 2.5 MB | 13 MB |
| `kit-rm.glb` | 6.5 MB | 46 MB |
| `kit-rmlo.glb` | 2.2 MB | 12 MB |
| `kit-sw.glb` | 7.6 MB | 52 MB |
| `kit-swlo.glb` | 2.5 MB | 13 MB |

On the chip, the KTX2 sheets with their mipmaps (`scripts/ktx2.mjs report`); the Meshy pieces they replace were 96 MB and 24 MB a family there, and 1.5 to 2.4 MB and about 0.9 MB to download. Fetched when you dock, let go when the dock ends (`forgetGLTF`), as before.

## What the runs found

- The kit's walls are 1.2 m deep where the rooms leave 0.4 m; laid as they were, a stall's spot stood in the next stall and a middle-sized station had no job board. Each prop now keeps the floor before it clear (`insideKit.js`'s `APRON`); `spots.test.js` holds every size of station for 24 seeds.
- The kit's sheets are bare metal, made for a level's reflection captures: under the map's dark space light the first run's rooms were dark. They are painted metal here (`scripts/inside-megakit.mjs`'s `METAL`), lit by the room's lights.
- The first run's lobby drew 47 calls where the Meshy kit's drew 20 (one instanced mesh a part, a wall five of them): the batches.
- The rails, one model stretched along a whole window, were five to ten times their length; they are laid in units of about four metres now.
- From behind, just in from the lobby's door, the concourse's near wall stands dark down the view's right edge (`concourse-keys.jpg`); the first run's was worse, half the view. Not traced further: the camera pulls in only for the rooms' walls (`dockScene.js`'s `walkView`), not the kit's.

Not measured here: a Rick and Morty or Star Wars station's kit on the chip (each family's file is checked by `scripts/inside-megakit.test.mjs`: its pieces, its sheets' sizes and its KTX2); a browser without `WEBGL_multi_draw` (Firefox), where the kit is drawn one instanced mesh a part, as the Meshy pieces were (`insideDress.test.js`); a real chip's frame times and memory, and a real tablet's hands.
