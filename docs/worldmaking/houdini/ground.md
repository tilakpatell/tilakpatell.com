# Ground up close

Part of [Houdini, step by step](README.md). How the ground in front of a camera gets depth you can see at 0.3 m: surfaces grown at their true size as height maps, laid on the land by mask with a height blend, the nearest 40 m made once as a 5 mm patch that the material and the stones both use, and stones sunk into it. The surfaces lane’s own page is [surfaces](../surfaces.md) (fuller on `claude/tatooine-surfaces-f20fe1`); references here are to `scripts/houdini/world/surfaces/` on that branch unless said.

**Where it stands, 17 December.** The owner on the 16 December frames: “the sand texture is really bad … so smooth”. The cause, found by the scene lane: the sand had nothing below a metre: a 1 m land mesh, a 4 m tiled photograph with its colour pulled to grey, a 6 cm gravel displacement, and a denoiser over all. The surfaces below were made on 17 December; the 40 m patches for `ground`, `walk` and `wall` are published in `M/surfaces/ground/<shot>/` and in the stage. **Whether they pass at 100% has not been judged yet**, so the patches are in test.

## The rule: depth is geometry

Every size of relief is in one height map in metres, displaced by Karma, which dices to about a pixel: 10 to 50 cm (a swell, a slab), 1 to 10 cm (a ripple, a stone, a joint), and millimetres (grains, pits, the scans’ own relief). **No normal map stands in for relief.** A normal map cannot cast a shadow or break an outline, and under a low sun that is what depth is. Whatever overhangs (curled mud, lips, undercuts) is geometry, because Karma XPU displaces along one direction and cannot make an overhang.

## How fine (proven as arithmetic)

One pixel of the `ground` shot at the bottom of the frame covers 0.23 mm of ground: a 50 mm lens on a 36 mm sensor, 3840 pixels across, 1.25 m from the nearest ground (`M/notes/numbers.md`, from `stage/cameras.usda`). So the nearest ground needs at least 4,340 texels a metre; the plan asks 6,500 for margin. Further out, one texel a pixel needs: `ground` 2,700 a metre at 2 m, `people` 1,070 at 5 m, `walk` 850 at 3.5 m, `wall` 190, `over` 20 (`M/PLAN.md`, “Scale”). Formula: texels a metre = 3840 × f / (36 × d), with f the lens in millimetres and d the distance in metres along the axis; for `walk`, 3840 × 28 / (36 × 3.5) = 853.

A surface tile is 4 m at 2,000 texels a metre, 0.5 mm a texel (`surface.json` of each). That is enough from about 0.7 m for `ground`; nearer, a second layer is planned: a 1 m tile at 8K (8,192 a metre) of real grains and chips blended by height within 3 m of the camera (`M/notes/check/tat-surfaces.md`). Enlarging or sharpening a scan does not count.

## Growing a surface (in test; the tiles are made and wrap)

Each surface is built the way it forms, in the venv (numpy, scipy, numba), as a periodic 4 m square written to `M/surfaces/<surface>/`: `height.png` (16-bit over the range `surface.json` states), `albedo.png` (sRGB), `rough.png`, `data.exr` (height in metres in red, roughness in green), `surface.json` and a lit preview.

| surface | file | how it is made | time |
| --- | --- | --- | --- |
| rippled sand | `ripples.py` | Nishimori and Ouchi’s sand-transport model (1993) on a 2 mm periodic grid: every cell lifts sand and drops it a hop downwind, a longer hop from higher ground, then the bed creeps. Ripples grow at about 3.5 hops apart; a hop of 22 cells gives 7.7 cm, inside the measured 5 to 15 cm. Height set to the measured 5.5 mm. Then upsampled band-limited to 0.5 mm, grains from three sand scans, coarse grains on crests, heavy dark grains in a line along each trough | about 10 min (8,000 steps on 2,000²) |
| desert pavement | `pavement.py` | a silt skin with a silt scan’s vesicular relief; clasts with lognormal sizes placed largest first until the measured cover, each the convex hull of a jittered ellipse, its top convex over the whole stone (1 − (1 − u)^p, p 1.5 to 2.6), 8 to 20% of its width proud | about 6 min |
| close-packed pavement | `pavement_dense.py` | stones as the cells of a relaxed power diagram, each shrunk to the cover its patch asks, g = r (1 − √cover); no stone over 15 mm, because placement instances every stone over that | — |
| limestone cap | `rock_top.py` | a systematic joint set, then cross joints that stop against it (T-junctions), slabs at their own level and tilt, rounded edges broken by chips with paler fresh faces, flat-floored solution pans, sand filling joints and pans to a level | about 3 min |

**Every tile wraps.** A tile that does not wrap shows its edge as a line wherever it is laid, and inside every hexagon when it is hex-tiled. Two causes were found: a scan tiled at a width that does not divide the tile (it is now fitted a whole number of times, changing its size by a few per cent at most), and a linear ramp across the tile. `lib.py:183` (`seam`) measures the mean step across the wrapped edges beside the mean step inside; proven: 0.14 to 0.21 mm across against 0.13 to 0.22 mm inside, where they had been 5 to 8 mm.

**Colour has no light in it.** Albedo is set from measured reflectance in linear light; the scans give only their grain-to-grain variation, a high-pass of their luminance (`lib.py:147`), never their shading. The sand’s red over blue was 1.79, a sand with 2% goethite or more; clean quartz measures 1.21 and the pale wash sand is now 1.65 (`M/notes/numbers.md`, from USGS spectra).

**What failed** (the full list is on the surfaces page): a wind that swung 6° made zigzag crests, 1.5° gives long forking ones; the saltation step on one core took 12 minutes a 2 m patch and now runs in row blocks of 64, even blocks then odd, so no two threads write one row (`ripples.py:33`); sand scans’ relief over a millimetre is clods and footprints, so only what is under a millimetre is kept; stones 2 cm proud read as cobbles; ridged tops read as shells, fixed with a soft maximum of the edge planes; equal cells read as crazy paving, fixed with lognormal sizes; a collar of fines round every stone drew a pale ring.

## The test rig (proven as a tool)

`rig.py` renders a surface alone before it goes on the land: a 6 m patch on a 2 cm grid that Karma dices further, a grey ball (18%) and a chrome ball, a ColorChecker with its 24 published sRGB values made linear, and a one-metre ruler in 10 cm bands. Cameras at 0.3 m (50 mm), 1.7 m (35 mm) and 12 m (85 mm); the sun across the view, because a sun along the ripples’ crests made them vanish.

```
hython rig.py desert_pavement --cam 03,17,12 --sun 10,60 --res 3840x2160 --spp 128 --lock --minutes 30
```

A 960 × 540 rig frame took about 75 s on Karma XPU.

## The 40 m patch in front of a camera (in test)

The plan’s order, because stones floated when each lane made its own ground near a camera (`M/PLAN.md`, “The ground in front of a camera is made once”):

1. the land gives the height at 1 m;
2. surfaces writes the finished ground for 40 × 40 m in front of each low camera at 5 mm, with all its relief: `surfaces/ground/<shot>/height.npy`. The material displaces from this same file;
3. placement sets every stone on that file and gives back a map of where things touch;
4. surfaces banks sand and dust where that map asks, and moves nothing under a stone.

**`ground.py`** (venv, numba) makes step 2:

```
python ground.py ground walk wall [--size 40] [--cell 0.005] [--ahead 18]
```

- The window is centred 18 m in front of the camera (`ground.py:75`); 40 m at 5 mm is 8,001² samples, the land’s height by a cubic spline (`ground.py:85`).
- **Each surface is laid in its own way** (`ground.py:135`, `_lay`): sand as one tiling turned to the patch’s mean wind and bent gently (0.25 m over 3 to 12 m), because hexagons would cut ripple crests in straight lines; stone in random hexagons that turn freely; the cap as one bent tiling, because a joint cut at a hexagon’s edge would show. Inside a hexagon the tile is its own; near the edges the higher of two shows.
- **Surfaces meet by height.** Each surface’s height is lifted by its mask (the land’s 1 m masks by a cubic spline, their edges moved by noise from 8 cm to 6 m, `ground.py:263`), and the highest shows over 2 mm. So sand fills the lows between stones; a border is never a cross-fade.
- Placement’s contact maps add fines at stones’ feet, sand tails in their lee, mounds round shrubs, and hollows where floods scoured (`ground.py:233`).

Out, per shot: `height.npy` (256 MB), `albedo.png`, `rough.png`, `which.png` (which surface shows), `ground.json` (the window: sample (r, c) at east = eastM + c·cellM, north = northM + sizeM − r·cellM). About 1.2 GB a shot with the texture caches.

**`ground_usd.py`** (`hython`) turns a patch into something Karma can render without dicing 64 million samples:

```
hython ground_usd.py ground walk wall
```

- The height is smoothed and taken every 4th sample: a 2 cm mesh, 2,001² points, at `/World/Ground/<shot>` (`ground_usd.py:28`, `STEP = 4`).
- **The rest of the height**, what the 2 cm mesh does not hold, goes to `data.exr` (red) at 5 mm with roughness in green; the material displaces by it along the normal (`ground_usd.py:74`). The bound is the largest rest times 1.1 plus 2 mm.
- `st` runs 0 to 1 east and north, so the 8,001² maps lie on the mesh exactly. The `.usdc` is 80 MB.
- The land must leave the window out, or the two grounds cross. In the stage, `stage/ground.py:173` sinks the land 0.3 m from 0.5 m inside each patch’s edge, so the patch always covers where the land drops.

**A name to fix** (found 17 December by reading, not yet seen in a frame): `ground_usd.py:107` and `rig.py:89` write the bound as `primvars:karma:object:displacementbound`. The property list in the Houdini 22.0.508 install (`houdini/RenderProperties.json`) names it `displacebound`, which is what the stage, the town and the walls write; `displacementbound` is in no file of the install. If Karma ignores the unknown name, it uses its default bound of 0, and displacement may be cut where it leaves the mesh’s box. Change it to `displacebound` and render the `ground` crop again, before and after.

## Stones sunk into it (proven by measurement)

Placement reads the same `height.npy` (`--ground` on every tool that lays near stones), so stones rest on and sink into the ground that is rendered, not the land under it. Checked with a stand-in patch 10 cm above the land: the stones came out 9.7 cm higher, with the same 3 mm sink measured from the patch. On the first real patch, 233,241 pavement stones sit with their origins a median 2.7 mm into the drawn ground (1st to 99th percentile 8.2 mm in to 1.5 mm out). How deep each sinks, and the collar and lee maps, are on [placing](placing.md).

## The ground on the rest of the land (in test)

Beyond the patches, `stage/ground.py` lays the surfaces’ own texture nodes on the land’s mesh by its mask primvars, with the same height blend written in MaterialX nodes; it is on [materials](materials.md).

## For another world

The tools stay; the generators change with what the ground is made of. Hoth: wind-packed snow with sastrugi (a transport model like the ripples, with snow’s grain and cohesion), crusted snow with sun cups, blue ice with trapped bubbles and cracks. Kamino: wet rock platforms, standing water and spray, where the material’s wetness is a layer ([materials](materials.md)). Coruscant: weathered paving, metal plates, grime by cause ([wear](wear.md)). What every world keeps: true size and texels a metre from its shots, depth as geometry, tiles that wrap with their seam measured, the rig with its chart and balls, the 40 m patch made once and shared by the material and the stones.
