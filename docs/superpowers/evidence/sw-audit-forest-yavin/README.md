# The forest worlds and Yavin 4, audited

2026-12-06, the lane `claude/sw-audit-forest-yavin`: Endor, Kashyyyk, Dagobah and Yavin 4 from the ground (`src/components/galaxy/surface/sites/forest.js`, `yavin.js`, `deathstar2.js`), looked at, walked by their data and measured, then set right. Everything drawn here was drawn in software GL (SwiftShader) in a cloud container, the dev server pointed at the public bucket; no picture is kept (the scripts remake them, each row says how).

## How it was looked at

- `scripts/galaxy-check.mjs surface <world>` for the counts, `scripts/surface-shot.mjs <world> <x,z,dist,deg,label,pitch>` for the places (each from two sides near and one far), both at `QUALITY=high`.
- **The game’s ground, read as the engine reads it.** A pack world’s heights are its pack’s `terrain/near.png` (16 bits, a metre a pixel). Fetched from the bucket by its hash in `src/data/galaxyAssets.json`, decoded with `src/lib/level/png16.js` and handed to `src/lib/land/layers.js`’s `imageLayerFrom` and `terrain.js`’s `makeHeight` with the site’s own flats, it gives the height under every place, thing, person and quest step without drawing a frame. This is what found most of what follows; a pack world takes half an hour to come up in software GL, and its level does not come in whole through this container (below).
- **A small window is a phone.** `amounts.js` reads a 640 × 360 or 960 × 540 window as `small`: 0.6 of every scatter row, a coarser ground, and no near shadow stand-ins (`placer.js`’s `shadowOnly` is only made when the sun itself casts; under the game’s light the cascades cast instead, and every scatter row that may cast is drawn again into each of them). The Worlds checks run at 640 × 360, so their numbers are a phone’s, and where the rows that cast were the cost.

## What it measured

`QUALITY=high`. “Here” is this container at 1280 × 720 (`galaxy-check`’s line, three counted frames at the landing, `main` at `41c1479b`); “CI” is the Worlds workflow’s nightly run on `main` of 2026-12-05, at 640 × 360 with the level whole.

| world | here, `main`: calls, triangles | CI, `main`, the night before | the row |
| --- | --- | --- | --- |
| Endor | 1,216, 2,419,758 (its level 42 % in) | 265, 1,134,285 | 700, 3M |
| Kashyyyk | 736, 1,222,843 (its level not in) | 576, 1,600,932 | 700, 3M |
| Dagobah | 93, 1,306,075 | 114, 2,237,036 | 700, 3M |
| Yavin 4 | 319, 1,575,036 | 362, 3,154,053 | 700, 3M |

There is no CI line for after. On this pull request the Worlds job for Dagobah passed at 23 calls and 14,762 triangles: its three counted frames were taken with no world drawn, and the same happens here on `main` at 640 × 360 (`calls 20 tris 20`, the shot the sky’s haze and the menu’s chip), though not at 1280 × 720. The check’s floor, a quarter of an old baseline’s calls, is just under it. Sent to the engine’s session; until it is mended the Worlds numbers at that size say nothing, a green one included.

One frame at the landing at 640 × 360 here (`surface-shot`’s `frame` line), before and after: Dagobah 235 calls and 3,013,458 triangles, then 215 and 2,050,740 with the 820 plants added; Yavin 4 522 and 1,137,943, then 529 and 1,137,943 (its shadow pass drew no scatter in either frame here; CI’s does); Endor 1,452 and 2,146,133, then 1,550 and 2,441,176 (its level streams in differently every load here, so the two frames are not the same scene; the rows’ own sums below are the measure).

What a site’s own scatter rows may send to the shadow pass (every instance of a row that casts, triangles; `shadow: false` rows left out), before and after: Endor 546k to 87k, Dagobah 397k to 43k, Yavin 4 820k to 49k. Nothing was taken away to get there: the rows that are far (Endor’s redwoods past 280 m, Yavin’s trees past 640 m, Dagobah’s past 420 m) or knee-high (ferns, broad leaves, reeds, toadstools, stones) cast none, and each near stand of trees is laid as two rings of the same density, the ring you walk in casting and the ring past 140 to 160 m not. On a desktop a tree casts only within 70 m of you (`placer.js`’s `NEAR`), so nothing a desktop draws changes.

Endor is off `scripts/galaxy-budget.mjs`’s `KNOWN_OVER`: 4.32M triangles when it was listed (2026-10-08), 2.42M on `main` on the day (the level’s own forest stands where the site’s heaviest rows did; those are the flight’s now). Its draw calls are over the row here (1,216 of 700), and they are not the site’s: at the landing the ground war’s figures are 868 separate meshes (`ground/groundFigures.js`), the people 110. Sent to the engine’s session.

## What was wrong, and what was done

### Endor

| what | how it was found | what was done |
| --- | --- | --- |
| **The heightmap is the game’s ground only east of x = 46 and south of z = −331** (the site’s frame). West and north of that the pack carries its edge on level, twice: the near map’s edge to x = −83, the far map’s past it. The two meet in a wall up the map at x = −83 from z = −170 to 310 (10 m at the landing’s z, 25 m at the village’s, 37 m at z = 50, 70 m at z = 300), 83 m west of the ship, between it and the village; the land west of it is the edge’s heights drawn out in straight east-west ridges. | the heightmap read as the engine reads it; a relief picture of it | `ENDOR_WEST` in `forest.js`: 22 level pads (440 m across, eased over 56 m) in two columns west of the seam, their heights the edge’s own trend at a third of its swing, and 26 low rises over them. The seam is inside the pads, where the ground is the pad’s height exactly: the steepest ground across it from z = −160 to 300 went from 52 m in a metre to 1.2 in 2 m. The corners of the smear (north of z = −200 and south of z = 310, in the band x −83 to 46) are still there: left. |
| The village, the pyre and the net trap took their flats’ heights from the heightmap under the pads (−25.2, 16.6, −4.2 m) | the same | each says its flat’s height (1, 1, 0 m) |
| **The shield generator** stood on a hillside of the game’s map: 72 m of fall across its 58 m flat, which dug a pit that deep for the dish | the same | moved to a shelf north of the bunker, `[214, -272]`, 7 m of fall across a 46 m flat; the dish, the platform and the shuttle drawn in to fit; the walker’s beat, the platform’s guard, the two quests’ steps, the battle’s two posts and the Death Star’s shuttle door moved with it |
| **The scouts’ camp**: 30 m of fall across its 18 m flat | the same | moved 57 m to a bench over the valley, `[114, 268]` (5 m); its bikes, its scouts, the Rebel scout, the two quests, the chase’s start and the battle’s post with it |
| **The log trap**: among the game’s own pieces (817 in its cell) on a slope, 15 m across its flat | the same, and the pack’s cell counts | moved 65 m to `[78, 90]` (5 m, 6 pieces in the cell); Paploo, the Ewoks, the profoggs, the stones and the quest’s end with it |
| The bunker’s crates, lamps and guard up the banks of the game’s cutting (the door’s floor is 16 m wide, 63 to 70 m under the landing; a scout’s beat crossed a 7 m step) | the same | on the cutting’s floor, in front of the door |
| The level does not come in whole here: the bucket’s files reach this container, but a page’s first few hundred asks through its proxy lose some, and a lost one sends that visit’s later asks to the site, which has none (`lib/assetBase.js`) | `galaxy-check`: “the level never came in round you”, maps 0 of 23 | nothing: CI’s run has the level in. The hand-off’s line that the cloud cannot load the packs is half true now. |

### Kashyyyk

| what | how it was found | what was done |
| --- | --- | --- |
| **Kachirho’s fire, its stores, Tarfful (a quest’s giver), four Wookiees and the tachs stood in the sea**: on the game’s map the shore there is 40 m further in than the site’s island had it (0.7 to 1.2 m of water over each) | the heightmap | up the shore (2 to 5 m over the sea), the fire and stores clear of the flight’s tree |
| **Yoda’s escape pod** on a hillside: 23 m of fall across its 12 m flat | the same | moved to a level shelf, `[28, -414]` (2 m), with Chewbacca and the quest’s three parts |
| 736 draw calls here against the 700 row, 576 on CI | `galaxy-check` | nothing of the site’s to trim: its scatter rows are all the flight’s (`game`), the calls are the level’s and the people’s. Left. |

### Dagobah

| what | how it was found | what was done |
| --- | --- | --- |
| The floor round the landing bare: three plants to a hundred square metres | the landing’s shot | reeds, toadstools and the drop’s low bush close set within 80 m (820 more, casting nothing) |
| **The X-wing in the bog** showed two cannon tips, and its “hanging weed” hung in the air over the water in a row: the cones were stood in the bog’s frame, not the ship’s | the place’s shots | `props/forest.js`’s `xwingbog`: the ship and its weed one hull, sunk, pitched and raised together; the place sinks it 0.7 m, a wing, a cannon and the striped fuselage out of the water |
| The logs’ moss a lime green in the grey swamp | the training ground’s shot | the swamp’s own grey-green |
| The 46 great cypresses and roots stood one by one round the landing were each solid over most of their box: a cypress’s is its whole crown, some 12 m across (the engine’s session found it) | `__surfaceScene.solidsNear` at a cypress | each solid over its foot: a cypress’s flare 1.8 m out at the water at scale 1, measured beside the player, the roots’ 0.5 m. In the page the nearest cypress is one circle of 1.01 m at its trunk, and you walk under its crown |

### Yavin 4

| what | how it was found | what was done |
| --- | --- | --- |
| The throne room’s crowd, 252 of the Rebellion standing for the medals, was a cylinder and a ball each: rows of skittles beside the modelled people on the dais | the room’s shots | `props/insideForest.js`’s `figure`: boots, legs, a jacket with its arms at its sides, a head with its hair, cap or helmet, in four dresses (troopers, pilots in their orange with a chest box, the fleet in grey with caps, guards), each a little taller or shorter, its skin and the turn of its head its own; still one baked mesh |
| **The grass drawn as black spikes** wherever you stand more than about 170 m from the landing on a small screen, and as a black speckled band 20 m out on a large one | every shot away from the landing | not the site’s: `scene.js` bakes the floor’s light over 170 m round the landing and hands its mask to the grass (`lib/three/groundingNodes.js`’s `floorShadow`), and a blade outside it reads full shade. Sent to the engine’s session. |
| The river’s two drift logs and its scouts on the channel’s side: 3.6 m of fall in 3 m | the heights | a shelf of mud on the north bank (`ground.flats`), 0.7 m over the water; the logs and the scouts on it |
| 3.15M triangles on CI (a small screen), over the 3M row | the nightly run’s line | the rows that cast, above |

## Checked and found right

- Every quest’s steps on all four worlds stand where their words say and can be reached (`sites/validity.test.js`, and this lane’s `sites/forestYavin.test.js`); Dagobah’s X-wing pool and dragonsnake’s pool are 2.2 m deep, and the walker wades them at the knees (no `wadeMax` there).
- Yavin’s sentry stands on the lookout’s deck, 34 m up (the tower’s own floor), not inside its legs.
- No page error on any world. Console warnings only: three’s “Return statement used in an inline Fn()” and “Vertex attribute uv not found on geometry”, the engine’s on every world.
