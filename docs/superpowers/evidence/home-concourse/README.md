# Evidence: Home’s concourse, part one

What was looked at and measured for lane H1 of [the home stations’ design](../../specs/2026-12-13-home-stations-lived-in-design.md) ([its section of the map](../../../architecture/universe-home.md#home-the-concourse), [the decision](../../../decisions/2026-12-13-the-concourse-grows-sideways-under-an-orrery-hung-over-the-way.md)), 2026-12-13, by `scripts/home-inside-check.mjs` in this container’s Chromium drawing in software (SwiftShader, 1280 × 800). A cloud session draws in software: the counts below are the frame’s own and hold anywhere, but frame times on a real chip are owed (the owner’s laptop, a supported tablet), and so is touch by hand.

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
