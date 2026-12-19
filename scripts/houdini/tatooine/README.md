# Tatooine's landing region, baked in Houdini

The land lane's 24 576 m region (`src/tatooine/land/ground.js`: `REGION`,
centred on the origin, x east, z north), made as real land in Houdini
(SideFX, **Education licence: non-commercial**) on a `houdini` runner
(`scripts/houdini/README.md`).

| Script | Does |
|---|---|
| `tatooine_region.py` | lays out the provinces, strata and canyon network in numpy, erodes in Houdini, writes the height and masks |
| `relief.py` | a shaded-relief picture: ground coloured by its masks, a low sun with cast shadows |
| `hero_tile.py` | a 2048 m tile at 1 m: bedding, washes, Houdini thermal talus, rills, rubble, and the rock scatter (`scatter.npz`) |
| `render_views.py` | lit 3D views in Karma: scanned surfaces only, true displacement, scanned boulders instanced, physical sky with dusty air, two suns, ACES 2.0 |
| `fetch_scans.py` | downloads the Poly Haven CC0 scans the renders use, MD5-checked (not kept in git) |
| `light_data.py` | the light a tile holds, for the game: sky visibility, occlusion at 2 m and 50 m, the bent normal, the horizon in 8 directions (plain Python: numpy and numba; tested by `test_light_data.py`) |
| `terrain_lib.py` | noise, resampling, D8 drainage, and the EXR and PNG writers |
| `layout.py` | the second layout: the column of beds, stream power over the region at 24 m, the run from the floor every wall is read from |
| `erode.py`, `detail.py`, `finish.py`, `hf.py` | Houdini's erosion of the layout, a window at 1 m, the masks and `meta.json` |
| `walls.py` | the walls made by joints: blocks that stand or are gone, benches, gullies, aprons, rills, at any window and cell |
| `alluvium.py` | fans and washes at a metre: surfaces of different ages, braided threads, bars, boulder levees, rills, silted swales (`layout.py` calls it at 4 m or finer) |
| `walls3d.py`, `wallmesh.py` | the walls near a camera as a volume and then a USD mesh: undercuts, partings, fallen slabs, chips |
| `share.py`, `usd_tile.py` | the land's set for the shared folder: height, the sixteen masks, `meta.json`, `heights.json`, `land.usd` |
| `clayk.py`, `clay.py` | clay frames of a work folder: Karma XPU with the mesh walls, or a quick numba ray tracer of the height field |
| `measure.py` | relief, slopes, needles, grid bias, drainage and spectrum, for our land and for lidar alike |

The canyon mouth and the guide to how the land is made: [`docs/worldmaking/land.md`](../../../docs/worldmaking/land.md). Its numbers: `scripts/houdini/world/recipes/tatooine/land.json`.

**Pick this up from [`HANDOFF.md`](HANDOFF.md)**: the state, the desktop commands, what still looks wrong, and the next steps.

Credits: all textures and rock models are from [Poly Haven](https://polyhaven.com), CC0. Textures: cliff_side, rock_06, sandy_gravel_02, gravelly_sand, dense_sand, dry_ground_01. Rock models: Namaqualand boulders 02–06.

```
hython tatooine_region.py --n 4097 --out OUT --iters 15      # 6 m a sample; about 25 min on an M3 Pro
hython relief.py OUT
hython render_views.py OUT --name canyon --cam X,Z,UP --look X,Z,UP --focal 50 --sun 200,22
```

## The land

- **The Jundland Wastes** (north-east): a sandstone plateau in two caprock
  tiers over alternating hard and soft beds that dip gently south-west.
  The escarpments break into mesas and buttes, denser near the cliff.
  A dendritic canyon system, routed by D8 over the plateau, cuts down to
  the plain. Its walls step ledge by ledge, because the strata map turns a
  smooth slope into cliffs in hard beds and benches above them. Slot
  notches run along the small tributaries in hard rock.
- **The reg** (the middle): a gravel bajada falling south-west, with
  braided washes and alluvial fans built as 2.8° cones at the canyon mouths.
- **The chott** (south-east): a salt pan flat to centimetres, with a damp
  margin. The homestead's pit is on its north shore at (3000, -3600).
- **Badlands** (north-west): mudstone with knife-edge ridges and V gullies.
- **The dune sea's floor** (west and south-west): only the base. The land
  lane's own wind solver builds the dunes on it, following `wind.png`.
- **Mos Eisley's pad**: flattened at (-1600, 2600), radius 650 m.

## Erosion

Heightfield Erode 3.0. In Houdini 22.0.508 its mask layers had no effect
here (a mask of 0 and of 1 gave the same result), so each province gets
its own pass with global settings, and the passes are blended:

- **rock and reg:** little removal, so caps and mesas stand;
- **badlands:** strong removal and little deposition;
- **on rock:** lowering is scaled by the bed's erodability, so hard caps
  barely lower and soft beds gully. Talus and fans are kept whole.

The cut angle is 65°, so cliffs stand. Talus rests at its repose angle of 34°.

## Outputs

These follow the orchestrator's spec on #3001 (7782762887), read by
`scripts/stamps/houdini.mjs`.

**Height:** `height.exr`, 32-bit float, ZIP, metres above the region's
lowest point, row 0 north.

**Masks:** 8-bit PNG, same size as the height:

| File | Holds |
|---|---|
| `flow.png` | log D8 drained area |
| `talus.png` | talus |
| `bedrock.png` | bare rock |
| `salt.png` | salt crust |
| `wetness.png` | damp ground |
| `deposit.png` | fresh alluvium |
| `sand.png` | sand depth, 0.25 m per step |
| `strata.png` | bed index + 1 (`meta.json` lists the beds) |
| `class.png` | material class |
| `wind.png` | RG: direction, B: speed |

**Light** (`light_data.py TILE_DIR`, `--region REGION_DIR` for a hero tile), the same size and rows, as the
Tatooine lead's spec on #3001 (7785197438) asks: `skyVisibility.png`, `ao2.png`, `ao50.png`,
`bentNormal.exr` (x east, y north, z up) and `horizon.exr` (`h0` north to `h7`, clockwise, degrees above
level, half float). Horizons are exact on the samples, out to the region's edge.

**Sidecar:** `meta.json`. `masks` maps each name to its file; `maskNotes` says
what each holds.

Checked with the repo's own reader, `scripts/stamps/houdini.mjs` `loadHoudini`:
4097², a 6 m cell, 0–399 m, all ten masks. Two things to know when reading them:

- `strata` and `class` are index masks, so multiply by 255 after the loader's 0..1.
- `wind` is RGB: read it without the loader's greyscale.

Binaries never go into git on main; they go to R2 under
`astra/houdini/tatooine-region/`.
