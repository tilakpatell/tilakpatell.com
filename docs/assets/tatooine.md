# Tatooine’s models and surfaces

What the standalone Tatooine world draws with (the owner’s ruling of 16 Dec on #3001: Tatooine is built from scratch, its own page and scene; this lane makes only its models and maps). Everything is fetched or made ahead, committed and credited; the site never calls Meshy, Sketchfab or Poly Haven at run time. The tooling is `scripts/tatooine/`, held by `scripts/tatooine/*.test.mjs`.

## Models: `public/models/tatooine/`

Every model is four cuts of one source, the same thing at every level, lighter (`docs/health/RULES.md`: Low is the same picture, made to run), to the gen3d budgets (`scripts/gen3d/budget.mjs`):

| file | level | most triangles | largest map | most bytes |
| --- | --- | --- | --- | --- |
| `<name>.ultra.glb` | Ultra | 300,000 | 8,192 | 24 MB |
| `<name>.hq.glb` | High | 120,000 | 4,096 | 10 MB |
| `<name>.glb` | Mid | 60,000 | 2,048 | 4 MB |
| `<name>.lo.glb` | Low | 20,000 | 1,024 | 1.5 MB |

Each cut is simplified from the raw source (never from the cut above), its maps WebP and never enlarged past the source’s own, meshopt-compressed. The frame is the world’s: y up, metres, the footprint’s middle at x = z = 0, the lowest point at y = −`sink` (a buried skeleton, a homestead’s pit and a docking bay sit below the ground line), its front to +z. `manifest.json` says, for each, its size (`size`, metres x, y, z), what `metres` measured (`along`: `w` width, `h` height, `l` length), `sink`, its `footprint` radius, each cut’s file, triangles, map size and bytes, and where it came from.

`node scripts/tatooine/pack.mjs <raw.glb> <name> --metres m [--along w|h|l] [--sink m] [--yaw deg]` packs any source.

### From Sketchfab

`node scripts/tatooine/sketchfab.mjs [name …]`. Downloaded as the glTF archive, not the GLB (Sketchfab’s GLB cuts every map to 1,024; the archive keeps the author’s own). Credited in `src/data/modelCredits.json` under `tatooine-<name>`.

| name | what | source | licence |
| --- | --- | --- | --- |
| `sandcrawler` | not shipped yet: its 877k-triangle mesh of many small parts stops at 256k triangles when cut for High (120k); it needs a bake onto a decimated shell first. 36 m long, 42 part maps, so 2,048 at most | [Star Wars Sandcrawler (exterior)](https://sketchfab.com/3d-models/star-wars-sandcrawler-exterior-b0d602dd705240638d09500054d67d66), tegnemaskin | CC BY 4.0 |
| `vaporator` | a moisture vaporator, 4.6 m tall | [Star Wars Moisture Vaporator](https://sketchfab.com/3d-models/star-wars-moisture-vaporator-acf6211d84eb4a46bb38c9a321771826), tegnemaskin | CC BY 4.0 |
| `espahouse` | a house of the Mos Espa set in Tunisia, scanned where it stands (photogrammetry), 14 m | [Mos Espa Tunisia Starwars Location Film House](https://sketchfab.com/3d-models/mos-espa-tunisia-starwars-location-film-house-3e6cb7d8ba3c45909787dbfba47e067d), ThomasNicodeme Studio design 3D | CC BY 4.0 |
| `boulder1` | a pale desert boulder, 3.2 m, 0.25 m into the sand | [Photogrammetric Rock Scan, Judean Desert](https://sketchfab.com/3d-models/8f9f49e44b6648febbb553090607743a), Doron Altaratz | CC BY 4.0 |
| `boulder2` | a rounded weathered rock, 6 m | [Desert Rock Formation, Makhtesh Ramon](https://sketchfab.com/3d-models/b2c2ed2d5dee4362ace6ec38338da284), Doron Altaratz | CC BY 4.0 |
| `honeycomb` | a heavily eroded, honeycombed sandstone outcrop, 12 m | [Miller's Cows (Heavily Eroded Sandstone)](https://sketchfab.com/3d-models/9068689ad69f43ec917d46076f755853), gallopingold | CC BY 4.0 |
| `talus1` | a dry rock pile, talus at a cliff’s foot, 7 m | [Rock Pile Scan Dry 1](https://sketchfab.com/3d-models/5206d4d96c2d428b9c1f7ee0e13bcffb), Pers Scans | CC BY 4.0 |
| `talus2` | a smaller pile of loose rock, 4 m | [Free rock pile scan](https://sketchfab.com/3d-models/36eedbf03e064f8490d891f4b8338dc9), svivancom | CC BY 4.0 |

A scan stalls the simplifier with its thousands of UV islands (the outcrop held 105k triangles where Mid asks 60k), so `pack.mjs` ends with meshoptimizer’s sloppy simplifier for a cut still over its budget. That pass keeps a subset of the vertices, and so their UVs. A cut still over its byte cap is written again with its maps squeezed harder, down to WebP quality 55; the sandcrawler’s 42 part maps need that.

### From Meshy

`node scripts/tatooine/meshy.mjs <lift|images|models|fetch|sheet|balance> [name …]`. A reference still (a film or show frame from Wookieepedia, fetched into `lab/refs/` by `scripts/galaxy-refs.mjs`, never committed), cropped and lifted onto a plain background in midday light by Meshy’s image model; or, where no still shows the thing whole, a concept picture drawn from words. Then image to 3D at Meshy’s most: 300,000 triangles and 8K PBR maps (colour, normal, metal-roughness). Prompts never name the films and ask for no lettering (`RULES.md`: lettering is the site’s own). Task ids are in `scripts/tatooine/meshy-tasks.json`, so no step pays twice. Credited in `public/games/credits.json` under `meshy/tatooine/<name>`. The folder in the key keeps a credit to Tatooine's own file: a key of `tatooine/homestead` would also credit the galaxy's `surface/homestead.glb`.

| name | what | from |
| --- | --- | --- |
| `homestead` | the sunken homestead’s domed entrance hut, 9 m | the Lars homestead at sunset, lifted into daylight |
| `courtyard` | the homestead’s sunken courtyard, a 22 m pit, 7 m deep | drawn |
| `eisleydome` | a block of domed adobe buildings with a tapering tower, 26 m | Mos Eisley from above |
| `eisleytower` | the tall capped round tower, 20 m | Mos Eisley from above |
| `eisleyarch` | a building with a deep round-arched doorway, 14 m | a Mos Eisley street |
| `dockingbay` | a round open docking bay, 42 m | Mos Eisley from above |
| `krayt` | a krayt dragon’s skeleton, 46 m, set 1.2 m into the sand | the bones in the dunes |
| `tusktent` | a Tusken tent of hide over poles, 9 m | a Tusken camp |
| `tuskshelter` | a small hide-and-bone shelter, 6 m | drawn |
| `wreckhull` | a torn hull section of a crashed ship, 30 m | drawn |
| `podengine` | a wrecked racing engine, 8 m | drawn |
| `stall` | a market stall under a patched awning, 5 m | drawn |
| `junk` | a heap of scrap, droid parts and barrels, 4 m | drawn |
| `tanks` | four water tanks with pipes on a pad, 5 m | drawn |
| `gx8` | a GX-8 moisture vaporator, 4.6 m | a vaporator on the farm |

## Surfaces: `public/textures/tatooine/<material>/`

`node scripts/tatooine/textures.mjs [material …]`. Scanned CC0 sets from Poly Haven (19), each four maps, every one the scan’s own: `color` (sRGB), `normal` (OpenGL, y up), `arm` (occlusion, roughness, metalness in R, G, B, glTF’s packing) and `height` (grey). At 4,096 (`<map>.webp`, Ultra and High), 2,048 (`<map>.2k.webp`, Mid) and 1,024 (`<map>.1k.webp`, Low); `sand` and `sandstone` also have their colour and normal at 8,192 (`<map>.8k.webp`) for Ultra’s near ground. `index.json` says each one’s scan, authors, real size in metres (one repeat of the map) and files. Credited in `public/cc0/README.md`.

| material | scan | on Tatooine |
| --- | --- | --- |
| `sand` | [Dense Sand](https://polyhaven.com/a/dense_sand) | the fine wind-packed sand of the dune seas and flats |
| `ripples` | [Aerial Beach 01](https://polyhaven.com/a/aerial_beach_01) | wind ripples on the dunes’ windward faces |
| `gravel` | [Sandy Gravel 02](https://polyhaven.com/a/sandy_gravel_02) | the stony desert floor |
| `hardpan` | [Dry Ground 01](https://polyhaven.com/a/dry_ground_01) | cracked dry flats |
| `sandstone` | [Worn Rock Natural 01](https://polyhaven.com/a/worn_rock_natural_01) | cliffs, mesas and canyon walls |
| `outcrop` | [Sandstone Cracks](https://polyhaven.com/a/sandstone_cracks) | sand-scoured outcrops and boulders |
| `rubble` | [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) | scree at the foot of cliffs |
| `adobe` | [Clay Plaster](https://polyhaven.com/a/clay_plaster) | rough adobe plaster |
| `stucco` | [White Stucco 02](https://polyhaven.com/a/white_stucco_02) | limewashed plaster on domes and walls |
| `paintedmetal` | [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02) | painted metal, flaking and rusted |
| `baremetal` | [Rusty Metal 03](https://polyhaven.com/a/rusty_metal_03) | bare weathered, pitted metal |
| `saltcrust` | [Mud Cracked Dry 03](https://polyhaven.com/a/mud_cracked_dry_03), recoloured grey-beige | the salt pan’s crust polygons (no CC0 salt-pan scan exists) |
| `saltmargin` | the same, darker and less rough | the pan’s damp margin |
| `mudstone` | [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry) | soft, rounded, pale mudstone, pitted and honeycombed (the gully) |
| `softrock` | [Rock Surface](https://polyhaven.com/a/rock_surface) | smooth wind-worn soft sandstone |
| `bedded` | [Cliff Side](https://polyhaven.com/a/cliff_side), recoloured pale ochre | bedded sandstone cliff with its strata |
| `badlands` | [Dirt Aerial 02](https://polyhaven.com/a/dirt_aerial_02) | badlands clay cut by rills |
| `lag` | [Sand 03](https://polyhaven.com/a/sand_03) | coarse lag sand and grit in the troughs |
| `pavement` | [Rocks Ground 03](https://polyhaven.com/a/rocks_ground_03) | desert pavement, a packed floor of small stones |

The ground a visitor walks on (the owner, 16 Dec: “I wanna see us walking on the terrain and the sand and rock grains being photorealistic”) is close-up scans of 1.8 to 3 m: `sand`, `lag`, `pavement` and `mudstone` carry an 8K colour and normal (0.2 to 0.37 mm a pixel) and a 16-bit height, `height.16.png` at 4K, for parallax that holds at the feet. No CC0 scan of wind ripples exists, so the scene makes them. The WebP is what every level loads, at full size on Ultra (the owner, 16 Dec: “If WebP gives better visuals use that and make it work as we assume this is graphic card accelerated”), so it is encoded high: colour at quality 92, normal and height at 95, ARM at 90. The 19 sets come to 481 MB, most of it the 4K and 8K normals. A recoloured set is the scan multiplied by `toneMatrix` (desaturated toward its own grey, brightened, tinted), and `index.json` records the tone.

## Where the large files live: the bucket

The owner, 17 Dec: "Assets if they are large go on cloudflare r2". The models' Ultra cuts (`*.ultra.glb`), the surfaces' 4K maps (`<map>.webp`), their 8K maps (`<map>.8k.webp`) and 16-bit heights (`height.16.png`) are published to `tilak-assets` by hash and are not committed: 113 files, 922 MB. Git keeps the `.hq`, plain and `.lo` cuts and the `.2k` and `.1k` maps, which are the site's fallback.

1. `node scripts/assets-publish.mjs --only 'models/tatooine/*,textures/tatooine/*'` uploads them. `TATOOINE` in `scripts/lib/asset-manifest.mjs` names the set. The script writes `src/data/galaxyAssets.json` and adds the files to `.gitignore`'s published block.
2. `node scripts/tatooine/remote.mjs` writes each file's `https://assets.tilakpatell.com/<hash12>/<path>` as `url` into `manifest.json` (each cut) and `index.json` (each map). Run it again after `pack.mjs` or `textures.mjs` rewrites either file.
3. The scene (`src/tatooine/land/propsDraw.js`, `surfaceTextures.js`) asks for that `url` first, then the site's own copy. For Ultra it then tries the site's `.hq` cut, and for 4K the site's 2K map, drawn up to size.
4. `scripts/tatooine/assets.test.mjs` checks the full file wherever it is on disk. Where a checkout does not have it, as in CI, the test checks the published record instead: the `url` names the hash, the bytes match, and the triangles, map size and bytes are within budget.

## Mos Eisley: the game's town, its lost layer baked back

The owner’s bucket (`bf2017-assets`) holds the 2017 game’s Tatooine, `levels/mp/tatooine_01`: Mos Eisley whole, its buildings, its layout and its ground. The site already serves the map’s pack (`public/models/galaxy/bf2017/levels/tatooine/`). The standalone Tatooine takes its town from there rather than from Meshy. The owner’s word (16 Dec): “use the cloudflare assets if they are good to go and if some stuff isn't then bake the layers and make it photorealistic”.

**What was wrong** (an audit of the 549 meshes served against the bucket’s sources): no geometry layer was lost (every UV set kept, no vertex colours in the source). The materials were. The game drew a building in two layers: its 1,024 px trim sheet (plaster bands, stains, dirt at the foot, tiled along the walls) and, from its shader preset, a fine plaster detail at the wall’s real size. The export kept only the sheet, so a wall at 2 m is a blur. Across the level, 310 materials lose their packed AO, 125 have no colour map, and the docking bays’ sand layer and the cantina floor’s second layer are gone.

**The bake** (`node scripts/tatooine/moseisley.mjs`; the maths in `scripts/tatooine/plaster.mjs`, tested). The export left padding in the sheets: strips at alpha 0, smeared streaks, saturated blocks. In the game a terrain blend covered the parts of a building that sample it; here a tower’s cap showed a band of colour noise. So each master is cleaned first, at its own size: `junkMask` finds the padding (a row bare of smoothness across most of its width; a saturated, black or streaked texel), and `inpaint` fills it with the plaster tone around it (a normalised blur). The sand a building’s foot wore in the game is a world-space effect, left to the scene’s shader. Then, for each of the town’s 59 building meshes (`TOWN`), each plaster material’s sheet is enlarged to 4,096 and the `adobe` scan laid into it a whole number of times along U and along V (`stretch`, `repeatsFor`), so the sheet still tiles seamlessly at the scan’s real metres. The scan’s grain tints the sheet’s colour, its normal is laid over the sheet’s (reoriented normal mapping), and its AO and roughness make the ORM map, roughened where the sheet’s smoothness says so. Door and shutter materials, which had no maps, take `paintedmetal`. Masters come from the bucket’s `library/masters/` (colour, smoothness in alpha) and `library/derived/` (normals rebuilt for glTF).

**Where it lands**: `public/models/galaxy/bf2017/mos-eisley/<mesh>{.ultra,.hq,,.lo}.glb`. Ultra and High use the game’s LOD 0, Mid its LOD 1 and Low its LOD 2: the same building at every level. A sheet is shared by every building that wears it, so it is a file of its own, `sheets/<sheet>.<scan>.<map>[.2k|.1k].webp`, and the GLBs name it by URI. Being game-derived, these are published to `tilak-assets` by hash with the rest of `models/galaxy/bf2017/` (`node scripts/assets-publish.mjs --only 'models/galaxy/bf2017/mos-eisley/*'`) and never committed; a loader maps each path to its URL through `src/data/galaxyAssets.json`. `manifest.json` there lists each building’s cuts and what was baked.

**The layout**: `public/models/tatooine/mos-eisley-layout.json` (`--layout`), committed, comes from the bucket’s exact placements (`library/maps-exact/levels/mp/tatooine_01/`). It holds the town’s 1,781 building placements from the `Content` and `Content_024` sub-levels, each mesh with its 3×4 transform in metres from the level’s spot, y up.
