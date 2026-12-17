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

`node scripts/home-home-models.mjs [name …] [--again]` fetches each one’s 1K glTF into `lab/home-home-src/` (git-ignored), stands it on the origin, welds and simplifies it to a budget and writes three cuts into `public/models/universe/home/home/`: `<name>hq.glb` (high and ultra), `<name>.glb` (mid) and `<name>lo.glb` (low), WebP maps, meshopt-compressed, 11 MB the lot; `index.json` there has each cut’s triangles and bytes. Nothing is fetched from Poly Haven at run time.

The garden’s bronze was Poly Haven’s `bronze_whale_statue` until the station’s own was made (2026-12-13). Five pieces in the same folder are the owner’s, made with Meshy for this site (`scripts/meshy-home-home.mjs`, credited in `public/games/credits.json` as `meshy/universe/home/home/<name>`): `crown`, `console`, `backbar`, `bronze`, `telescope`.

## Contact: the comms array

Six models from [Poly Haven](https://polyhaven.com), all CC0 1.0, credited in `public/games/credits.json` as `polyhaven/universe/home/contact/<name>`.

| name | Poly Haven’s | where |
| --- | --- | --- |
| `parcel` | `cardboard_box_01` | under each mail drone, and stacked by the post room’s bench |
| `postcards` | `postcard_set_01` | on each tube head’s shelf, on the listening post’s desk |
| `desk` | `metal_office_desk` | the listening post, along its east wall |
| `radio` | `vintage_radio_transceiver` | on that desk |
| `desklamp` | `desk_lamp_arm_01` | on that desk |
| `binoculars` | `vintage_binocular` | on the observation deck’s rail |

`NODE_USE_ENV_PROXY=1 node scripts/home-contact-models.mjs [name …] [--again]` fetches and makes them as `scripts/home-home-models.mjs` does Home’s, into `public/models/universe/home/contact/` (3.9 MB the lot; `index.json` has each cut’s triangles and bytes); a visit at mid fetches 1.38 MB of them.

## Taken out: shipped and never drawn (2026-12-17)

Twenty files no station’s loader named, found by the space stations’ measure (#3326; its list, #3001 comment 7800102446), were taken out of the repository. Nothing on the bucket was touched.
- **Experience’s `engine`, `spectrometer`, `headphones` and `desk`** without `m-`, three cuts each: 2,740,772 bytes. Experience draws `experience/m-<piece>` alone (`places/home/experience/dioramas.js`), on `main` and on the branches its own station is ported from. The 6,476 m engine and the 45 m spectrometer of the scale gate’s first table were these.
- **The eight `folk/<id>-idle.glb`:** 442,980 bytes. Meshy’s own idle is never played (`places/homeCast.js`), and the crowd (#3342) plays the clip library’s idle, not these (its builder, #3001 comment 7800704489).

Any of them comes back from history: `git log --diff-filter=D --name-only -- public/models/universe/home/`.

**What stays, though no loader on `main` names it, because a station being ported from its own branch does:**
- Home’s furniture in `home/` (all but the bronze): the Home station on `claude/hangar-source` loads `home/home/${piece}` and places each.
- `handheld`: Projects on the same branch loads it.

`scripts/lib/station-files.mjs`’s `KEPT` lists them; it only shrinks. `scripts/lib/station-files.test.mjs` fails on any model under `public/models/universe/home/` that no station names.
