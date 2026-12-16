# Streaming, baking and wave function collapse for a planet of city: the owner’s list, checked

The owner, 2026-12-16, sent a note on pre-baked accuracy combined with runtime streaming for terrain and for a planet-wide city, naming tools and repositories, and ending: “Check all these things out and really research in depth”. His words are kept on branch `claude/research-ships-in-other-games` at `research/owner-words/2026-12-16-streaming-terrain-and-cities.md`. This is the Cities on Astra lane’s check of every item for a city, read by a wide-reading pass on the day. The question: what each item is, its licence, whether it can run in or feed a three.js site served as static files, and whether the lane takes it, learns from it or skips it. A source follows each claim; estimates are marked.

## What the site should take from it

Measured by this lane on the same day (`scripts/city-bake.mjs` on `claude/city-bake`): a district’s lot table is 1.2 MB as written and 0.2 MB gzipped and takes the rules 79 ms on one thread; 25 districts round a capital are 5.9 MB gzipped; a whole planet of 25,165,824 districts would be 5.6 TB. So:

1. **A planet is made on the device; a capital and landing zones can be baked.** The owner’s “Mid-Level City Grid (Pre-baked -> Streamed)” is the lot table as one file (`src/astra/city/store.js`), named by world, rules and address, fetched where a file exists and made in a worker where none does. Until it arrives a district is drawn as its mean.
2. **The macro shell needs no baking**: it is a closed form in the shader. A small baked map of it can serve the orbit view.
3. **Real-place streaming is skipped** (Cesium’s engine plugins, Google’s photoreal tiles, ArcGIS, Mapbox): proprietary or engine-bound, runtime calls to a service, and Google’s terms forbid caching and offline use; the site may not call asset services at run time.
4. **3D Tiles is learned from, and its three.js renderer is the piece to adopt if meshes are ever streamed** (`3DTilesRendererJS`, Apache-2.0): an address gives a file, an error in pixels picks the level. The city’s mid field is tables, not meshes, so nothing is adopted now; an adoption would need its stack page and a decision first.
5. **Wave function collapse is for the smallest scale only**: dressing a facade or a canyon wall round the visitor, solved a block at a time with borders fixed from hashes, a seed an address, bounded retries and a fallback piece. Never for the layout: it has no large-scale order and its author calls the infinite form unsuitable for a shipped game. The note’s claim that it built the Matrix city is unverified; Epic’s own pages describe Houdini and a shape grammar.
6. **Engine tools lend ideas, not code**: cells streamed by distance, generation radii by grid size, cluster levels of detail made offline for kit pieces. For three.js the kit’s path is `BatchedMesh` or instancing with meshopt and KTX2 in GLB.
7. **OpenStreetMap only as statistics fitted at build time**, with attribution; its geometry is not shipped.

The detail follows, as the reading pass wrote it, with its figures for the lot table put right against what the lane measured (layer 2 and section B) when the lane read it through line by line.


Date of research: 2026-12-16. Every factual claim has its source beside it. “Estimate” marks a number I computed, not one I read. GitHub’s REST API was refused in this session, so repository dates come from npm publish times, release pages or commit pages read through a web fetch. Where a date could not be read, the text says so.

## A. Streaming real places

**CesiumJS.** A browser globe engine with its own WebGL renderer. Licence Apache-2.0. Latest npm release 1.148.1, published 2026-12-02 (https://registry.npmjs.org/cesium). It runs in a browser, but beside three.js rather than inside it: it owns its own canvas, globe and camera. Its strength is real Earth data streamed from Cesium ion or other hosts. **Learn:** it is the reference implementation of 3D Tiles traversal. Do not embed it, because it would mean a second renderer.

**Cesium for Unreal / Cesium for Unity.** Engine plugins that stream 3D Tiles into Unreal and Unity. Both are Apache-2.0 (https://raw.githubusercontent.com/CesiumGS/cesium-unreal/main/LICENSE, https://raw.githubusercontent.com/CesiumGS/cesium-unity/main/LICENSE). Latest releases: Unreal v2.32.0 on 2026-12-01 (https://github.com/CesiumGS/cesium-unreal/releases) and Unity v1.27.0 on 2026-12-01/02 (https://github.com/CesiumGS/cesium-unity/releases). Neither runs in a browser. **Skip.**

**Google Photorealistic 3D Tiles.** Google’s mesh of real cities, served through the Map Tiles API. The policies say “you must not pre-fetch, index, store, or cache any Content except under the limited conditions stated in the terms”. They name “bulk download map tiles” and “Offline uses” as prohibited, and they require clients to respect `max-age`, `must-revalidate` and `private` cache headers (https://developers.google.com/maps/documentation/tile/policies). Visible Google attribution is required (same page). Billing counts only root tileset requests, and a session token covers up to three hours of tile requests. The daily quota is 10,000 root requests (https://developers.google.com/maps/documentation/tile/usage-and-billing). The SKU is in the Enterprise tier: $6.00 per 1,000 for the first 100,000, falling to $2.40 above 5 million, with 1,000 free events a month (https://developers.google.com/maps/billing-and-pricing/pricing). **Answer to the owner’s question:** these tiles may not be pre-baked, stored or used offline. They need a key and a call to Google at runtime, which breaks the site’s rule against runtime asset services. They also show Earth, not a fictional planet. **Skip.** 3DTilesRendererJS can still render them (its examples list them: https://github.com/NASA-AMMOS/3DTilesRendererJS).

**ArcGIS Maps SDK for Unreal / Unity.** Esri’s engine plugins. Version 2.4.0, August 2026 (https://developers.arcgis.com/unreal-engine-sdk/, https://developers.arcgis.com/unity-sdk/). They need an API key or OAuth to reach ArcGIS location services (https://developers.arcgis.com/unreal-engine/faq/). They load 3D object, integrated-mesh and building scene layers, plus 3D Tiles (https://www.esri.com/en-us/arcgis/products/develop-with-arcgis/features/arcgis-maps-sdks-for-game-engines). They are engine-only. **Skip.**

**ArcGIS Maps SDK for JavaScript.** npm `@arcgis/core` 5.2.13, published 2026-12-08, licensed “SEE LICENSE IN LICENSE.md”, which is proprietary (https://registry.npmjs.org/@arcgis/core). Using it with an API key needs no extra purchase, but some services are paid, and “Powered by Esri” attribution is required (https://developers.arcgis.com/javascript/latest/licensing/). It is a separate renderer tied to Esri services. **Skip.**

**Mapbox Maps SDK for Unity.** The owner’s note says it is deprecated. That is **half right**. Mapbox’s docs say v2 “is no longer in active development” and v3 “is in development” (https://docs.mapbox.com/unity/maps/overview/). The repository README now shows v3.2.0, “maintained by Mapbox internally”, with Unity 2022.3 LTS as the primary target (https://github.com/mapbox/mapbox-unity-sdk). The v3 licence is proprietary: use is allowed only with an active Mapbox account under the Mapbox Terms of Service (https://raw.githubusercontent.com/mapbox/mapbox-unity-sdk/main/LICENSE). **Skip.**

**Mapbox GL JS 3D buildings.** v2 and later carry a proprietary licence tied to an active Mapbox account, and each map load is billed (https://docs.mapbox.com/mapbox-gl-js/guides/pricing). npm `mapbox-gl` 3.37.1 was published 2026-12-15 under “SEE LICENSE IN LICENSE.txt” (https://registry.npmjs.org/mapbox-gl). v3 requires WebGL 2. Its Standard style includes 3D buildings and landmark models, and three.js can draw inside it as a custom layer (https://docs.mapbox.com/mapbox-gl-js/example/add-3d-model/). Every map load calls Mapbox at runtime, and the data is Earth. **Skip.**

## B. The 3D Tiles standard, its tools, and the three.js renderer

**What the standard is.** 3D Tiles 1.0 became an OGC Community Standard on 2018-12-14. Version 1.1 adds glTF content directly, structured metadata, multiple contents and implicit tiling. It deprecates b3dm, i3dm, pnts and cmpt, and a 2.0 is in development (https://github.com/CesiumGS/3d-tiles). Each tile carries a `geometricError` in metres. A runtime refines a tile when the screen-space error it computes from that number passes a threshold. With `REPLACE` refinement the children draw instead of the parent; with `ADD` they draw as well as the parent. Bounding volumes are `region` (radians and heights), `box` (12 numbers) or `sphere` (https://github.com/CesiumGS/3d-tiles/blob/main/specification/README.adoc).

**Implicit tiling** lets one root describe a whole `QUADTREE` or `OCTREE`. Template URIs use `{level}/{x}/{y}` (plus `{z}` for an octree). Each child’s geometric error is half its parent’s. Subtree files hold availability bitstreams for tiles, contents and child subtrees, in Morton order. A bitstream that is all ones or all zeros can be stored as a single constant. Binary subtrees have a 24-byte header with the magic `subt`. Spheres are not allowed as implicit roots. S2 subdivision lives in the separate `3DTILES_bounding_volume_S2` extension (https://github.com/CesiumGS/3d-tiles/tree/main/specification/ImplicitTiling). For a fully built city every bit is 1, so every subtree is a constant and close to empty in bytes.

**3d-tiles-tools** (CesiumGS). Apache-2.0. npm 0.5.4, published 2026-07-15 (https://registry.npmjs.org/3d-tiles-tools). Its commands are `gzip`, `ungzip`, `combine`, `merge`, `mergeJson`, `upgrade`, `convert` (to and from `.3tz` and `.3dtiles` packages), `createTilesetJson`, `implicitToExplicit`, `glbToB3dm`, `glbToI3dm`, the b3dm/i3dm/cmpt converters, `optimizeB3dm`, `analyze`, `serve` and a preliminary `pipeline` (https://github.com/CesiumGS/3d-tiles-tools). `createTilesetJson` takes a folder of GLBs and makes a tileset in which every file is a tile content under one root (https://raw.githubusercontent.com/CesiumGS/3d-tiles-tools/main/README.md). It does not build a level-of-detail hierarchy or an implicit tileset; it can only turn implicit into explicit. **Take as a build-time helper** for packaging and checking. The implicit layout and the coarser levels have to come from our own bake script.

**3DTilesRendererJS** (NASA-AMMOS). Apache-2.0, copyright Caltech (https://github.com/NASA-AMMOS/3DTilesRendererJS). npm `3d-tiles-renderer` 0.5.5, published 2026-12-15, peer dependency `three >= 0.167.0` (https://registry.npmjs.org/3d-tiles-renderer; I read the package’s own `package.json`). Facts below come from the published source of 0.5.5:

- **Implicit tiling:** `ImplicitTilingPlugin` “adds support for 3D Tiles 1.1 implicit tiling … loading and parsing their subtree files”. Its subtree loader handles `QUADTREE` and `OCTREE` (`src/core/plugins/API.md`, `src/core/plugins/SUBTREELoader.js`). The renderer lists `3DTILES_bounding_volume_S2`, the old `3DTILES_implicit_tiling` extension name, `3DTILES_metadata` and `3DTILES_multiple_contents` as **unsupported** (`src/core/renderer/tiles/TilesRendererBase.js`). So use 1.1 core implicit tiling with box or region volumes, not S2.
- **Plugins:** in core, CesiumIon and GoogleCloud auth, ImplicitTiling, EnforceNonZeroError and fade. In three, GLTFExtensions, BatchedTiles, TilesFade, LoadRegion, Reorientation, TileCompression, TileFlattening, TilesetMetadata, UnloadTiles, UpdateOnChange, QuantizedMesh, Debug, GeneratedSurface, and image overlays (XYZ, TMS, WMS, WMTS, MVT, PMTiles, GeoJSON). These come from the source tree and `src/three/plugins/API.md`. `BatchedTilesPlugin` draws tiles through `BatchedMesh` and needs r170 or later. It allows only one material and one map, and it does not work with fade or metadata plugins (same API.md).
- **A custom planet:** `Ellipsoid` is constructed from three radii (`constructor(x = 1, y = 1, z = 1)`, `src/three/renderer/math/Ellipsoid.js`). `TilesRenderer.ellipsoid` defaults to a clone of WGS84 and may be overridden, including by the `3DTILES_ellipsoid` extension (`src/three/renderer/tiles/TilesRenderer.js`). Mars and Moon examples exist (README). My inference from the source: a sphere of any radius works as long as setting `tiles.ellipsoid = new Ellipsoid(R, R, R)` is acceptable. Box volumes in a local frame need no ellipsoid at all.
- **Memory:** the shared LRU defaults are `minSize` 6000 and `maxSize` 8000 tiles, `minBytesSize` 0.3 GiB, `maxBytesSize` 0.4 GiB and `unloadPercent` 0.05 (`src/core/renderer/utilities/LRUCache.js`). Once the cache reaches `maxSize` or `maxBytesSize` “no new tiles load” and coarser tiles stay on screen (README, Gotchas). The default `errorTarget` is 16 pixels. The download queue allows 25 jobs per origin and the parse queue 5 (`TilesRendererBase.js`).

**Take** as the streaming core for any pre-baked city area.

**Can a fictional planet’s city be pre-baked and streamed from static hosting?** Technically yes. One implicit quadtree per cube face with box volumes, GLB contents and constant-availability subtrees can sit on R2 or Pages, and 3DTilesRendererJS can load it. The costs below decide where it is worth doing.

*One district, 4.7 km square, about 20,000 simple buildings (estimates).* Use a quadtree of five levels from 4.7 km down to tiles of about 294 m. That is 1 + 4 + 16 + 64 + 256 = 341 GLB tiles plus 1 subtree file. Geometry for a stepped massing of about 60 vertices and 30 triangles per building:

- Plain float vertices of 32 bytes give about 2.1 KB per building, so about 42 MB of leaf geometry.
- `KHR_mesh_quantization` vertices of 16 bytes give about 21 MB.
- meshopt compression plus HTTP compression typically brings that to about 5 to 8 MB (estimate; meshopt’s ratio depends on the data).
- The coarser levels add about a third more.

So one district at full massing detail is about **7 to 12 MB in about 342 files**. If tiles carry only instance records of 16 bytes each (position, yaw, scale, kit id) for 3 kit pieces per building, the district is about 1 MB. The lot table as the lane packs it is 64 bytes a lot (four RGBA32F texels): measured, 1.2 MB a district as written and 0.2 MB gzipped (`scripts/city-bake.mjs`, rules 1). A compact encoding at 8 to 16 bytes a lot would be 160 to 320 KB raw; none is built.

*The whole planet: 6 × 2048 × 2048 = 25,165,824 districts (estimates).*

- At full massing: about 8.6 billion files and about 250 TB.
- On R2 at $0.0185 per GB-month (https://developers.cloudflare.com/r2/pricing/) that is about $4,600 a month for storage. The uploads alone, at $4.50 per million Class A writes (same page), cost about $39,000.
- Cloudflare Pages allows 20,000 files per site on the free plan and 100,000 on paid plans (https://developers.cloudflare.com/pages/platform/limits/). Pages is therefore out of the question.
- Even lot tables alone come to about 5 TB gzipped at the measured 0.2 MB a district (about 30 TB as written).

The buildings are pure functions of hashed integer addresses. Pre-baking them therefore saves only device CPU time and costs bytes and bandwidth. **Conclusion:** pre-bake only what is authored or expensive:

- A capital region: for example 8 × 8 districts, about 37.6 km square, which is about 640 MB and about 22,000 files on R2, inside the 10 GB free tier.
- The landing zones: a few districts each.
- Any hand-made landmark.

Generate everything else on the device from the rules.

## C. FunSoftWareTechologies/OpenWorlds (PlanetTechJS)

**The repository exists under that exact name.** Its README calls the project PlanetTech: “an open-source JavaScript library built using vanilla THREE.js, for creating and editing planets at scale”. It generates planets “using a quadtree LOD approach” and comes with a React UI. It has 351 commits and 78 stars and is alpha (V0.8) by a single developer, who warns of “bugs … lack of tests” (https://github.com/FunSoftWareTechologies/OpenWorlds). The last commit is “pre push rewrite”, dated 2026-01-19. The previous one is dated 2025-08-30 (https://github.com/FunSoftWareTechologies/OpenWorlds/commits/main).

`package.json` names `@funsoftware/planettech` 0.0.8-alpha.0.1.7, with a peer dependency of `three` 0.177.0, `rapier3d` as a dependency and **licence “ISC”** (https://raw.githubusercontent.com/FunSoftWareTechologies/OpenWorlds/main/package.json). The repository’s `LICENSE.txt`, however, is **Apache-2.0** (https://raw.githubusercontent.com/FunSoftWareTechologies/OpenWorlds/main/LICENSE.txt). The two conflict, so the licence is ambiguous. The older npm package `planettech` (ISC) last published on 2024-03-27 and points at `miguelmyers8/PlanetTechJS` (https://registry.npmjs.org/planettech).

**“WebGPU-only” is not supported by the evidence.** The topics list both webgl and webgpu, and the README example patches a material through `onBeforeCompile`, which is a WebGLRenderer hook (repository page). The README lists atmosphere under “atmospheric effects” as a planned feature and does not demonstrate it (repository page). **Learn only:** it is an alpha quadtree-planet reference on an older three.js. Our ray-marched ground already goes past it.

## D. Wave function collapse

**mxgmn/WaveFunctionCollapse.** The original C# implementation, MIT (https://raw.githubusercontent.com/mxgmn/WaveFunctionCollapse/master/LICENSE). It “generates bitmaps that are locally similar to the input bitmap”, with an overlapping model (N×N patterns) and a simple tiled model (adjacency lists) (https://github.com/mxgmn/WaveFunctionCollapse). The last commit date could not be read.

**The claim “WFC was used in Epic’s Matrix Awakens city demo” is unverified and, on Epic’s written record, not the method.** The WFC README lists “Matrix Awakens” among its uses. It links to the Unreal Engine video “The Matrix Awakens: Generating a World | Tech Talk | State of Unreal 2022” (README line 49; title from YouTube oEmbed, https://www.youtube.com/watch?v=usJrcwN6T4I). Epic’s own City Sample documentation describes something else:

- Houdini produces the road, freeway and building placement as a point cloud.
- An Unreal “Rule Processor” turns the point cloud into thousands of instances.
- “The building generator uses a shape grammar language to style the building volume.”
- WFC is not mentioned (https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration).
- The 80.lv breakdown also does not mention WFC (https://80.lv/articles/breakdown-creating-the-matrix-awakens-in-houdini-unreal-engine-5).

I could not read the talk’s transcript. WFC may have been used for some sub-part, but the primary sources describe Houdini plus shape grammar plus the rule processor. Separately, UE5 ships a WaveFunctionCollapse Blueprint API, which the README links (line 38).

**marian42/wavefunctioncollapse.** Unity, MIT (https://raw.githubusercontent.com/marian42/wavefunctioncollapse/master/LICENSE). It is “an infinite, procedurally generated city … using the Wave Function Collapse algorithm with backtracking” (https://github.com/marian42/wavefunctioncollapse). The author’s write-up (https://marian42.de/article/wfc/) gives the details:

- Fixed chunks failed: the next chunk “could not find any solution”.
- The map is now a lazily filled dictionary of slots, with only the area near the player collapsed.
- Boundary rules (air above, solid below) come from a wrapped 1×n×1 map.
- About 100 Blender blocks expand into more modules through rotations.
- Contradictions are handled by backtracking with a stored history. “In rare cases, the slot in which the player is, is regenerated.”
- The author concludes this “makes the WFC approach for infinite worlds unsuitable for commercial games”.

**Learn** the failure modes; do not copy the approach.

**oddmax/unity-wave-function-collapse-3d.** A Unity 3D port of mxgmn’s two models with 110 commits. Its README lists backtracking only as a planned feature. No licence file was found (https://github.com/oddmax/unity-wave-function-collapse-3d; a raw LICENSE request returned 404). **Skip.**

**jiaqi404/3DCityGenerator.** It exists. It is “3D Wave Function Collapse in Unity” for a “3D maze city”, with 11 commits, 1 star and no licence shown (https://github.com/jiaqi404/3DCityGenerator). **Skip.**

**Browser-usable options:**

- `kchapelier/wavefunctioncollapse`: a JS port of both models, MIT, last npm release 2.1.0 on 2021-03-27, no backtracking (https://registry.npmjs.org/wavefunctioncollapse, https://raw.githubusercontent.com/kchapelier/wavefunctioncollapse/master/README.md).
- `LingDong-/ndwfc`: MIT, “infinite canvas in arbitrary number of dimensions”, “Works with web worker multithreading”, for 2D, 3D or N-D (https://raw.githubusercontent.com/LingDong-/ndwfc/master/README.md).
- DeBroglie: C#, MIT, with “full backtracking support”, non-local constraints, 3D voxels and hex. It has no JS port (https://github.com/BorisTheBrave/DeBroglie).
- Tessera: a commercial Unity add-on built on DeBroglie (https://www.boristhebrave.com/permanent/tessera/).
- Oskar Stålberg’s Townscaper talks (EPC2021, SGC21, Konsoll 2021) are listed in the WFC README, line 209. Townscaper itself is closed source.

**Learn** from DeBroglie and Boris’s articles, and write a small solver of our own (about 300 lines) if WFC is used at all.

**WFC’s weaknesses for this site, and the standard fixes:**

1. **Determinism per cell.** Lazy chunk generation depends on the order chunks are visited. Boris the Brave notes Marian42’s generator is not deterministic for that reason (https://www.boristhebrave.com/2021/11/08/infinite-modifying-in-blocks/). *Fix:* give each block a fixed dependency structure and seed its PRNG from the block’s integer address. Infinite Modifying in Blocks is “deterministic, as the evaluation of blocks doesn’t depend on user input” (same page).
2. **Agreement across borders without a global pass.** *Fix:* fix every border to a known-good tile set derived from hashes (Merrell’s modifying in blocks fixes open sides “at a known good set of tiles”, https://www.boristhebrave.com/2021/10/26/model-synthesis-and-modifying-in-blocks/). Alternatively, use offset overlapping layers: four layers, each block depending on 12 earlier ones, so that by layer 4 “every tile has been replaced at least once” (infinite article).
3. **Contradictions and backtracking cost.** Late failures can unwind many steps (Marian42). *Fix:* small blocks, so that only that block restarts. Bounded retries, then “fall back to the known good tiles” (modifying-in-blocks article), which for us is a hashed fallback module.
4. **No large-scale structure.** WFC captures only local adjacency, and patterns larger than a block are lost (infinite article). *Fix:* drive it with weights and fixed cells from the higher-level rules (sector, district and road skeleton), or run it hierarchically. The bigger form must come from the address rules.

**Verdict.** Address-hashed shape grammar, which is what the site already plans, gives determinism and border agreement for free. WFC is worth using only inside one lot or one façade, with fixed borders, for under-600 m kit detail.

## E. City generators

**Grzybojad/ProceduralCityGeneration.** It exists. Unreal C++, MIT, © 2023 Adam Brol. It offers Perlin or diamond-square terrain, Voronoi roads or a road-expansion algorithm, and plot extrusion or “shrinking layer stacking” buildings, in 6 commits (https://github.com/Grzybojad/ProceduralCityGeneration, https://raw.githubusercontent.com/Grzybojad/ProceduralCityGeneration/master/LICENSE). **Learn** (a small reference).

**JoeMulc/Procedural-City-Gen.** It exists. It uses extended L-systems, pathfinding, shape grammars and subdivision for roads, plots and buildings, with instancing and LODs. It has 40 commits and 0 stars, no licence shown, and is apparently Unreal (https://github.com/JoeMulc/Procedural-City-Gen). With no licence, the code cannot be reused. **Learn** the method list only.

**nvdomidi/ProceduralGenerator.** It exists. It is a UE5 “Procedural Road Generator” whose README plans roads, then planar cycles, parcels, fill, terrain height, details and OSM import. It has 17 commits and no licence shown (https://github.com/nvdomidi/ProceduralGenerator). **Learn** its pipeline order; the code cannot be reused.

**Esri CityEngine.** It is rental-only from June 2025: ArcGIS Professional at $2,200 a year or Professional Plus at $4,200 a year, as reported by CG Channel (https://cgchannel.com/2025/12/esri-releases-cityengine-2025/). Esri’s own price page was not read. The 2026.1 export list includes glTF (the recommended format, with PBR and instancing), USD, FBX, OBJ, DAE, Datasmith and SLPK. **3D Tiles is not listed** (https://doc.arcgis.com/en/cityengine/2026.1/help/help-export-models-overview.htm). It is usable offline at build time to author a capital district or a kit as GLB, which then goes through our own tiler. **Learn / optional take** for a hand-made capital; the licence cost is real.

**OpenStreetMap with OSMnx, Overpass and earcut.** OSMnx is Python and MIT (https://raw.githubusercontent.com/gboeing/osmnx/main/LICENSE.txt). OSM data is under ODbL:

- A published result is a Produced Work unless it is “intended for the extraction of the original data”, in which case it is a Derivative Database (OSMF guidance, as quoted at https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline).
- A Produced Work needs attribution to “OpenStreetMap”, for example “© OpenStreetMap contributors”. Games may place it on a splash screen or in the credits. Attribution is needed only when the work “is used Publicly” (https://osmfoundation.org/wiki/Licence/Attribution_Guidelines).
- Recipients may ask for the derivative database used (https://osmfoundation.org/wiki/Licence_and_Legal_FAQ).
- A 2021 legal-talk thread on game worlds generated from OSM got no definitive answer (https://lists.openstreetmap.org/pipermail/legal-talk/2021-February/009052.html).

My reading, which is not legal advice: shipping real street graphs reshaped onto a fictional planet is a Produced Work at least. If the shipped files contain the graph in extractable form, they are probably a Derivative Database, which brings share-alike. Using OSM only to fit statistics (block-size distributions, street-angle histograms) that seed our own rules copies no database content. The safe form is statistics only, plus an attribution line in the credits. **Learn** (statistics at build time); do not ship OSM geometry.

**mapbox/earcut.** ISC licence (https://raw.githubusercontent.com/mapbox/earcut/main/LICENSE); npm 3.2.5 on 2026-12-15 (https://registry.npmjs.org/earcut). three.js already bundles it: `src/extras/lib/earcut.js` says “copy of mapbox/earcut version 3.0.2”, and `ShapeUtils` uses it (three 0.187.0 source). **Take**; it is already present.

## F. Terrain and noise tools for the city’s macro shell

**Auburn/FastNoise2.** C++17, MIT. It runs SIMD from Scalar up to AVX512, NEON and WASM SIMD, lists Emscripten (WASM) as a supported compiler, and has a web node editor at auburn.github.io/FastNoise2. The bindings it names are C#, Unreal, Rust and Java, not JavaScript (https://github.com/Auburn/FastNoise2). **Learn / build-time.** The site’s noise is in GLSL and must match on the CPU and the GPU. A WASM noise library would be a second implementation to keep in step.

**otto-link/Hesiod.** A node-based desktop terrain generator. GPL-3.0 (https://raw.githubusercontent.com/otto-link/Hesiod/main/LICENSE). Builds exist for Windows, Linux AppImage and experimental macOS; the README warns “use at your own risk”. Its export formats are not stated in the README (https://github.com/otto-link/Hesiod). **Skip**, unless it is used offline for reference heightmaps. GPL output files are not themselves GPL, but its code cannot be embedded.

**Gaea.** Community edition free, non-commercial, exports up to 1024 × 1024. Indie $99 (8K), Professional $199 (16K, or 256K with tiles), Enterprise $299, all perpetual. It exports 32-, 16- or 8-bit heightfields (https://quadspinner.com/Compare, https://www.quadspinner.com/Order). **World Machine:** Basic is free with builds up to 1K; Indie $119; Professional $299 with tiled builds; Studio $1,999. Exports include RAW, EXR, TIFF, PNG, TER and OBJ (https://www.world-machine.com/purchase.php, https://world-machine.com/). Its 16-bit PNG/RAW claim was not confirmed. Both run offline only. **Skip** for a planet. They can bake a hand-made capital basin heightmap at build time if one is ever wanted.

**Unity Gaia Pro VS and GeNa Pro.** Unity Asset Store tools: Gaia Pro VS adds “Massive world support with streaming”, and GeNa Pro places buildings and roads along splines (https://assetstore.unity.com/packages/tools/terrain/gaia-pro-vs-terrain-trees-grass-water-for-unity-6-263149, https://assetstore.unity.com/packages/tools/terrain/gena-pro-terrains-villages-roads-rivers-for-unity-6-183186). Engine-only. **Skip.**

**UE5 World Partition, PCG and Nanite: ideas that carry to a browser.**

- *World Partition:* the world is split into grid cells that load around a streaming source within a loading range (default 25,600 cm, cell size 12,800 cm). A loose hierarchical grid doubles the cell size per level, and HLODs are configured per partition (https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine). **Carries over:** a ring of cells keyed by integer address, with larger cells and coarser proxies further out. This is exactly district, then block, then lot.
- *PCG hierarchical generation:* “distributing computing at different grid sizes”, where smaller meshes use smaller grids and generation radii grow with grid size (https://dev.epicgames.com/documentation/unreal-engine/hierarchical-generation). **Carries over:** a pipeline of points, then filters, then mesh spawners in a worker, run per grid level, each with its own radius.
- *Nanite:* “hierarchical clusters of triangle groups” chosen per view, with clusters joining without cracks and data streamed on demand. It needs DX12 with SM6 (https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine). **Does not carry over:** WebGL2 has no mesh shaders or compute-driven visibility, and GPU-driven culling has to wait for WebGPU. **Carries over as an idea:** offline cluster LOD for the kit pieces, using meshoptimizer’s simplifier, with LOD switching on screen-space error.

## G. Pre-baked and streamed geometry in three.js today

- **3DTilesRendererJS**, as in section B. **Take.**
- **three.js BatchedMesh.** “Renders many objects sharing one material, but with different geometries and transforms”, with `perObjectFrustumCulled` and sorting, `setGeometryAt`, `deleteGeometry` and `optimize()` (https://threejs.org/docs/pages/BatchedMesh.html). In WebGL it uses `WEBGL_multi_draw` (`src/renderers/webgl/WebGLBufferRenderer.js`), and the WebGPU backend also handles it (`src/renderers/webgpu/WebGPUBackend.js`, `src/nodes/accessors/Batch.js`; three 0.187.0 published 2026-10-30, https://registry.npmjs.org/three). **Take** for the under-600 m kit.
- **GLTFLoader extensions.** three 0.187.0 handles `EXT_meshopt_compression`, `EXT_mesh_gpu_instancing`, `KHR_draco_mesh_compression` and `KHR_texture_basisu` (KTX2) (`examples/jsm/loaders/GLTFLoader.js`). `EXT_mesh_gpu_instancing` attaches TRANSLATION, ROTATION and SCALE accessors to a node. It has no per-instance materials, and it advises grouping instances into cells for culling (https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Vendor/EXT_mesh_gpu_instancing). **Take** for baked kit GLBs and for any pre-baked capital tiles. meshoptimizer is MIT, 1.3.0 on 2026-09-25 (https://registry.npmjs.org/meshoptimizer).
- **loaders.gl.** MIT and framework-agnostic. It parses 3D Tiles, I3S, glTF, Draco and KTX2 but does not render (https://loaders.gl/docs). npm 5.0.10 on 2026-12-13 (https://registry.npmjs.org/@loaders.gl/core). **Skip**, because 3DTilesRendererJS already covers this with three.js integration.
- **Browser caches.** IndexedDB, the Cache API and OPFS share one quota per origin:
  - Chrome may use up to 60% of the disk.
  - Firefox’s best-effort quota is the smaller of 10% of the disk or 10 GiB; persistent storage allows up to 50%.
  - Safari allows about 60% in the browser app and about 15% in embedded WebViews.
  - `navigator.storage.persist()` asks for persistence.
  - Under storage pressure, eviction is LRU and removes the whole origin.
  - With tracking prevention on, Safari deletes script-created data after 7 days without user interaction.
  - Writes past the quota throw `QuotaExceededError` (https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).
  
  **Take:** treat the device cache as an optimisation that may vanish. Everything must be regenerable.

## 1. Table

| Item | Licence | Runs in browser | Verdict |
| --- | --- | --- | --- |
| CesiumJS | Apache-2.0 | yes (own renderer) | learn |
| Cesium for Unreal / Unity | Apache-2.0 | no | skip |
| Google Photorealistic 3D Tiles | Google ToS; no caching or offline; $6/1k root requests | yes, with key and runtime calls | skip |
| ArcGIS Maps SDK Unreal/Unity | proprietary, API key | no | skip |
| ArcGIS Maps SDK JS | proprietary | yes (own renderer, Esri services) | skip |
| Mapbox Unity SDK v3 | proprietary (Mapbox ToS); v2 no longer developed | no | skip |
| Mapbox GL JS | proprietary, per map load | yes, with runtime calls | skip |
| 3D Tiles 1.1 spec | OGC Community Standard (1.0) | format | take |
| 3d-tiles-tools | Apache-2.0 | build-time | take (packaging, checks) |
| 3DTilesRendererJS | Apache-2.0 | yes, three.js | take |
| OpenWorlds / PlanetTech | Apache-2.0 file vs ISC in package.json | yes, three 0.177 | learn |
| mxgmn WFC | MIT | no (C#) | learn |
| marian42 WFC city | MIT | no (Unity) | learn |
| oddmax WFC 3D | none found | no | skip |
| jiaqi404 3DCityGenerator | none found | no | skip |
| kchapelier wavefunctioncollapse | MIT | yes | learn |
| ndwfc | MIT | yes, workers | learn |
| DeBroglie / Tessera | MIT / commercial | no | learn |
| Grzybojad ProceduralCityGeneration | MIT | no (Unreal) | learn |
| JoeMulc Procedural-City-Gen | none shown | no | learn (methods only) |
| nvdomidi ProceduralGenerator | none shown | no | learn (pipeline only) |
| CityEngine | proprietary, $2,200–4,200 a year | build-time | optional take (capital) |
| OSM / OSMnx / Overpass | ODbL data; OSMnx MIT | build-time | learn (statistics only) |
| earcut | ISC | yes (inside three.js) | take |
| FastNoise2 | MIT | build-time (WASM possible) | learn |
| Hesiod | GPL-3.0 | build-time | skip |
| Gaea / World Machine | proprietary, paid tiers | build-time | skip |
| Gaia Pro / GeNa Pro | Unity Asset Store | no | skip |
| UE5 World Partition / PCG / Nanite | engine EULA | no | learn (ideas) |
| BatchedMesh | MIT (three.js) | yes | take |
| meshopt / KTX2 / EXT_mesh_gpu_instancing | MIT / Khronos | yes | take |
| loaders.gl | MIT | yes (parse only) | skip |
| Cache API / OPFS / IndexedDB | web platform | yes | take (as cache only) |

## 2. A layered plan for a browser

All byte and time figures in this section are estimates.

**Layer 1: macro shell, closed-form, not files.**

- The planet’s ground and the far city stay closed-form in the ray-marching shader: district means of height, density, lit-window fraction and roof albedo, from the same hash the JS rules use.
- The only pre-baked data is small: per-sector lookup textures, if the closed form is too slow. For 6 faces at 64 × 64 sectors (the 6,120 km world: sectors of about 150 km) with 4 RGBA16F channels, that is about 200 KB.
- One ground-truth test per release: the shader’s district mean must match the mean of the JS rules over sampled districts.
- Budget: zero network beyond the shader. GPU cost is already in the ground march.

**Layer 2: mid-level city grid, generated on the device, cached, with pre-baked exceptions.**

- *Generated:* lot tables for the 3 × 3 to 5 × 5 districts round the player. They are written by the pure JS rules in a worker from integer addresses, packed into float textures for the shader’s ray-walk, and kept in an in-memory LRU.
  - Measured, not estimated: a district’s table is 1.2 MB as packed (64 bytes a lot), and the nine districts round a visitor in `scripts/city-shot.mjs` are 9.0 MB of float texture; with each roof’s plant in the table (rules 2, #3071) they are 17.9 MB. So 25 districts are about 50 MB of GPU texture, more than this note first estimated (it assumed 16 bytes a lot): a compact encoding or fewer districts at full detail is the lever.
  - Measured: the rules take 79 ms a district on one thread; the target is under 50 ms in a worker on an integrated GPU’s host CPU.
  - Caching lot tables in IndexedDB or OPFS is optional. Regenerating one is about as cheap as reading it back.
- *Pre-baked (static R2, 3D Tiles 1.1 implicit quadtree, GLB with meshopt and KTX2):*
  - The capital region (about 64 districts, about 640 MB, about 22,000 files).
  - The landing zones (a few districts each, about 10 MB each).
  - These load through 3DTilesRendererJS with `ImplicitTilingPlugin`, an `errorTarget` of about 16 px, and `lruCache.maxBytesSize` set per device tier (for example 128 MB on integrated GPUs, 400 MB by default, 1 GB on high-end).
  - The pre-baked tiles must agree with the rules at their edges. The bake script takes the rules’ own outputs as input and adds authored detail only inside the region.
  - First view of a landing zone: about 2 to 5 MB fetched in under 2 s on broadband.
- *Not pre-baked:* everything else on the planet. That is about 25 million districts, roughly 250 TB, which is infeasible (section B).

**Layer 3: micro detail generated at runtime round the player (under ~600 m).**

- The kit is pre-baked once: about 50 to 150 modular pieces in one or two GLBs with meshopt, KTX2 atlases and a few LODs each, at about 2 to 6 MB. It is cached in the Cache API, and it is also part of the static build.
- The placement of kit pieces on each lot comes from the lot’s hash in a worker. It is drawn with BatchedMesh, or InstancedMesh per piece, with per-object culling.
  - About 2,000 to 10,000 instances within 600 m, at 64 bytes per matrix, is under 1 MB.
  - Target generation time: under 16 ms per block, spread across frames.
- WFC is used only inside a lot or a façade, with borders fixed from hashes, a fixed PRNG seed per address, at most 3 retries, and a fallback module. It never crosses lot borders.
- Nothing from this layer is fetched per place.

**Fixed rules.**

- One address drives one hash, and the hash drives all three layers. The shader, the JS rules and any baked tiles derive from that same function.
- Device caches are optional and evictable.
- No runtime calls to asset services. Only the site’s own static files are fetched.

## 3. What could not be verified

- The last commit dates of most GitHub repositories (mxgmn, marian42, oddmax, JoeMulc, nvdomidi, Grzybojad, Hesiod, FastNoise2, kchapelier on GitHub). The GitHub API was refused, and the pages read did not show dates. npm dates are given where they exist.
- Whether the Matrix Awakens talk mentions WFC for any sub-part. Its transcript was not readable. Epic’s written documentation does not mention WFC.
- The licences of oddmax/unity-wave-function-collapse-3d, jiaqi404/3DCityGenerator, JoeMulc/Procedural-City-Gen and nvdomidi/ProceduralGenerator. No licence file was found.
- The intended licence of FunSoftWareTechologies/OpenWorlds (Apache-2.0 file against ISC in package.json), and whether its atmosphere is implemented.
- Hesiod’s export formats, and World Machine’s 16-bit PNG/RAW export.
- CityEngine pricing from Esri itself; only a press report was read.
- The Google Maps service-specific terms section on Map Tiles. The page was truncated, so the policy page was used instead.
- The OSMF Substantial guideline: osmfoundation.wiki did not resolve from this session. Whether street patterns used as statistics fall under ODbL is my inference, not an OSMF ruling.
- That 3DTilesRendererJS renders correctly on a sphere of arbitrary radius. This is inferred from the `Ellipsoid` constructor and the `ellipsoid` property, not tested.
- Every byte, file-count and time figure for districts, the planet and the layers, except the lot table’s size and time, which are measured. The others are estimates from stated assumptions.
