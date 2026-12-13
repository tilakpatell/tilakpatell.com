# Evidence: Home’s concourse, part one

What was looked at and measured for lane H1 of [the home stations’ design](../../specs/2026-12-13-home-stations-lived-in-design.md) ([its section of the map](../../../architecture/universe-home-stations.md#home-the-concourse), [the decision](../../../decisions/2026-12-13-the-concourse-grows-sideways-under-an-orrery-hung-over-the-way.md)), 2026-12-13, by `scripts/home-inside-check.mjs` in this container’s Chromium drawing in software (SwiftShader, 1280 × 800). A cloud session draws in software: the counts below are the frame’s own and hold anywhere, but frame times on a real chip are owed (the owner’s laptop, a supported tablet), and so is touch by hand.

## The frame, against half its quality level’s row

`node scripts/home-inside-check.mjs --station home --quality <level> --at "0,-9.5,0;0,-22.5,3.14159;-21,-16,-1.5708;21,-16,1.5708;-25.5,-16,1.5708;-36,-12,-2.2;25.5,-16,-1.5708;40,-6,0.8;16,-25.5,0;12,-28,-2.2"` (low with six of those views). Draw calls and triangles are the whole frame’s, every pass. No frame is over, and no page error.

| where you stand | low (175 calls, 400,000 triangles) | mid (250, 750,000) | high (350, 1,500,000) |
| --- | --- | --- | --- |
| the bay | 50, 61,141 | 40, 62,802 | 53, 65,215 |
| the lobby | 45, 13,349 | 37, 14,581 | 50, 16,994 |
| the atrium, from the lobby’s door | 65, 71,093 | 56, 109,666 | 56, 131,236 |
| the atrium, end to end (the dome and the orrery in the frame) | 70, 87,324 | 58, 124,403 | 58, 147,924 |
| the screen room | 45, 16,541 | 35, 22,238 | 48, 22,251 |
| the cantina, from its door | 106, 171,406 | 97, 246,067 | 97, 313,927 |
| the cantina, from among its tables (the worst frame) | 144, 278,434 | 135, 412,519 | 135, 502,249 |
| the garden, from its door | 69, 172,266 | 61, 242,635 | 61, 319,213 |
| the gallery, from its door | 61, 78,951 | 53, 109,239 | 53, 138,120 |

Before (`main` on the day, mid): the atrium 37 calls and 23,084 triangles, the screen room 35 and 21,552.

## What a visit downloads

Sixteen CC0 models in three cuts (`public/models/universe/home/home/`, `index.json` there): 5,417,540 bytes the high cuts, 3,381,160 the mid, 1,425,604 the low. A visit fetches one cut of each, and the inside kit’s bar, when you dock at Home and not before; no other station fetches them. `/universe`’s `WORLD_MB` measures the map’s own load, which this does not change.

## The pictures

| | |
| --- | --- |
| `0-before-the-atrium.jpg` | the atrium as it was, 24 by 16 m, mid |
| `1-mid-the-way-in.jpg` | from the lobby’s door: the way to the screen straight ahead, the system on the floor |
| `2-mid-the-atrium-dome-orrery.jpg`, `3-high-…` | the atrium end to end: the dome with its stars and ribs, the orrery under it, the holotable’s lounge |
| `4-mid-the-cantina.jpg`, `5-high-the-cantina-tables.jpg` | the cantina: the bar and its stools, the tables under their lamps, a booth |
| `6-mid-the-garden.jpg`, `7-high-…` | the garden: a bed, the pool and its bronze, a tree, the skills on the walls, the fireflies |
| `8-high-the-gallery.jpg` | the gallery: the windows to space, the chairs, the globe |
| `9-mid-the-lobby-directory.jpg` | the lobby: the directory on its west wall |

Looked at, each one, at mid and at high. What they show that is not yet right, and is part two’s: the light is the scene’s three lights everywhere, so the rooms are evenly grey and the glows do not yet light anything; nobody is in them; the dome’s sun sits north of its crown, seen as you walk in and not from the far ends.

## Meshy

None spent: 0 of the lane’s 900 credits. The session could not write the owner’s key to `.env.local` (its permission check refused the write), so the balance was not read either; the hand-off’s figure, 10,079 on the day, is the last one known.

## Its light, 2026-12-13

`home.js`’s `lights` and `grade` (drawn by `places/homeLamps.js`), measured the same way with the same views, the lamps in. No frame is over, and no page error.

| where you stand | low (175, 400,000) | mid (250, 750,000) | high (350, 1,500,000) |
| --- | --- | --- | --- |
| the atrium, end to end | 71, 87,645 | 59, 124,580 | 83, 152,990 |
| the cantina, from its door | 95, 155,010 | 86, 211,955 | 121, 319,185 |
| the cantina, from among its tables (the worst frame) | 153, 281,160 | 144, 415,237 | 165, 508,895 |
| the garden, from its door | 60, 141,869 | 63, 243,337 | 84, 323,626 |
| the gallery, from its door | 56, 77,194 | 56, 108,106 | 77, 140,915 |

| | |
| --- | --- |
| `10-high-lit-the-atrium.jpg` | the atrium in its amber, the dome’s light down on the floor under the orrery |
| `11-high-lit-the-cantina.jpg`, `14-low-lit-the-cantina.jpg` | the cantina dark, a pool of light under each hung lamp, at high and at low |
| `12-high-lit-the-garden.jpg` | the garden under its grow lamps, the bronze lit |
| `13-high-lit-the-gallery.jpg` | the gallery cool, the blue strip under its windows |

## Its own pieces, 2026-12-13

The five pieces made with Meshy (`scripts/meshy-home-home.mjs`): 180 credits, the balance 9,124 before and 8,944 after. Each piece’s triangles at low, mid and high: the crown 5,400, 9,000, 9,000; the console 5,234, 6,648, 6,648; the bar back 6,000, 10,000, 10,000; the bronze 4,799, 7,999, 7,999; the telescope 5,088, 6,000, 6,000. Drawn in software (SwiftShader), so no frame time here is a real chip’s.

The cantina’s worst view (`--at "-25.5,-16,1.5708"`), the whole frame, calls and triangles, measured twice on `main` and twice with the pieces in, at low:

| | first | second |
| --- | --- | --- |
| `main` | 107, 345,192 | 111, 438,542 |
| with the pieces | 117, 460,010 | 113, 354,168 |

The frame swings by about 100,000 triangles between two runs of the same tree: who of the regulars is in it when the shot is taken (the walker’s round goes through the cantina) decides it, and both trees go over half low’s row (400,000) in one of their two runs. The pieces add about 6,000 there (the bar back’s light cut). At high the same view is 129 calls and 577,111 triangles, under half its row.

| | |
| --- | --- |
| `15-high-the-bronze.jpg` | the garden’s bronze in its pool, a figure holding up a ringed world |
| `16-high-the-telescope.jpg` | the gallery’s brass telescope at its windows |
| `17-high-the-bar-back.jpg` | the cantina’s bar back behind the bar |
| `18-mid-the-course-console.jpg` | the course console on the atrium’s floor by the orrery |
| `19-mid-the-crown-over-the-orrery.jpg` | the orrery under the dome, its crown over its sun |

## Its things to do, 2026-12-13

`node scripts/home-do-check.mjs --station home --quality mid`, drawn in software (SwiftShader), so no frame time here is a real chip’s: every use spot stood at and E pressed, 19 frames, none over half mid’s row (the busiest, the bar’s sheet over the cantina: 107 calls, 231,670 triangles), no page error. The six postcards and the board are done by it; it fails on two rows, the course and the bar, because it shuts a sheet unplayed (its sheets are played by a station’s own moves only once pull request 2303 is on `main`). That each sheet’s report finishes its row is held by `home/homeSheets.test.jsx`. “Meet the regulars” is a `talk` row, which counts once `homeFolk.js` reports a word with someone (2303 again).

| | |
| --- | --- |
| `20-mid-the-course-console-sheet.jpg` | the course console’s sheet: the five stations and the three worlds of the home system |
| `21-mid-the-bar-sheet.jpg` | the bar’s sheet, a drink a world and the house’s own |
| `22-mid-a-postcard-read.jpg` | E at the postcard from Hogwarts in the gallery, its words over the HUD |
| `23-mid-the-things-to-do.jpg` | the board in the lobby and the list, the postcards found |
