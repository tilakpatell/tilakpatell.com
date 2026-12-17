# Erosion and weathering

What water, wind, blown sand, sun and age have done to a surface, below 1 m. Land keeps every form over 1 m, surfaces keeps the clean materials and ripples, placement keeps the sand right round each stone. Everything else that wears is made here, as layers the stage can switch on.

Status: **in test**. The canyon's layers are published on land version 2 (`weathering/out/canyon/v001`), with their before and after frames. They are not yet in the live stage: it still stands on land version 1.

## The tools

All in `scripts/houdini/world/weathering/`, every number in `scripts/houdini/world/recipes/tatooine/weathering.json` with its source (a number we chose is marked `ours`).

| file | what it does |
| --- | --- |
| `canyon.py` | the canyon's wear on land/mouth-v2: sand banked against stones, drifts in the lee, varnish, streaks and dust on the walls, and on the scanned cliff pieces |
| `look.py` | one before and one after frame of a place, at 960 x 540, through the lane's one development (tat-weather's `camera.py` and `apply_aerial.py`, by way of the stage's `render.py develop()`) |
| `weather.py`, `causes.py`, `effects/` | the general tool for a model or a house: works out the causes of wear on its surface (sun, wind, blown sand, rain, dust, feet, hands, edges) and hands them to an effect per material kind. The plaster effect is the next piece |

Run, with the PC's line (PLAN.md):

```bash
OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 MKL_NUM_THREADS=4 NUMBA_NUM_THREADS=4 HOUDINI_MAXTHREADS=4 nice -n 10 \
  hython canyon.py --parts bank,drift,walls --version v002 --kit rock_face_01 --publish
hython look.py prepare --name bank --eye X,Z,1.1 --target X,Z,0 --base <stage parts> --wear <layers>
python -I C:/houdini-space/tools/take_place.py tat-weathering "looks" 10 solve -- bash <render folder>/husk.sh
```

The whole canyon takes 30 seconds on four threads. A version folder is never written twice; `--publish` writes the pointers last, with `os.replace`.

## What each layer is, and why

**Sand banked against stones** (`bank.usdc`). In: placement's contact maps (`placement/contact/<box>.npy`: collar, lee, mound, 5 cm cells), the drawn ground (`surfaces/ground-v2/<shot>/height.npy`, 5 mm). Sand depth is `collarM * collar^1.6 + leeM * lee^1.3`: collars of 1.5 cm at most (sand fills a pavement to about half its clasts' height), lee tails of 3.5 cm (a sand shadow stands about half its stone's height, Bagnold 1941, Hesp 1981). The tail frays into streamers along the wind, 3.5 cm wide. One 3 x 3 mean lets the sand take its own slope. Out: a 5 cm mesh, only where a drawn patch lies under it, whose rim goes 12 mm under the ground, so the sand meets the ground in a line and never floats. No displacement (finer than 0.25 m); the sand's own height map, read three times 4 mm apart, turns the normal.

Checked before use: the contact maps sit under placement/mouth.usd's stones (the mean collar within 0.3 m of a stone is 0.93 on the wall box against 0.18 at random places).

**Drifts in the lee** (`drift.usdc`). The wind is planet/wind.json's, from 250 degrees, wandering 25 either side. Behind every crest the lee fills under a line that falls at 13 degrees (the separated flow reattaches 5 to 10 heights behind: Tsoar 1983, Walker and Nickling 2002), worked out in three directions (225, 250, 275, weights 1:2:1) by doubling: `S = max(S, S shifted upwind by d - d tan 13)` for d = 1, 2, 4 ... cells, exact for a straight fall. No sand face stands steeper than 32 degrees (repose). The first 0.2 m of every lee is not filled (a bump under the saltation layer traps nothing), the rest at most 0.6 m (land keeps every form over 1 m). The sand is what lies upwind: the land's `sand` mask, a little of `deposit` and `silt`, carried up to 32 m downwind. Drifts come in bodies tens of metres long, from a noise stretched along the wind. In the active channel a flood takes them (`flow` 0.72 to 0.9). Out: a 0.25 m mesh, ground from the patches, then the land's wall meshes, then the 1 m land, its rim 10 cm under (the land's ground displaces 6 to 8 cm above its height). Material: the wash sand's own maps, laid as surfaces lays them (one tiling turned to the wind, bent by a warp of 0.35 m), with displacement.

v001: 6% of the 460 x 480 m window, mean 0.10 m, 95th percentile 0.25 m, 1,306 cubic metres.

**Varnish, streaks and dust on the walls** (`walls.usdc`). On the land's nine wall meshes (0.2 m), per point: water flows from each point to its lowest neighbour, from the top down; where the gathered rain passes 0.5 m² on a face steeper than about 60 degrees, a streak starts, darkest at 40 m². Varnish follows the land's `varnish` (age), on steep faces only, never on fresh breaks, stronger in streaks. Dust lies on every face up to 30 to 50 degrees and every ledge, more in shelter, on rock and ledges. In the material: a copy of the clean rock (limestone_cap) with no displacement, the varnish as a multiply of (0.46, 0.39, 0.33), the streaks broken into threads 3.5 cm wide and 0.9 m long by a noise in space, the dust first in the low places of the rock's own relief.

**Scanned cliff pieces** (`weathering/out/kit/<id>/<version>/piece.usda`, the name the walls lane references: `weathering/out/kit/<id>/piece.usd`). The same three on each piece, in its own frame. A scan is a photograph of rock that has weathered already, so its varnish and streaks are in its colour: little varnish is added (0.3), streaks at 0.7, and the dust that falls on Tatooine today at 2.2. A taller piece gathers more water before it runs dark: its thresholds grow with its height (al_khubayb_cliff ran 65% streak at v001, 16% at v002).

**Wear on any land, as masks** (`landwear.py`, `weathering/out/land/<tile>/<version>/`). For the plateau tops, the slopes and the whole region, where no camera stands close enough for geometry. On the land's own raster (any cell size, row 0 north), so tiles and the region meet without a seam: `dust` on near-level, sheltered, dry ground (in patches of 6 m and 45 m, never even), `varnish` on old steep rock and on the stable pavements of the tops (desert pavements varnish with age, Dorn and Oberlander 1981, McFadden et al. 1987), `streak` on steep rock under drainage lines, `drift` as sand cover in the lee (the drift envelope at the land's cell, 15 cm reads as full cover). Out as npy and exr on the land's grid and, with `--primvars`, as vertex primvars `weather_<mask>` on every land mesh whose `rock` primvar matches the raster point for point. Surfaces mixes them into its land binding; the suggested tints are in `meta.json`, the colour is surfaces'. v001 on land mouth-v3 v002: dust over half of the tops (mean 0.32), varnish 0.12, drift 0.06; 30 seconds.

On the region (land/region v001: nine tiles of 8,192 m at 4 m) it runs once a tile, about 12 seconds each; every random choice is from the place, so neighbouring tiles agree. Only four tiles' meshes matched their raster point for point and got primvars; the others carry the masks as textures on the tile's grid.

**Plaster on Mos Eisley's houses** (`plaster.py`, in test, `weathering/out/town/plaster/<version>/plaster.usda`). Over the town lane's first wear, one layer of overs on `/World/Town/Houses/<house>`: spalls 1.8 cm deep with a sharp rim that show the mud brick (town/scans/clay_block_wall, 2 x 2 m), most in the lowest metre where rising damp brings salt (Rodriguez-Navarro and Doehne 1999), at the town's chips and under runnels; runnels under the roof's low points from the shell's own water flow; map cracking in patches; dust on tops and a dust line 20 to 45 cm at the foot. The first test frame missed: a stage of one house alone did not compose its children, and the whole street needs more than 40 GB.

## Before and after

All 960 x 540, Karma XPU, 64 samples, `weathering/out/renders/2026-12-17-<version>-<look>/` (before, after, side by side).

| look | what it showed | what changed |
| --- | --- | --- |
| test005 bank | 25 cm mounds with no shrub; sand smooth as wax; spikes | the mound channel is off until placement has plants; a sand cell needs two sand neighbours; the bank's relief as shading |
| test006 bank | the camera saw the patch's edge; tails as one-cell ridges | the look stays 4 m inside the drawn ground; one 3 x 3 mean; tails 3.5 cm |
| test006 drift | a flat patch with a hexagon pattern (surfaces.usda's material is hex-tiled) | the sand's maps laid as surfaces lays them, turned and warped |
| test007 kit | warm, layered rock: the scan's colour is right; the dust changes too little | dust gain 2.2, varnish 0.3 on scans |
| test006, test007 wall | the land's walls carry the ground's texture stretched down them, so the wear cannot be judged there | waits for the scanned cliffs (walls/mouth/walls.usd v001) and surfaces' colour fix |

## What still fails

- The drift is right in plan and in depth, but at noon it reads as a flat patch: it needs its own relief at the edges (feathered, a slip face on the lee side) and frames in a low sun.
- The dust on scanned pieces is still faint in the frames; the kit v001 and v002 have the higher gain, not yet looked at.
- Collars cannot be judged at 5 cm on stones of 2 to 4 cm; placement's stones beyond the patch float on land version 1.

## On other worlds

The causes stay; the numbers change in the world's recipe. Hoth: wind-packed snow in the same lee (repose of snow 40 to 50 degrees, drifts to metres), rime instead of dust on the windward face. Kamino: no drifts; streaks everywhere from constant rain, salt on the lee faces. Coruscant: soot and grime in place of dust, streaks under every ledge from rain.
