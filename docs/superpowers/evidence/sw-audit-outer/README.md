# The Mandalorian's worlds, audited: Nevarro, Mandalore, Lothal, Sorgan

2026-12-06, one of nine lanes auditing the Star Wars galaxy's landable worlds (`/galaxy/:id/surface`). Everything here was drawn in headless Chromium's software GL (SwiftShader) through the dev server with `VITE_ASSET_BASE=https://assets.tilakpatell.com`, so the game's models came from the public bucket. Frame times mean nothing there and none is given; draw calls, triangles and megabytes mean the same anywhere. The before numbers are `main` at `41c1479b`; the after are this branch. No picture is kept: each row says the view that makes it again.

## How it was looked at

- **Counts**: `QUALITY=<level> VIEW=640x360 JSON=1 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface <world>` (the landing's frame), at mid and high; low was not run.
- **Places**: `QUALITY=mid node scripts/surface-shot.mjs <world> <x,z,dist,deg> …`, every place from two sides and far, then the changed ones again at `QUALITY=high`, 1280 × 720. A view below is those four numbers.
- **What draws**: the scene's visible meshes counted by their group in the page (`window.__surfaceScene.scene`), which is where “placed one by one” shows: `galaxy-check`'s `DIAG=1` gave every group the same share under software GL (it reads the counter two animation frames after hiding a group, and no frame had been drawn).
- **Solids**: `window.__surfaceScene.solidsNear(x, z, r)` read back after the change, by shape and size.
- **Rules**: `src/components/galaxy/surface/sites/outerRows.test.js` holds what the audit found, for the four worlds.

## The counts at the landing

| world | level | calls before | calls after | triangles before | triangles after | models MB before | after |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nevarro | mid | 155 | 147 | 853,292 | 856,492 | 45.3 | 45.2 |
| Mandalore | mid | 147 | 168 | 901,744 | 932,731 | 28.9 | 30.0 |
| Lothal | mid | 123 | 169 | 759,963 | 733,130 | 25.9 | 30.3 |
| Sorgan | mid | 125 | 142 | 1,380,545 | 1,398,501 | 20.3 | 20.6 |
| Nevarro | high | 141 | 149 | 789,031 | 824,486 | 95.7 | 102.1 |
| Mandalore | high | 203 | 180 | 1,332,622 | 1,484,733 | 53.4 | 59.9 |
| Lothal | high | 195 | 171 | 1,363,485 | 1,440,225 | 65.2 | 67.3 |
| Sorgan | high | 148 | 143 | 2,036,922 | 1,866,854 | 38.3 | 41.9 |

The mid row's ceiling is 500 calls and 1.5M triangles, the high row's 900 and 3M (`src/lib/budgets.js`): every world is under its row at both. `BUDGET=1` still says FAIL against `lab/baseline/surface-<level>.json`, before and after: that baseline was made without the bucket's game models (its Nevarro is 84 calls at mid), and is the orchestrating lane's to make again.

Read these with three things in mind. The megabytes are whatever had come down when the frame was counted, and move by ten or twenty between runs of the same code. The high rows move as much in calls: `main`'s Lothal at high was 147 calls and 1.63M triangles an hour before it was 195 and 1.36M here. And the landing's frame went **up** at mid on three worlds: Mandalore's and Lothal's places gained things that are in the landing's view (a covert's stores, a factory's yard: a thing has no far cut), and a row is drawn whole wherever you look. Where rows pay is among the things themselves, below.

**The high rows are indicative only.** `galaxy-check` counts for four seconds, and under software GL at high the frame guard is still letting things in, a shader a frame: Nevarro on this branch read 44 calls and 73,378 triangles (less than its ground alone), twice. Counted for a minute it climbs tick by tick and stays (`48, 24, 42, 44, 44, 52, 55, 60, 71, 73, 77, 91, 102 … 147, 147, 148`). So the after column at high is the last steady ticks of a one-minute count of the final code, four worlds drawing at once (Nevarro, Mandalore and Sorgan; Lothal was still climbing at 156 calls when its minute ended, and its row is an earlier four-second read), and the before column is `main`'s four-second read, which may be short of its own whole frame. What they show is that nothing at high is near its row. The check's window is the orchestrating lane's to lengthen.

## Rows, and where they pay

`surface-shot`'s own frame counter (draws over its two frames, so higher than the table above, but the same before and after), `QUALITY=mid VIEW=960x540`:

| world | view | draws before | after | triangles before | after |
| --- | --- | --- | --- | --- | --- |
| Sorgan | the deep woods `-120,220,30,150` | 587 | 133 | 1,366,555 | 1,479,192 |
| Sorgan | the village `180,120,30,70` | 755 | 507 | 1,846,765 | 1,870,617 |
| Mandalore | the mines `-200,-180,25,210` | 281 | 165 | 1,104,736 | 945,424 |
| Mandalore | Sundari from the west `300,170,120,250` | 207 | 196 | 1,106,496 | 1,211,496 |
| Nevarro | the square `148.8,-65.4,14,70` | 278 | 262 | 1,192,116 | 1,194,516 |
| Nevarro | the ring lane `198,-55,12,180` | 202 | 161 | 1,093,633 | 1,021,780 |
| Nevarro | the cantina's door `143,-80.4,10,340` | 151 | 142 | 981,963 | 977,869 |
| Nevarro | the watch hill `283.8,-217.8,30,200` | 202 | 185 | 1,043,102 | 1,045,302 |

Things put one by one, by the site's own data (places' and the site's `things`), and what stands in rows instead:

| world | put before | put after | in rows after |
| --- | --- | --- | --- |
| Nevarro | 144 | 109 | 35: 23 lamps (the town's amber, the Empire's white), 12 lava rocks |
| Mandalore | 44 | 13 | 41: 38 glass shards (a row a stand), 3 lamps |
| Lothal | 31 | 42 (the factory's yard is new) | 5 lamps |
| Sorgan | 125 | 71 (the camp, the ponds and the village's dressing are new) | 70: the deep woods' 40 firs and birches and 30 ferns |

**A row is for the light, the many and the close together.** Three things were tried and put back, each for the same reason: three's instanced mesh is drawn whole or not at all, where a thing put on its own is drawn only in view.

- *Nevarro's 39 houses, 12 rim domes and 8 stalls* (10,000 to 14,000 triangles each): as rows the square drew 250 against 278 draws and 1,464,044 against 1,192,116 triangles, the landing 148 against 155 draws and 1,018,780 against 853,292.
- *Lothal's sixteen spires* (16,000 triangles each, no far copy): 174 calls and 1,030,385 triangles at the landing as rows, 144 and 700,919 put.
- *One row over two stands*: Sorgan's village and deep woods (420 m apart) as one row a kind is never out of view: 161 calls and 2,024,749 triangles at the landing, over the mid row's 1.5M. A row a stand was 150 and 1,565,561, still over. So the deep woods are rows (70 things in sixty metres) and the village's thirty trees are put, each saying its trunk (`solid: { r }`): 142 and 1,398,501. Mandalore's two stands of glass are two rows for the same reason (171 calls and 1,103,731 as one, 168 and 932,731 as two).

Trees, ferns, shards, rocks and lamps are 100 to 3,000 triangles each: those are the rows (`sites/outerRows.js`; its test names the kinds).

## The planet flight reads these sites

`/fly/:planet` stands a site's places at its POIs from the air (`src/lib/land/flight/landmarkTables.js`'s `SITE_PLACES`: a place's things and the loose things nearest it), out of its own pack of files (`expanse/flight/pack.js`, held by `landmarkFiles.test.js`), and its tables copy each site's ground look and water (`planets.test.js`). So here:

- Sorgan's ponds are a prop of the site's (`props/outer.js`'s `krillpond`: a sheet of water in a pit the site digs, the krill glinting under it), not a `water` level of the world's: the flight's Sorgan keeps its own lakes at −10 m, and its test holds a site's water to the flight's.
- Lothal keeps its palette: a paler `road` for Capital City's streets was tried and taken out (the plaza is dark because the blocks' shadows fall across it, the sun at 20°).
- What the audit added to a place uses kinds the flight's pack already holds (the factory's E-web and the game's containers were taken out for that), and the stands that became rows are given back to the flight as its own rows for these worlds (`SITE_PLACES`' `extra`: the deep woods' trees, the lava flats' rocks), so its POIs stand as they did (`landmarks.test.js`'s three things at least).

## What was wrong, and what was done

| world | found (the view) | cause | done |
| --- | --- | --- | --- |
| Sorgan | a wall as wide as each tree's crown in the deep woods and round the village (`solidsNear`) | a model put on its own is solid over 0.85 of its whole box (`placer.js`, `footprint`) | the deep woods are rows solid at the trunk, the village's trees say their trunks: circles of 0.3 to 0.9 m read back at both, no box but the huts' and the logs' |
| Sorgan | “huts on stilts over the ponds”, and no water anywhere (`180,120,60,250`) | nothing drew any | five ponds dug round the huts, knee-deep, a sheet of water in each (`krillpond`), the village's flat 0.45 m over them (the test holds each pond to its pit) |
| Sorgan | the raiders' squad stood in the middle of their tent (the data) | the quest's spawn was the tent's own spot | the spawn is the yard beside it; the camp has three tents, a fire, the loot |
| Sorgan | 300 meshes of trees and ferns in the scene (`things / Sketchfab_Scene`), a draw each in view and another into the shadow | 107 put one by one | the deep woods' 70 are rows |
| Mandalore | Sundari solid as one square 110 m a side, a wall out past the dome's corners (`solidsNear 300,170,100`: `box 55.3x54.6`) | the same box rule | `solid: { r: 60 }`, round as it stands |
| Mandalore | the Living Waters' step on a 0.89 slope with nothing there but a needle (`-200,-180,25,30`) | the mines had no flat | a levelled shelf, a shaft sunk in it, the needle and three lamps at its lip, the covert's stores |
| Mandalore | the three Mandalorians stood in a tent (`-120,220,18,20`) | their middle was the tent's | moved to the fire's far side; a third tent, a welder's rack, stores |
| Lothal | red flowers and bushes in the straw (the landing shot) | the flora's `Flowers` tint was a multiplier (`#f2e6bc` × the kit's red is red) | a recolour, as its grass and leaves are |
| Lothal | the farmers' middle inside the plaza's dome; the factory's garrison and the quest's eight troopers in the bunker, and its power switch at the bunker's middle | each stood at its place's own spot | the farmers south in the plaza, the troopers in the yard, the switch a console in front of the bunker |
| Lothal | “where the TIEs are built” was one bunker and a crate (`-220,-200,45,45`) | an empty place | an annexe, two parked TIEs, the Empire's cargo, a mast, lamps |
| Nevarro | the hand-off's “the 23 lamps could be instanced” | each a built post put on its own, two meshes | two rows (the town's amber, the Empire's white), four draws; the lava flats' twelve rocks a row too |
| Nevarro | the town's houses, domes and stalls, a draw each | | tried as rows and put back: see above |

## Seen, and not this lane's

Sent to the orchestrating lane, each with its view:

- **The grass field's blades at mid** are a few wide triangles (Lothal `-108,32,40,100`, Sorgan `120,60,40,225`, `QUALITY=mid VIEW=960x540`): shark's teeth half a metre across on Lothal, dark cones on Sorgan. At high the same views are fine straw. `lib/three/grassNodes.js`.
- **The kit's bushes far off on Lothal are vivid green** on the straw (`-108,32,40,100`, mid and high): the site's leaf recolours reach the near meshes, not the far stand-ins.
- **A thing put on its own is solid over its whole box** (`placer.js`'s `footprint`): every world's `grove` of tree models is a stand of walls.
- **The line across the ground** some metres ahead of the camera at every landing here (the mid landing shots), the hand-off's ground-map edge.
- **The weather's motes** as bright or dark discs against the sky on Mandalore and Lothal (already on its list).

## Left

Written into the hand-off's “The Mandalorian's worlds, what's left”: Capital City's blocks, Sorgan's built spruces and a tarp for the raiders' walker are models to ask for; nothing was walked by key or seen on a GPU.
