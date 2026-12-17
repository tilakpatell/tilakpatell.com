# Sources

Part of [assets](README.md). Every library and data set a world can be built from, what each is good at, and how a script fetches it. Each page named here was opened on 17 December 2026 and its licence read there; where a page could not be opened that day, the row says so, and it must be opened again before it is relied on.

The rule is the same for every world: **CC0, public domain or CC BY, or free data with its terms written into the asset's `credit.json`.** CC0 means the author gave up every right: no credit is owed, though we give it anyway. CC BY means anyone may use and change it if the author is named where it is shown. Anything non-commercial (NC), no-derivatives (ND) or share-alike (SA), and any library whose licence forbids passing on the raw files, is left alone, however good it looks.

## By kind: where to look first

| kind | first source | second source | what no library has, and must be made |
| --- | --- | --- | --- |
| rock: boulders, stones, cliffs | Poly Haven models (scans) | Sketchfab scans under CC0 or CC BY | cliffs of a named rock type in one piece longer than about 90 m |
| rock surfaces | Poly Haven textures (scans, 2 to 4 m tiles, 8K to 16K) | ambientCG | a whole bedded wall; that is laid from many scans on the land's beds |
| sand, gravel, soil, mud | Poly Haven textures | ambientCG | wind ripples, desert pavement and cracked crust at true depth: grown by rule ([surfaces](../surfaces.md)) |
| snow | Poly Haven `snow_01` to `snow_05`, `snow_field_aerial` | ambientCG `Snow…` | wind-carved snow (sastrugi), drifts against things: grown by rule |
| ice | ambientCG `Ice001` to `Ice004` | — | glacier ice in depth (blue, bubbles, crevasses): made in Houdini as volume and mesh |
| water | — | — | the sea surface, spray and foam: simulated (Houdini's ocean tools), never scanned |
| plants | Poly Haven models (scans of real plants, many from South Africa) | Sketchfab | anything alien: grown by rule in Blender (`plants.py`) |
| metal, concrete, plaster, asphalt, wood | Poly Haven textures (many at 16K) | ambientCG | painted panels of a made-up machine: baked from a model |
| glass | — | — | always a shader (transmission and roughness), never a texture |
| machines and props | Poly Haven models (real props, 4K) | the owner's 2017 game files | anything from the films: from the game's files where it has them, else modelled or generated ([the game's own](the-game-and-rigs.md)) |
| people and animals | the owner's 2017 game files | Tripo, then Meshy | real people are never scanned or copied: no likeness of anyone |
| height of the real Earth | USGS 3DEP (1 m lidar, USA) | Copernicus DEM (30 m, world), ArcticDEM and REMA (2 m, poles), Kartverket (Norway) | — |
| height of the Moon and Mars | LOLA (Moon, NASA) | HiRISE terrain models (Mars, 1 to 2 m) | — |
| skies | our own solved sky ([weather and light](../weather-and-light.md)) | Poly Haven HDRIs, for looking at one asset in neutral light | a sky with two suns, or any alien sky |
| measured colour | USGS spectral library | our own measurement of a scan's mean | — |
| photographs to judge by | Wikimedia Commons (free licences only) | — | never shipped; only held beside our frames |
| town layouts | OpenStreetMap (ODbL) | our own plan (`town/plan.py`) | — |
| sounds | Freesound, CC0 and CC BY only | — | no world has used sound yet |

## Scan libraries

### Poly Haven

| | |
| --- | --- |
| link | https://polyhaven.com (licence: https://polyhaven.com/license) |
| licence | CC0. Credit is not required. Its logos, renders and site text are not CC0 |
| good at | photogrammetry of real stones and cliffs (the Namaqualand set from South African semi-desert; the coastal set from England), ground, sand, plaster, concrete, metal and old props, each with its real size; HDRI skies |
| resolution | textures 8K, many 16K, one 32K wide (`beige_wall_002`); models with 8K maps (props 4K); HDRIs 16K to 30K wide |
| size | `dimensions` in millimetres in the info record: a texture's tile width, a model's bounds. For scanned stones it matched our own measurement to a millimetre (`namaqualand_boulder_02`: 2,533 against our 2,532) |
| interface | `https://api.polyhaven.com/assets?type=textures&categories=<c>` lists (or `type=models`, `type=hdris`); `https://api.polyhaven.com/info/<id>` gives authors, dimensions, maximum resolution; `https://api.polyhaven.com/files/<id>` gives every file with its URL, size and MD5. No key. Our scripts send their own short User-Agent |
| our fetchers | `scripts/houdini/world/models/polyhaven.py` (models, glTF), `scripts/houdini/world/surfaces/fetch_scans.py` (textures, MD5-checked), `walls/fetch.py` and `walls/long_fetch_polyhaven.py` (cliffs) |
| limits | few icy, wet or city scans; models come from a few places, so a world built only from them looks like those places; some scans carry lichen and moss; tiles are 1 to 4 m, so they repeat over a wide view |
| credit | `credit.json` with page, authors (from `info`), "CC0" |
| catalogue | 876 textures and 522 models on 17 December 2026 (`C:\Users\tilak\tatooine-master\notes\ph-tex.json`, `ph-models.json`, a snapshot of the API) |

### ambientCG

| | |
| --- | --- |
| link | https://ambientcg.com (licence: https://docs.ambientcg.com/license/) |
| licence | CC0 1.0, including the preview renders. No credit needed; it suggests "Created using <asset> from ambientCG.com, licensed under the Creative Commons CC0 1.0 Universal License" |
| good at | a second library of materials: snow (`Snow006` to `Snow015`), ice (`Ice001` to `Ice004`), metals, concrete, tiles |
| resolution | 1K to 8K, JPG or PNG |
| interface | `https://ambientcg.com/api/v2/full_json?type=Material&q=<word>&include=downloadData` lists; each asset's ZIP is `https://ambientcg.com/get?file=<id>_<res>-JPG.zip` (or `-PNG`) (keys `downloadFolders.default.downloadFiletypeCategories.zip.downloads[].downloadLink`). Its own documentation warns the interface is not built for heavy use: fetch once, keep the files |
| limits | not every material is a scan; read the asset's page to see how it was made before trusting its relief. Real size is not always stated |
| credit | `credit.json` with page and "CC0" |

### Sketchfab

| | |
| --- | --- |
| link | https://sketchfab.com (download interface: https://sketchfab.com/developers/download-api) |
| licence | set by each model's author; take only CC0 and CC BY ("CC Attribution"). Our fetcher refuses any other label |
| good at | big real places scanned by others (the Al Khubayb cliff in Oman, our long cliff), models of film machines made by fans under CC BY (the vaporator and the sandcrawler by tegnemaskin) |
| resolution | whatever the author uploaded; read the archive |
| interface | `GET https://api.sketchfab.com/v3/models/<uid>` (name, author, licence label); `GET https://api.sketchfab.com/v3/models/<uid>/download` with a signed-in user's token gives glTF and USDZ links that expire after 300 seconds. Our fetcher sends `Authorization: Token <key>`; the documentation shows a Bearer token from a sign-in |
| our fetcher | `SKETCHFAB_API_TOKEN=… python -I scripts/houdini/world/models/sketchfab.py <uid> <out dir>` (models lane); it writes `source.json` with name, author, licence and link |
| limits | quality varies more than anywhere else. All five rock scans Tatooine's first round took from it were dropped: a white plate under the rock with pieces floating, grass in a desert rock, a backdrop scanned with the stone, a mesh torn by a simplifier ([choosing](choosing.md)). A model of a film machine belongs to the film as a design, so it is a start, not a finished thing |
| credit | author's name and link wherever the model is shown: `src/data/modelCredits.json` for the web |

Not opened on 17 December 2026, so not recommended here until someone does: the Smithsonian's open-access 3D collection (its page did not answer).

## Height of real ground

A world's land is grown from a recipe, but it is measured against real ground of the same kind: the land lane compares relief, slopes and drainage of its canyon with 1 m lidar ([land](../land.md)). These are the data sets for that, and for a planet whose form copies a real place.

| data | resolution | licence and credit | interface | good for |
| --- | --- | --- | --- | --- |
| [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) | 1 m from lidar (project areas), 1/3 arc-second (about 10 m) seamless over the USA | "free of charge and without use restrictions"; credit USGS | ImageServer `https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer`; files under `https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/` | deserts, canyons, badlands. Tatooine's measure is tile `USGS_1M_12_x51y425_UT_StatewideSouth_2020_A20`, Factory Butte, Utah |
| [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) GLO-30, GLO-90 | 30 m and 90 m, the whole Earth | a free licence; when passed on, its notice crediting DLR e.V. and Airbus Defence and Space, "provided under COPERNICUS by the European Union and ESA" | open buckets `s3://copernicus-dem-30m` and `s3://copernicus-dem-90m` (eu-central-1), read with `aws s3 … --no-sign-request` ([registry](https://registry.opendata.aws/copernicus-dem/)) | the large forms of a planet: mountain ranges, coasts, ice sheets. Too coarse for anything seen on foot |
| [ArcticDEM](https://www.pgc.umn.edu/data/arcticdem/) | 2 m strips and mosaics; 10 m, 32 m and coarser mosaics | free under the Polar Geospatial Center's [acknowledgement policy](https://www.pgc.umn.edu/guides/user-services/acknowledgement-policy/): "DEMs provided by the Polar Geospatial Center under NSF-OPP awards" with the award numbers it lists, and the dataset's DOI. Alaska after June 2022 is not public | static catalogues `https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics.json` and `…/strips.json` | glaciers, ice caps, snow fields, fjords: an ice world |
| [REMA](https://www.pgc.umn.edu/data/rema/) | 2 m; mosaics also 10 m to 1 km | the same policy, crediting the Byrd Polar and Climate Research Center and the Polar Geospatial Center | `https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/rema/mosaics.json` | Antarctica: ice shelves, nunataks (rock peaks standing out of ice) |
| [Kartverket](https://www.kartverket.no/en/api-and-data/terms-of-use) | 1 m lidar terrain for Norway, through `hoydedata.no` | its free products are CC BY 4.0, credit "©Kartverket". The download site did not show its terms when opened; confirm the terrain model is among the free products before use | `hoydedata.no` | Finse and the Hardangerjøkulen glacier, where the ice planet's battle was filmed |
| [HiRISE terrain models](https://www.uahirise.org/dtm/) | 1 to 2 m posts on Mars, with images at 25 to 50 cm | public domain; credit "Image: NASA/JPL/University of Arizona" ([usage](https://www.uahirise.org/media/usage.php)) | listed at `https://www.uahirise.org/dtm/`; the archive at `hirise-pds.lpl.arizona.edu` | dunes, layered rock, craters at walking scale on a world that is not Earth |
| [LOLA, Moon south pole](https://pgda.gsfc.nasa.gov/products/90) | 10 to 240 m a pixel | no formal licence; it asks for Barker et al. 2023, *Planetary Science Journal* 4, 183. NASA's material is generally not copyrighted, is credited to NASA, and may not suggest NASA endorses anything ([NASA's guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)) | cloud-optimised GeoTIFFs on the product page | airless, cratered ground |

Not answering on 17 December 2026, so not checked: OpenTopography's developer page.

## Skies

Tatooine's sky is solved, not photographed: two suns, a measured aerosol, a dome in candela a square metre ([weather and light](../weather-and-light.md)). That is the way for every world, because no photograph holds an alien sky and a photographed sky carries its own camera.

Photographed skies (HDRIs, high-dynamic-range panoramas) are still useful to look at one asset under plain light, and as a reference for a kind of weather. Poly Haven's are CC0, 16K to 30K wide, listed at `https://api.polyhaven.com/assets?type=hdris&categories=<c>` (134 in `overcast` on 17 December 2026). Named ones for the next worlds are on [other worlds](other-worlds.md).

## Measured colour

The colour of a material should come from a measurement of the real thing in linear light, not from a photograph. The surfaces lane's targets for sand, playa mud and desert varnish come from the USGS spectral library, version 7 (DOI 10.5066/F7RR1WDJ, cited on [numbers and decisions](../numbers-and-decisions.md#1-size-and-detail)). Its page refused our fetch on 17 December 2026, so it is listed as a source to reopen, not as checked. Until it is used directly, a scan's own mean colour is measured and moved to the target (see [deriving](deriving.md), step 5).

## Photographs to judge by

Reference photographs come from Wikimedia Commons under free licences, found and credited by `commons.py` (the stage lane: `refs/<shot>/`, `refs/credits.json`). They are never shipped and never put in git or on the bucket. A photograph judges sharpness only at its own pixels: take the original file at least 3,840 pixels wide and never enlarge it. One Tatooine reference, `Canyons-of-Tamerza.jpg`, had its colour pushed (median saturation 0.89) and is used for form only.

Stills from the films are not references for these pages and are never published. Where a builder used one as the input picture for a generator, it stayed on the PC.

## Layouts

[OpenStreetMap](https://www.openstreetmap.org/copyright) holds building footprints and streets for real cities. Its data is under the Open Database License (ODbL): credit "© OpenStreetMap contributors" and say the data is under the ODbL, by a link to that page. A real city's plan is a measure of how dense and how varied a city is, not a plan to copy. Mos Eisley's plan is our own (`scripts/houdini/world/town/plan.py`).

## Sounds

[Freesound](https://freesound.org/help/faq/) lets each author choose CC0, CC BY or CC BY-NC. Take only the first two. Its interface is at `https://freesound.org/apiv2/`, with a token or OAuth2 sign-in; the calls that need OAuth2 are marked on [its resources page](https://freesound.org/docs/api/). No world here has made its sounds yet: **planned**.

## Generators

Meshy (`https://api.meshy.ai/openapi`) and Tripo (`https://openapi.tripo3d.ai`) make a textured model from a picture or from words, for credits. They are for what no scan and no file of the owner's holds. Which for what, the settings used and what they cost: [made](made.md). Their terms for the outputs were not reviewed for these pages; read them before a world publishes a generated model.

## The owner's own files

The owner's extraction of the 2017 game, used with his permission on this non-commercial project ([the decision](../../decisions/2026-10-10-battlefront-2017-assets.md), [the bucket](../../assets/battlefront-2017.md)). What it holds and how it is used: [the game's own](the-game-and-rigs.md).
