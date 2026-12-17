# The land

Part of [making a world](README.md). Held by `tat-land`, who writes it as the work is done.

The form of the land at every scale, from the region’s bake to the canyon mouth at 0.5 m; the masks every other part reads; the light maps. The tools are in `scripts/houdini/tatooine/`; the numbers are in `scripts/houdini/world/recipes/tatooine/land.json`.

## The order the land is made in

1. **The layout** (`layout.py`): the column of beds, hard cliff formers over soft slope formers; stream power over the 24 km region at 24 m (Braun and Willett), which says where the canyons run and how far each point is, as a run along the column, from the nearest floor.
2. **The walls** (`walls.py`): each hard bed broken along joints, at any window and cell. This replaced the layout’s own walls, which were that run read through the column with noise added (see *What failed*).
3. **The walls near a camera, in three dimensions** (`walls3d.py`, `wallmesh.py`): what a height field cannot hold.
4. **Erosion** (`erode.py`, Houdini’s Heightfield Erode) and **detail** (`detail.py`) for the ground between the walls.
5. **The masks** (`finish.py`, `share.py`) and **the mesh** (`usd_tile.py`), published to the shared folder.
6. **The light** (`light_data.py`): sky visibility, near occlusion and eight horizon angles, from the very height the game draws.

## What goes in

- The region’s recipe and the column of beds (`layout.py`, its `COLUMN`).
- The drainage net at 24 m, cached as `net.npz` (made once by `layout.py`, about 20 minutes).
- The walls recipe, `walls` in `land.json`: the joint sets’ bearings and their spacing as a share of the bed’s thickness, the brink’s missing blocks, gullies, aprons, laminae.
- Real ground to measure against (*How it is checked*).

## The tool

### The walls by joints (`walls.py`)

```
python walls.py --window X0,Z0,SIZE --cell 0.5 --out DIR [--net NET.npz] [--recipe land.json]
```

- **Joints.** Each hard bed has two or three sets of joints at the recipe’s bearings (33°, 118°, and a patchy 74°), spaced from a lognormal spread whose middle is tied to the bed’s thickness: a 48 m caprock breaks into blocks tens of metres across, a 4 m ledge into blocks of a few metres. Joints wander a little and step sideways now and then.
- **A block stands whole or is gone.** It stands when enough of it, a share drawn per block between 0.35 and 0.9, lies behind the smooth line the run gives; so the wall in plan is joint faces and corners. Some blocks at the brink are gone; a finer set of joints there takes out smaller ones; any sliver thinner than a metre or a fifth of the bed is taken away (it would fall).
- **The face.** How far in from the brink line the face stands at each height: the bed’s own slope, its laminae (0.12 to 2.5 m, lognormal about 0.5 m) each weathered back by its softness, up to 0.7 m, and the brink rounded over (15% of the bed, at most 2.5 m). The brink line is a signed distance softened over a metre: a joint drawn on a grid is a staircase with the grid’s period, and through an 85° face a 0.1 m wobble in plan is a flute down the whole wall.
- **Tops.** Brink blocks have settled, each its own amount, up to 5% of the bed: steps across the top. Joints open across the top, wider and deeper toward the brink.
- **Soft beds** climb from the foot of the next cliff back at their own angle; where they do not reach the brink below, a bench is left (the `ledge` mask). Rills run straight down them, 1 to 6 m apart.
- **Bare caprock.** Where a hard bed's top is the ground (within a metre of its cap), the `rock` mask is 1, less where soil fills a hollow or a joint groove (the ground 2 cm to 30 cm under its 8 m mean).
- **Gullies** cut the soft slopes and the aprons, straight down the fall line: the noise is read at the cliff-foot point each place falls from, smoothed 8 m along the foot so the blocks of a broken ledge share their gullies. Three sizes: 5 m across dying out within about 30 m of the foot, 12 m and 30 m across deepening downhill to 3 and 6 m.
- **Canyon floors.** The active channel follows a warped copy of the stream’s line, so it wanders across the floor (up to three tenths of the half-width, over about 150 m); it is 28% of the floor’s width (3 to 14 m) and cut 0.6 to 1.6 m, its banks steep in some stretches and gentle in others, with gravel bars in it. Patches of older floor stand 1 to 4 m higher as terraces, their scarps facing the channel at 33°. The `channel`, `bar` and `terrace` masks go to the shared set.
- **Gullies.** Where a joint meets the brink, some open into slots a few metres into the rock, with a chute below, deeper and wider downhill.
- **Aprons** of fallen rock under every wall that feeds one: concave, about 38° under the wall easing to 26° at the toe, as high as a share of the wall above, with lumps the size of what falls (a fifth of the bed’s blocks at the top, all of it at the toe), cut by the chutes. Only on the bench the wall stands on.

Every distance is Euclidean (scipy’s EDT), so nothing lines up with the grid.

### Fans and washes (`alluvium.py`)

At a cell of 4 m or less, `layout.py`'s plains hand the fans and washes to `alluvium.py`; coarser, they keep their old smooth cones. Real fans are a patchwork of surfaces of different ages, and that is what it makes:

- **Coordinates that follow the water.** On a fan: the distance from the apex, and the arc across it read in radial bands a factor of two apart, each with its own noise. A thread keeps its width as it runs out, and threads part and join from one band to the next, with no spokes from the apex. In a wash: the distance along its line (laid every 2 m) and across it. Near a wash the wash's frame is used, out on a fan the fan's, blended between. The noise of every fan near a cell is weighted by how near, so no seam runs where the nearest fan changes.
- **Ages.**
  - The active belt is the wash itself.
  - Young lobes reach 1.3 to 2.6 of its half-widths from its line.
  - Beyond them are middle-aged surfaces, with old ones in patches about 400 m across.
  - The surfaces stand 0.35, 1.0 and 1.9 m over the active belt at the apex, converging to three tenths of that two fan lengths out: the trench at the fan's head.
  - Their edges are eased over about 6 m, so a scarp stands at a gravel's angle.
- **Threads and bars.**
  - Braided threads about 9 m across and five times as long, cut 0.45 m in the active belt and 0.25 m on the young lobes, where they survive only in patches.
  - Bars between them stand 0.3 m.
  - Boulder levees (0.35 m, stones 0.3 to 1.2 m, larger toward the apex) run beside the threads near the apex.
- **Old surfaces.** Rills every 18 to 27 m cut 0.45 m deep near an old surface's edge and die out within 60 m. Threads abandoned on the middle and old surfaces stay as shallow silted lows.
- **What it gives the shared set.** `allu_age`, `allu_thread`, `allu_bar`, `allu_swale`, `allu_levee` and `allu_boulderM` travel in `walls.npz`, and `share.py` turns them into masks:
  - on a fan, pavement is age: none on the active belt, closed on the old surfaces;
  - varnish darkens with age;
  - silt lies in the swales and dead threads;
  - the boulder trains set `block`.
- **Numbers.** Relief on a 600 m crop of the mouth's fan, against the floor rule of 0.02 and 0.2 m:

  | relief at | before | now |
  | --- | --- | --- |
  | 2 m | 0.004 m | 0.042 m |
  | 8 m | 0.019 m | 0.174 m |

  The fan's ground shows no grid direction (bias 0.89).
- The numbers live in `alluvium.DEFAULT`; the recipe does not carry them yet.

### The walls near a camera (`walls3d.py`, `wallmesh.py`)

```
python walls3d.py WORK --box X0,Z0,X1,Z1 --voxel 0.4 --out VOL.npz
hython wallmesh.py VOL.npz OUT.usd [--reduce 35]
```

A density volume at 0.2 m, built across the faces rather than down them: a height field cannot draw an 85° face running across its grid, nor anything under an overhang.

- The ground, the benches and the tops are `walls.py`’s land with the faces taken out (it writes this as `ground`, with each hard bed’s brink as a softened signed distance, its face profile, its top and how far each brink block settled).
- Each hard bed is rock where the distance inside its brink, in plan, is more than its face profile at that height, less what has come away:
  - partings, the bedding planes inside a bed, 1.5 to 12 m apart: each a notch 0.3 to 1.2 m high and up to 1.5 m deep, open along 60% of a face and shut along the rest;
  - slabs fallen from the layer between two partings: the plan cut into cells about 7 m across, three in ten gone to their own depth (up to 0.6 m), so a scar has a flat back and square edges;
  - chips up to 0.25 m over a quarter of every face.
- Under every hard bed, the soft bed below is cut back into it, 0.3 to 2 m deep and up to 3 m high, deepest at the contact: the overhang that makes a caprock read as one.
- Pieces not joined to the rest are taken away.

Houdini meshes it (Convert Volume at 0.5, PolyReduce to half, normals with a 35° cusp) and writes a USD mesh. The land’s mesh leaves a hole under the box. A 120 m box at 0.2 m is 314 million voxels.

### The shapes of 1 to 3 m (`form13.py`, land v3; in test)

```
python walls.py --window X0,Z0,SIZE --cell 1 --out WORK --net NET.npz --recipe land.json --form13
python walls3d.py WORK --box ... --voxel 0.2 --recipe land.json      # reads the form13 fields walls.py wrote
```

Found by the guide on 17 December: nobody made shapes between 1 and 3 m. The walls had shapes of tens of metres, the surfaces had those under 0.5 m. Between them, version 2 was smooth or filled with noise: billowed lumps on the aprons and ridged noise for the rills. Version 3 makes every shape of that size from something that makes it in a real canyon. The numbers are in `land.json`, `walls.form13`, and are ours, chosen from the beds' thicknesses.

| shape | its cause | how it is built |
| --- | --- | --- |
| **ledges** | The top laminae of a hard bed (0.3 to 1.4 m thick, three of them) weather back from the brink, each block by its own amount. | Each lamina block ends 0.5 to 3 m behind the one under it, or flush (three in ten). The brink is a stair of square steps, in plan as well as in height. |
| **joint-bounded blocks** | The laminae have joints of their own, two sets at the beds' bearings (33° and 118°), 1.7 and 2.4 m apart on average, with a lognormal spread. | The joints open on the bare tops as grooves 0.3 to 0.7 m wide and up to 0.5 m deep, and in the faces as slots. A face's slabs fall out between two joints and two partings (35% of them, 0.2 to 0.9 m deep), in place of version 2's round 7 m cells. |
| **gullies** | Water off a cap runs down its joints. | A rill starts on the slope below every joint of the bed above that meets the brink. It is V-shaped, 1 to 4 m across and 0.15 to 0.9 m deep, and grows over the first 25 m downhill. Version 2's smallest gullies, placed by noise, are gone; the 12 m and 30 m gullies stay. |
| **fallen-block aprons** | Blocks fall from the bed above. They part along its laminae, so they are tabular. The fall sorts them: small near the wall, large at the toe, the largest rolled past it. | There is one candidate in each 2.5 m cell of a grid laid across the region, kept by the apron's share of blocks there. Each block is 0.5 to 4 m long: the bed's own block size, broken again at the laminae's joints (2 m), with a lognormal spread. Its width is 0.45 to 0.85 of its length and its height 0.3 to 0.65. It is turned, tilted up to 14°, and buried 15 to 45%, more near the wall. Version 2's billowed lumps are gone. |
| **bed steps** | Thin harder interbeds inside the soft marl and shale stand out. | They are 0.15 to 0.6 m thick, 1.5 to 6 m apart, and level along the strata. Each is a riser at 62° with a gentler bench over it, broken where the interbed's own joints let a block go (35%). The slope still falls everywhere, so no hollow is made. |

In the height field, every shape is drawn at 1 m. In the wall meshes, `walls3d.py` draws the ones a 1 m grid cannot hold sharp at the voxel, not read off the grid:

- the stair of the laminae;
- the grooves and slots of the joints;
- the face's blocks between joints and partings;
- the fallen blocks, as boxes with their edges barely rounded and chipped.

The same integer hash, keyed on the joint's index or the region's grid cell and never on a row number, picks the steps in both, so they agree.

New outputs beside the masks:

- `fallen.npy` and `fallen.exr`: how far a fallen block stands over the apron, in metres;
- `fallen-blocks.npz`: every block as a box, with its centre, half sizes and axes.

These blocks are land, so placement should not lay a second stone on one.

Tested by `test_form13.py`:

- the hash is the same in numpy and numba;
- the joints are 1 to 3 m apart;
- the stair only steps down toward the face;
- the interbeds keep every slope falling;
- the blocks grow toward the toe and are part buried.

**Result, 17 December.** `land/mouth-v3` is built by `houdini-terrain/mouth/run-mv3.sh` and then `run-mv3-w9.sh`.

- It took 8.5 minutes on 1.5 threads, using 7.2 GB at most.
- There are 8,909 fallen blocks on the tile (median 1.86 m, 90th percentile 3.73 m). They cover 0.65% of the window.
- The hollows test passed: the deepest closed hollow is 0.99 m.
- A tenth wall mesh, `w9`, covers the escarpment the `wall` shot looks at (x 5100..5220, z 1690..1810). Until then that shot had been judging the height field's faces.

On a shaded relief of the heights at 1 m, version 2's slopes carry ridged noise in even stripes. Version 3's slopes carry fewer, wider rills, with benches across them. Its brinks are stairs, and its aprons carry single blocks.

What failed:

- **Blocks too large.** The first sizes came from the bed's own blocks. Under the 14 m cliff those reached 5.6 m, so most blocks sat at the 4 m cap (median 3.7 m). A falling block breaks again along the laminae's joints, so its size is now held to about 2 m with a lognormal spread (median 1.9 m).
- **A 512 m crop was no test.** The drain lifts any canyon that reaches the window's edge up to the plateau, which filled 92% of the crop. Form is judged on the whole tile.

**Before and after.** Both frames are 960 x 540 at 64 samples, morning light, through `render.py`, with the shared cameras. They show the land and its materials only: no stones, no close patches, no wear. The pair is in `renders/2026-12-17-land-v2-v3/` (`over-v2-v3`, `wall-v2-v3`).

- **`over`:** the cliffs in the wall boxes now break into joint blocks and stepped laminae, and the aprons carry single blocks. Version 2's faces were smooth columns.
- **`wall`:** this frame judges nothing, in either version. The shared camera was placed on land v1. On v2 and v3 its eye stands 1.3 m over a 33° apron, 40 m above the floor, and the slope 3 m ahead fills the frame. Moving the eye about 20 m south-east, to (5233, 1693), puts it at the foot of the step. That is tat-scene's to decide.

**Version 2 of v3 (`land/mouth-v3/v002`).** The judge passed v3 over v2 on `over`, with two faults left: the far cliff tops were still smooth vertical curtains, and the stair and blocks showed the 1 m grid's steps.

- **Every wall gets a volume** (`wallboxes.py`):
  - The tile is cut into 120 m cells on the grid of the near boxes.
  - Every cell with at least 150 m² of ground steeper than 50° gets a volume with all of form13's shapes: 136 of them. The voxel is 0.4 m within 600 m of the mouth and 0.5 m beyond.
  - A cell that a near box covers in part is cut to the strip that is left.
  - `wallmesh.py --list` meshes a batch in one Houdini start: on this PC, starting programs is what is slow.
- **The land near the cameras at 0.25 m** (`walls.py --cell 0.25 --lift-from`, `near.py`):
  - A 512 m window, x 5100..5612 and z 1350..1862, holds the nearest 100 m of `walk`, `ground`, `wall`, `people` and `ship`.
  - It is built by the same recipe at 0.25 m. It takes the drainage lift of the 1 m tile: drained on its own, a window's canyons climb to the plateau at its edges.
  - Every mask is made at 0.25 m. The exceptions are `flow`, `wind` and `shelter`, which need what drains or blows in from outside; they are the tile's, read bilinearly.
  - Over the last 16 m to the window's edge, heights and masks ease into the tile's, so the fine mesh lies on the coarse mesh's edges.
- **`land.usd`** leaves out the tile's quads under the window. It carries the fine land as `/World/Land/mouth/near`, a child of the tile's mesh, so it inherits the tile's material and settings.
- **`heights.json`** lists the fine tile first.
- **Publishing** is by version and pointer: `land/mouth-v3/land.usd` (a small USDA), `current.json` and `heights.json` point at `v002/`. The first v3 is kept whole in `v001/`.

### The region and the heartland (`heartland.py`, `heartland_usd.py`, `sphere.py`; in test)

The region's first land was a 12 m stand-in, and two things gave it away from the air:

- terraces like contour lines;
- an orange seam round the canyon mouth, which had been made on its own.

The region is now made by the same recipe as the mouth, in tiles, so that it is one land.

1. **One drainage lift for the whole area.**
   - `walls.py` runs once over the whole area at 16 m (32 m for the heartland). Every finer tile then takes that land's fill with `--lift-from`.
   - Each tile was drained on its own before. Then its canyons climbed to the plateau at its edges, and two tiles disagreed where they met.
   - The fill is taken as a level, not as a lift. Added to a finer land whose brinks lie a little otherwise, the lift stood up as a rim of spikes along every edge of a fill.
2. **Basins stay basins** (`--basin-km2 0.5`).
   - A closed basin larger than half a square kilometre that lies mostly off the canyon floors is a playa. Those are real in a desert, so it is left as it is.
   - Filled flat as the mouth tile's drain did it, a basin became a featureless plane tens of metres high: 64% of a 4 km test window. The canyon floors are still filled from their mouths.
3. **4 m tiles of 8 km, made apart with 512 m more on every side** (`tiles.py`), then blended over their 1,024 m of overlap. No tile's edge shows, even where its walls and aprons do not know the rock beyond.
4. **The canyon mouth is met, not overwritten.** It keeps its own land, `land/mouth-v<N>`. The region leaves the mouth's window out, and over the 300 m round it the region eases its heights into the mouth tile's edge.
5. **The film places get 1 m windows of 2 km** (form13 on), with their last 64 m eased into the tiles.
6. **Streamed USD.** `land/region/land.usd` holds one payload per tile and one per place under `/World/Land/region`:
   - Each tile file has a `lod` variant set, `4m` and `16m`. Tiles within 3 km of a place or of the mouth choose `4m`; the rest choose `16m`.
   - Each mesh carries `st` over the whole area, eight masks as primvars (the rest are `.npy` beside it) and normals.
7. **The sphere.** Every tile is a chart on Tatooine's sphere: radius 5,232.5 km, azimuthal equidistant about 33.6 N, 8.0 E, x east, z north, in metres of arc, with heights radial above the datum.
   - `heights.json` states the anchor, the radius and the chart.
   - It also states `sphere.check_tile` on the tile furthest from the anchor: its corners' chart distances against their great-circle distances agree to 0.0 m, and the round trip as well. Along its 8 km edges the chart is longer than the great circle by 0.06 to 0.16 m, the chart's own distortion (1 in 50,000).

`land/region` v001 is the 24 km region: nine tiles, with no places yet. v002 is the heartland (FINISH.md, 18:40 UTC): x -42 to +14 km and z -23 to +52 km, 70 tiles, and 13 film places at 1 m.

What is still wrong: the layout's river network (`net.npz`) covers only the 24 km region. Outside it, the heartland is plains and one long escarpment, without canyons, until the network is solved over the whole area.

## What comes out

`land.usd` brings the wall meshes in as sublayers from `walls/` beside it (`/World/Land/<tile>_walls/w0`, ...), with the height field’s quads under each wall’s box left out.

In the shared folder, `land/<tile>/`:

- `height.npy`, `height.exr` (metres), `heights.json` (where each height grid lies, for cameras and placement).
- The sixteen masks, each as `.npy` and `.exr` (channel `Y`; `wind` as `X`, `Z`).
- `meta.json`: window, cell, row order (row 0 south in `.npy`), units, and what each mask means.
- `land.usd`: `/World/Land/<tile>`, a mesh with normals, `st` and every mask as a primvar.
- `masks-sheet.jpg`: all masks on one page.

## How it is checked

Against 1 m lidar of real ground of the same kind, by `measure.py`: relief after the slope is taken out, over 1, 2, 8, 64 m; slopes and how much of the land lies in each band; needles (a cell more than 15 m above its four neighbours); grid bias (how much of the land’s ridges and valleys run within 2° of the grid’s axes and diagonals, against elsewhere: 1 is none); drainage density; the slope of the height spectrum from 4 to 128 m.

| source | what | licence |
| --- | --- | --- |
| USGS 3DEP 1 m, tile `USGS_1M_12_x51y425_UT_StatewideSouth_2020_A20` (Factory Butte, Utah: a hard cap over Mancos shale, badlands) | cliffs, rubble, shale slopes | public domain (United States Geological Survey) |

| measure | lidar, cliffs | lidar, shale | ours |
| --- | --- | --- | --- |
| relief over 8 m | 1.06 m | 0.15 m | 4.9 m (crop c2, before the walls were meshes) |
| slope, 99th percentile | 75.7° | 26° | |
| land between 32 and 37° | 7.4% | | 10.8% |
| needles | 0 | 0 | 87 |
| grid bias | 1.01 | 0.99 | 0.93 |
| drainage density | 22.0 km/km² | 17.8 km/km² | 17.4 km/km² |
| spectrum slope | 4.0 | 4.5 | 2.9 |

Ours is far too rough at a few metres (relief over 8 m five times the cliffs’ lidar, a spectrum much too flat), partly the height field’s vertical faces at 0.5 m; the needles are thin blocks left standing. The measure has to be split by kind of ground (wall, apron, bench, floor) before it can say more.

## How long it took

On the desktop (RTX 5090, 16 cores): `walls.py` over a 600 m square at 0.5 m, 75 to 125 seconds; a 120 m wall volume at 0.2 m, 25 seconds; its mesh in Houdini, about two minutes; a clay frame in Karma XPU at 1920 x 1080 and 32 samples, 30 seconds. The light over the game’s 2,049² heights, 20 seconds.

## What failed, and why

- **Curtains.** The layout’s first walls were the run from the floor read through the column, with billow noise bitten out and ridged noise as flutes. Erosion rounded the flutes into evenly spaced folds ending in wax cones: curtains, not rock. Rock breaks along joints; the walls are now made that way.
- **Ribs on the faces.** A height field at 0.5 m cannot draw an 85° face running across its grid: each cell is a riser, and the faces read as organ pipes. Faces near a camera are meshes from a volume; the height field keeps the far land and the game.
- **Flutes from the grid.** With the faces as meshes, a 1 m flute ran down every face: the brink line was the edge of a mask on the grid, a staircase of the grid’s period, and an 85° face turns a 0.1 m wobble in plan into a flute down the whole wall. The brink line is now softened over a metre.
- **Laminae too small to see.** Thin beds of about half a metre cannot live in a 0.5 m height field on an 85° face (seven samples over 40 m of height), and recesses of a voxel or two vanish on a 40 m face. The faces need structure a few metres across: partings and fallen slabs.
- **Detail only at the top and foot of a face.** The volume first added its detail where the vertical distance to the height field was under 4 m; on an 85° face that is a sliver at the top and the foot. It now judges depth across the face.
- **Melted wax.** Recesses applied to the height field’s vertical distance, scaled by a slope that varies smoothly, round every edge into bulbs. Each hard bed is now built across, from its signed distance in plan.
- **Spikes as tall as the apron.** The caprock’s apron was let lie only on the plan of the bed below; that bed, a 4 m ledge, stood as scattered small blocks out on the slope, and each got the apron’s height there, up to 60 m, as a spike one cell wide. They were the tall pillars and slots in every frame and most of the needles (62 in the 600 m crop). An apron now lies only where it is joined to the foot of its wall, at most 55% of the wall’s height, and where its bench ends it spills over at its angle of rest (17 needles, then fewer).
- **Judging the wrong rock.** For several rounds the frames of the wall were judged while the camera looked past the meshed box at the height field’s faces. Trace the camera’s rays to the land first, and make the box hold everything in the frame.
- **Slabs as slots.** Fallen slabs 3.5 m across and a layer tall, up to 1.3 m deep, read as rounded vertical slots, and the brink’s missing small blocks (a third of the bed across) left full-height notches. Slabs are now 7 m and shallower; the brink’s blocks are seven tenths of the bed, and slivers under 3 m are taken away.
- **Cloth.** The first gullies on the slopes fanned out round every small block of a broken ledge, each from its own distance cone, and the slopes read as draped cloth: the curtain fault by another road. Reading the gully noise at foot points smoothed along the foot made neighbouring blocks share gullies; the slopes still need deeper, sharper gullies that join downhill, from real drainage.
- **Rubble as a skin.** Where a bench ended, the rubble was held to the ground under it plus 0.2 m and the angle of rest times the distance to the apron’s own nearest edge. Aprons are narrow, so that distance was small everywhere and the rubble lay as a skin on the steep soft slope beneath: half the aprons stood over 50°. Counted from the brink of the bench below instead, the median apron is 34° (32–37° is the angle of rest), the share at 32–37° doubles, and the slopes no longer look draped. Found by switching the gullies, the lumps and the spill off one at a time on a 400 m crop and measuring slope at 1 m.
- **A canyon floor 30 m under its own mouth.**
  - In version 1 the mouth stood at 114.3 m and the floor inside at 83 to 85 m. That made a closed pit of 13 hectares, 55 m deep at its deepest, which water could never have cut.
  - The canyon also ran out of the tile's north-east edge, where the region's plain mesh stood as a flat wall about 150 m high.
  - `walls.py` now drains the land after despike (`drain()`):
    - Where a canyon reaches the window's edge, it climbs to the plateau over the last 250 m. The plateau is the 300 m maximum of the heights, smoothed.
    - A priority flood from the window's edge (Barnes, Lehman and Mulla, 2014) then fills every hollow deeper than 1 m from its outlet, rising 1 m in 100 inland. So the floor starts at the mouth's spill height and rises up the canyon.
    - Hollows shallower than 1 m (swales and bars) are kept.
  - Where the walls do not fit above the raised floor, they are lower: the fill buries their foot.
  - The test: `flood(h, edge_seed, 0) - h`, the depth of every closed hollow, is at most 1 m. The build publishes only if it passes, and writes `"hollowsTest": "passed"` into `meta.json`.
- **Walls that rendered white.** The wall meshes carried no `st` and no masks, so a stage that bound the land's material by its primvars had nothing to read on them. `usd_tile.py` now writes the land's `st`, every mask and the wind onto each wall mesh, read bilinearly at its points, and tags it `land:material`.
- **A crop was another land.**
  - A 400 m crop cut from the mouth tile had no cliff where the tile has a 33 m face. The joints were laid from the window's own edge, and each block's chances were hashed on labels numbered per window.
  - Now the joints are laid across the whole region from a fixed start, and the chances hash each block's region-wide id.
  - Two crops offset by 100 m and 50 m now agree exactly 80 m in from their edges. Nearer the edges, a block's share behind the smooth line and the distance transforms see the window.
  - So a tile meant to meet its neighbours is built with an 80 m pad and cropped.
- **Dimples in a lattice.** Chips of one size, a quarter of them gone, read as studs in rows. They now come in three sizes, 1.5, 4 and 10 m, a fifth, an eighth and a fourteenth of them gone, each deeper than the last.
- **Columns a metre apart.**
  - In the first frame of the whole tile, a diagonal face at the mouth was a palisade of round columns a metre apart. The face was the mesh, not the height field.
  - `walls3d.py` read the 1 m fields (the brink's distance, the ground, the caps) bilinearly at 0.2 m voxels. That gave a flat facet in every cell with a crease at every grid line, and smooth normals rounded each facet into a column.
  - Read through a cubic B-spline the creases go. The B-spline softens a field by about half a cell.
  - Taking the brink's distance from the joint lines instead (exact, not on the grid) was tried first and made it worse: jaggies and islands where it met the raster.
- **The bare plain.**
  - The v1 fan was a smooth cone. Its relief was 0.004 m at 2 m and 0.019 m at 8 m: a tenth of real ground. Its only texture was polar-noise ribs, which ran as spokes from the apex.
  - Noise read in fixed angle runs out as spokes. Read in radial bands, it keeps a thread's width.
  - The first threads were scratches a metre wide, because the noise's spread was taken as 1 when it is 0.23 (0.115 for billow, about a mean of 0.25). Amplitudes are now given in metres RMS, with the noise divided by its own spread.
- **Pillars on nothing.** Blocks of a thin ledge two or three cells across stood 15 m over the slope below them: the needles of the 1 m tile. A piece smaller than 12 m², or than six tenths of the bed across squared, is now taken away.
- **Places on the PC.** A walls build of the whole tile runs four minutes on many threads, so it is a heavy job: start every build, mesh and frame through `C:\houdini-space\tools\take_place.py` with `OMP_NUM_THREADS` and `OPENBLAS_NUM_THREADS` set, never a lock script of your own.
- **Columns a cell wide.** Along a face's diagonal edge single cells were left standing 15 to 30 m over all four neighbours. A last pass brings any cell more than 3 m over all its neighbours down to the highest of them: the 2,048 m tile at 1 m went from 195 needles (v0’s method) to none.
- **The shell rewrote a USD path.** Git Bash turns an argument like `/World/Land/...` into a Windows path; the wall meshes were written under no prim and the script deleted their volumes. Pass `MSYS_NO_PATHCONV=1` to Houdini’s tools, and delete a volume only once its mesh exists.
- **The recipe overruling the code.** `walls.py` reads its numbers from the recipe over its own defaults; a recipe written before a change put the old numbers back. Write the recipe from the code’s defaults whenever they change.
- **Light from behind the camera.** The first frames of the wall had the sun behind the camera, the flattest light there is; relief disappears. The wall shot is lit across the face.
- **A black sky.** Karma’s distant light reads its intensity as radiance over the sun’s half-degree disc unless `normalize` is on; the sun was 30 times too dim and the sky lit everything. The clay frames set `normalize`, and expose on the ground only.
