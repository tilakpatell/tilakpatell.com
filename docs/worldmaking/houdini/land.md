# Land in Houdini

Part of [Houdini, step by step](README.md). How the form of the ground is made, from a planet-sized solve down to a 2 km tile at 1 m, with the masks every other part reads and the light maps the website reads. The land lane’s own page, written as it works, is [the land](../land.md) (fuller on its branch, `claude/houdini-terrain-desktop-b741c4`). References here are to `scripts/houdini/tatooine/` on that branch.

**Where it stands, 17 December.** The tile at the canyon mouth is published (`M/land/mouth/`, version 0, 02:25) and every part builds on it. Its form does **not** pass: walls hung like curtains, rubble was thin, and the relief over 8 m is five times that of real cliffs. The cliffs near the cameras are moving to meshes and scanned rock ([cliffs and rock](rock.md)).

## The order

| step | file | runs in | mark |
| --- | --- | --- | --- |
| the column of beds, and a stream-power solve over the 24 km region at 24 m | `layout.py` | venv | in test |
| the walls by joints, at any window and cell | `walls.py` | venv | in test |
| the walls near a camera as a volume, then a mesh | `walls3d.py`, `wallmesh.py` | venv, then `hython` | in test |
| erosion by water, rockfall and debris | `erode.py` (Heightfield Erode 3.0) | `hython`, on the card | in test |
| a 1 m window cut from the region | `detail.py` | venv | proven (the published tile) |
| masks, `meta.json`, the shared set | `finish.py`, `share.py` | venv | proven (published, read by four lanes) |
| the tile as USD | `usd_tile.py` | `hython` | proven (in every stage render since 17 December) |
| the light maps | `light_data.py` | venv | proven (measured; on the site in pull request 3294) |
| the measure against real ground | `measure.py` | venv | proven as a measure |

## A height map from a solve (in test)

Tatooine has no real elevation data, so its land is solved from causes. The decision, and why: a noise height map with erosion on top was the 16 December bake, and its cliffs read as noise. The plateaus round Tamerza and Mides in Tunisia, the real places the Jundland is modelled on (`layout.py:9`), are hard beds over soft ones cut by rivers, so the land is built that way.

1. **The column** (`layout.py:46`, `COLUMN`): fifteen beds from the bottom up, each `(thickness m, angle its face stands at in degrees, hardness 0 to 1, name)`. The caprock is `(48, 82, 0.95)`, a marl `(30, 33, 0.18)`. Hard beds stand as cliffs, soft ones as slopes. The beds dip gently under the plateau: a tilt of −0.0013 times the layout’s raw slope field plus a slow wander of 10 m over 7 km, is added to every height before the column is read (`layout.py:176`).
2. **The drainage** (`layout.py:261`, `evolve`): a stream-power model on a 1,025² grid (24 m a cell over 24,576 m, `LEM = 1025`), after Braun and Willett: every step fills pits (`_flood`), finds each cell’s receiver with a jittered steepest descent (`_receivers`, jitter 0.6 to 1.4 so channels do not follow the grid), and cuts by `K A^m S` with m = 0.45 (`_cut`). It takes about 20 minutes and is cached as `net.npz`, so the walls can be made again in seconds.
3. **What every point knows**: which canyon it is in, and how far it stands from the nearest floor, measured along the column. Every wall is read from that.

**For a world with real data** (planned): a real DEM can stand in for steps 1 and 2. The United States’ 3DEP 1 m lidar is free and without use restrictions ([USGS, 3DEP products](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services), checked 17 December 2026); the lane already uses one tile of it, `USGS_1M_12_x51y425_UT_StatewideSouth_2020_A20` at Factory Butte, Utah, as the yardstick (below). At 1 m it holds no form under about 3 m, so it gives the large form and the measures, never the close ground.

## Large erosion (in test)

`erode.py` runs Houdini’s **Heightfield Erode 3.0** one round at a time, eight rounds by default (`erode.py:86`):

```
hython erode.py DIR --rounds 8 --ledges 0.9
```

- Settings (`erode.py:30`): `cutangle` 86, `reposeangle` 33, `bankangle` 60, `weathering` 0.12, `removal` 0.02, `erosionscale` 6.
- **Between rounds each point reads the column again at the height it now stands at** (`erode.py:45`, `masks`), and the bed there sets three masks: how fast it wears (`erodability`), how steep it may stand (`cutangle`), how steep a bank may be (`bankangle`). So a gully that cuts through a soft bed slows on the hard one below, and the caprock keeps its brink.
- **The masks go in on the node’s second input.** The erosion nodes read masks only from there; a mask layer on the first input is passed through and ignored without a word (`hf.py:47`). The 16 December region bake concluded that “mask layers had no effect” in Houdini 22.0.508 and blended one global pass per province instead (`scripts/houdini/tatooine/README.md`); this was the cause.
- Afterwards the ledges the 3 m erosion rounded away are cut back from the column (`erode.py:58`, moving nothing by more than a bed), then `heightfield_erode_thermal` with 24 iterations, cut angle 86 and repose 33 brings down what no rock would hold (`erode.py:103`). Its `debris` layer is the talus.
- A guard: if more than 0.1% of the ground goes non-finite or moves over 90 m in a round, the run stops (`erode.py:91`).

**What failed: curtains.** The first walls were the run from the floor read through the column with ridged noise as flutes. Erosion rounded the flutes into evenly spaced folds ending in wax cones. Rock breaks along joints, so walls are now built by joints before erosion, and erosion is kept for the ground between them. **And:** Heightfield Erode makes nothing narrower than three cells, 1.5 m on a 0.5 m grid, so rills of 0.3 to 1.5 m exist only in the 0.1 m patches the plan asks for near the cameras (planned).

## Beds, joints and ledges (in test)

`walls.py` makes each hard bed’s wall as blocks that stand or are gone:

```
python walls.py --window X0,Z0,SIZE --cell 0.5 --out DIR --net NET.npz --recipe land.json
```

- **Joints**: two or three sets at the recipe’s bearings, 33°, 118° and a patchy 74° (`recipes/tatooine/land.json`, `walls.joints`), spaced lognormally about a middle tied to the bed’s thickness. The manager’s rule for that middle (`M/notes/check/tat-land.md`): s = 4.5 t / (6.8 + t) metres for a bed t metres thick, so 0.3 m in a 0.5 m bed and 1.2 m in a 2.5 m bed, from fifteen Moenkopi sandstone beds with a loose fit (R² 0.56), so photographs overrule it.
- **A block stands whole or is gone** (`walls.py:136`, `standing`): it stands when a share of it, drawn per block between 0.35 and 0.9 (`standShare`), lies behind the smooth line the drainage gives. Pieces too small to stand are removed: a piece smaller than 12 m², or than six tenths of the bed across squared, would fall (the land page, “Pillars on nothing”).
- **The brink line is a signed distance softened over a metre** (`walls.py:148`, `signed`). A joint drawn on a grid is a staircase with the grid’s period, and through an 85° face a 0.1 m wobble in plan becomes a flute down the whole wall.
- **Soft beds** climb from the foot of the next cliff at their own angle; where they do not reach the brink below, a bench is left: the `ledge` mask.
- **Aprons** of fallen rock lie only where they join the foot of their wall, at most 55% of the wall’s height, concave from about 38° to 26° (`apronDeg`, `apronFeedMax`). Before that rule, a thin ledge standing as scattered blocks got the caprock apron’s height, up to 60 m, as one-cell spikes: 62 needles in a 600 m crop.
- **Every distance is Euclidean** (scipy’s distance transform, `walls.py:237`), so nothing lines up with the grid.

Timing (proven): 75 to 125 s for a 600 m square at 0.5 m.

## Tiles without seams

Three rules, each learnt the hard way.

1. **Every random choice comes from the recipe’s seed and the thing’s place, never from a row number or a loop count** (`M/PLAN.md`). `walls.py:88` hashes positions; so a tile made at any window and cell agrees with its neighbour where they meet. (Proven for the published tile against the region.)
2. **Read a window with a margin for the filter.** `detail.py:88` reads the region’s eroded height with four cells of margin for its bicubic; `light_data.py:191` lays 1,000 m of the region round a tile (`--pad`) so a horizon runs past the tile’s edge, and past that takes the region’s own horizon. (Proven.)
3. **Where a fine patch sits in a coarse one, set the patch’s rim from the coarse grid and cut the coarse hole a little smaller than the patch.** Placement found a crack between a fine and a coarse land where the patch’s rim did not meet the coarse grid; it was fixed by setting the rim’s heights from the coarse grid between its 2 m knots and cutting the hole 2 m smaller than the box. The stage’s region stand-in has a hole where the tile is and `stage/standin.py` checks that no region vertex lies within 30 m of a camera: a region only 3 m lower once stood 35 to 90 m above three cameras and turned their frames black. (Proven.)

**Two row orders.** The work arrays (`layout.npy`, `hf.py`) run rows **south** first; everything published runs rows **north** first, corner-aligned, sample (r, c) at x = x0 + c·cell, z = z0 + size − r·cell (`M/notes/land.md`). An early draft of the land page had it the wrong way round. Write the order in every `meta.json`.

## Writing it out

**EXR and NumPy** (proven). Each raster is written twice: `.npy` float32 for the tools, and EXR with one channel `Y` (`wind` as `X` and `Z`) for Houdini and the eye (`share.py:53`). EXRs are 32-bit float with ZIP compression (`terrain_lib.py`). Every folder carries `meta.json`: window, cell, row order, units, what each mask means and its mean.

**USD** (proven). `usd_tile.py` writes `/World/Land/<tile>` with `pxr`:

```
hython usd_tile.py OUT/share [--step 1]
```

- Quads over the samples (`usd_tile.py:42`), wound to face up, subdivision `none`, vertex normals from the height’s gradient, `st` 0 to 1 east and north so the EXRs map straight on, and **every mask as a vertex primvar of the same name** (`wind` as `float2`), so a material reads `geompropvalue` without a texture ([materials](materials.md)).
- It is written beside the old file and renamed over it (`os.replace`), so a render never reads half a file.
- The 2,049² tile with fourteen primvars is a 370 MB `land.usd` (measured in `M/land/mouth/`). The `.npy` set beside it is 16.8 MB a mask.
- **A precision trap** (in test): `usd_tile.py` writes region coordinates straight into float32 points. Between 4 and 8 km from the coordinates’ origin a float32 can only take steps of 2^−11 m, about 0.5 mm (the mouth tile is centred near (5,000, 1,800)), and one pixel of the `ground` shot is 0.23 mm of ground. The plan’s rule is to keep points near the thing’s own origin and put it in place with a double-precision translate (`M/PLAN.md`, “The frame”). The town and the wear tool keep it; the land tile does not yet. Its 1 m mesh does not show it, but a finer close mesh would.

## Light maps (proven)

`light_data.py` bakes, from a height, what the website’s ground shader needs to light itself, on the height’s own grid: sky visibility, occlusion at 2 m and at 50 m, the bent normal, and the horizon’s angle in eight directions. Plain numpy and numba, no Houdini:

```
python light_data.py TILE_DIR [--region REGION_DIR]
```

- The horizon is exact on the samples, not marched with a step: each direction walks lines of samples across the grid in parallel (`light_data.py:52`, `horizon_tan`).
- Sky visibility and the bent normal come from the eight horizons (`light_data.py:122`).
- 20 s for 2,049². On the game’s own Tatooine height: sky seen 0.946 on average (1st percentile 0.42), horizon 6.6° on average, 85.5° at the highest (pull request 3294).

## The masks

Float32, 0 to 1 unless said: `rock`, `talus`, `gravel`, `sand`, `silt`, `pavement`, `salt`, `ledge`, `flow` (log drainage area), `deposit`, `varnish`, `fresh`, `shelter`, `bed` (an index into `meta.json`’s `beds`), `block` (metres), `wind` (east and north, m/s near the ground). Coming: `sand_depth` and `floor_rock`. They are made by cause in `finish.py` and `share.py:85`: `flow` from D8 drainage, `wind` from the prevailing wind steered by the land (`finish.py:58`), `talus` from the thermal erosion’s debris. A height map says nothing of a steep face, so the wall meshes are to carry their own data on their points: `bed`, `bedHeight`, `varnish`, `fresh`, `ledge`, `jointDistance` and a rest position (planned).

## How it is checked (proven as a measure)

`measure.py` gives our land and real lidar the same numbers: relief with the slope taken out over 1, 2, 8 and 64 m (`measure.py:22`), slope bands, needles (a cell more than 15 m above its four neighbours), grid bias, drainage density and the slope of the height spectrum from 4 to 128 m.

| measure | lidar, cliffs | lidar, shale | ours (crop c2) |
| --- | --- | --- | --- |
| relief over 8 m | 1.06 m | 0.15 m | 4.9 m |
| land between 32 and 37° | 7.4% | | 10.8% |
| needles | 0 | 0 | 87 |
| grid bias (1 is none) | 1.01 | 0.99 | 0.93 |
| drainage density | 22.0 km/km² | 17.8 km/km² | 17.4 km/km² |
| spectrum slope | 4.0 | 4.5 | 2.9 |

Compare only at the lidar’s 1 m cell (crop c2 was measured at 0.5 m), and split by kind of ground before trusting a number. The lidar may be 10 cm out in height, so relief under a metre comes from close photographs, not from it.

## For another world

Keep the order and the tools; change the column and the recipe. Ice (Hoth) has no beds to read but has glaciers that cut U-shaped valleys and moraines: the stream-power step becomes an ice-flow step, and the column becomes layers of firn and ice. A water world (Kamino) is mostly sea: its land is a few platforms and a sea floor, and the erosion is the sea’s. A city world (Coruscant) has no erosion to speak of: its land is the town tool at the scale of a planet ([towns](towns.md)). What is shared: the hand-over of arrays to Houdini, the second-input rule, the row order and `meta.json`, the seams, `usd_tile.py`, `light_data.py` and `measure.py` with a real DEM of the right kind.
