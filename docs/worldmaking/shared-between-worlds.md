# What worlds share, and how each stays itself

Part of [making a world](README.md). Written on 17 December 2026, from 10:30 UTC, while Tatooine is being made, and kept current as its parts land.

The owner wants every world made with the same tools, “so all the different worlds are unique but super high definition and quality”. This page says what a second world can take from the first, in what form, and what it must make for itself; how the sharing is done in folders, names, versions and credits; how one world’s fix reaches the others without breaking them; what makes a planet look like itself and not like another; and what to build first so that each world costs less than the one before.

**How sure each line is.** Every recipe on this page carries one of three marks. **Proven**: a picture or a measurement shows it, and the line says which. **In test**: it is being tried now, and nobody has yet seen it pass. **Planned**: not tried. A number or a choice that no source gives is marked “ours”. On 17 December nothing of Tatooine passes as photoreal yet: the canyon’s size and light are right, its ground and cliffs looked like wax until the night before, and real materials and scanned rock are going in now. So most of what follows is in test, and it says so.

A few words of the trade, used below:

- A **recipe** is a JSON file of one world’s numbers for one part, `scripts/houdini/world/recipes/<world>/<part>.json`. The tools hold no world’s numbers; the recipe does.
- A **scan** (photogrammetry) is a real object or ground photographed from many sides and rebuilt as a mesh with colour, normal, roughness and height maps.
- **CC0** is a public-domain dedication: use, change and publish, no credit needed. **CC BY** needs the author named.
- **Albedo** is the share of light a surface throws back, with no light or shadow painted into it.
- A **USD layer** is a file of scene description that can sit over another. An **over** in it changes something the layer below defined, without copying it. This is what lets one clean crate wear Tatooine’s dust in one world and Hoth’s frost in another.
- A **lighter version** (a level of detail) is the same thing with fewer triangles and smaller maps, for when it is far away.

## The rule in short

**Share how a thing is made; make what is seen.** Tools, tests, the camera and the rules of scale are shared exactly. Scans of real stone and real industrial things are shared as sources, and each world makes its own copy with its own colour and its own wear. The land, the materials of the ground, the sky’s settings, the buildings, the plants and the people’s clothes are made new for each world.

Two pieces of evidence for this rule:

1. **What a released game shares between its planets.** The 2017 Battlefront’s levels are on the site’s storage under `models/galaxy/bf2017/levels/<level>/meshes/` (listed in `C:\Users\tilak\tatooine-master\notes\bucket-keys.tsv`). Taking each mesh’s name without its level-of-detail suffix, the game has 3,680 different meshes across its 17 levels. Of these, 3,407 are found on one planet only; 192 on two; 44 on three; 20 on four; 9 on five; 6 on six; 2 on seven. So 273 of 3,680, which is **7.4%**, are shared at all, and only 37 (1.0%) on four planets or more. Those 37 are all of one kind: floor cables (`hangarcablefloor_*`, on up to seven planets), folding hoses (`hosefolding_*`), catwalk parts, storage units, boxes and crates (`box_s_04`, `box_m_02`, `container_xl_02_a`), gas flasks, floor plates, scrap, and dirt decals. Not one rock, ground, plant, building or sky is shared. **Proven** (counted from the bucket’s listing, 17 December). The command: group `bucket-keys.tsv` by the level and the mesh name, `sort -u`, then count the levels a name appears in.
2. **What happened on Tatooine when two parts each made their own.** Two lanes each made a rock cap, one grey and one red-brown; two lanes each made a camera, one dark and one bright. Neither picture could be compared with the other. That is why every shared thing now has exactly one owner ([the README](README.md), “Who holds what”). **Proven**: Tatooine’s plan records both, on 17 December.

What travels between planets in a real game is the kit people carry from world to world: cables, hoses, crates, catwalks. Everything that grew or weathered in place is unique to its world. This page is built on that.

## Everything that can be shared

### The tools and tests: shared as they are

Each tool takes a world’s recipe and makes that world’s files. Its code is the same for every world. Paths are in the repository; which branch each lives on until it lands is in [the last table](#where-the-files-are-on-17-december).

| thing | Tatooine’s files today | shared how | state |
| --- | --- | --- | --- |
| **The stage**: the seven shots, the three lights, the 1.8 m person, the layer order, the render command | `scripts/houdini/world/stage/` (`cameras.py`, `assemble.py`, `person.py`, `scale.py`, `render.py`, `gpulock.py`), recipe `stage.json` | as it is, with the world’s own `stage.json`: the same seven kinds of shot set down in the new place | in test: cameras and layers are published; no frame has passed |
| **The judge’s numbers**: brightness, saturation, detail by size, repeats, spacing | `stage/metrics.py`, `stage/judge.py`, and their `test_*.py` | as it is. A frame and a photograph are measured the same way on every world | proven as a measure: the first `ground` frame was 99% flat where photographs are 0 to 1% ([what photoreal is](what-photoreal-is.md)) |
| **The camera’s response**: white balance at 5,500 K, an incident meter, a photographic tone | `scripts/houdini/world/sky/camera.py`; recipe `sky.json`, key `camera` | **as it is, the same camera for every world, never retuned.** A red sun then looks red, as it would to a real camera set to daylight, and two worlds’ frames can be laid side by side | proven: on the calibration chart at noon, mean colour error ΔE 3.6 and greys within 0.3 L*, against ΔE 8.5 and greys pulled 4.5 L* for the ACES 2.0 view ([weather and light](weather-and-light.md)) |
| **The sky and the air**: a spectral sky over a round planet, haze by distance | `sky/atmosphere.py`, `spectra.py`, `aerial.py`, `apply_aerial.py`, `sky_usd.py`, `test_atmosphere.py` | as it is, with the world’s stars, air pressure, dust and planet radius in its `sky.json` | in test: held to measured Earth skies by `test_atmosphere.py`; Tatooine’s noon sky was still violet-grey on 17 December |
| **Blown grains** | `sky/streamers.py` | another recipe: sand for Tatooine; snow grains for Hoth; spray for Kamino; ash for a volcano | in test for sand; planned for the rest |
| **Clouds, fog, rain, snowfall** | none: Tatooine’s air is dust only | make new, once, for every world after Tatooine ([what to build first](#what-to-build-first-for-the-next-world)) | planned |
| **The planet map**: provinces from causes (old seas, wind belts, beds, rivers, volcanoes), places, the frame from orbit | `scripts/houdini/world/planet/` (`make_map.py`, `causes.py`, `variants.py`, `render_orbit.py`), recipes `planet.json`, `variants.json` | as it is for a dry world, with its own seed. Water today, ice and cities are not read yet | proven for dry worlds: nine variants on one sheet, each moving what its cause says ([making planets different](making-planets-different.md)) |
| **Surfaces**: tiles at true size with true depth, hex tiling, the material library, the test rig | `scripts/houdini/world/surfaces/` (`lib.py`, `ground.py`, `ground_usd.py`, `library.py`, `rig.py`, `develop.py`, `fetch_scans.py`) | as they are. The generators of one kind of ground (`ripples.py`, `pavement.py`, `pavement_dense.py`, `rock_top.py`) are shared where that ground is found again | in test: the tiles wrap, proven (mean step across the wrapped edge 0.14 to 0.21 mm against 0.13 to 0.22 mm inside); not yet seen on the land at 100% |
| **Models from scans**: fetch, recolour to a bed, cut the scan’s own ground, full and light versions, proxy, turntable, audit | `scripts/houdini/world/models/` (`polyhaven.py`, `sketchfab.py`, `recolour.py`, `scan.py`, `clasts.py`, `finish.py`, `dress.py`, `turntable.py`, `sheet.py`, `audit.py`) | as they are | in test: one boulder measured 2.532 × 1.234 × 0.883 m against Poly Haven’s 2.533 × 1.235 × 0.883; not yet judged at 100% |
| **Placement**: scatter, settle on the finished ground, contact maps, instancers | `scripts/houdini/world/placement/` | as it is. The laws are physics (rockfall reach, burial, wind shadow); the numbers are in `placement.json` | in test: 1,212,306 stones published on the canyon mouth; not yet judged |
| **The wear tool**: causes (sun, wind, blown sand, rain, settling dust, feet, hands, edges, hollows) turned into marks, written as one USD layer of overs | `scripts/houdini/world/weathering/` (`weather.py`, `causes.py`, `effects/rock.py`, `plaster.py`, `metal.py`, `wood.py`, `cloth.py`), recipe `weathering.json` | as it is; new causes for a new climate (frost, salt spray, soot, growth) are added to `causes.py` for everyone | in test: code written, no picture yet |
| **Cliffs from scans** laid over the land’s beds | `scripts/houdini/world/walls/` | as it is | in test |
| **A town from a plan**: streets, plots, houses with doors, windows and storeys | `scripts/houdini/world/town/` (`plan.py`, `map.py`, `make_houses.py`, `house_solids.py`, `house_look.py`) | the plan and the plots as they are; the house forms (Mos Eisley’s domes) are Tatooine’s own and are made new | in test: 5,062 houses and 130 streets planned; the first street not yet judged |
| **The graphics card’s queue** | `C:\houdini-space\QUEUE.md`, `C:\houdini-space\tools\take_place.py` | as they are, on this PC. Another PC writes its own, with the same rule: one place-taker, never your own | proven: a home-made place-taker twice took a place from a running job ([models](models.md)) |
| **This guide** | `docs/worldmaking/` | as it is. A world adds a page for what is new in it, and corrects a shared page where its world showed it wrong | in test |

### The things: shared as sources, finished by each world

| thing | Tatooine’s files today (in `C:\Users\tilak\tatooine-master\` unless a path says otherwise) | shared how | what changes on another world | state |
| --- | --- | --- | --- | --- |
| **Recipes** | `scripts/houdini/world/recipes/tatooine/` (`land`, `surfaces`, `models`, `placement`, `sky`, `planet`, `variants`, `stage`, `weathering`) | copied as a start, then every number changed with its source. Never shared live: a world reads only its own folder | all of it | in test |
| **Materials of the ground** | `surfaces/surfaces.usda` (one MaterialX material a surface), the tiles in `surfaces/<surface>/`; and 19 older ground textures on the bucket under `textures/tatooine/` (the listing does not say who made them, or when) | make new. The tools are shared; a tile is one world’s sand or rock at one world’s grain size and colour | every tile | in test |
| **Rock kits** (loose stones and boulders) | `models/namaqualand_boulder_02-limestone/` and the others; the raw scans in `models/_src/polyhaven/` | **the raw scan is shared; the finished stone is not.** `recolour.py` gives it the world’s bed colour, from fresh to weathered | colour, wear, and which scans fit the world’s rock | in test |
| **Cliff scans** | `walls/scans/`: `coastal_cliff_01` (92 × 10 m), `_02` (41 × 10 m), `_04` (87 × 11 m), `namaqualand_cliff_02` (20.2 × 6.6 × 7.2 m), `mountainside`, `rock_face_01`, `_02`, `cliff_side` (a 1.83 m texture) | the same: raw scan shared, colour and wear per world | colour; snow on ledges for Hoth; moss for a forest | in test |
| **Sand** | `surfaces/` sand tiles; `ripples.py` | the tool is shared; the tile is made again | grain size and colour, ripple spacing (from the hop length) | in test |
| **Snow** | none | make once, shared by every cold world | how old, how packed, how dirty | planned |
| **Ice** | none | make once (no scan of glacier ice exists among the CC0 sources: below) | clear, bubbly, crevassed, dirty | planned |
| **Water** | none | make once: sea, still water, running water, and a wet film over other materials | colour, waves, what floats in it | planned |
| **Metal** | `town/scans/rusty_painted_metal`, `rusty_metal_shutter` (8K textures); the metal props below | the clean scan shared; wear per world | Tatooine: sun-bleached paint, sand-blasted to bare metal in the lowest half metre. Hoth: frost and ice in the seams. Kamino: salt and long rain streaks. Coruscant: soot and leaks | in test |
| **Plaster and concrete** | `town/scans/clay_plaster`, `plastered_stone_wall`, `beige_wall_001`, `coral_fort_wall_01` (8K) | the source is shared where it fits; Mos Eisley’s mud plaster does not fit Kamino’s smooth white or Coruscant’s towers | which source, colour, wear | in test |
| **Doors** | made inside each house by `town/make_houses.py`; none as a model of its own yet | the rule is shared: a door is a model with named moving parts, at a true size, with its own wear by hand and foot (`touch` and `foot` in the wear tool). The shape is each world’s | shape and material | planned |
| **Pipes, cables, crates, boxes, lamps, power boxes** | 46 CC0 scans from Poly Haven in `town/scans/`, among them `modular_industrial_pipes_01`, `modular_electric_cables`, `modular_airduct_circular_01`, `old_military_crate`, `power_box_01`, `utility_box_01`, `_02`, `exterior_aircon_unit`, `metal_jerrycan`, `propane_tank`, `metal_tool_chest`, each with its measured size; and the 2017 game’s shared kit (above) | **shared as they are, with each world’s wear as a layer over them.** This is the class a real game shares | the wear layer only | in test |
| **Antennas** | none yet | the same as the kit above, once made | wear | planned |
| **Droids** | the 2017 game’s on the bucket under `models/galaxy/bf2017/crew/`: `astromech`, `r5`, `gonk`, `treadwell`, `c3po`, `droid`, `probe` | as they are, with the world’s wear and dust | wear | in test (the models lane) |
| **Ships** | the ships lanes’ files; none made in this lane | as they are. What is each world’s is where a ship stands: its marks in the ground, its dust, its weight on its gear | marks in the ground, wear | planned |
| **Soldiers** | the same folder: `sandtrooper`, `snowtrooper`, `hothtrooper`, `clone`, `clonephase1`, `shoretrooper`, `scouttrooper`, `stormtrooper` | **the skeleton and the clips are shared; the body is each world’s.** The game itself does this: one 248-joint skeleton, a body for each planet | the body | in test (the models lane) |
| **Plain people** | the game’s heads, clothes, hands on the same skeleton (`npc/humans/_shared/` on the PC, comment 7802094675 on issue 3001) | bodies and clips shared; clothes chosen and recoloured for the climate; grime from the wear tool | clothes, colour, grime | in test |
| **Named characters** | the game’s variants: `lukehoth`, `hanhoth`, `lukefarmboy`, `hanendor`, `leiaendor` | the film’s own costume for each place, from the game’s own file; nothing generated new after a film’s character (the models lane’s rule 8, comment 7801826634) | the costume | in test |
| **Plants** | `scripts/houdini/world/models/plants.py`: desert scrub, dead brush, grass tufts, grown by rule | the growing rules are shared; the species are each world’s | everything seen | in test |
| **True sizes** | `planet/sizes.json`, by `tat-planet`; the site’s heights for people in `src/lib/cast/bodies.js` | a thing that travels (a droid, a ship, a soldier, a crate) has one size on every world: read it from where it was first set. A world adds only its own | none for what travels | in test |
| **Pictures of reference** | `refs/` with `credits.json` | made new: each world is judged against photographs of its own kind of place | all | in test |

**Texel density of the shared kit.** A prop is good enough to share if it holds up where a visitor can walk to it. For a frame 3,840 pixels wide, a lens of focal length *f* on a 36 mm sensor and a thing *d* metres away, one pixel covers 36 *d* / (*f* × 3,840) metres, so one texel a pixel needs *f* × 3,840 / (36 *d*) texels a metre. For `walk` (28 mm) at 3.5 m: 28 × 3,840 / 126 = 853. At arm’s length in the same shot, 1 m: 2,987. Of the 265 Poly Haven models in its props, tools, containers and industrial groups (`notes/ph-models.json`, Poly Haven’s own figure), 228 carry 2,987 texels a metre or more at their full size and 264 carry at least 853; the median is 9,368. So nearly every CC0 prop can be walked up to on any world. Poly Haven’s 37 rock models are another matter: their median is 1,626, and the large cliffs carry 135 to 175, which is why the cliffs take a fine detail layer from a close-up scan such as `cliff_side`. **Proven** (calculated from the catalogue; the props’ maps are not yet judged at 100%).

### Where shared sources come from

Opened on 17 December 2026; each licence as its own page states it that day.

| source | what is there for us | licence |
| --- | --- | --- |
| [Poly Haven](https://polyhaven.com/license) | 522 models and 876 textures (`notes/ph-models.json`, `ph-tex.json`); 660 of the textures go to 8K and 178 to 16K. 37 rocks; the Namaqualand set (South African semi-desert granite and gneiss); 57 plants and 20 trees, with a pine forest set; 98 industrial things; 197 textures tagged concrete or cement; a set from a moon. Eight snow textures, 2 to 4 m across, and an 80 m aerial one; all but `snow_02` are trampled or muddy. No ice, no lava (its two “volcanic” textures are decorative tiles) | CC0; credit not needed |
| [ambientCG](https://docs.ambientcg.com/license/) | 28 snow materials, seven of them scanned (`Snow005`, `Snow006`, `Snow011` to `Snow015`: “PBRPhotogrammetry” in its own data, read 17 December); 4 ice and 5 lava materials, all made by procedure, the ice at 4K at most; 67 concretes; 20 metal plates; 49 that match “moss” (`ambientcg.com/api/v2/full_json?q=<word>`) | CC0; credit not needed |
| [USGS Spectral Library 7](https://www.usgs.gov/data/usgs-spectral-library-version-7-data) (splib07, DOI 10.5066/F7RR1WDJ) | measured reflectance of minerals, rocks, soils, mixtures, man-made materials and vegetation, 0.2 to 200 µm: where an albedo should come from (the surfaces lane plans to set its albedos from it) | CC0 1.0, as its page marks it |
| [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) GLO-30 and GLO-90 | heights of all Earth’s land at 30 m and 90 m, to measure the shapes of real places like a world’s | free licence; when shared, the DLR and Airbus notice its page gives, and “produced using Copernicus WorldDEM” on what is made from it |
| [Kartverket](https://www.kartverket.no/en/api-and-data/terms-of-use) | Norway’s free map and height data: the glacier at Finse where the Hoth scenes were filmed | CC BY 4.0, credited “©Kartverket”; check each product’s own terms |
| Quaternius | CC0 kits the owner holds as the release `assets-quaternius` ([its page](../assets/quaternius.md)), among them the downtown city and modular sci-fi kits: shapes for blocking out a city, never its finished surfaces | CC0 |
| The 2017 Battlefront | the owner’s extraction, used with his permission on this non-commercial site ([its page](../assets/battlefront-2017.md)): bodies, clips, levels, 866 things for Tatooine and 11,758 files for Hoth, 5,558 for Kamino, 10,175 for Bespin | not CC; used only as the owner allows. Maps of 2,048 at most, so they are brought to our bar by baking the game’s fine tiling layers into 4K and 8K maps (7802094675) |

## How sharing works in practice

### Folders

**Today.** Tatooine’s large files are in `C:\Users\tilak\tatooine-master\`, one folder a part (the table in its `PLAN.md`). Raw scans are in five places: `C:\Users\tilak\houdini-terrain\scans\` (7, 1.4 GB), `houdini-terrain\rocks\` (8, 1.3 GB), `tatooine-master\models\_src\polyhaven\` (13, 1.7 GB), `walls\scans\` (9, 1.4 GB) and `town\scans\` (46, 1.6 GB): 7.3 GB in all, and seven of the Namaqualand scans twice, at 4K and at 8K.

**Planned, for the next world.**

| folder | holds | who writes |
| --- | --- | --- |
| `<root>\worlds-shared\scans\<source>\<id>\` | every raw scan, exactly as fetched, with its `credit.json`; never changed | whoever fetches it first; one fetcher for all |
| `<root>\worlds-shared\kit\<name>\v<NNN>\` | clean, finished shared things (crates, pipes, droids), with no world’s wear | the models lane |
| `<root>\<world>-master\` | one world’s files, with the same folders as Tatooine’s | that world’s builders |

Every tool reads two settings, `WORLD` (the world’s name) and `WORLD_ROOT` (the folder `<root>`), from the environment or from `--world` and `--root`. Nothing names `C:\Users\tilak\` or `tatooine` in code: another account has another drive. Today several tools fall back to Tatooine when no recipe is given, and must be changed first. Found on the branches on 17 December:

| tool | what it assumes |
| --- | --- |
| `weathering/weather.py` (line 52) | `recipes/tatooine/weathering.json` as default; the recipe names `C:/Users/tilak/tatooine-master/planet/wind.json` |
| `placement/apron.py`, `finish.py`, `pavement.py`, `plants.py` | `recipes/tatooine/placement.json` as default |
| `models/finish.py`, `plants.py`, `rocks.py` | `recipes/tatooine/models.json` as default |
| `stage/assemble.py`, `cameras.py`, `five.py`, `ground.py` | `--master C:\Users\tilak\tatooine-master` and `recipes/tatooine/stage.json` as defaults |
| `surfaces/lib.py`, `library.py`, `rig.py`, `ground_usd.py` | `TAT_SHARED`, else `~/tatooine-master` |
| `town/make_houses.py`, `house_look.py`, `grey.py`, `cast.py`, `map.py` | `C:/Users/tilak/tatooine-master` written into the code |
| `sky/*.py` | nothing: `--recipe` is required. **This is the pattern to copy** |

A tool with a required `--recipe` and no default cannot quietly make Tatooine on Hoth. **Planned.**

### Names

- A raw scan keeps its source’s id (`namaqualand_boulder_02`), so it can be found again on its page.
- A thing made from it says what was done to it: `<id>-<bed>` (`namaqualand_boulder_02-limestone`), inside its world’s `models\`. The world is the folder, not the name.
- A USD prim cannot hold a hyphen: `cap-01.usd` has its default prim at `/cap_01` ([models](models.md)).
- Prim paths are the same on every world: `/World/Land/<tile>`, `/World/Looks/<surface>`, `/World/Placed/<tile>/<model>`, `/World/Life/<name>`, `/World/Ships/<name>`, `/World/Sky`, `/World/Cameras/<shot>`. A stage from one world can then take a layer from another for a test.
- Shot names (`walk`, `ground`, `wall`, `over`, `far`, `people`, `ship`) and light names (`morning`, `noon`, `sunset`, then `night`) stay the same, so the frames of every world line up in one table.

### Versions

The rule from Tatooine’s plan, for every world and for the shared folder: a thing is published as a new folder, `<part>/<name>/v<NNN>/`, complete with its maps, and never changed again. The name the others read (`land/mouth/land.usd`) is a small USD file that points at the newest version, and `current.json` beside it names that version. Both are changed by writing a new file and renaming it over the old (`os.replace`); if Windows refuses because a render has the file open, try again for up to a minute. The last three versions are kept, and every version a judged frame used. A render copies the stage into its own folder with the versions written out, so any frame can be made again. **In test** on Tatooine.

A shared tool says which version of its own logic made a file. `weather.py` keeps `VERSION = 1` and stores its causes under a key of the geometry, the place and the settings: a second run with the same key is skipped, and a change to a cause bumps `VERSION` so no stale cache is used. Every tool that caches should do the same. **In test.**

### A world’s recipes

`scripts/houdini/world/recipes/<world>/<part>.json`, one a part, as Tatooine’s. To start a world, copy Tatooine’s, then go through every key. A key whose value was not changed is a bug waiting: write its new source beside it, or “ours”, or “kept from Tatooine because …”.

**A number two parts need is kept once.** On 17 December the canyon mouth stood at latitude 24° in `sky.json` and at 33.6° in `planet.json` and `weathering.json` (33.6° is the Chott el Djerid’s, chosen so the suns climb as they did over the set). The sky was solved for one place and the wear for another. Likewise the axial tilt: 12° in `sky.json`, and “not given in any source” in `weathering.json`. So the planet’s facts (radius, gravity, day, tilt, the place’s latitude and longitude, the stars) belong to `planet.json` only, and other recipes point at them, for example `"latitudeDeg": {"from": "planet.json#/region/centreLatDeg"}`, which each tool resolves when it reads its recipe. **Planned**; the disagreement is **proven** (both files read on 17 December).

### The storage bucket

The site’s public bucket, `tilak-assets`, is served at `https://assets.tilakpatell.com/`. Its listing on 17 December (`notes/bucket-keys.tsv`: size and key, 88,007 keys, each key starting with a short hash) holds, among others: `models/galaxy/bf2017/` (86,678 files, 11.6 GB), `textures/tatooine/<surface>/` (19 surfaces), `houdini/tatooine-region/` (the region’s height and light maps), `tatooine-people/sheets/` and `tatooine-master/progress/` (pictures).

- Put with `scripts/bucket-put.mjs`, first with `--dry`, then without; leave out `--bucket` and it goes to the private bucket (the models lane’s rule 7, comment 7801826634).
- Only to a new prefix. Nothing on the bucket is overwritten or deleted.
- Post each path with its sha256 where the others read (issue 3001, and `NEWS.md`).
- **Planned prefixes:** a world’s own things under `textures/<world>/` and `worlds/<world>/<part>/<name>/v<NNN>/`; shared things under `worlds/shared/<kind>/<name>/v<NNN>/`; pictures under `<world>-master/progress/`.

### Credits and licences

Every folder that holds something from outside has a `credit.json`. The fields seen on Tatooine’s, to be kept by every world: `page`, `title`, `author` (or `authors` with what each did), `licence`, `licence_url`, `real_size_m` with `real_size_note`, `polycount`, `texel_density`, `resolution`, `format`, `files`. A thing made from a scan adds `derived_from` (the raw scan’s id and folder), `changed` (what was done, with the settings file, such as `recolour.json`) and `world`. On the site, models’ credits go into `src/data/modelCredits.json`, and `npm run credits` (`scripts/credits.mjs`) writes CREDITS.md from every manifest.

Four kinds of licence, and what each allows:

| kind | examples | may we change it, publish it, share it between worlds? |
| --- | --- | --- |
| CC0 | Poly Haven, ambientCG, Quaternius, USGS splib07 | yes, all of it; credit kept anyway |
| CC BY | some Sketchfab models on the site (C-3PO, the Jawa, the dewback: `town/orders.md`); Kartverket | yes, with the author named in `credit.json` and on the site |
| free with terms | Copernicus DEM | yes, with its notice |
| the owner’s permission | the 2017 game | for this site only, as the owner allows; never put forward as our own work |

Generated models (Meshy, Tripo) are used under their services’ terms, which this page has not checked. The owner’s rule for generated bodies, as the models lane wrote it: nothing is generated new after a creature, person, building, ship or prop from a film, a show or a game; where the owner’s own files hold it, that file is mended (rule 8, 7801826634). No film still goes in as a generator’s picture.

### How one world’s fix reaches the others without breaking them

1. **The fix is made in the shared tool, on a branch**, by whoever found it, and named in `NEWS.md` of the world that found it.
2. **What the fix changes is a recipe key, with a default that does what the tool did before.** A world that has not set the key gets yesterday’s result, byte for byte. A world that wants the fix sets the key in its recipe. **Planned** as a rule; not yet followed everywhere.
3. **The tool’s tests run** (`test_*.py` beside it; the sky’s are held to measured Earth skies).
4. **Each world that sets the key makes its five still shots again at 960 × 540** and compares them with its last judged frames using `stage/metrics.py`. A world that has not set the key does nothing.
5. **Published files are never changed**, so a world keeps pointing at its old version until its manager moves the pointer. Nothing a world has judged changes under it.
6. **A cause that changes bumps the tool’s `VERSION`**, so no stale cache is used.

The camera’s response is the exception: it is never changed for one world. If it is wrong, it is wrong for all, and every world’s frames are developed again from their kept EXR files (`develop.py FRAME.exr`), which needs no render.

## How worlds stay different

### The ten things that make a planet itself

A visitor knows a world by these, roughly in the order the eye takes them in. Each comes from a cause, and the cause is what the recipe sets.

1. **The shape of the land**, and what made it: wind, water, ice, fire, people, or nothing.
2. **What it is made of, and its colour**: the rock, the loose ground, its albedo, measured.
3. **The sun**: how many, their colour (from their temperature, by Planck’s law), their size in the sky, how high they stand at the place.
4. **The air**: how thick, what is in it (dust, water, ash, smog), so the haze, its colour and how far one sees.
5. **Water**, in any state: none, ice, sea, rain, mist, steam.
6. **The wear**: which causes dominate, and so which marks every surface carries.
7. **What is built**: its forms, its materials, its age, how dense, how big.
8. **What lives**: plants, animals, people, and what the people wear.
9. **What moves**: grains, clouds, water, traffic, crowds, and how fast.
10. **The sound**: wind, water, machines, voices. The site’s only; Houdini frames have none.

### Eight kinds of world, side by side

The fiction is from [the planets’ geographies](../research/2026-10-09-planet-geographies.md) and the films as seen; real places are where a film was shot or what the place most resembles; the rest is ours. Tatooine’s column is what its recipes hold today. The others are **planned**.

| world | 1 land, and what shaped it | 2 made of, and colour | 3 sun | 4 air | 5 water |
| --- | --- | --- | --- | --- | --- |
| **Tatooine**, desert | bedded plateaus cut by canyons, washes, fans, dunes, salt flats: wind and rare floods. Filmed in southern Tunisia, by the Chott el Djerid; judged against photographs of Tamerza’s canyons | pale limestone caps, ochre sandstone (fresh 0.55, 0.44, 0.33 linear), sand with red over blue 1.65, varnished pavement | two: 5,900 K and 4,600 K, 0.33° and 0.24° in radius, about 2.6° apart | dry; mineral dust, optical depth 0.12 on a clear day, 0.25 typical | none standing; rare storms over centuries |
| **Hoth**, ice | glaciers and frozen plains, ranges through the ice, crevasses, ice caves: ice and wind. Filmed on the glacier at Finse, Norway | fresh snow (visible albedo about 0.9: Warren 1982, *Rev. Geophys.* 20), wind-packed snow, blue glacier ice, dark rock where wind strips it | one; its kind is in no source (ours: like ours, low in the sky) | cold and dense; blowing snow, low cloud, whiteout; storms at night, “minus 60” (the research page, which gives no unit) | frozen; sea under the ice |
| **Kamino**, ocean | open sea over drowned continents; no land | the sea; smooth pale city on stilts; everything wet | one, nearly always behind cloud (ours) | a storm: rain, spray, cloud low over the sea | rain, swell, spray, running sheets on every surface |
| **Coruscant**, city | no ground: a city kilometres deep; towers 200 to 600 m on 120 m blocks in its core, lower industrial districts with trenches (the site’s flight numbers) | concrete, metal, glass, lit windows; the site’s dusk palette | one, through a city’s haze | haze and smog, heat over the traffic lanes | none standing (ours: rain sometimes) |
| **forest** (an Endor) | rolling hills under giant trees, streams. Endor was filmed in California’s redwoods | bark, moss, ferns, leaf litter, dark wet soil | dappled through the canopy | humid; mist, shafts of light | streams, damp everywhere |
| **swamp** (a Dagobah) | flat bog and mere at the water line, hummocks, caves | black water, mud, roots, slime | barely seen | thick fog | standing water everywhere |
| **volcano** (a Mustafar) | cones, lava rivers, cooled flows, ash plains. Like Etna or Kīlauea (ours) | black basalt, obsidian glass, glowing lava | dimmed by ash; lava lights things from below | ash and smoke, heat shimmer | none; the liquid is lava |
| **gas world with a cloud city** (a Bespin) | no ground: a deck of cloud, cloud towers and troughs | cloud; the city’s smooth pale metal; cream, peach and warm orange (the site’s palette) | one, warm and low | all cloud, deep and thick; the city stands in a band where it can be breathed | vapour |

| world | 6 wear | 7 built | 8 life | 9 motion | 10 sound |
| --- | --- | --- | --- | --- | --- |
| **Tatooine** | sun bleaching; sand blasting in the lowest 0.5 m, gone above 2 m; dust on what faces up; rain streaks rare (`weathering.json`) | domed mud-plaster houses, 5,062 in Mos Eisley; 24 docking bays; vaporators; homesteads in pits | Jawas, Tuskens, banthas, dewbacks, farmers; scrub and tufts | sand in streamers below 0.3 m; heat haze | wind, sand, the town |
| **Hoth** | frost and rime on what faces the wind; ice in seams; snow drifted on the windward side and scoured on the lee; frost-shattered rock | Echo Base cut into the ice: caverns, blast doors, trenches, the shield generator, the ion cannon | tauntauns, wampas, rebels in cold gear, snowtroopers, walkers; no plants | blowing snow; breath; the blizzard | wind, ice, engines |
| **Kamino** | long rain streaks below every edge, salt at the waterline, growth where water stands | Tipoca City: white domes and long platforms on stilts, landing pads | Kaminoans, clones, aiwha | rain, waves, spray, water running off | rain, sea, wind |
| **Coruscant** | soot and grime that grow toward the lower levels, leaks, stains below vents | everything: towers, platforms, signs, the Senate, the Jedi Temple | crowds, clones, traffic; no wild life | traffic in lanes at three heights | the city’s hum |
| **forest** | moss, lichen, rot, mud | villages in the trees; an outpost | Ewoks, scout troopers, boars; ferns, giant trees | leaves, branches, insects, light through moving leaves | birds, wind in leaves |
| **swamp** | slime, algae, waterline marks, rot | a hut of mud and roots | creatures in the water; gnarled trees | mist drifting; ripples | frogs, insects, water |
| **volcano** | heat colours on metal, ash on what faces up, glassy sheen | a mining station, collecting arms, a dark fortress | few: miners on lava-crossing beasts; troopers | lava flowing, ash falling, sparks | roar, hiss |
| **gas world** | little: a kept city; streaks from the gas | a city of curved pale towers on one stalk; gas platforms | the city’s workers and guards | clouds flowing, cloud cars | wind, the city’s hum |

**Two worlds of one kind.** A second desert (Geonosis, say) is made from Tatooine’s tools and must still differ in at least four of the ten: its rock (red, in spires, not in level beds), its colour, its built forms (tall mounds, not domes) and its life. One knob is not enough. The planet lane found that every variant made from Tatooine’s seed kept Tatooine’s continents in the same places: “another planet needs its own seed as well as its own knobs” ([making planets different](making-planets-different.md)). **Proven** for the planet map; planned for the rest.

### The test: could this picture be from another of our worlds?

**Planned.** Run it when a world’s first place has passed its own judging, and again whenever a shared thing changes.

1. Take each world’s frames of the same kind of shot in the same light (for example `walk` at `morning`), developed by the same camera.
2. Cut five crops of 512 × 512 pixels at 100% from each: the ground at the feet; a wall or a built face; the sky at the horizon; a made thing (a crate, a door); a living thing, or the nearest plant.
3. Mix the crops of every world, with no names, and give them to a fresh session that has worked on none of the worlds. For each crop it names the world and says what told it.
4. **It passes** when at least three of each world’s five crops are named right, and the sky and the ground are among them. The made-thing crop may be shared; that is the industrial kit, as in the game.
5. **A crop named wrong** means that layer is shared too much: its recipe, not the shared tool, goes back to be changed. Then the test is run again.
6. Two numbers help the eye, from `stage/metrics.py` on the ground crops: the mean colour in CIELAB, and the slope of detail by size. Two worlds whose grounds lie within ΔE 10 of each other and within 0.2 in slope are flagged for a look (both limits ours).

## What to build first for the next world

In order. Each step makes the next world cheaper as well as this one possible. **All planned**, except where a line says otherwise.

1. **The world switch**: `WORLD` and `WORLD_ROOT` in every tool, no defaults that name Tatooine, and the planet’s facts read from `planet.json` only. Every later step depends on it, and without it a tool can quietly read Tatooine’s numbers on another world.
2. **One store of raw scans and one fetcher**, with the credit fields above. 7.3 GB of scans sit in five folders today; every world after the second would otherwise fetch the same Namaqualand stones again.
3. **The world’s sources and its table of true sizes**, in the planet lane’s form (`planet/sizes.json`: each row with its source and its order of trust: the film as seen, the series, the Databank and books, Legends, real filming places, ours). Things that travel between worlds keep the size already set.
4. **The stage**: the same seven shots set down in the new place, the same 1.8 m person, the same camera. Frames from the first day are kept, so the guide can show what each change did.
5. **Volumes in the air: cloud, fog, falling rain and snow.** All seven other kinds of world in the tables need a volume Tatooine never did: Hoth’s blizzard and low cloud, Kamino’s storm, the forest’s mist, the swamp’s fog, the volcano’s ash, the gas world’s whole sky, Coruscant’s smog. Made once in the sky tool, with its density, its grains and its light in the recipe, it serves them all. It is the largest single saving.
6. **Water and ice**, as one family: a sea surface, still water, running water, a wet film that darkens and smooths any other material, and ice, clear to crevassed. Kamino, the swamp, the forest’s streams and Hoth need them. Among the CC0 sources above no ice is scanned, and a sea cannot be, so they are made from physics (wave spectra; absorption of red light in ice and water).
7. **New causes in the wear tool**: frost and rime, freeze and thaw, salt spray, soot, living growth (moss, algae). The rain causes already exist (`rain_flow`, `rain_lip`, `drip`, `wet`); Tatooine’s recipe only sets rain as rare. So Kamino’s long streaks are a change of recipe, not of code.
8. **The clean industrial kit**: crates, pipes, cables, lamps, power boxes, doors and antennas, finished once with no world’s wear, published to the shared kit, each world adding only its wear layer. The 46 scans in `town/scans/` and the 2017 game’s shared pieces are the start.
9. **The world’s own ground materials**, through the surface rig, beside photographs of real places like it, before anything is placed on them.
10. **Trees, for the forest and the swamp**: `plants.py` grows desert shrubs by rule; trees need its rules taken to trunks and canopies, or Poly Haven’s 20 scanned trees as sources. Only the green worlds need this, so it comes last.

**The order of worlds (ours).** Hoth first: like Tatooine it is open land of one main kind with little built, so the land, placement and sky tools carry over almost whole, and it pays for steps 5 to 7 (cloud, snow, ice, frost). Kamino second: it reuses Hoth’s cloud and rain and adds the sea and a clean white city, which is a small town. Coruscant third: the heaviest, a city at huge density, and it reuses Kamino’s clean materials and rain and Tatooine’s town tools.

| world | takes as it is | takes with its own recipe or wear | makes new |
| --- | --- | --- | --- |
| **Hoth** | stage, camera, judge, planet map, placement, the scan tools, the queue | the sky (its star and cold air), the cliff and rock scans recoloured to dark rock, `ripples.py`’s model for wind-packed snow, `streamers.py` with snow grains, the industrial kit with frost, the soldiers’ skeleton with the game’s cold-weather bodies | cloud and blizzard, snow and ice materials, crevasses, ice caves, Echo Base |
| **Kamino** | stage, camera, judge, wear tool (its rain causes), the queue | the sky (storm), plaster and concrete scans for the city, the kit with salt and streaks, the clones from the game | the sea and spray, rain falling, wet films, Tipoca’s domes and stilts |
| **Coruscant** | stage, camera, judge, wear tool, town planner, the queue | the sky (haze, smog), concrete and metal sources, the kit with soot, crowds on the game’s bodies | the city kit at kilometre scale, glass, lit windows, signs, traffic in lanes |

## What failed, and why

| what happened | cause | what it taught |
| --- | --- | --- |
| A grey cap beside a red-brown one; a dark camera beside a bright one | two parts each made their own | one owner for each shared thing (the README’s table) |
| Ground and cliffs looked like wax | a stand-in colour lay over the land and hid the real materials; the cliffs came from a height map of one point a metre | a stand-in is named as one and never shown in a judged frame; steep rock is built as rock, then covered with scans |
| The sun’s height and the wear were worked out for two different latitudes | the place’s latitude was written into two recipes, 24° and 33.6° | a planet’s facts live in `planet.json` only |
| Every planet variant had Tatooine’s continents | the old crust is drawn from the seed | a new world needs a new seed as well as new numbers |
| Rocks grown in Houdini read as made at one metre | a field of noise is not a history of weather | stones start from scans of real ones, and only their colour moves |
| Not a failure yet, a risk: placement keeps a tone map of its own for clay frames (`placement/tonemap.py`, exposure set by the frame’s own average) | a quick look-tool beside the shared camera | fine for clay at a glance; any frame shown to the others goes through `sky/camera.py`, or two worlds’ frames stop comparing |
| Scans fetched again by each part | each part wrote its own fetcher and folder | one store, one fetcher (step 2 above) |

## Things to make faster

- **Cache by content.** `weather.py` keys its causes by geometry, place and settings and skips a second run; `ripples.py` caches its slow bed by its numbers. Every slow step should work the same way.
- **Work small.** 960 × 540 and small crops until the form is right; 3840 × 2160 only for frames ready to be judged.
- **Develop again rather than render again.** Keep every EXR; a change of camera is `develop.py`, minutes, not a render.
- **One full run over five small ones**, and no polling: each turn of a session pays for its whole conversation again.
- **Lighter versions are made at publish time**: the light stone (2,500 triangles, 2,048 maps, about 600 texels a metre) stands in for the full scan beyond 10 m, and it is the light versions that placement instances by the thousand.
- **Make a world’s first place, not its region**, until the place passes. Tatooine’s canyon mouth is 2,048 m square; its region is 24,576 m.

## Where the files are on 17 December

Until each part lands on `main`, its code and its page are on its builder’s branch (`git show origin/<branch>:<path>`).

| part | branch | pull request |
| --- | --- | --- |
| the stage, the judge, `numbers.md`, `assembly.md` | `claude/tatooine-stage-tools` | 3310 |
| the land | `claude/houdini-terrain-desktop-b741c4`; light maps on `claude/tatooine-light-maps` | 3277, 3294 |
| surfaces | `claude/tatooine-surfaces-f20fe1` | 3334 |
| placement | `claude/tatooine-placement-fee6e0` | 3314 |
| sky, light, the camera | `claude/tatooine-weather-75edea` | 3329 |
| the planet, true sizes | `claude/tatooine-planet-real-size` | 3289 |
| models | `claude/tatooine-models-51c840` | 3308 |
| cliffs from scans | `claude/tatooine-walls` (on the PC only that morning) | none yet |
| Mos Eisley | `claude/tatooine-town` | none yet |
| the wear tool | `claude/tatooine-weathering` | none yet |
| this guide’s own pages | `claude/world-guide` | opened by the last builder |
