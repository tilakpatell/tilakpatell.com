# The Astra pipeline: where it is hand work, and what the next world needs

A part of [the made-ahead audit](../2026-12-17-made-ahead-audit.md) (17 December 2026). The owner: “The goal of astra pipeline is to amke one planet thats custom (tatooine) perfect and use meshy or sketchfab or blender to generate 4-8k models and stuff”. So the pipeline is judged by one question: when Tatooine is done, can the next custom world be made by running it, or must it be built by hand again?

## What the pipeline is today

Three things carry the name, and they do not yet meet.

1. **Astra in the site** (`src/astra/`, the site’s own code since [2026-12-15](../../decisions/2026-12-15-astra-is-the-sites-own-code.md)): a generated world drawn from its seed, live, from orbit to the ground; its named worlds are authored rows (`src/lib/land/flight/named/`); its new planet engine is a CDLOD cube-sphere still behind a switch (#3212, #3233); its baked geology is a draft (#3180); its landform stamps are cut from real elevation (`src/astra/stamps/`, #3266).
2. **Tatooine** (`src/tatooine/`), the example world, built apart on the owner’s ruling (#3001, 7775362922): its own land reader, sky, air, life and props, fenced from the rest of the site by `fence.test.js` except Astra’s generator modules.
3. **Houdini’s scripts** (`scripts/houdini/tatooine/`): `tatooine_region.py`, `hero_tile.py`, `relief.py`, `render_views.py`, `terrain_lib.py`, `fetch_scans.py`, and on #3277 `light_data.py`; the space lane’s `scripts/houdini/space/` (#3270) and the effects lane’s `scripts/houdini/ships/` (#3276).

The owner’s upstream Astra (`tilakpatell/astra-universe`) bakes its catalogues, solar maps, sky plates, seeded erosion and sea atlas with its own scripts (`authoring/`, `test/bake-*.{mjs,py}`); its worlds are deterministic functions of their seeds. It has no Houdini in it, and the site’s pipeline should not move there: the site’s copy is the one that is drawn.

## Where it is hand work

Read in the files, in the order a world is made:

| step | what a person does by hand today | where |
| --- | --- | --- |
| the world’s numbers | radius, suns, moons, air, day: written as code | `src/tatooine/sky/suns.js`, `moons.js`, `air.js` |
| its land’s layout | the provinces and their places, twice: once in Python for Houdini, once in JavaScript for the site’s bake | `tatooine_region.py` (the plateau’s tiers, the mesas, the canyons, the reg, the chott, the badlands, the dune floor, the town’s pad at (−1,600, 2,600), the homestead’s pit at (3,000, −3,600)); `scripts/tatooine/bake/regions.js` |
| erosion that misbehaves | Heightfield Erode 3.0 ignores its mask layers and diverges at 1 m; passes are blended in numpy instead | the HANDOFF, “What still looks wrong” |
| which tiles get detail | one hero tile, chosen by its centre | `hero_tile.py --cx 3750 --cz 3300` |
| the cameras | passed as arguments | `render_views.py --cam … --look … --sun …` |
| frames between tools | Houdini’s z runs north, the land’s south; converted where read | `scripts/tatooine/houdini.mjs` |
| moving the data | binaries pushed to a branch, then to R2 by whoever holds the keys | `claude/houdini-terrain-out`; ASK 7789100989 |
| the surfaces | which scan each class wears, and its albedo, picked by eye | `src/tatooine/land/surfaces.js`, `albedo.js` |
| the props | every model named in code, their groups moved to the sites | `src/tatooine/land/props.js` |
| the models | Meshy prompts and Sketchfab picks one at a time; cuts and credits by script per world | `scripts/tatooine-life.mjs`, #3221’s `scripts/tatooine/` |
| the proof | a shots script of Tatooine’s own, apart from Astra’s judge | `scripts/tatooine-shots.mjs`, `scripts/astra-judge.mjs` |
| the colour | calibrated against photographs by eye | the HANDOFF’s step 2 |

None of this is wrong for a first world. It means the second world starts from nothing but the code to copy.

## The findings, ranked

<a id="p1"></a>
### P1. A world’s land as Houdini digital assets, farmed by PDG (rank 17, score 4)

- **Today:** Python scripts with one world’s layout inside them, run one at a time by hand.
- **What AAA does:** Far Cry 5 built its land with Houdini tools that respond to the terrain and are re-run as it changes (Carrier, “Procedural World Generation of Far Cry 5”, GDC 2018); Ghost of Tsushima bakes its blends and placement nightly, “compile time over runtime” (Bentley, GDC 2021); SideFX’s Project Pegasus (2022) builds terrain and biomes as Houdini assets driving an engine. Every one of them makes the land by re-running a graph, never by hand.
- **Tool and method:** Houdini digital assets (`.hdanc` under the Education licence) for each step, taking their numbers from the world’s spec (P5), never from code: `region` (provinces from a list of landform recipes and stamps, erosion with the divergence guard, masks), `tile` (the 1 m pass, its light maps and data maps, [Tatooine](tatooine.md#t2)), `globe` (cube faces, [Tatooine](tatooine.md#t6)), `rocks` ([the fracture library](tatooine.md#t5)), `scatter` (kits by rules) and `twin` (Karma at the spec’s proof cameras). A TOP network (PDG, Houdini’s task graph) makes each tile a work item, caches what has not changed, resumes after a stop, hashes every output and publishes to R2 with the manifest written last, as `scripts/assets-publish.mjs` already does. The desktop runner starts it (`houdini-doctor.yml` proves the machine; a `houdini-bake` dispatch runs the graph) and posts its `RUN` line on #3001.
- **Ships as:** what the graph makes (tiles, faces, maps, libraries), in [the formats of the delivery part](delivery.md).
- **Cost:** 30 / 4. **Lane:** Tatooine and Astra’s pipeline.

<a id="p2"></a>
### P2. One runtime for a world made by the pipeline (score 3)

- **Today:** Tatooine reads its land, its light maps and its instance lists with readers of its own (`src/tatooine/land/`), draws its own sky and air, and is fenced from the rest. Astra’s new planet engine draws generated worlds a different way. A second custom world would fork `src/tatooine/`.
- **What it needs:** the readers that are general (a Houdini patch, a tile pyramid, light maps, instance lists, the data maps) moved to where Astra and any world reach them (`src/astra/` or a world module under `src/lib/`), each world’s look and life driven by its spec. Tatooine’s sky and air are already written from first principles (two suns by Planck’s law, Rayleigh and dust Mie, a Chapman column); they become the spec’s numbers rather than Tatooine’s constants. The join with Astra’s planet engine is where [the globe](tatooine.md#t6) is drawn.
- **Not a Houdini task:** this is site code for a cloud builder, and the lane’s to decide with the Astra coordinator; it is here because without it the pipeline makes one world.
- **Cost:** 30 / 0. **Lane:** Tatooine and Astra’s pipeline.

<a id="p3"></a>
### P3. One kit pipeline for every model a world needs (rank 12, score 4.5)

- **Today:** every model is found, generated, cut and credited by a script written for its world (`scripts/tatooine-life.mjs`, #3221’s, `scripts/meshy-*.mjs` by the dozen). The census found the results uneven: Meshy asked without PBR at 2K for most of the cast ([the asset census](../2026-12-14-asset-census.md)); on #3221 the sandcrawler is 2K on Ultra and the vaporator one cut for every level.
- **What AAA does:** a kit has a fixed path from source to engine: scan or sculpt, retopology, a high-to-low bake, LOD cuts, impostors, compression, validation; Horizon’s 9 LOD stages an asset, Ghost’s one record an instance for every LOD.
- **Tool and method:** one command per asset from a row of the world’s kit list (a biome’s rocks, plants, props): **source** (a credited Sketchfab or Poly Haven scan, or Meshy at `enable_pbr: true` and 4K from reference photographs, or a Blender model), **clean** in Blender (scale to metres, origin at the ground contact, merge, fix normals), **bake** high to low at 4K to 8K (colour, normal, ARM, and occlusion from the high mesh), **cut** to four LODs (meshoptimizer), **impostor** (an octahedral atlas from 12 × 12 views, as `src/lib/three/impostor.js` draws), **encode** (WebP by the rule, KTX2 only as a lighter extra for Low and Mid), **credit** (the right credits file) and **check** (`scripts/model-quality-audit.mjs`, `scripts/skin-audit.mjs`).
- **Ships as:** `<name>.ultra|hq||lo.glb`, `<name>.impostor.webp`, a manifest row; on R2 by hash beyond the size the rules keep in git.
- **Cost:** 16 / 2. **Lane:** Tatooine and Astra’s pipeline.
- **Licences:** a model lifted from a film still or a fan’s Sketchfab model of a franchise’s design carries the franchise’s rights as well as the uploader’s licence. The kit list should prefer real-world scans (rocks, plants, materials), measured data and original designs (`RULES.md`: “new buildings, props and signs original”), and keep the owner’s own models as he made them.

<a id="p4"></a>
### P4. The judge in the graph (rank 13, score 4.5)

- **Today:** the photoreal judge (`scripts/astra-judge.mjs`, `scripts/lib/photoreal.mjs`) runs on Astra’s worlds; Tatooine has a shots script of its own; Karma renders are made by hand with arguments; colour is compared with photographs by eye.
- **What the rule asks:** every result beside a real photograph and, where light is judged, a path-traced render of the same view ([the decision](../../decisions/2026-12-16-made-ahead-of-time-with-the-best-tool.md)).
- **Tool and method:** the TOP graph ends in a judge: for each of the spec’s proof cameras (orbit, 10 km, 1 km, 100 m, 2 m; noon, low sun, sunset), (1) the Karma twin, rendered with the same sun, sky coefficients and exposure as the site, so the twin differs from the site only in the renderer; (2) the site’s frame on the 5090 at the same camera, through the desktop jobs; (3) a reference photograph of the same kind of ground from a library kept per world kind, with its sun’s height noted. The measures of `photoreal.mjs` (darks, spread, fine detail, repetition, aerial perspective, Low against Ultra) are taken on all three, and a sheet goes to #3001 as a `PICTURE`. A bake that measures worse than the last does not publish.
- **Ships as:** nothing to the visitor; evidence under `docs/superpowers/evidence/<world>/` and pictures on R2.
- **Cost:** 12 / 4. **Lane:** Tatooine and Astra’s pipeline.

<a id="p5"></a>
### P5. A world’s spec and its manifest (score 3)

- **Today:** a world’s numbers are code in several files and two languages; `meta.json` says what one patch holds, not which Houdini build, which inputs or which version of the recipe made it.
- **What it needs:** one file a world (radius, gravity, day; its suns and moons; its air; its wind regime; its provinces as landform recipes with stamp ids; its classes and their scans; its kit lists by biome; its places and their footprints; its proof cameras; its seed), read by Houdini and by the site alike, so the world’s layout is written once. Each bake’s manifest records the spec’s hash, the Houdini build and the device that cooked it (OpenCL erosion differs between devices), each output’s hash and size, and the tile index. [One world per seed](../../decisions/2026-12-16-one-world-per-seed.md) then holds because the bake is made once and served, never remade on a visitor’s machine.
- **Cost:** 4 / 0. **Lane:** Tatooine and Astra’s pipeline.

<a id="p6"></a>
### P6. The land on the bucket, streamed, not in git (score 3)

- **Today:** `public/tatooine/land/` holds 25 MB of binaries committed to git, and “a re-bake replaces about 17 MB” each time (`docs/architecture/tatooine.md`). The rules send binaries over 1 MB under `docs/` to the bucket; the land is under `public/`, so no measure stops it, but every clone carries every re-bake for ever.
- **What it needs:** the land published to R2 by hash like the models (`scripts/assets-publish.mjs`’s way), its manifest committed, the client fetching by tile. [T2](tatooine.md#t2)’s 3 GB of tiles could not live anywhere else.
- **Cost:** 3 / 0. **Lane:** Tatooine and Astra’s pipeline.

## The order

The pipeline’s findings are worth most in this order, whatever their scores: P5 (the spec) and P6 (the bucket) first, because every other step writes to them; then P1 (the graph), carrying [Tatooine’s](tatooine.md) T1, T2, T4, T5 and T9 as its first work items, so that Tatooine is finished *by* the pipeline and not beside it; then P3 and P4; P2 when the globe needs drawing. The test of the pipeline is the second world: its spec written, the graph run, the judge’s sheet posted, and no line of `src/tatooine/` copied.

## Constraints to keep in view

- **Houdini Education** is non-commercial (said in every sidecar, [the decision](../../decisions/2026-12-16-made-ahead-of-time-with-the-best-tool.md)); its assets are `.hdanc` and open only in Education or Apprentice. If the site ever becomes commercial, the assets and every bake are re-made under another licence.
- **The card is shared** with the owner’s games (`HANDOFF-desktop-lanes.md`): the graph must run unattended, resume after a stop and yield the card, so long solves go in its quiet hours.
- **Hours are estimates.** The first full run of the graph on the region should replace this part’s numbers.
