# The bucket’s best: the 2017 game’s models at full quality

The owner’s R2 bucket `bf2017-assets` (private) holds the whole of the 2017 game at full quality, checked complete on 2026-10-29: `extract/` (the uncompressed export: every model at LOD 0 and its LOD chain, animations, sounds, physics, gameplay data; 203,846 files, 80 GB) and `library/` (every texture re-read at its native size, up to 8,192: `masters/` as PNG or EXR, `dds/`, `native/`, `derived/textures/` with the glTF normal and ORM maps rebuilt at full size, the lighting; 142,778 files, 246 GB). Its own map is `BUCKET.md` at the bucket’s root, and `library/README.md` and `extract/README.md` beside it. The site’s earlier pipeline read the `web/` tier, which caps every map at 2,048 and stores colour maps as ETC1S, the lossy kind ([the game’s page](battlefront-2017.md)).

In the owner’s words (2026-12-15): “All of the assets like ships and quality is here. You just need to serve it and make sure its maximum quality”; and “Make sure the models from R2 are properly rigged and look good. Don’t just accept them.”

## What each level draws

Ultra draws the bucket’s best. High draws the same model at its next cut down. Mid and Low draw the game’s own lighter LODs of that same model with smaller maps, never a different model. The galaxy’s rows are in `src/components/galaxy/models.js`.

| level | the war’s capitals (MC80, Venator, CR90) | the game’s fighters | the galaxy’s people (`crew/`) |
| --- | --- | --- | --- |
| Ultra | `MAX`: `<kind>.max.glb`, every part of the kit at LOD 0, nothing simplified, every map the library’s native master as UASTC; the CR90 with its six turrets | `MAX`: the surface `.ultra.glb` (LOD 0, the game’s maps up to 2,048), or `.max.glb` where the game’s map is larger (X-wing, Y-wing, ARC-170, V-wing: their colour maps at 4,096) | `.ultra.glb`, LOD 0 with 2,048 maps (the game’s own size: unchanged) |
| High | `ULTRA`: the kit capped by its length, 1,024 maps | `HIGH_CUTS`: the plain surface cut, 1,024 maps | the plain cut, 1,024 maps |
| Mid, Low | the fleet’s cut, 256 maps | the fleet’s light LOD, 512 maps | `.lod1.glb` |

An Ultra visit arrives on High’s file, then the max cut replaces it in every slot once it lands (`createModels`’ `loadMax`), freeing the cut it replaced. A system’s arrival therefore waits on no more than High’s bytes, and the arrival budget in `models.test.js` holds as it was.

## Where it is served from

The site’s existing route, unchanged: each file is published to the public bucket `tilak-assets` under its content hash (`node scripts/assets-publish.mjs --only '<glob>'`; `src/data/galaxyAssets.json` names it) and served from `assets.tilakpatell.com` with a year’s immutable cache ([Cloudflare](../stack/cloudflare.md)). Nothing is read from `bf2017-assets` at runtime. The maps are KTX2 (UASTC with full mips, Zstandard), the site’s texture format, so they stay compressed on the graphics chip. The geometry is meshopt, as every cut is.

## How a max cut is made

- A capital: `node scripts/bf2017-space.mjs <system> --fleet <slug> --out lab/bf2017-fleet/<kind>.max.glb --max`, then `node scripts/bf2017-fleet.mjs <kind> --max` (turns it and writes `public/models/galaxy/<kind>.max.glb`). `--max` stages each map’s master from `library/` (`scripts/lib/bf2017-masters.mjs`: `masters/` for the game’s own maps, `derived/textures/` for a `__normal` or `__orm_` map), including those the kit’s shader graph binds (`GRAPH_MAPS`), and encodes it once with `scripts/ktx2.mjs`. It adds the mounts a hull’s prefab places that LOD 0 does not carry (`MOUNTS` in `scripts/lib/bf2017-space.mjs`: the CR90’s turrets, from `PF_CorvetteCR90_01`).
- A fighter whose game map is larger than its ultra cut’s: `node scripts/bf2017-native-up.mjs <in.ultra.glb> public/models/galaxy/surface/<kind>.max.glb`. It swaps in only the maps the library holds larger.
- A max cut keeps every vertex colour and UV set its parts carry (`scripts/lib/bf2017-layers.mjs`): nothing simplifies it, and the game’s graph reads a second UV set and its masks through them. The exporter logs each kit’s layers as read and as written, and refuses a max cut that lost one. A capped cut drops the UVs no map reads, so its simplifier folds across seams.
- From a cloud session, the ships short of their maps and the capitals that lost a layer are made by the desktop job `refit` (`scripts/desktop/bf2017-refit.mjs`; Actions → *bf2017 desktop*, job `refit`), since only the runner holds the bucket’s keys.
- The keys are `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` (or `R2_ACCESS_KEY` and `R2_SECRET_KEY`) from the environment, and are never printed. A cloud session runs with `NODE_USE_ENV_PROXY=1`. Fetches from the bucket drop now and then, so run again: what was fetched is kept under `lab/assets/`.

## Before a model is served

Being the game’s own is not a pass. Each model is checked, and the check is recorded in the evidence table:

1. **The build refuses it.** `scripts/lib/model-faults.mjs` (tested) refuses a map bound with no picture or with the import’s 1×1 stand-in, a map no material binds, a weighted mesh with no skin, a degenerate bind pose (an inverse bind matrix not finite or scaled outside 1/1000 to 1000), and a model with more than a quarter of its triangles lacking a colour map. Both max writers refuse to write a file with a fault. `node scripts/model-faults.mjs <file.glb …>` runs the same check on any file.
2. **It is seen lit.** `node scripts/glb-shot.mjs <file> <out.png> three,close` with the dev server up shows it beside the cut it replaces. The 2026-12-15 shots showed the CR90 missing its turrets at LOD 0, although the lower LODs had them, and the MC80 and Venator with white hulls. The two hulls get their colour from panel maps bound in the game’s shader graph. The max cuts now include those maps. The export still lacks the game’s mask for the Venator’s red markings. Its surviving stripe geometry is described below.
3. **A rigged model** (a character) passes the rig checks before it is served. Its skeleton loads and its weights are bound. Its rest pose has no collapsed or stretched limbs. Walk, idle and one action clip play without tearing, and the face and fingers work where it has them. One character’s cut was made here: Iden Versio’s Ultra cut, which the site asked for and nobody had made. It has her LOD 0 with every part her outfit record names (the balaclava, Inferno Squad’s helmet, tubes and chest box) on the game’s 258 joints, the same bones as her committed cuts, so the swap binds. Her maps are at 2,048, and idle, walk, run and jump were looked at on the humanoid pack (`scripts/clip-shot.mjs`). The other people’s cuts were already the game’s LOD 0 at its own 2,048 maps. `src/lib/cast/served.test.js` holds every cast body’s cuts and packs to being served.

The check follows each bound map to the primitive’s UV set, including a texture transform’s override. A shader that requires vertex colour needs `COLOR_0` on each primitive. [The layer audit](../superpowers/evidence/material-layers/README.md) also compares source metadata where available and records incomplete comparisons separately.

## Colour on the lighter capital ships

The [Republic attack cruiser](https://www.starwars.com/databank/republic-attack-cruiser) has a crimson flight deck with bands on both wings. On the checked-in Venator the material called `red` already follows the segmented doors, the five bars on each wing and the ventral stripes. It arrives white. `src/lib/three/capitalPaint.js` gives those faces their pigment and the hull and command towers a warmer steel finish. The far mesh has lost the split, so it picks up just a tapering stripe along the dorsal vertices.

The [Mon Calamari star cruiser](https://www.starwars.com/databank/mon-calamari-star-cruiser) keeps its panel map with a cooler tint and small blue-white portholes. On both ships, `src/components/galaxy/hullPlates.js` fills missing layers with the site’s own weathered plates. The projected maps use a second set of UVs and reach 4,096 texels on a capable desktop. The ships’ supplied maps stay at their own resolutions. The original Venator mask and missing UVs still need a source re-export.

The names containing ‘Engine’ cover entire housings on both ships. A separate UV channel projects a soft blue-white core into each recessed nozzle. The metal around it takes light and shadow from the scene. There is no extra draw for the lights. The aperture positions in `capitalPaint.js` are measured in the checked-in models’ coordinates before fitting them to their slots.


## The audit

`docs/superpowers/evidence/bucket-best/README.md` has the table: each game model a visitor sees, with what each level draws against the bucket’s LOD 0 and native maps. `node scripts/bucket-best-rows.mjs` reads the site’s tables. Then `node scripts/bucket-best.mjs docs/superpowers/evidence/bucket-best/rows.json` measures each file from its head alone and writes the table.

## What the bucket has none of

The Xg-1 gunboat, the Rick and Morty saucer and the galaxy’s pickups have no model in the game. Their Meshy remakes stand. The Venator and the CR90 do have one, so they come from here and not from Meshy (the models lane was told on 2026-12-15).

## Credit

As every 2017 model is credited: EA DICE, used with permission ([the game’s page](battlefront-2017.md#credit)). The max cuts sit under their kinds’ existing credits (`galaxy-<kind>`, `surface-<kind>` in `src/data/modelCredits.json`).
