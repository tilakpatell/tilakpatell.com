# Walls: scanned rock over the cliffs

Part of [making a world](README.md). Held by `tat-walls`, who writes it as the work is done.

The land gives the cliffs their shape: level beds, ledges, joints and aprons of fallen rock. Seen close, a land mesh carries only the ground's material, projected from above, so on a cliff it shows as stretched streaks. This part lays real rock from photogrammetry scans over every steep face, each scan at the size it was scanned.

## What goes in

- **The scans** (`walls/kit/<id>/v001/`, made earlier by this lane's `long_*.py` and `near_*.py`). All are Poly Haven, CC0. For every scan, `meta.json` holds its true size and its measured bounds, and `credit.json` names its author.
  - The long cliffs, 40 to 296 m long: `coastal_cliff_01` (92 x 10 m), `coastal_cliff_02` (41 x 10 m), `coastal_cliff_04` (87 x 11 m) and `al_khubayb_cliff` (296 x 207 m). Each has a mid level (150,000 triangles, 8K maps) and a far level (10,000 triangles, 2K maps). Their colour was moved to the limestone of Sidi Bouhlel.
  - The near faces, 5 to 20 m wide: `namaqualand_cliff_02` (the limestone cap), `rock_face_01` and `rock_face_02` (thin-bedded sandstone) and `mountainside` (broken sandstone). Each has a near level (8K maps plus a 5 mm close-up layer) and a mid level (4K maps).
  - Each scan has a rock rectangle: the part of its front that is rock from edge to edge. It also has its bed lines, the heights of the ledges in the scan.
- **The land, version 2** (`land/mouth-v2`). It has nine wall meshes, `walls/w0..w8.usd` (0.2 m, x 5220 to 5580, north 1480 to 1840). Each point carries `bed`, the index of its rock layer in `meta.json` `beds`. It also has the 1 m height map and `bed.npy` for the cliffs outside those meshes.
  - **Missing:** the wall meshes of land v2 carry no `bedHeight` and no `jointDistance`, although PLAN.md lists them. So the tool reads each bed's top and bottom locally, from the points of that bed within 30 m. The beds dip, so one datum would not fit: in v2 a bed stands 70 to 83 m above the heights in `meta.json`, depending on where it is. Pieces end where the wall turns rather than at a joint.

## The tool

`scripts/houdini/world/walls/walls_lay.py`, in hython (it needs `pxr` and numpy). Its numbers are in `scripts/houdini/world/recipes/tatooine/walls.json`.

```
take_place.py tat-walls "walls_lay publish" 10 solve -- hython walls_lay.py [--cache] [--dry]
```

1. **Steep samples.** Every face steeper than 50 degrees on the wall meshes, gathered into 1 m voxels, gives one sample: its place, outward normal, area and bed. The 1 m land adds every cell steeper than 50 degrees inside the box east 4900 to 6020, north 1300 to 2820, outside the wall meshes. The canyon that `walk` looks up runs out to 1.2 km, so the box has to reach that far.
2. **Seeds, nearest the cameras first** (`walk`, `wall`). Around each uncovered seed, the wall's run is the area-weighted mean normal of the samples within 8 m.
3. **Which scan.** Distance tiers keep the small faces where their texels can be seen:
   - within 45 m of a camera, every scan; the near faces are tried first;
   - to 250 m, `rock_face_01` and `rock_face_02` are left out;
   - beyond 250 m, only `coastal_cliff_01`, `coastal_cliff_04` and `al_khubayb_cliff`. Al Khubayb only goes where one face stands over 90 m.

   Hard beds take limestone and sandstone. Soft beds, where the canyon cuts them steep, take the thin-bedded scans.
4. **Fit.** A scan fits when its rock rectangle, at scale 1, finds wall in at least 55% of its 2 m bins along the wall. The wall's depth spread (p90 minus p10) must also stay under max(3 m, 10% of the scan's length). Its rock may stand at most 1.5 m above the highest wall it covers. Each try is fitted twice: the second fit uses the normal of the window itself.
5. **Following the beds.** On a hard bed, rows hang from the ledge. The scan's top bed line goes at the bed's local top, and each lower row sits 0.9 of the rock's height below the last. The lowest row sinks 0.6 m below the lowest wall it covers, so no gap shows at the foot. The front stands 0.25 m ahead of the land's face at its 85th percentile of depth, measured against the scan's own front (the median of its front-most points over 0.5 m cells), so the land's wall stays behind the rock.
6. **Cover.** The samples inside the scan's rectangle, shrunk by 0.4 m and no more than 1.2 m behind its front, are marked covered. Then the next seed is taken.

What it writes is one USD layer. `/_walls_kit` is a class with one prim per scan and level of detail; each references the scan's published version. `/World/Walls/mouth/p0000...` are instanceable Xforms that reference those classes, each with a `double3` translate (east, up, -north) and a turn about up. **Displacement is off** on every piece: its connection is blocked in the class, and `truedisplace` is 0 on the near meshes. Their meshes are already finer than 0.25 m, and a displaced mesh that fine fills the 32 GB card (NEWS, 11:56). The normal maps carry the relief.

`scripts/houdini/world/walls/walls_check.py <walls.usd>` opens the result. It checks that every reference resolves and every displacement is off, and it counts instances and prototypes.

`scripts/houdini/world/walls/walls_frames.py <shot> <light>` makes small test frames through tat-scene's `render.py` (from `origin/claude/tatooine-stage-2`). The frames go through tat-weather's `camera.py` and `apply_aerial.py`; `walls/work/frames-tools/from.json` gives the commits. Run it inside one place of the queue, where it passes `--held`. It writes the cameras again on land v2, because `stage/cameras.usda` stands on land v0 and puts walk's eye 21 m under v2. Each eye stands on `surfaces/ground-v2/<shot>/height.npy` where that reaches. The tool writes nothing into `stage/`.

## What comes out

`walls/mouth/v001/` (17 December, about 16:55 UTC), on land v2:

- `walls.usd` (8,074 instances of 12 prototypes), `layout.json` (every piece), `meta.json` (the land version, counts, cover, bounds, every scan's true size and measured bounds) and `credit.json`;
- the pointer `walls/mouth/walls.usd` and `current.json`.

Pieces by scan and level: `coastal_cliff_01` mid 2,843 and far 490; `coastal_cliff_04` mid 2,043 and far 294; `coastal_cliff_02` mid 1,269; `mountainside` mid 485 and near 95; `rock_face_02` near 238; `rock_face_01` near 168; `namaqualand_cliff_02` mid 93 and near 34; `al_khubayb_cliff` mid 22.

Steep area: 691,000 m² (56,000 m² on the wall meshes, 635,000 m² on the 1 m land). Of it, 92.9% is covered: 99.1% on the wall meshes, 92.3% on the land, and 97.6% and 97.5% within 150 m of `walk` and `wall`.

## How it is checked

- `walls_check.py`: every reference resolves and every displacement is off.
- Test frames at 960 x 540 and 64 samples, each after one gate frame at 16 samples (`renders/2026-12-17-<shot>-morning-walls-gate/`):
  - `renders/2026-12-17-walk-morning-walls-v001/`: 58 s on the card, 22 GB of memory at most;
  - `renders/2026-12-17-wall-morning-walls-v001/`: 112 s, 36 GB at most.

## How long it took

On the desktop (16 threads, RTX 5090), 4 threads below normal priority:

- reading the nine wall meshes and the land: about 1.5 minutes;
- laying: about 0.5 minute with `--cache`, which keeps the steep samples in `walls/work/lay_samples_*.npz`.

## What failed, and why

- **14,492 pieces on the first run.** The small faces (`rock_face_02`'s rock is only 2.9 x 1.7 m) filled every gap at every distance. Distance tiers brought it to 3,557.
- **The long scans rarely fitted** while the depth allowance was 5% of their length. The scans' own fronts vary by 4 m (`coastal_cliff_01`) to 15 m (`coastal_cliff_04`), so the allowance became 10%.
- **A 207 m scan stood 120 m over the plateau.** Now no scan's rock may rise more than 1.5 m above the wall it covers.
- **Walk's far cliffs were still the land's own pale, stretched walls** in the first gate frame. They lie 600 to 1,200 m away, outside the first box (east 5000 to 5700, north 1350 to 2150), so the box was widened.
- **A parse error:** a USD `customData` dictionary needs one entry to a line.

## What still looks wrong

- The `wall` camera on land v2 stands on the slope just under the escarpment. Its frame is 2 to 13 m of the land's surface, with one scan in shadow at the top, and no cliff. The shot needs a new place on v2, which belongs to tat-scene.
- In the morning the canyon is in the suns' shadow, so the walls in `walk` read as dark silhouettes. A noon frame would show the rock.
- Rows of the thin-bedded faces near `walk` read as stacked slabs. The pieces are not yet turned or flipped against one another.
- Some tall pieces stand where the 1 m land has steep cells behind them. The highest piece's top is at 343 m.
- The layer goes under `walls/mouth/`, as the manager asked. tat-scene's assembler (`stage-2`) reads `walls/{place}/walls.usd`, so a stage for `mouth-v2` would look for `walls/mouth-v2/`. A stage for `mouth` (land v1) would also get these v2 walls.

## Version 2 (17 December, 18:30 UTC)

### The black cliffs were inside-out normals

- The coordinator found that walk v001 rendered the rock near-black and cold.
- `walls_swatch.py <piece>` renders one kit piece alone in noon sun at 480 x 270, with a 0.18 grey card beside it. It estimates the rock's albedo from the linear frame as 0.18 x rock / card, and sets that beside the linearised mean of the piece's albedo map.
- `rock_face_01` gave 1.06 to 1.11 of its map: its colour reaches the render. `coastal_cliff_04` gave 0.16.
- The binding was right: Standard Surface, colour map sRGB, roughness and normal maps raw. The fault was in the long cliff scans' meshes. Their authored faceVarying normals pointed opposite to their faces' winding on every face (mean up -0.51 against +0.49). Karma shaded every face from behind.
- `kit_fix_normals.py` measures the share of faces whose normals disagree with the winding, and negates the normals above one half. It publishes v002 of each long scan (`coastal_cliff_01`, `_02`, `_04`, `al_khubayb_cliff`); the textures are hard links to v001.
- After the fix, `coastal_cliff_04` renders at 1.03, 1.08 and 1.17 of its map's mean by channel. Blue sits highest because the sky fills the shade.
- Swatch frames: `walls/work/swatch/<piece>-<lod>-noon/`.

### Less repetition, capped height

- Half the pieces are mirrored (`xformOp:scale (-1, 1, 1)`), chosen by a hash of the seed's place.
- Each piece slides along the wall by up to 25% of its length, and turns up to 6 degrees.
- A scan's whole height, its top included, may stand at most 1.5 m above the land within 15 m behind its face. So no piece stands in the air over the cliff top, and the 207 m Al Khubayb scan no longer fits anywhere near the cameras.

### On land v3, and where the stage reads it

- `walls_lay.py --land land/mouth-v3 --out walls/mouth-v3 --version v002 --point walls/mouth` (recipe `land` is now `land/mouth-v3`).
  - Land v3 has ten wall meshes; w9 is where the wall shot looks.
  - 6,554 pieces cover 92.7% of the faces over 50 degrees: 98.2% on the wall meshes, 91.7% on the 1 m land.
- `walls/mouth-v2` v002 is laid on land v2: 7,553 pieces.
- `walls/mouth/walls.usd` points at `mouth-v3/v002`.
- Prim names cannot hold `-`, so the group is `/World/Walls/mouth_v3`.

### Frames

`walls_frames.py --land mouth-v3 --walls walls/mouth-v3/walls.usd --collect renders/2026-12-17-walls-v002`

- Layers: the newest ground binding, `surfaces/binding_mouth-v2.usd` (v003), and under it `stage/ground_mouth-v3.usda` for w9.
- Shot `cliff`: a camera of its own, 20 m in front of the dressed face nearest the mouth that turns to the morning suns, with level ground and no other piece between.
- Frames: `walk-noon.jpg`, `walk-morning.jpg` and `cliff-noon.jpg` in `renders/2026-12-17-walls-v002/`. Each took 34 to 173 s and 26 GB of memory at most.
- At noon the walls read as warm, layered limestone.
- Still wrong: in the morning the canyon is in the suns' shadow. In `cliff` the face lies under its own overhang, and the ground in front carries green blotches from the ground look.

## The whole region (in test)

`walls_lay.py --recipe scripts/houdini/world/recipes/tatooine/walls_region.json` lays the long scans on a land that has only a height map.

- `--tile` picks a tile of the land's `heights.json`.
- The box `"tile"` takes the whole tile. `skip` leaves out windows that are dressed already: the canyon-mouth tile.
- Seeds start nearest the places in `planet/places.json` (`seedsFrom: places`).
- Bins are 6 m, to match a coarser height map. Only the large scans are used. The far level of detail is used beyond 1.5 km from a place.

Dry run on the stand-in region (`stage/standin`, tile `region`, 6 m samples), 9.4 minutes on 1 thread:

- 1.27 million steep cells, 131.5 km² of the 604 km².
- 90,244 pieces, 58% covered.

That steep area is the stand-in's fault, not the region's: its stepped terraces make a riser at every contour. So nothing is published on it. `walls/region` is laid with the same command once tat-land publishes `land/region` (FINISH.md).

### Published: walls/region v001 (17 December, 20:36 UTC)

Laid on tat-land's `land/region` v001: nine tiles of 8 km at 4 m, read together with `"tile": "all"`. Took 4.4 minutes on 1 thread.

- 30.7 km² of faces steeper than 50 degrees, outside the canyon-mouth tile.
- 57,690 pieces, 65% of that area covered. 10,589 are at mid level (within 1.5 km of a place) and 47,100 at far level.
- `walls_check.py`: every reference resolves, displacement is off.
- Within 150 m of Beggar's Canyon, Mos Eisley and the homestead nothing is covered. Either the 4 m land is not steep there, or the scans do not fit its 4 m faces. That waits for the 1 m windows of each place.

## What changes on another world

Only the recipe: the steep angle, the box, the cameras, the tiers, and which scans go on hard and on soft beds. The kit is one folder a scan, each with its rock rectangle and bed lines.
