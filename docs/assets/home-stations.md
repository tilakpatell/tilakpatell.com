# The home stations’ furniture (CC0)

What stands in the home stations’ insides that someone else made, beyond the Meshy pieces (`scripts/meshy-home.mjs`) and the inside kit ([Quaternius’s MegaKit](quaternius.md)).

## Home: the concourse

Sixteen models from [Poly Haven](https://polyhaven.com), all CC0 1.0 ([its licence](https://polyhaven.com/license)): no credit is required, and each has one anyway in `public/games/credits.json` (as `polyhaven/universe/home/home/<name>`, its makers from its page), which `npm run credits` lists in `CREDITS.md`.

| name | Poly Haven’s | where |
| --- | --- | --- |
| `stool` | `metal_stool_01` | the cantina’s bar and tables |
| `table` | `round_wooden_table_01` | the cantina, the atrium’s east lounge |
| `barrel` | `wine_barrel_01` | by the cantina’s bar |
| `lamp` | `hanging_industrial_lamp` | over the bar and each table |
| `lounger` | `mid_century_lounge_chair` | the gallery, the atrium’s east lounge |
| `sidetable` | `side_table_01` | between the gallery’s chairs |
| `bench` | `painted_wooden_bench` | the garden |
| `planter` | `planter_box_01` | the garden |
| `plant` | `potted_plant_02` | the garden, the lounge’s table |
| `palm` | `potted_plant_01` | by every door |
| `fern`, `shrub`, `flowers`, `rocks` | `fern_02`, `shrub_03`, `flower_gazania`, `rock_moss_set_01` | the garden’s beds |
| `tree` | `tree_small_02` | a tree a bed |
| `statue` | `bronze_whale_statue` | the garden’s pool |

`node scripts/home-home-models.mjs [name …] [--again]` fetches each one’s 1K glTF into `lab/home-home-src/` (git-ignored), stands it on the origin, welds and simplifies it to a budget and writes three cuts into `public/models/universe/home/home/`: `<name>hq.glb` (high and ultra), `<name>.glb` (mid) and `<name>lo.glb` (low), WebP maps, meshopt-compressed, 11 MB the lot; `index.json` there has each cut’s triangles and bytes. Nothing is fetched from Poly Haven at run time.
