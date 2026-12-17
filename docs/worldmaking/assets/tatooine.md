# What Tatooine took

Part of [assets](README.md). Every scan, texture and model used or chosen for Tatooine's 4K master world, as of 17 December 2026. Sizes are as the source states them (Poly Haven's `dimensions`, in metres, in its own axis order), and as we measured where we did. The files are on the desktop under `C:\Users\tilak\tatooine-master\` (called M below) and `C:\Users\tilak\houdini-terrain\`, each folder with its `credit.json` or `source.json`. A Poly Haven asset's page is `https://polyhaven.com/a/<id>`; all of them are CC0.

The mark says how far each has got ([the marks](README.md#the-marks)). "In test" means it is made or being made and has not been judged in a frame beside a photograph. Nothing below is proven photoreal yet.

## Stones and boulders (the models lane)

Chosen by the Tatooine manager on 17 December (comment 7801819927 on issue 3001) and listed in `scripts/houdini/world/recipes/tatooine/models.json` under `rocks.scanned.items`. Why these: single free-standing stones or loose scatters from arid ground, CC0, 8K, broken along joints rather than rounded by a river, with little lichen ([choosing](choosing.md)). What is done to each: fetched at 8K, colour moved to the bed it fell from, the scan's own ground cut off, a full and a light version, a proxy and a credit ([deriving](deriving.md)).

| scan | authors | size, m | our bed | for | mark |
| --- | --- | --- | --- | --- | --- |
| `namaqualand_boulder_02` | Greg Zaal, Rico Cilliers | 2.53 × 1.23 × 0.88 | limestone | a fallen block | **size proven**: measured 2.532 × 1.234 × 0.883 against 2.533 × 1.235 × 0.883. Look in test (`M/models/namaqualand_boulder_02-limestone/`) |
| `namaqualand_boulder_03` | Jenelle van Heerden, Dario Barresi | 2.41 × 3.07 × 1.47 | limestone | boulder | in test (`M/models/namaqualand_boulder_03-limestone/`) |
| `namaqualand_boulder_04` | Jenelle van Heerden | 2.52 × 2.50 × 1.90 | limestone | boulder | planned |
| `namaqualand_boulder_05` | Jenelle van Heerden, Dario Barresi | 1.36 × 0.75 × 0.54 | limestone or sandstone (the recipe pairs it with `_03`) | boulder | planned |
| `namaqualand_boulder_06` | Greg Zaal, Jenelle van Heerden | 0.68 × 1.21 × 0.65 | limestone | boulder | planned |
| `boulder_01` | Rico Cilliers | 1.27 × 1.83 × 1.00 | limestone | boulder | planned |
| `namaqualand_rocks_01` | Greg Zaal, Jenelle van Heerden | 1.45 × 0.22 × 0.15 (the scatter) | sandstone | loose rocks | planned |
| `namaqualand_stones_01` | Greg Zaal, Jenelle van Heerden | 1.02 × 0.11 × 0.08 (the scatter) | sandstone | split into clasts for the desert pavement (`clasts.py`) | in test |
| `stone_01` | Dario Barresi, Rico Cilliers | 0.15 × 0.09 × 0.07 | sandstone | a single stone | planned |
| `sand_rocks_small_01` | Rob Tuytel, Rico Cilliers | 4.63 × 3.88 × 0.54 | sandstone | small rocks half in sand | planned |
| `coast_rocks_05` | Rob Tuytel | 3.04 × 2.82 × 1.00 | sandstone | rocks | planned |
| `coast_land_rocks_02`, `_04` | Rob Tuytel, Rico Cilliers | 10.45 × 4.89 × 1.40; 9.96 × 11.50 × 0.85 | limestone | broken ground | planned |

Each scan is 100 to 175 MB at 8K; the thirteen took about 20 minutes to fetch. Seven of the ten the manager first named were already on the desktop at 4K in `C:\Users\tilak\houdini-terrain\rocks\` for the older renders.

**Failed before them:** stones grown in Houdini (`cap-01`, `sandstone-01`, made by `rocks.py`). They kept their true size (`cap-01` 1.06 × 0.46 × 0.85 m, measured) but read as made at one metre, and four took 50 minutes. Their method is kept for a world with no suitable scans ([made](made.md)).

## Cliffs (the cliffs workflow, `claude/tatooine-walls`)

Real rock laid over the land's walls at the size it was scanned. Near walls take scans a few metres across with their own shape; long walls take scans of whole cliffs; a close-up layer adds what no scan holds below about 8 cm. All **in test**: the scripts are being written on the desktop and nothing has been judged in a frame.

| scan | source and licence | size, m | for | what is done |
| --- | --- | --- | --- | --- |
| `rock_face_01` | Poly Haven, Dario Barresi, CC0 | 7.11 × 5.62 × 4.98; kept 6.73 wide, 4.71 high, 1.20 deep | near wall | turned so its face looks along +z and its beds lie level (pitch 46.4°, yaw 2.6°), foot at the origin (`prep.py`); colour moved to limestone or sandstone (`texprep.py`) |
| `rock_face_02` | Poly Haven, Dario Barresi, Rico Cilliers, CC0 | 4.87 × 3.47 × 4.73 | near wall, sandstone | as above; green share measured 5.0% and taken out; mean colour moved to (0.40, 0.29, 0.19) |
| `mountainside` | Poly Haven, Dario Barresi, Rico Cilliers, CC0 | 10.21 × 5.25 × 10.53 | near wall | as above |
| `namaqualand_cliff_02` | Poly Haven, Dario Barresi, Rico Cilliers, CC0 | 20.23 × 6.59 × 7.19 | near wall | as above |
| `coastal_cliff_01` | Poly Haven, Rob Tuytel, Rico Cilliers, CC0 | 92 long, 10 high | long wall | beach and sea cut away; 460,821 triangles kept, cut to a mid mesh of 150,000 and a far one of 10,000 in Houdini (`long_prep.py`); its map covers 45.3 m a UV unit, so 8,192 pixels give about 181 texels a metre; relief rebuilt from the normal map, at most 12 cm (`long_tex.py`) |
| `coastal_cliff_02` | Poly Haven, Rob Tuytel, CC0 | 41 long, 10 high | long wall | as above |
| `coastal_cliff_04` | Poly Haven, Rob Tuytel, Rico Cilliers, CC0 | 87 long, 11 high | long wall | as above |
| `al_khubayb_cliff` | [Sketchfab](https://sketchfab.com/3d-models/al-khubayb-cliff-oman-5401459480994ca0877a7eb0abc58c06), Amerigo Corradetti, CC BY 4.0 | a cliff in Oman | long wall | as above; the author is credited wherever it shows |
| `cliff_side` | Poly Haven texture, James Ray Cock, Jenelle van Heerden, Dario Barresi, CC0 | 1.83 m tile, 16K | close-up layer on every wall | high-passed to what is under 8 cm, at most 5 mm of height, halved to 8K: 0.22 mm a texel (`detail.py`) |

Why the close-up layer: 181 texels a metre on a long wall is just short of the 187 the `wall` shot needs from 20 m (a texel a pixel from 20.6 m; the sum is in [numbers and decisions](../numbers-and-decisions.md#1-size-and-detail)). That holds to the eye there, but not for `walk`, which passes a wall at a few metres. The layer adds the fine grain at 4,476 texels a metre without enlarging any scan.

## Ground (the surfaces lane)

The ground is grown by rule (ripples, pavement, the top of a hard bed); scans give it only their grain, never their shape or their light. In `C:\Users\tilak\houdini-terrain\scans\`, fetched at 8K by `fetch_scans.py`, about 270 MB each.

| scan | authors | tile, m | used in | what is taken from it |
| --- | --- | --- | --- | --- |
| `sand_02` | Charlotte Baglioni | 2.14 | rippled wash sand | relief under 1 mm, at 0.15 mm; grain-to-grain brightness |
| `sand_03` | Charlotte Baglioni | 2.00 | rippled wash sand | the same |
| `dense_sand` | Dimitrios Savva | 1.80 | rippled wash sand | the same |
| `rock_surface` | Amal Kumar | 2.00 | pavement stones, the limestone cap | each stone's skin is a different window of one of three rock scans |
| `worn_rock_natural_01` | Rob Tuytel, Dimitrios Savva | 2.00 | pavement stones, the limestone cap | the same |
| `rock_boulder_dry` | Dimitrios Savva, Rico Cilliers | 1.80 | pavement stones, the limestone cap | the same |
| `sand_01` | Rob Tuytel | 1.50 | fetched, not used in today's recipe | — |

Marks: every tile wraps, **proven** by measurement (the mean step across wrapped edges is 0.14 to 0.21 mm against 0.13 to 0.22 mm inside the tile, where it was 5 to 8 mm). The sand's colour, **proven** by measurement (red over blue 1.65, where it was 1.79; clean quartz sand measures 1.21). The look on the land: **in test**.

Scan relief above a millimetre was dropped for sand on purpose: in these scans it is clods and footprints, and it made fine sand read as grit from 0.3 m (**failed**, then fixed).

## Mos Eisley's houses (the town workflow, `claude/tatooine-town`)

In `M/town/scans/`, 8K, laid by each house's own position in three directions (triplanar), so domes and leaning walls have no seam (`scripts/houdini/world/town/house_look.py`). The colour is always the house's own tone, never the scan's. All **in test**.

| scan | authors | tile, m | for | texels a metre at 8K |
| --- | --- | --- | --- | --- |
| `clay_plaster` | Amal Kumar | 2.0 | the plaster: trowel marks and cracks as relief and as light and dark | 4,096 |
| `beige_wall_001` | Dimitrios Savva, Rico Cilliers | 3.0 | newer plaster laid over, 3 to 5 mm proud | 2,731 |
| `coral_fort_wall_01` | Dimitrios Savva, Rico Cilliers | 1.36 | rubble in lime where the plaster has come off, behind a 2 to 4 cm step | 6,024 |
| `plastered_stone_wall` | Rob Tuytel | 2.5, laid at 7 | only its light and dark, for blotches | 1,170 at 7 m |
| `rusty_painted_metal` | Amal Kumar | 2.2 | doors, shutters, machines | 3,724 |
| `rusty_metal_shutter` | Charlotte Baglioni | 1.9 | shutters | 4,312 |
| `weathered_planks` | Dario Barresi, Dimitrios Savva | 2.0 | wood | 4,096 |

## Things in the street

Real props scanned or modelled at true size, 4K, CC0, in `M/town/scans/<id>/`, with the author in each `credit.json`. For the town's street they are the second choice after the game's own pieces (comment 7802421426). Size is as Poly Haven states it. All **planned**: none is placed yet.

| kind | scans, size in metres |
| --- | --- |
| jars and pots | `antique_ceramic_vase_01` 0.26 × 0.26 × 0.44, `ceramic_pot` 0.66 × 0.50 × 0.37, `ceramic_vase_01` to `_04` (0.11 to 0.22 wide, 0.31 to 0.41 tall), `jug_01` 0.28 × 0.17 × 0.21, `brass_pot_01` 0.30 × 0.30 × 0.29, `metal_jug` 0.20 × 0.20 × 0.29, `wicker_basket_02` 0.38 × 0.27 × 0.22 |
| drums and tanks | `Barrel_01` 0.56 × 0.56 × 0.88, `barrel_03` 0.63 × 0.64 × 0.93, `barrel_stove` 0.60 × 0.60 × 0.86, `propane_tank` 0.34 × 0.34 × 0.55, `metal_jerrycan` 0.35 × 0.17 × 0.46, `metal_trash_can` 1.85 × 0.56 × 0.91 |
| boxes and racks | `ammo_box`, `old_military_crate` 1.82 × 0.98 × 0.30, `metal_toolbox`, `metal_tool_chest` 0.69 × 0.41 × 0.65, `worn_metal_rack` 0.92 × 0.60 × 1.90, `metal_stool_02` |
| tools | `adjustable_wrench`, `pipe_wrench`, `crowbar_01`, `sledgehammer_01`, `brass_blowtorch`, `wooden_broom` 0.49 × 0.11 × 1.45 |
| cans | `can_rusted`, `oil_tin`, `small_oil_can_01` |
| on walls | `exterior_aircon_unit` 1.80 × 0.37 × 0.93, `power_box_01`, `utility_box_01`, `_02` (1.12 tall), `modular_electric_cables` 2.08 long, `modular_industrial_pipes_01` 1.40 × 0.31 × 1.96, `modular_airduct_circular_01` 4.17 long, `old_military_compressor` 0.60 × 1.68 × 1.18 |

## Models from Sketchfab, and the first generated round

From pull request 3280 (branch `claude/tatooine-assets-r2`), judged by the Tatooine manager on 17 December against `planet/sizes.json` (the models lane's page, "What came before").

| model | source and licence | what was seen | verdict |
| --- | --- | --- | --- |
| `vaporator` | [Sketchfab](https://sketchfab.com/3d-models/star-wars-moisture-vaporator-acf6211d84eb4a46bb38c9a321771826), tegnemaskin, CC BY 4.0 | crisp modelled bolts, cables and panels; clean white, no wear; 4.6 m tall where the sizes table says 3.5 | the shape is kept, set to 3.5 m, worn: in test |
| `sandcrawler` | Sketchfab, tegnemaskin, CC BY | sound hull and tracks; 877,000 small parts; long enough but 12.6 m wide against 20 | made again in Blender: planned |
| `espahouse` | Sketchfab scan of a filming set, CC BY | photoreal at once, but scanned with its ground and a slab of backdrop | dropped as a building, offered as a plaster reference |
| `talus1`, `talus2`, `boulder1`, `boulder2`, `honeycomb` | Sketchfab scans, CC BY | `talus1`: a flat white plate under it, and pieces floating; `talus2`: grey granite with green grass in it; `honeycomb`: right for the canyon, but the cut made for the web had torn it. `boulder1` and `boulder2` went with them; the manager's reasons for the five were the wrong stone, a scan's backdrop or a torn mesh | **failed**, dropped |
| `homestead` | Meshy | the right form, but soft, and 9.0 m across where the dome is 5.5 | **failed** as a model; kept as a reference |
| `dockingbay`, `courtyard` | Meshy | 42 m against 50; 22 m against 9.5 | made again |
| `eisleyarch`, `eisleydome`, `eisleytower` | Meshy | dropped with the rest in one verdict | **failed**, dropped |
| `tanks`, `junk`, `podengine` | first round | 677, 815 and 568 texels a metre | kept for 5 m and further; no size rows yet |

## People and animals

| body | from | mark |
| --- | --- | --- |
| Tusken, 1.90 m | Tripo, 298,870 triangles, 8K colour, 4K normal and metal-roughness | Tripo beat Meshy in a judged pair (sheet: https://assets.tilakpatell.com/tatooine-people/sheets/pair-whole.jpg and `pair-100pct.jpg`); goes on to the rig. Not yet photoreal |
| bantha, 2.50 m at the bare shoulder | Tripo's body on the game's 41-joint skeleton, with the game's clips, saddle and packs | the same judged pair; the game's own bantha lost at 100% on its coat. Mouth to be checked |
| moisture farmer, townspeople | the game's heads, clothes and hands on the crew's 248-joint skeleton | next: planned |

Details: [made](made.md) and [the game's own](the-game-and-rigs.md).

## Real ground measured, not used

| data | for | licence |
| --- | --- | --- |
| USGS 3DEP 1 m lidar, tile `USGS_1M_12_x51y425_UT_StatewideSouth_2020_A20` (Factory Butte, Utah) | the land's relief, slopes and drainage are measured against it | public domain |

## What came before, on the live site

The website's older Tatooine uses 19 CC0 surfaces at 4K and 8K (`public/textures/tatooine/index.json`): `dense_sand`, `aerial_beach_01`, `sandy_gravel_02`, `dry_ground_01`, `worn_rock_natural_01`, `sandstone_cracks`, `dry_ground_rocks`, `clay_plaster`, `white_stucco_02`, `rusty_metal_02`, `rusty_metal_03`, `mud_cracked_dry_03` (twice, for salt crust and its margin, because no CC0 salt-pan scan was found), `rock_boulder_dry`, `rock_surface`, `cliff_side`, `dirt_aerial_02`, `sand_03`, `rocks_ground_03`. The owner says that Tatooine is wrong, and it is never a source for the new one. His verdict is on that world as a whole, not on these scans: six of them (`dense_sand`, `worn_rock_natural_01`, `clay_plaster`, `rock_boulder_dry`, `rock_surface`, `cliff_side`) are used again above, in a different way.
