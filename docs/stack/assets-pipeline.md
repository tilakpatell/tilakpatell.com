# The assets pipeline

**Version** `@gltf-transform/core`, `@gltf-transform/extensions`, `@gltf-transform/functions`, `meshoptimizer`, `basisu`, `sharp`, `fflate`, `watlas`, `d3-geo`, `topojson-client` and `world-atlas`, each at the version its row in [README.md](README.md) gives · **Page owner** `scripts/` · **Decision** none recorded

## What it is, and why it is here

The tools that turn models, pictures and map data into the files the site serves. None of them ships to a visitor: each is run by a script under `scripts/`, by hand or by a desktop job, and its output is committed under `public/` or `src/data/`. (`fflate` too is a dev dependency: only scripts import it, and `three`’s loaders carry their own copy.)

## Where it is used

The census rows are in [README.md](README.md); every file that imports these is under `scripts/`. The entry points, by kind:

- **Models** (`@gltf-transform/*`, `meshoptimizer`): `scripts/gen3d/web.mjs` makes a generated model ready for the site (welded, simplified to a triangle budget, textures to WebP, meshopt-compressed, credited); the Meshy and Sketchfab importers and `scripts/rig-transfer.mjs` do the same for models from elsewhere. `scripts/lighter-cuts.mjs` writes the lighter cut of a model with 2,048-texel maps and none of its own (`<name>.lo.glb`: every accessor written back as read, so the mesh, bones and clips are the same to the byte, and each map over 1,024 resized with `sharp`’s Lanczos to WebP), and `scripts/clip-compress.mjs` meshopt-compresses the clip-only GLBs losslessly (no quantising filter; the decoded arrays are compared before a file is replaced).
- **The census** (`@gltf-transform/*`, `meshoptimizer`, `sharp`): `scripts/asset-census.mjs` reads every model, picture and sky under `public/` (models through `scripts/ai-e2e/assets/glb.mjs`'s `inspect`, which names each map by its slot). It ranks them by how far short of 4K each falls against how close it is seen. Its rules are in `scripts/lib/asset-census.mjs` (tested), and the dated census is in `docs/superpowers/evidence/asset-census/`.
- **Meshy's settings** (no package: its HTTP API): every request a script sends to Meshy is built by `scripts/lib/meshy-spec.mjs` (tested), which fills in and holds the floor. That floor is `ai_model: 'meshy-7.5'` (what `latest` names), the mesh as generated (`should_remesh: false`, `geometry_resolution: '4k'`), `texture_model: 'meshy-7'`, `enable_pbr: true`, and `texture_resolution` `'4k'`, or `'8k'` for a thing seen close that has no lights of its own. `modelBody` and `retextureBody` throw on a lighter model (meshy-6-lite, meshy-n1, meshy-6, the Smart Topology ones), PBR off, maps under 4K, a remesh under the census's triangle target, or the low-poly output. `credits` prices a job from Meshy's pricing page. A prompt asks in the style of the world the model is for: realistic as the films for Star Wars; the show's drawn design for Rick and Morty, still with full PBR maps and no lighting painted in (the owner, 2026-12-14: "cartoon doesn't mean there isn't proper PBR textures or lighting"); photoreal elsewhere. The census's `style` column says which; Mario 64 and Minecraft are the owner's to decide. The site cuts a model to its class's target itself and makes the `.lo.glb` for Mid and Low. The models already shipped from the old settings (`enable_pbr: false`, `'2k'`, a remesh to 30,000 or so) are the first to make again. By the census of 2026-12-14 they are Hogwarts' 27 people (`scripts/hogwarts-cast-meshy.mjs`, `public/models/hogwarts/cast/`) and its props from the same script (`public/models/hogwarts/props/`), the Dementor and Mrs Norris (`scripts/hogwarts-creatures-meshy.mjs`), Albuquerque's 31 (`scripts/meshy-albuquerque.mjs`), and the sixteen other `enable_pbr: false` scripts the hand-off lists. `scripts/meshy-citadel.mjs`'s 50 pieces (`public/models/gen3d/mv-*`) already reach 4,096 maps. None of those scripts calls the module yet: each is moved onto it before it runs again. `scripts/meshy-peoples.mjs`, the living cast’s peoples, calls it too (2026-12-15): its bodies, ships and armour pieces are asked through `modelBody` and priced by `credits`, and the site cuts each to its plan’s triangles and maps. `scripts/meshy-imperial.mjs`, the Imperial TIE hulls, was the first that did: it makes each hull from four rendered views of the one it replaces, and `scripts/lib/imperial-hull.mjs` (tested) puts the result in the fleet's frame ([its evidence](../superpowers/evidence/tie-remake/README.md)). Its first hull taught that Meshy reads "metal" as polished chrome and crumples a large flat panel, so a flat-panelled hard-surface model is looked for made by hand first: `scripts/sketchfab-imperial.mjs` takes a CC-BY or CC0 glTF archive from Sketchfab (full-size maps), renames its materials to the fleet's (`--rename Wings=solar,...`), puts it in the same frame and packs it with `webReady` into `public/models/imperial-hd/`.
- **GPU textures** (`basisu`): `scripts/ktx2.mjs` makes KTX2 textures and reports, per texture, whether one earns its bytes.
- **Films** (`ffmpeg`, on the machine’s path, and `sharp`): `scripts/cutscene-film.mjs` draws a world’s entry cutscene clips from the world’s own engine in headless Chromium on a faked page clock, a frame at a time, and encodes each as H.264 (High, Annex B, an access unit delimiter before every frame, 1080p at 2.5 Mb/s and a 720p `-sm` at 1.2) beside an index of its frames’ byte ranges (`src/lib/cutscene/annexb.js`) and a small sky picture of six faces; they are committed under `public/films/cutscenes/<world>/`. What is a world’s own is its table, `scripts/films/<world>.mjs` (its shots, page, hour, clock and the frames it adds); the world is reached through one face, `window.__FILM__` (`src/lib/three/film.js`’s `filmFace`, made by the world in development only: Hogwarts’ `devFilm.js`). `--look poses.json [--hour h]` draws single poses from the world as it opens, at its own hour or another, for writing shots. A frame is kept only if the world drew it from the film’s camera (`cutscene-film.mjs`’s `filmHeld`): now and then a page’s world never takes the film’s view, and that page is opened again and the film resumed from the frames already drawn.
- **Pictures** (`sharp`): `scripts/photos.mjs` (the travel photos), `scripts/hq-assets.mjs` (the Avengers HQ’s textures and skies) and the AI tests under `scripts/ai-e2e/`.
- **Archives** (`fflate`): `scripts/mc-atlas.mjs` reads a Minecraft resource pack (a folder, `.zip` or `.jar`); `scripts/deathstar-hd.mjs` reads the Death Stars’ source archives; `scripts/tiffin-assets.mjs` reads the tiffin house’s downloads.
- **Atlases** (`watlas`): `scripts/reatlas.mjs` puts a Meshy figure on a new texture atlas.
- **The globe** (`d3-geo`, `topojson-client`, `world-atlas`): `scripts/build-globe.mjs` writes `src/data/globe.js`, the dotted globe in “Places I’ve been”; `scripts/planets/earth.mjs` traces the same coasts for the universe map’s two drawn Earths (Marvel’s Earth-616 and C-137’s).

## How the site uses it

- **Every GLB is meshopt-compressed**, and the browser decodes it with three’s own decoder (`src/lib/three/gltf.js` imports `MeshoptDecoder` from `three/examples/jsm/`), so the `meshoptimizer` package itself never ships.
- **A model comes in cuts**: `.hq.glb`, plain and `.lo.glb` for the quality levels, and `.ultra.glb` for a strong card, each held to its triangle budget (`scripts/gen3d/budget.mjs`; `src/lib/budgets.js` says which cut a level draws). A model from elsewhere with no cuts of its own gets a `.lo.glb` from `scripts/lighter-cuts.mjs`, which mid and low fetch in its place (`src/lib/three/lighter.js`).
- **Textures are WebP by default; KTX2 where it pays**: normal maps and large maps seen close (`scripts/ktx2.mjs`’s header, after `docs/research/2026-10-05-textures-and-asset-quality.md`).
- **A level pack has a coarse horizon grid** (`scripts/bf2017-horizon.mjs` over `scripts/lib/bf2017-horizon.mjs`): beside its pack, `horizon/` holds a 512 m cell’s things merged at their last LODs (`@gltf-transform/*` to write, `meshoptimizer`’s simplifier to 12,000 triangles, 4,000 in the `.lo` cut low and mid take, meshopt-compressed) and the kit’s repeated props as octahedral impostor atlases (16 × 16 views at 2,048, UASTC, the 1,024 and 512 rows the same file with its top mips dropped by `scripts/lib/ktx2-levels.mjs`), baked by `scripts/impostors.mjs` in headless Chromium; `level.json` names it (`coarse`). The stream fetches it first (`levelStream.js`).
- **A pack map comes in rows**, `tex/<slug>.<size>.ktx2`, its tex row saying each tier’s size: the loader fetches the smallest first and promotes it to the tier’s in place (`levelGltf.js`). A data map’s row may list `uastc` sizes, `tex/<slug>.<size>.uastc.ktx2`, taken on mid and up where the chip transcodes UASTC to BC7, ASTC 4×4 or ETC2 (`levelPack.js`’s `tierTexture`); in October 2026 the packs’ data maps are already UASTC in their plain rows (the evidence README).
- **A film is never a `<video>`.** The entry cutscene’s worker fetches a clip whole, cuts it into its frames (`src/lib/cutscene/annexb.js`) and decodes them with WebCodecs (`src/runtime/cutscene/film.js`), so a clip changes at a choice or out of a hold without the page; a browser that cannot decode the H.264 gets the way cover instead (`src/components/cutscene/can.js`).
- **Every asset is credited.** A model from elsewhere goes into `public/games/credits.json`, which `scripts/credits.mjs` turns into CREDITS.md; a photo’s credit is in `src/data/photos.js`.
- **No map library ships.** The globe’s points are tested against country outlines at build time, and the browser rebuilds the lattice from its size alone (`scripts/build-globe.mjs`’s header).

- **The rock baker’s Python tools** (`scripts/asteroid-bake/bake.py`, run by `scripts/asteroid-bake.mjs` in a venv of its own, pinned in the driver’s `REQUIREMENTS`; build-time only, nothing of them ships): `spiceypy` 8.4.0 (MIT; NAIF’s CSPICE) reads NASA’s shape kernels, `fast-simplification` 0.2.0 (MIT) cuts the levels, `xatlas` 0.0.11 (MIT) unwraps them, `embreex` 4.4.0 (BSD-2; Embree, Apache-2.0) casts the bake’s rays, with `numpy`, `scipy` and `pillow`. No Blender and no GPL tool. The GLBs are packed by gltf-transform and meshoptimizer, as every model is.

## What the site does not use, and why

- **A runtime asset service**: no model or texture is made or converted in the visitor’s browser; everything is made ahead and served as a static file.
- **ETC1S, Basis’s smaller mode**: too lossy for anything seen close, so `scripts/ktx2.mjs` defaults to UASTC (its header).
- **Draco**: every model is meshopt-compressed, so the site needs one decoder, not two.

## Rules

- A new texture or model earns its bytes, and the change says what it replaced and how big it is (the owner’s standing rules, `docs/health/RULES.md`).
- A model is held to its level’s budget (`scripts/gen3d/web.mjs` refuses one over it; `scripts/galaxy-check.mjs` holds every world to its level’s row of `src/lib/budgets.js`).
- An asset from elsewhere is credited (`public/games/credits.json`, `scripts/credits.mjs`; nothing fails without one).
- `docs/assets/quaternius.md` says where the Quaternius kits are kept and how their credits go in.

## Upgrading

```
npm install @gltf-transform/core@<v> @gltf-transform/extensions@<v> @gltf-transform/functions@<v>
npm test
npm run test:ai
```

Keep the three `@gltf-transform` packages on one version. `npm run test:ai` runs the asset tier, which checks the models as shipped (`scripts/ai-e2e/README.md`). Re-run one importer on one model and compare its output’s size and look before trusting an upgrade on all of them. Last upgrade: not recorded; record the next one here, with what it broke.

## Gotchas

- **meshopt’s careful simplifier stops at borders** (the coarse horizon cells): a cell merged from hundreds of separate meshes is nearly all border, so `simplify` with `LockBorder` left Hoth’s busiest cell at 104,000 triangles against 12,000; `scripts/bf2017-horizon.mjs` runs it unlocked and finishes with `simplifySloppy` where it still falls short.
- **`basisu` is a binary.** The package ships a build per platform, and `scripts/ktx2.mjs` finds the one for this machine (`basisuPath`).
- **Generated models need the desktop.** The gen3d pipeline runs on the owner’s GPU machine; the desktop-jobs skill (`.claude/skills/desktop-jobs/`) says how to request one.
- **A world filmed in software GL tunes itself for ever.** At 1080p in SwiftShader the runtime’s first-load calibration never settles, so `scripts/cutscene-film.mjs` opens the world with `calibrate=off` beside `quality=high`; a world’s film takes about an hour to render here (Hogwarts’ six clips, 2026-12-11).
- **`sharp` is native too.** It brings its own libvips build per platform; an `npm ci` on a new platform fetches it.
