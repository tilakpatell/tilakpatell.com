# How an asset is derived

Part of [assets](README.md). From a download to a finished folder that every lane can use, in twelve steps, with the commands Tatooine's lanes run. Three lanes do this today, each for its own kind of thing, and their ways are set side by side at each step:

- **stones**: the models lane, `scripts/houdini/world/models/` on `claude/tatooine-models-51c840` (pull request 3308);
- **cliffs**: the cliffs workflow, `scripts/houdini/world/walls/`, written on the desktop for `claude/tatooine-walls` and not yet pushed, so its names may still change;
- **ground**: the surfaces lane, `scripts/houdini/world/surfaces/` on `claude/tatooine-surfaces-f20fe1` (pull request 3334).

Times are on the desktop (RTX 5090 with 32 GB, 16 cores, Houdini 22), with every job at four threads and below-normal priority. Peak memory was not recorded by any lane; whoever runs a step next should write it into the step's JSON.

How to run a heavy job on the shared desktop, and the one tool that waits for a place on the card, is on the desktop's own page, `C:\houdini-space\QUEUE.md`, and summed up in [making a world](../README.md#the-graphics-card). Never write a waiting script of your own: three did, and took places from jobs still running.

## 1. Fetch

Each asset into its own new folder, its record written beside it, nothing in it ever run. The surfaces' and the cliffs' fetchers check every file against the MD5 Poly Haven gives; the stones' `polyhaven.py` does not yet, and should.

```
python -I scripts/houdini/world/models/polyhaven.py C:/Users/tilak/tatooine-master/models/_src/polyhaven <ids…> --res 8k
python -I scripts/houdini/world/surfaces/fetch_scans.py
python -I scripts/houdini/world/walls/fetch.py
SKETCHFAB_API_TOKEN=… python -I scripts/houdini/world/models/sketchfab.py <uid> <out dir>
```

- `polyhaven.py` asks `api.polyhaven.com/files/<id>` for the glTF, its mesh and its maps (`diff`, `nor_gl`, `arm`: colour, OpenGL normal, and occlusion-roughness-metal in one), and `api.polyhaven.com/info/<id>` for the authors and the measured `dimensions`. It writes `<id>/source/` and `<id>/source.json`. 100 to 175 MB a stone at 8K; thirteen took about 20 minutes.
- `fetch_scans.py` takes the surfaces recipe's texture scans at 8K, about 270 MB each, and writes each one's true width into `credit.json`.
- The cliffs' `fetch.py` takes the 8K glTF and the 8K displacement EXR where the scan has one, and `cliff_side`'s 16K textures for the close-up layer.
- `sketchfab.py` stops unless the licence label is CC0 or CC BY.

## 2. Cut free

A scan comes with what was round it: its ground, the sea, a backdrop, moss on its rim, ragged edges where the cameras ran out.

- **Stones** (`scan.py`, in Blender): faces whose normal is within about 35° of up and which lie within 4 cm (`--skirt`) of the lowest point are the scan's own ground, and are cut. On `namaqualand_boulder_02` that was 1,439 faces; left in, they showed as a flat apron round its foot.
- **Near cliffs** (`prep.py`): upward faces within 0.5 m of the foot are ground (`--ground 0.5`); green triangles are peeled from the edge inward (`--green 0.02`); everything within 8 cm of the rim goes (`--peel 0.08`); pieces under 3% of the area go (`--keep 0.03`); `--top` cuts a moss-grown top.
- **Long cliffs** (`long_prep.py`, in hython): the beach and the sea are cut below 0.6 m under the foot (`--cut-below -0.6`).

## 3. Clean

What belongs to the place and not the rock: plants, and stains of another climate.

- **Stones** (`recolour.py`): a texel is green when its green is over 1.04 times the mean of its red and blue. It loses all its colour and most of its contrast, so lichen goes and moss reads as stain. Texels of the atlas's empty padding (luminance under 0.002) are left out of every sum.
- **Cliffs** (`texprep.py`): two log ratios, `c1 = log(R/G)` and `c2 = log(G/B)`. Rock has red over green and green over blue; green things have `c1` at or under 0, grey-blue stains `c2` at or under 0. Each texel gets a soft weight from both, and is moved by that weight to the colour of the rock round it, measured on a small copy of the map. `rock_face_02`: green share 5.0%.

## 4. True size

A scan's size is a measurement. It is kept, never scaled to fit.

- Measure the bounds of the mesh before anything is cut, and compare with the record. `scan.py` writes both in `credit.json`; within 5% passes. `namaqualand_boulder_02`: 2.532 × 1.234 × 0.883 against 2.533 × 1.235 × 0.883 m (**proven**).
- Put it in the site's frame: metres, y up, the origin on the ground under the middle of the footprint, front to +z ([the frame](../README.md#the-frame-every-part-shares)). A scanned stone keeps its own up: it already lies as it fell. A cliff is turned so its face looks along +z and its beds lie level: `rock_face_01` took a pitch of 46.4° and a yaw of 2.6°, written in `<id>_prep.json` with the rotation, so it can be undone.
- Write the three axes, a (longest), b and c, into `meta.json`. Placement chooses by them: it asked for b/a 0.4 to 0.8 and c/b 0.4 to 0.7 for pavement clasts.

## 5. Colour matched to its rock

A stone that fell from a wall must be the colour of that wall. The colour of each bed is the surfaces lane's (`surfaces/<bed>/surface.json`, `albedo.fresh` and `albedo.weathered`), and everyone takes it from there. All the sums below are done in linear light, never on sRGB values.

**Stones** (`recolour.py`, about a minute an 8K map):

```
python -I recolour.py <diff_8k.jpg> <out.jpg> --fresh 0.52 0.47 0.39 --weathered 0.34 0.305 0.26 --keep 0.12 --contrast 0.85 --report recolour.json
```

- Each texel's luminance relative to the scan's own middle is raised to `contrast` (0.85: the scan's own stains count for a little less), then set round the bed's middle luminance. The middle is the stone's **mean**, not its median (the median put the first boulder at 0.51 against a bed of 0.40).
- The hue runs from the bed's weathered colour (dark texels) to its fresh colour (light texels), by the texel's luminance rank from the 5th to the 95th percentile, as a weathered face reads: the dark is the old surface, the pale is the fresh break.
- `keep` 0.12 of the scan's own colour stays, so grains still differ.

**Cliffs** (`texprep.py <id> limestone|sandstone`): the mean and spread of log luminance and of the two log ratios are moved to the target's. Targets: limestone (0.347, 0.309, 0.262) with a log-luminance spread of 0.22, from the surfaces lane's `limestone_cap` as it renders; sandstone (0.40, 0.29, 0.19), spread 0.30, ours, from the Sidi Bouhlel photographs. The scan's own fine variation is kept. `colour.json` records before and after; `rock_face_02` came out at exactly its target mean. The long cliffs (`long_tex.py`) do the same in CIELAB (a colour space where equal steps look equal), with the target lightness L* 68 (ours).

**Ground** (the surfaces lane): the colour is set from measured reflectance, and the scan gives only its grain-to-grain variation, a high-pass of its luminance. No light and no hue from the scan reach the ground.

**Houses** (`house_look.py`): each house's tone is its own, drawn from its name; the scan gives relief and light-and-dark only.

## 6. Relief at true depth

Depth is in metres, in a raw map, and becomes geometry at render time (Karma's true displacement, which dices the mesh to about a pixel) or is in the mesh itself. A normal map alone never stands in for it near a camera.

- **A scan with a displacement map**: keep it, and write its range in metres beside it.
- **A scan with only a normal map** (`long_tex.py --height-from normal`): the height is rebuilt from the normal's slopes by the Frankot and Chellappa method (the surface whose gradient is closest to the normals, solved in the frequency domain), for wavelengths up to about 0.6 m, then scaled so its 99th percentile is 80% of `--disp-max` (12 cm on the long cliffs). Written as 16-bit: metres = (value − 0.5) × 2 × disp_max.
- **The close-up layer** (`detail.py`): `cliff_side`'s height high-passed at 8 cm, at most 5 mm, and a brightness ratio high-passed at 4 cm, at 8K: only what the big scans cannot hold.
- **Ground** (the surfaces lane): one height map per tile holds every size at once, 10 to 50 cm swells, 1 to 10 cm ripples and stones, and the millimetres of grain, in metres in `data.exr` (height in red, roughness in green, because MaterialX 1.39.5 hex-tiles only colour).
- **Stones**: the full scan is the relief; it is the mesh. A light version gets its normal baked from the full one (step 7).

**Failed**: a finished rock's height map (its distance from the faceted low mesh) used as a bump. It creased like foil. That map is kept for true displacement only.

**Failed**: render-time displacement on instanced stones. Karma dices every copy as finely as the nearest one. Stones that can come within 10 m of a camera carry their shape in the mesh instead.

## 7. Light versions

The same thing at several costs, so that thousands can stand in a frame.

| asset | full | light |
| --- | --- | --- |
| a scanned stone (`scan.py`) | the whole scan, 98,000 triangles, 8K maps (about 2,400 texels a metre on 2.5 m): for any stone that can lie within 10 m of a camera | 2,500 triangles by collapse, normal baked from the full scan with a cage 1% of the size and rays reaching 3%, other maps scaled to 2,048 (about 600 texels a metre): for beyond 10 m |
| a pavement clast (`clasts.py`) | its loose part of the scan, colour, roughness and normal baked at 1,024 | 300 triangles at 512, and a hull of about 48 |
| a long cliff (`long_prep.py`) | the scan, 460,821 triangles kept | a mid mesh of 150,000 and a far one of 10,000, by Houdini's reduction |
| a body ([the game's own](the-game-and-rigs.md)) | Ultra 300,000 triangles, 8,192 maps; once rigged, at most 120,000 for a person and 200,000 for a large animal | High 120,000 and 4,096, Mid 60,000 and 2,048, Low 20,000 and 1,024, crowd 5,000 and 512 |

`scan.py` took about 5 minutes for a 98,000-triangle stone, the bake included. A light version has fewer triangles, not only smaller maps (the characters and models lane's rule 6, comment 7801826634).

## 8. Masks and data on the asset

What other lanes need to know about the asset goes on it, not in a note.

- **Stones**: `meta.json` holds the axes, b/a and c/b, both versions' triangles and texels a metre, and `sink`, how far placement should bed it (6% of c: 5 cm for the first boulder). A convex proxy under 300 triangles for collisions and settling, at `/<prim>/proxy` with the guide purpose, and as `proxy.usd`.
- **Cliffs**: each wall mesh carries on its points `bed`, `bedHeight` (0 at the bed's foot, 1 at its top), `varnish`, `fresh`, `ledge`, `jointDistance` in metres, and a rest position in metres for textures (`PLAN.md`, "Masks"). The long cliffs keep their scan's UV island edges (`uvseams.npz`) and the heights of their bed lines (`frame.json`).
- **Ground**: `surface.json` holds the tile's true width, texels a metre, the height range, and what was measured (the steps across the wrap, the colour).

## 9. USD and glTF

- **USD for Houdini**: metres (`metersPerUnit = 1`), `upAxis = "Y"`. A prim cannot hold a hyphen, so `cap-01.usd` has its default prim at `/cap_01`. Colour maps are sRGB; height, roughness, normal and masks are raw.
- **The material is built in Houdini**, one MaterialX Standard Surface (or OpenPBR) with scalar displacement in metres. Blender's USD export does not carry displacement in MaterialX, so from Blender export geometry and baked maps only.
- **A displaced mesh** states three settings on itself: true displacement, dicing quality 1, and its material's displacement bound (`primvars:karma:object:displacebound`, the one name Karma 22 reads, from the material's `tat:displacementBoundM`; three tools still write `displacementbound`, see [materials](../houdini/materials.md)). Near a camera its faces are 10 cm or smaller.
- **Far from the origin**: a tile, a wall or a model keeps its points near its own origin and a double-precision translate puts it in place, because 5 km out a single-precision point can only lie on steps of 0.5 mm, and one pixel of the `ground` shot is 0.23 mm.
- **glTF for the web**: the light version, `<name>.gltf`, beside the USD; the web's cuts are made from it later ([port to web](../port-to-web.md)).

## 10. Credit

Every asset's folder has a `credit.json`. The fields the lanes use:

```json
{
  "page": "https://polyhaven.com/a/coastal_cliff_01",
  "author": "Rob Tuytel, Rico Cilliers",
  "licence": "CC0",
  "real_size_m": { "long": 92, "high": 10 },
  "dimensions_from_api_mm": [91979.95, 10966.71, 10329.67],
  "files": "gltf 8k + rough/ao 8k jpg"
}
```

For a finished model, add what was changed (cut, recoloured, reduced) and the measured bounds and texels a metre. A CC BY asset carries its author's name wherever it is shown; for the web that is `src/data/modelCredits.json`, `public/cc0/README.md` and `public/games/credits.json`. The 2017 game's files carry the permission text, written by the importer, never by hand ([the game's own](the-game-and-rigs.md)).

## 11. Checks

| check | tool | passes when |
| --- | --- | --- |
| size | `credit.json` from `scan.py`; `audit.py` (Blender) over a folder of `.glb` against `sizes.json`; `node scripts/scale-check.mjs <file>` | within 5% of the record or the sizes table for a built thing, inside the stated range for a rock, a plant, an animal or a person |
| detail | the texels a metre in `credit.json` or `meta.json` | at least what its nearest shot needs ([numbers](../numbers-and-decisions.md#1-size-and-detail)) |
| ground contact | `turntable.py` prints how far it goes below the ground | its sink is what `meta.json` says |
| look | `turntable.py` beside a 1.8 m figure; `sheet.py beside` | at 3840 × 2160, whole and from one metre, it holds up beside a photograph of the same kind of thing |
| seams | `surface.json`'s step across the wrap | no larger than the step inside the tile |

The last check is the one that says photoreal, and on Tatooine no asset has passed it yet. Frames that fail are kept (`M/models/_test/frames/`): the guide needs them.

## 12. Publish

- Write a new version folder, `<part>/<name>/v012/`, complete with its textures, and never change it again. The name others read is a small text USD pointing at the newest version, with `current.json` beside it, both replaced by writing a new file and renaming it over. Keep the last three versions and every version a judged frame used (`PLAN.md`, "The frame, the units, the folder").
- Add one line at the end of `C:\Users\tilak\tatooine-master\NEWS.md`: `17 Dec 10:17 UTC | tat-models | what it is | path | what it replaces, and who should pick it up`. The owner saw new textures never reach the pictures; this line is how they reach them.
- Large files for the site go to the bucket under a new prefix, never over an old one (the characters and models lane's rule 7):

```
node --env-file="C:/Users/tilak/src/tilakpatell.com/.env.local" scripts/bucket-put.mjs --root <folder> --list <file> --bucket tilak-assets --prefix <new prefix>/ --dry
```

then the same without `--dry`, and each path posted with its sha256. Without `--bucket` it goes to the private bucket.
