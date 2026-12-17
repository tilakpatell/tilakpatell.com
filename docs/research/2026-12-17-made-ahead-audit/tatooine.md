# Tatooine: the one perfect example planet, and what it still lacks

A part of [the made-ahead audit](../2026-12-17-made-ahead-audit.md) (17 December 2026): its ranking, its sources and what it does not repeat are there. The owner: “we want this planet to be a example with everything (photorealistic with real terrain, weather, scaling etc)”. This part takes him at his word, “everything”, and holds the world to [the world audit](../../health/WORLD-AUDIT.md), [the world generation checklist](../../health/WORLD-GENERATION.md) and [the picture](../../health/GRAPHICS.md), from orbit to a grain of sand.

## Where Tatooine stands on `main` (61f31a17e)

- **The land** is Houdini’s `tatooine-region` (24,576 m at 4,097², baked at 2,049² after a tent and the needles cut), with dunes grown by the site’s Werner model on 24 m cells and lifted to 12 m (`docs/architecture/tatooine.md`). It is committed: `public/tatooine/land/height.bin`, `classes.bin` and `crests.bin`, 25 MB.
- **What the land does not carry:** `land.json` says `"light": false, "horizon": false`. There is no `instances.bin`, so `props.js` scatters instead of Houdini’s placements.
- **The surfaces and models are not on `main`.** The 19 scanned sets and 23 models are on #3221 (a draft) and are borrowed into the working tree only by the proof scripts. A visitor to `/#/tatooine` today sees the classes’ flat albedo and no building, rock or vaporator.
- **The light, air and life are strong and live:** two suns by Planck’s law through Rayleigh and mineral-dust Mie, three moons, 9,000 stars, haboobs as fronts, saltation, dust devils, crest plumes, heat shimmer, an exposure metered like a camera (`src/tatooine/sky/`, `src/tatooine/air/`). Four kinds of animal stand in herds (`src/tatooine/life/`).

**Frames** (the built site, headless Chromium on SwiftShader, 1280 × 720, High; software GL shows what is drawn, not its final look):

- [orbit](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-orbit.jpg) (`?view=orbit&pin=noon`): the 24 km region seen from above as a square, canyons as hillshade, stretched stripes where the field eases to its rim, a grey ellipse at the pan.
- [1 km](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-km.jpg) (`?view=km&pin=low`): eroded ridges with striped beds, their crests in saw teeth; an even pale plain between them with nothing on it; the valleys no darker than the open plain.
- [the pan](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-pan.jpg) (`?view=pan&pin=storm&after=60`): a plain of one colour to the horizon, white mesas ending in needles; no haboob had arrived at this instant.
- [a crest at sunset](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-crest.jpg) (`?view=crest&pin=sunset`): the near ground one dark brown; the plumes off the far crests as vertical combed curtains.
- The near view (`?view=near`) did not settle in software GL within 30 s; it is left to the desktop.

**PICTURE REQUEST** (for the Tatooine lane, on the 5090 at 3,840 × 2,160 Ultra, before and after each finding below): `node scripts/desktop/proof.mjs script --ref <branch> --script tatooine-shots --args "VIEWS=orbit,km,near,crest,pan PINS=noon,low,sunset Q=ultra" --evidence tatooine --pr`.

## The findings, ranked

Ranks in brackets are the audit’s overall ones; the rest are this part’s own, below the twenty. Costs are estimates (desktop hours / GPU hours).

<a id="t1"></a>
### T1. The light the land already has, shipped (rank 1, score 12)

- **Where:** every view of `/#/tatooine`. `public/tatooine/land/land.json` (`"light": false, "horizon": false`); the readers are there and wait: `src/tatooine/land/horizon.js` (`tlSunThrough`, eight horizon angles a texel) and the ground’s sky light scaled by sky visibility × occlusion “when the patch has them”.
- **Today:** the sky lights a canyon floor, the lee of a mesa and the foot of a cliff as fully as the open plain, and the sun lights a valley the ridge should hide. In the 1 km frame the valleys are no darker than the plain. The Houdini terrain lane has baked `skyVisibility`, `ao2`, `ao50`, `bentNormal` and `horizon` for its two published tiles (`STATE` 7792202762), but the region the site draws was baked without them.
- **What AAA does:** Red Dead Redemption 2 bakes sky visibility into its terrain and raymarches a terrain shadow map from the height (Bauer, SIGGRAPH 2019 Advances); Far Cry 5 bakes a terrain sky-occlusion map (Moore, GDC 2018); Death Stranding 2 added a mid- to long-distance occlusion map because screen-space occlusion did not reach valleys. [Drawing an open world at AAA](../2026-12-16-drawing-an-open-world-at-aaa-in-a-browser.md) calls the horizon bake the largest single win on “faded”.
- **Tool and method:** Houdini, `scripts/houdini/tatooine/light_data.py` (on #3277), run over the whole 4,097² region, not only the hero tiles: sky visibility and occlusion at 2 m and 50 m from the heightfield, bent normals, and the exact horizon in eight directions. Then `node scripts/tatooine/bake.mjs --houdini <region> --stride 2`, which already writes `horizon.bin` and `light.bin` when the patch has them.
- **Ships as:** `horizon.bin` (8 bytes a texel) and `light.bin` (3 bytes) on the class grid, 8.4 and 3.1 MB at 1,025²; better on the height grid at 2,049² (34 and 13 MB raw, far less over the CDN’s compression), on R2 by hash rather than in git (see [the pipeline](astra-pipeline.md#p6)). Every level reads the same maps; Low may read the class grid’s.
- **Cost:** 2 / 0.5. **Lane:** Tatooine and Astra’s pipeline.

<a id="t2"></a>
### T2. One metre everywhere, not in one tile (rank 3, score 7.5)

- **Where:** the ground below about 300 m in every view. The site reads the 6 m region at stride 2 (12 m a sample, `field.js`, 2,049²); the vertices carry detail to 0.75 m and the shader’s normal to about 5 cm, but no height finer than the field’s exists outside the one hero tile, `tatooine-hero-3750-3300` (2,048 m at 1 m, 441,000 rocks), which nothing on `main` reads.
- **Today:** from 100 m down the ground is a smooth 12 m surface under noise. In the pan frame the plain is one tone to the horizon and the far mesas end in needles; the HANDOFF’s own verdict on the 6 m erosion is “smooth forms … debris cones and smooth slopes”.
- **What AAA does:** Ghost of Tsushima ships its land as about 1,300 tiles of 200 m with seven maps each at 0.4 m, 2.5 MB a tile, baked nightly (Bentley, GDC 2021); Star Citizen erodes inside 4 km tiles offline. Neither keeps its finest data to a showcase square.
- **Tool and method:** Houdini, `hero_tile.py` as it is (bicubic from the region, bedding ledges, joints, braided washes, thermal erosion at 34°, rills, talus, pavement relief, the scatter), run over **all 144 tiles** of 2,048 m once the region is rebuilt at 3 m (the HANDOFF’s step 3), each with its light maps (T1) and data maps (T4). About a minute a tile on the Mac, so the region is an evening’s unattended run on the 5090, farmed by PDG ([the pipeline](astra-pipeline.md#p1)). Tiles overlap by a few samples and blend, so no seam shows.
- **Ships as:** per tile, a 2,049² 16-bit height (8 MB raw), its masks as lossless WebP and its instance list (the existing eleven-float record): about 20 MB a tile and 3 GB for the region, on R2 by hash. A quadtree of tiles streams round the eye (four to nine tiles near, the 12 m field beyond); Mid and Low read the same tiles every second sample, never a different ground.
- **Cost:** 16 / 8, and a tile loader beside `field.js` for a cloud builder. **Lane:** Tatooine and Astra’s pipeline.

<a id="t3"></a>
### T3. Measured ground at 1 m as Houdini’s exemplars (rank 5, score 6)

- **Where:** the dune sea, the badlands, the reg and its pavement, the chott.
- **Today:** the land is made from rules (`tatooine_region.py`’s provinces) and #3266’s landform stamps, which come from Copernicus GLO-30: 30 m a sample, too coarse below a dune (#3266 dropped Mos Espa’s and Ong Jemel’s dunes as “too small for GLO-30”).
- **What AAA and film do:** Death Stranding built its land from photogrammetry of Iceland; Flight Simulator reads measured elevation; Horizon composes “must-show” real places. Terrain synthesis by example (Zhou and others, “Terrain synthesis from digital elevation models”, IEEE TVCG 2007) extends a measured patch without repeating it.
- **Tool and method:** fetch public 1 m elevation where it exists (USGS 3DEP, and lidar on OpenTopography; **coverage to be checked first**: Death Valley’s dunes and badlands, the Algodones, White Sands’ repeated dune surveys). In Houdini: import as heightfields, detrend, cut into stamps of each form (a barchan field, a star dune, a badland slope, a wash, a pavement), and use them two ways: as stamps the province rules place, and as exemplars that the region’s own detail is matched to (slope and curvature spectra at 1 to 50 m). Hold the result to [real planets as targets](../2026-12-16-real-planets-as-targets.md)’ roughness by lag.
- **Ships as:** nothing new at runtime: it enters T2’s tiles.
- **Licence:** USGS data is public domain; OpenTopography’s datasets carry their own (often CC BY 4.0), credited in `src/astra/CREDITS.md` as #3266 did.
- **Cost:** 8 / 2. **Lane:** Tatooine and Astra’s pipeline.

<a id="t4"></a>
### T4. The world’s data maps at 1 to 3 m (rank 6, score 6)

- **Where:** the ground’s colour, roughness and which scan it wears, everywhere. `classes.bin` holds eight class shares at 1,025², **24 m a texel**; `albedo.js` gives each class one albedo; `surfaces.js` gives each class one scan. Houdini’s region already writes ten masks at 6 m (`meta.json`), which the bake folds into those eight classes.
- **Today:** the ground changes kind in 24 m steps and is otherwise one colour a class. The lead’s open faults are of this kind: the hardpan’s mottling repeating at 100 m, a flat grey wedge in a frame’s corner (HANDOVER 7791616312). Nothing tells the ground where water ran, where sand lies thin over rock, where rock has stood exposed long enough to darken, or where the chott’s margin is damp.
- **What AAA does:** Ghost of Tsushima’s seven maps a tile (height, AO, biome, blends, grass, wetness, water flow and depth); Horizon colours every scanned rock from world maps of ecotope, erosion, moss and dust; Avatar’s world-wide pollution map that every shader reads ([how open worlds make their land](../2026-12-16-how-open-worlds-make-their-land.md)).
- **Tool and method:** Houdini, in the tile pass (T2): flow accumulation and wash beds, deposition, slope and curvature (cavity, convexity), wind exposure and sand depth from the wind map, **desert varnish** by exposure age (dark on stable old surfaces, pale on fresh scarps and in washes), the damp margin from the chott’s water table, and a macro albedo and roughness variation from those causes. The ground’s shader and the scatter both read them, as Horizon’s rocks do.
- **Ships as:** per tile 1,025² at 2 m, two lossless WebP files of four channels (eight masks), 2 to 4 MB, streamed with T2. Low reads the same maps a step down its mip chain.
- **Cost:** 16 (with the shader’s read) / 3. **Lane:** Tatooine and Astra’s pipeline.

<a id="t5"></a>
### T5. Rocks from their own cliff (rank 7, score 6)

- **Where:** the talus under every cliff and mesa, the blocks on the benches. `props.js` scatters `boulder1`, `boulder2`, `honeycomb`, `talus1` and `talus2` (Sketchfab scans of other places’ rock, on #3221); Karma’s renders use Namaqualand boulder scans.
- **Today:** the rock below a cliff is not the cliff’s rock: another colour, another grain, another bedding. [The picture](../../health/GRAPHICS.md) asks that “rocks take their stone from the ground they lie on”.
- **What AAA and film do:** Horizon reuses scans recoloured by the world map; films build rockfalls by rigid-body simulation of fractured geometry.
- **Tool and method:** Houdini. Build the strata column as a solid (the beds of `regions.js`’s `bedStep`, hard beds standing out), cut it with joint sets (vertical joints, bedding planes) by a guided Voronoi fracture, round the edges by weathering (a VDB erosion of the corners, tafoni where the bed is soft), drop the blocks down each cliff’s talus with Bullet and let them settle (the rule that piles are set by physics, `RULES.md`), then project the cliff’s own scan and the bed’s tint onto each block and bake it to the block’s maps. A library of 60 to 120 settled blocks covers the region; Houdini places them per tile by its cliff and its bed.
- **Ships as:** the blocks as GLB in four cuts sharing one 4K atlas (colour, normal, ARM in WebP), instanced from each tile’s list; impostors past 900 m as `propsDraw.js` already cuts.
- **Cost:** 10 / 4. **Lane:** Tatooine and Astra’s pipeline.

<a id="t6"></a>
### T6. A planet, not a square (rank 8, score 5)

- **Where:** `?view=orbit`, the arrival from space, any view above about 30 km. `field.js` eases past the region’s edge to its rim’s height over 600 m, and beyond lies a flat plain to the skyline; the camera reaches 300 km.
- **Today:** seen from orbit, Tatooine is a 24 km square with stretched stripes past its edges (the orbit frame). There is no globe, no dune seas from orbit, no curvature, no terminator over real relief. The owner asked for true scale “from orbit to a grain of sand”.
- **What AAA does:** Star Citizen paints global maps over tiling heightmaps; Flight Simulator streams measured elevation on quadkey tiles; Elite Dangerous drives its planets’ relief from physical parameters on a cube of quadtrees ([how open worlds make their land](../2026-12-16-how-open-worlds-make-their-land.md), the planet-scale games).
- **Tool and method:** Houdini on a cube-sphere at Tatooine’s radius (5,232 km in `src/tatooine/sky/air.js`): six faces of 4,096², about 2 km a texel, with the large forms from the baked-geology lane’s output (#3180) or Houdini’s own plates and erosion at that scale, the sand seas laid by a wind map (dune kind by regime: barchans, linear, star), the dry lake beds and the badlands where the rules put them, and the 24 km region and any further hero regions set in and blended over 5 km. The cube faces, the region and the tiles are one height at every scale, so the dive from orbit never changes the ground.
- **Ships as:** per face a 16-bit height (two 8-bit channels in lossless WebP, or a compressed `.bin`), colour and normal WebP at 4K, a dust and cloud cover map; 1K faces on Low. Drawn by Astra’s new planet engine (CDLOD on the cube, #3212 and #3233) or a globe of Tatooine’s own until they meet ([the pipeline](astra-pipeline.md#p2)).
- **Cost:** 30 / 10. **Lane:** Tatooine and Astra’s pipeline, with the baked-geology work.

<a id="t7"></a>
### T7. Plants where water runs (rank 9, score 4.5)

- **Where:** the washes, the chott’s margin, the floors between dunes, the foot of the escarpment. `src/tatooine/` places no plant of any kind.
- **Today:** a world with no plant at all reads as a render. Real hyper-arid deserts are not bare: scrub lines every wash, and each shrub traps a mound of sand in its lee (a nebkha, a coppice dune).
- **What AAA does:** Far Cry 5’s Houdini biome recipes thicken plants where soil keeps moisture; Horizon places by density maps on the GPU; Ghost restrains its palette to few species done fully.
- **Tool and method:** 8 to 12 species of desert scrub and dead brush, scanned where a credited scan exists (Sketchfab, CC BY) and otherwise made with Meshy from photographs of real plants, finished in Blender (alpha cards for fine twigs, a 4K atlas, wind weights in vertex colour). Houdini places them by T4’s flow and damp maps, with children: litter, dead twigs, and **the nebkha** each shrub raises, made by a small deposition pass in the shrub’s lee and baked into the tile’s height.
- **Ships as:** each species in four GLB cuts (Ultra about 100k triangles with 4K maps) and a 2K octahedral impostor atlas (12 × 12 views, colour, normal and depth), instanced from each tile’s list; Low the same species at fewer instances and nearer impostors.
- **Cost:** 10 / 2. **Lane:** Tatooine and Astra’s pipeline.

<a id="t8"></a>
### T8. The animals move (rank 10, score 4.5)

- **Where:** `src/tatooine/life/draw.js` and `herds.js`; the models `public/models/gen3d/tatooine-{bantha,dewback,womp-rat,carrion-bird}*.glb` (Meshy 7.5, 4K PBR).
- **Today:** the herds are placed and never animate; a carrion bird hangs still on a thermal.
- **What AAA does:** a rig and a set of clips at the least: walk, graze or feed, idle variations, a turn; Red Dead Redemption 2 goes on to motion matching, which is beyond a browser’s budget but not its need at 90 m.
- **Tool and method:** the rigging lane’s weights (SkinTokens) on a quadruped skeleton, clips keyed in Blender over reference footage of real animals of each one’s gait (an elephant’s or a bison’s walk, a monitor lizard’s, a rat’s, a vulture’s soaring and flapping), exported as glTF clips with root motion.
- **Ships as:** the clips in each GLB; a herd of thirty is one draw if the clips are baked to a bone texture and played in the vertex shader. Every level plays them; Low updates distant animals at a lower rate.
- **Cost:** 8 / 2. **Lane:** saber combat and rigging.

<a id="t9"></a>
### T9. Dunes grown at 2 m (rank 11, score 4.5)

- **Where:** the dune sea to the east (barchans, linear, star), the crest views.
- **Today:** `bake/dunes.js` grows the dunes on 24 m cells and `seas.js` lifts them to 12 m; `sculpt.js` cuts the slip faces in closed form and the shader adds ripples at 8 to 15 cm. The band between, 1 to 20 m (barchan horns, sinuous crests, secondary dunes riding the big ones, avalanche scars), is missing.
- **What the science and AAA do:** Werner’s model (1995) is the site’s own and scales down; real ergs carry superimposed bedforms at every scale. Journey’s sand (Edwards, GDC 2013) shows how much of sand’s look is its fine relief and glitter.
- **Tool and method:** run the same Werner model at 2 to 4 m cells offline over each sea (numpy or an OpenCL kernel in Houdini on the 5090), seeded from the 24 m solution so the big forms stay; bake the slip faces, the crest lines and the local wind’s direction for the ripples’ orientation.
- **Ships as:** in T2’s tiles (height) and T4’s maps (ripple direction, slip mask).
- **Cost:** 6 / 6. **Lane:** Tatooine and Astra’s pipeline.

<a id="t10"></a>
### T10. A town that has been lived in (score 3.75)

- **Where:** Mos Eisley’s basin and the homestead’s pit. On `main` none of the buildings show (their files are on #3221); with #3221, 59 buildings from the 2017 game’s level in four cuts, their plaster baked back at 4K, 1,781 placements, and 13 of its 23 models placed by nothing.
- **Today:** buildings with no clutter, no drifts against their walls, no wear at their feet, no lit windows by night and no one about.
- **What AAA does:** RDR2’s and Horizon’s settlements are dressed by hand on top of procedural placement; SideFX’s Project Titan (2021) dresses a city by rules in Houdini; Far Cry 5 placed with Houdini recipes (Carrier, GDC 2018). Static towns take baked light (Frostbite, “Precomputed Global Illumination in Frostbite”, O’Donnell, GDC 2018).
- **Tool and method:** Houdini. (1) **Sand drifts by cause:** a deposition pass round each building’s footprint in the wind map, drifts in the lee and scour on the windward side, baked into the tile’s height. (2) **Dressing by rules** from a kit of original props (the rule that new buildings, props and signs are original): pots at doors, pipes and cables on walls, vents and tanks on roofs, awnings, crates, scrap. (3) **Cloth:** awnings and hung cloth simulated with Vellum in the wind and baked as looping vertex-animation textures. (4) **Baked light:** each static block’s indirect light baked in Karma and shipped as lightmaps; windows lit by night from the same bake.
- **Ships as:** a GLB a block, its VAT textures (small), lightmaps as RGBM in WebP at 2K to 4K a block; people and traffic are the living cast’s.
- **Cost:** 60 or more / 10. **Lane:** Tatooine and Astra’s pipeline, people with the living cast.

<a id="t11"></a>
### T11. Weather with a form: the haboob, the devils, the plumes (score 2.7)

- **Where:** `src/tatooine/air/haboobWall.js` (a raymarched box with procedural lobes), `devils.js` (raymarched funnels in a cylinder), `plumes.js` (sand off the crests).
- **Today:** the physics is right and the forms are noise. In the crest frame the plumes read as vertical combed curtains.
- **What science, film and AAA do:** a haboob is a gravity current, a raised head of billows and clefts over a cold outflow (Simpson, *Gravity Currents*, 1997); dust devils are convective vortices (Balme and Greeley, *Reviews of Geophysics* 2006); Guerrilla’s Nubis³ renders voxel clouds authored in Houdini in real time (Schneider, SIGGRAPH 2023 Advances).
- **Tool and method:** Houdini Pyro, as #3276 did for hyperspace: a gravity-current solve of a dense cold inflow along rough ground for the haboob’s head, read in the front’s frame; a vortex solve for a dust devil in cylindrical coordinates; a grain simulation off a slip face in a gust for the plumes. Each baked to a brick; the motion stays live (advected noise, the front’s speed), only the form is baked.
- **Ships as:** the site’s lossless WebP slice atlases (`sliceAtlas.js`, #3270): 128³ to 256³, 1 to 6 MB a brick, fetched when a storm is near; Low marches the 128³ in fewer steps.
- **Cost:** 20 / 8. **Lane:** Tatooine and Astra’s pipeline (or the effects lane by agreement).

<a id="t12"></a>
### T12. A sky with high cloud, and its shadows (score 2)

- **Where:** `src/tatooine/sky/`: a day is clear, an orange haze or a pale dusty overcast; no cloud is drawn.
- **Today:** with no cloud there are no cloud shadows, and at 10 km a land with none reads as lit in a studio ([drawing an open world at AAA](../2026-12-16-drawing-an-open-world-at-aaa-in-a-browser.md)). Real deserts get cirrus and broken altocumulus on some days.
- **Tool and method:** a few days of the seeded calendar with high cloud: cover maps and a handful of cloud bricks authored in Houdini (the Nubis approach), drawn by the sky and cast onto the land as a scrolled shadow.
- **Ships as:** a 2K cover map and two or three 128³ bricks.
- **Cost:** 8 / 2. **Lane:** Tatooine and Astra’s pipeline.

## All that it still lacks

Held line by line to the world audit and the generation checklist. A finding above is named where it answers the line.

| line | what is missing | answered by |
| --- | --- | --- |
| Mapped at its real size | no globe; past 24 km a flat plain; from orbit a square | T6 |
| Ground: scans, no flat paint | the 19 scanned sets are not on `main` (#3221, a draft): the ground draws each class’s flat albedo | #3221 landing |
| Native maps on Ultra | `surfaces.js` loads at most 4,096 (`SURFACE_PX`), so the 8K sand, sandstone, mudstone and pavement are never used | a one-line change for a cloud builder |
| Relief down to the eye | 1 m data in one tile; 12 m elsewhere; mesas end in needles | T2, T3, the HANDOFF’s 3 m region |
| Terrain by cause, colour follows form | eight classes at 24 m; no flow, varnish or damp | T4 |
| Light and shadow | no sky visibility, occlusion or horizon in the land | T1 |
| Cover from proper models | rocks of another place’s stone; no plant | T5, T7 |
| Dunes at every scale | nothing between 12 m cells and 8 cm ripples | T9 |
| Places standing and seated | no building on `main`; with #3221, 13 of 23 models placed by nothing, the sandcrawler at 2K even on Ultra, the vaporator one cut for every level | #3221, then the assets lane |
| A settlement dressed as one lives | no clutter, drifts, wear, lit windows | T10 |
| Life | four kinds of animal, still; no people, traffic or ships coming and going | T8, the living cast |
| Weather drawn | storms right in physics, noise in form | T11 |
| Sky | no cloud, so no cloud shadow | T12 |
| Memory on the ground | no tracks or footprints that stay (RDR2’s displacement ring; live and client-side, not made ahead) | a live feature, beside this audit |
| A grain of sand | 8K scans give about 0.1 mm a texel on Ultra once loaded; sand’s glints in a low sun are not drawn (a glint BRDF, Chermain and others, “Procedural physically based BRDF for real-time rendering of glints”, 2020) | a live feature, beside this audit |
| One world, not two | `src/tatooine/` is fenced from the site’s Astra; the next world cannot reuse it as it is | [the pipeline](astra-pipeline.md#p2) |
| Proof | no 3,840 × 2,160 Ultra frames on `main` since #3267 (the lead’s run was cancelled) | the PICTURE REQUEST above |
