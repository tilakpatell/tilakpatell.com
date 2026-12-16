# A planet's ground from orbit to the feet: what photoreal games do, and what Astra lacks

Research for tilakpatell.com, 2026-12-16. Read-only for the repository. Every claim that matters carries a URL and a mark: **[P]** primary (the studio's or author's own slides, paper, docs or code), **[S]** second-hand (press, write-ups, forum), **[I]** my inference. Where I could not open a page, I say so.

## The answer in one paragraph

A procedural planet's ground reads as a painted texture from 8 m when the only things that vary at that height are colour and a shading normal drawn from a low-frequency field: there is no geometry or parallax below about a metre, so nothing occludes anything else as the camera moves; one roughness covers the whole surface, so the sun's highlight is a smooth smear instead of breaking up on grains, crusts and wet patches; the transitions between materials are soft alpha fades or sine bands instead of ragged edges driven by height; nothing at the 1–10 cm scale casts a shadow; and the haze, scatter and level-of-detail bands that should only be visible at kilometres show at metres. The best shipped work does four things differently. First, a **real scanned material is always under the camera** (photogrammetry in Battlefront [P], scanned layers with 10 texels/cm virtual texturing in Far Cry 4 and Call of Duty [P]), several of them **blended by height maps** and placed by **rules from the terrain's own data** (slope, curvature, flow, deposition: Wildlands [S], Horizon's world data [P], Unity/HDRP height-based blend [P]). Second, **sub-metre relief is real**, through tessellated or Nanite displacement (UE5 [P], Far Cry 5 [P], Wildlands [S], KSP Parallax [S]) or parallax occlusion mapping with self-shadowing (Star Citizen [S], Tatarchuk [P]). Third, the material is **anchored to its scale by repetition-free sampling and a macro layer** (Call of Duty's tile hiding and macro contribution [P], hex tiling [P], histogram-preserving blending [P]). Fourth, **everything on the ground is placed by the same rules and blended into it** (Horizon's GPU placement from density maps [P], Battlefront's terrain colour and normal on assets [S of the slides], Star Citizen's per-pixel edge blending [S]). Astra already has much of this written (scanned cover, relief to 0.75 m, dunes, parallax), but on the site's hosted planets those switches are **off**, so what the owner flew over is Astra's baseline ground.

## Games and engines

| Game / engine | Geometry LOD to the feet | Micro-relief | Material layering and anti-tiling | Scatter | Far view | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Horizon Zero Dawn (Guerrilla, Decima) | Not documented in what I found | Not documented | World data maps at 0.5–2 m drive everything: terrain height, cavity, erosion wear/flow/deposition, water flow, ecotopes A–H, colour variance maps (rock colour, foliage colour, lichen density) | Fully GPU, deterministic: density maps per layer from world data, dithered against a generated pattern scaled to each asset's footprint; "layered dithering"; 500+ asset types, 100,000+ objects, "~250µs avg busy load on GPU" | — | [P] [GDC 2017 slides](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf) (read via pdftotext) |
| Horizon Forbidden West | Not found | Not found | Deferred texturing for foliage only | — | — | [P] [Guerrilla write-up](https://www.guerrilla-games.com/read/adventures-with-deferred-texturing-in-horizon-forbidden-west); no terrain talk found |
| Far Cry 4 / 5 (Ubisoft Dunia) | FC5: GPU compute pipeline for LOD, culling, stitching; procedurally generated cliffs and displacement geometry | Displacement geometry (FC5) | FC4: Adaptive Virtual Texture, 10 texels/cm over 10 × 10 km, 8× aniso | — | — | [P] [FC5 session](https://gdcvault.com/play/1025480/Terrain-Rendering-in-Far-Cry); [P] [FC4 AVT abstract](https://gdcvault.com/play/1021761/Adaptive-Virtual-Texture-Rendering-in); slides not opened |
| Ghost Recon Wildlands | Hand/Houdini terrain; tessellation and displacement planned "early" so foreground matched vista | Foreground tessellation and displacement | Terrain Procedural Sets of stacked layers placed by "slope, height, flow map, density map, deposition map, curvature"; four foreground textures per layer with a "random Tile" against repetition; virtual texture with decals (albedo, normal, height); puddle masks for weather | Houdini rules: "align on slope, cliff, road detections", 11 ecosystems | Vista textures in every layer stack | [S] [80.lv pipeline interview](https://80.lv/articles/landscape-and-material-pipeline-of-ghost-recon-wildlands/); [P] [GDC session listing](https://gdcvault.com/play/1024029/) |
| Call of Duty (Treyarch / High Moon) | Height map + quadtree; meshes simplified, vertices collapse to the lower LOD as the camera moves away, then switch | — | 32 layers; "One Material Per Vertex" index map; artist reveal maps for blending; transition materials; "tile hiding" with rotation; a macro contribution sampled again at large scale and lerped by distance; Adaptive Virtual Texture at "10 pixels/cm"; terrain, splined and volume decals | — | Macro contribution so far ground does not collapse to a mip's single colour | [P] [Advances 2023, Etienne](https://advances.realtimerendering.com/s2023/Etienne%28ATVI%29-Large%20Scale%20Terrain%20Rendering%20with%20notes%20%28Advances%202023%29.pdf) (read via pdftotext) |
| Battlefield 3 (Frostbite 2) | Quadtree hierarchies for everything; procedural mesh generation "0.0001m and lower" | — | Shader splatting composited into a procedural virtual texture (256² tiles, "typically 64k × 64k"); splatting direct was 10–20 ms, via the VT 2.5–3 ms on PS3; detail overlay 2.5–7 ms | "Terrain decoration" payloads in the quadtree from shader-splatted masks | Streaming "blurriness" knob: texel per pixel target | [P] [GDC 2012 slides](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc12-terrain-in-battlefield3.pdf); [P] [Andersson 2007, procedural shader splatting](https://www.advances.realtimerendering.com/s2007/Andersson-TerrainRendering(Siggraph07)-CourseNotes.pdf) (not opened) |
| Star Wars Battlefront 2015 (DICE) | Real topography instead of World Machine; 8 × 8 km background, 1 × 1 km play space | Photogrammetry | Terrain textures captured from real places; world-projected texture arrays so assets and ground details match | "Terrain radiosity projected onto" assets; terrain colour and normals applied to most assets; a scanned base blends into a tiling texture above | — | [S] slide bullets via search of [DICE deck](https://www.slideshare.net/slideshow/photogrammetry-and-star-wars-battlefront/60185500), [EA page](https://ea.com/frostbite/news/photogrammetry-and-star-wars-battlefront); deck not opened in full |
| Ghost of Tsushima (Sucker Punch) | Height map with "a hierarchy of tiles containing various resolutions of height map"; 200 m tiles | — | Per tile: height, render material and grass type maps | Procedural grass per blade, generated on GPU; figures like "83k blades in 2.5 ms on PS4" are third-party | Screen-space shadows (Bend's technique) reported in use | [S] [Game Developer on the wind talk](https://gamedeveloper.com/design/using-vorticles-to-simulate-wind-in-i-ghost-of-tsushima-i-); [P listing] [grass talk](https://gdcvault.com/play/1027214/contactUs) (slides behind login) |
| Microsoft Flight Simulator 2020 (Asobo) | Quadtree over Mercator; LOD = subdivisions; tiles drawn with best data available, parent data reused; 15 precomputed index buffers for cuts; skirts sized by slope | Photogrammetry only in ~400 cities; elsewhere aerial photo on DEM | Bing aerials; "grass should be colored according to the aerial" | LoD 15 read back to CPU to generate trees and grass | Aerial imagery | [P] [Fuentes slides](https://www.asobostudio.com/files/inline-images/Designing_Terrain_System_Fuentes_Lionel.pdf) (read via pdftotext); near-ground detail synthesis is not described in them |
| Star Citizen (Planet Tech v4) | LOD by polygons per pixel, with "dissolves between LODs" | Parallax occlusion mapping, written to the depth buffer | Temperature and humidity maps select biomes and ground layers; 2k height maps cover ~4 × 4 km; heights balanced at 0.5 for displacement and POM | "per-pixel edge blending" of placed objects into terrain, using POM depth | — | [S] [GamersNexus interview](https://gamersnexus.net/gg/2636-citizencon-parallax-occlusion-mapping-sean-tracy-interview); [S] [Adobe Substance case study](https://www.adobe.com/products/substance3d/magazine/star-citizen-texturing-sci-fi-open-world-game-substance.html); [S] [wiki on v4](https://theimpound.com/blogs/star-citizen-wiki/planet-tech-v4) |
| No Man's Sky | Voxel generation, then polygonization | Not documented in what I could open | "Polygonization and texturing" named only | "Population" stage | — | [P listing] [GDC 2017 session](https://gdcvault.com/play/1024265/Continuous-World-Generation-in-No); the video was not watched; any claim about its terrain shading is unverified |
| Elite Dangerous Odyssey | Full-size planets; a large-scale mask divides a planet into terrain-type zones by gravitational stress and crust thickness, which mask finer sub-zones | — | Zones nest so the ground stays seamless | — | — | [S] [MCV/UK interview, Kay Ross](https://www.mcvuk.com/odyssey-will-transform-the-multiplayer-experience-in-elite-taking-the-next-step-for-elite-dangerous/); players report visible terrain tiling ([S, player](https://forums.frontier.co.uk/goto/post?id=9205424)); the PC Gamer article body did not load |
| Outerra | Real elevation refined by fractal algorithms "down to centimeter resolution", parametrised by elevation and land class | Fractal | Land class | — | Full planet | [S] [engine blurb](https://www.moddb.com/engines/outerra/images/close-view); the developer blog was not opened |
| Proland (Bruneton, Neyret) | Quadtree; per-quad GPU "producers" make elevation, appearance texture and meshes on demand; vector data (roads, rivers) merged | Residual tiles add detail | Per-quad appearance | Meshes per quad | Bruneton's atmosphere | [P] [paper record](https://diglib.eg.org/items/6c9ac337-23f9-4d26-a584-201cc7fc3e3d); [P] [Proland docs](https://proland.inrialpes.fr/doc/proland-4.0/edit/html/index.html) |
| KSP Parallax / Parallax Continued (mod) | Multithreaded terrain subdivision | Tessellation on Ultra only (High turns it off); players note objects appearing to sink | "texture blending through displacement rather than a simple fade" | One compute shader per scatter | — | [S] [forum thread](https://forum.kerbalspaceprogram.com/topic/209714-112x-parallax-pbr-terrain-and-surface-objects-207); KSP2's own planet tech: not verified |
| Unreal Engine 5 | Landscape LOD; Nanite landscape; experimental Virtual Heightfield Mesh driven by a runtime virtual texture | Nanite tessellation: "dynamic programmable displacement" from a map or procedural material | Landscape layers; Runtime Virtual Texture caches the landscape material and lets meshes sample it to blend | RVT blend of mesh bases into landscape (texture only, not geometry) | Sky Atmosphere (Hillaire 2020) | [P] [Nanite landscapes](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-nanite-with-landscapes-in-unreal-engine); [P] [RVT quick start](https://dev.epicgames.com/documentation/en-us/unreal-engine/runtimevirtual-texturing-quick-start-in-unreal-engine); [P] [VHM API](https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/VirtualHeightfieldMesh) |
| Unity HDRP | Terrain | Layered Lit Tessellation | Terrain Lit "Height-based Blend": only the layer with the greatest height shows, height in the mask map's blue channel, "Height Transition" width | — | — | [P] [Terrain Lit](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@12.1/manual/Terrain-Lit-Shader.html); [P] [Layered Lit](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@15.0/manual/Layered-Lit-Shader.html) |
| Red Dead Redemption 2 | No terrain talk found | — | — | — | Atmosphere, fog and clouds (Bauer, SIGGRAPH 2019) | [P listing] [Advances 2019](https://advances.realtimerendering.com/s2019/index.htm); slides not opened |
| Journey (sand) | — | Noisy normal map from a Gaussian distribution for sparkle | — | — | — | [S] [Zucconi's reconstruction](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-1/); [P listing] [GDC 2013](https://gdcvault.com/play/1017742/Sand-Rendering-in) (members only) |

## Techniques, ranked by visible gain per cost for Astra

Astra's ground is not a mesh: it is a height field ray-marched per pixel in a chart around the point under the eye, computed in doubles and sent to the GPU as a residual (`src/astra/terrain.js` 367–385, `terrainPatch`). That changes the arithmetic. Quadtree meshes, geomorphing and skirts solve problems Astra does not have; per-pixel displacement is "free" in the sense that adding height to the marched function is geometry, at the cost of march steps. The ranking below takes that into account. [I] unless a source is given.

### 1. Turn on the ground Astra already has: `relief`, `cover`, `dunes` (and `plates`, `drainage`), at every level
- **What.** `relief` adds detail from 6 km to 0.75 m, the same function at the feet and at the horizon (`src/astra/relief.js`); `cover` draws six scanned layers (rock, scree, soil, grass, snow, sand) from a rule table of slope, height, shore, wetness and tree cover, joined by height, with parallax (`src/astra/cover.js`); `dunes` lays sand seas with slip faces. All exist, tested, behind switches (`docs/stack/astra.md`).
- **Who.** This is the Wildlands / Call of Duty / HDRP pattern: rule-placed scanned layers with height-based blending ([S] [Wildlands](https://80.lv/articles/landscape-and-material-pipeline-of-ghost-recon-wildlands/), [P] [CoD](https://advances.realtimerendering.com/s2023/Etienne%28ATVI%29-Large%20Scale%20Terrain%20Rendering%20with%20notes%20%28Advances%202023%29.pdf), [P] [HDRP](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@12.1/manual/Terrain-Lit-Shader.html)).
- **How.** Add the names to `ELEVATE` in `src/components/expanse/flight/hosted/levels.js`. The ground-moving ones (`relief`, `dunes`, `plates`, `drainage`) must go on at every level together (the file's own rule) and change `terrainVersion()`, so saved placements re-seat (`seat.js`'s `seatOn`).
- **Cheap form for Low.** `cover` already runs 1 jittered sample on Low against 9 on Ultra; its 1,024 px array is 64 MB with mips.
- **Risk.** Frame time not yet measured on the desktop for these together; `cover`'s Low and Mid draw "no parallax steps", which breaks the rule that Low is the same picture (`docs/health/GRAPHICS.md`, "Every level"): give Low 4–8 steps instead of none. Memory: 256 MB on Mid and up for the cover array is heavy for tablets.

### 2. Per-pixel displacement of the scan's height inside the march, near the camera (true micro-relief)
- **What.** Within ~30–60 m, add the active layer's scanned height (×its real amplitude: 2–5 cm for snow crust, 5–15 cm for gravel, 20–50 cm for rock) into the height function the ray marches, then shade with its normal. Silhouettes, occlusion and parallax become real.
- **Who.** Nanite tessellation for landscapes ([P](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-nanite-with-landscapes-in-unreal-engine)); FC5 displacement geometry ([P](https://gdcvault.com/play/1025480/Terrain-Rendering-in-Far-Cry)); Parallax's "blending through displacement" ([S](https://forum.kerbalspaceprogram.com/topic/209714-112x-parallax-pbr-terrain-and-surface-objects-207)); in a ray marcher it is the same idea as relief mapping / POM ([P] [Tatarchuk 2006](https://www.advances.realtimerendering.com/s2006/Tatarchuk-POM.pdf)).
- **How in Astra.** The baseline already adds procedural "talus" blocks and gravel to the height within 490, 92 and 24 m (`terrain.js` ~820–850); extend that last band with the blended scan height (cover's height channel) sampled with `textureLod` by footprint, and refine the hit with a binary search over the last step. The same height must be what `heightAt` gives walkers within its amplitude, or feet float by centimetres: accept a shading-only band under ~5 cm.
- **Cheap form.** Fewer refinement steps; the band shrinks with resolution, never vanishes.
- **Risk.** March cost near the ground (the most pixels in a walking view); shimmer if the scan's height is not prefiltered by footprint.

### 3. Self-shadowing and occlusion at the 1–100 cm scale
- **What.** Shadows of the micro-relief on itself (sun) and ambient occlusion from the height field; contact shadows under scatter.
- **Who.** POM soft self-shadows ([P] [Tatarchuk](https://www.advances.realtimerendering.com/s2006/Tatarchuk-POM.pdf)); horizon-based height-field shadowing ([P] [Timonen & Westerholm 2010](https://diglib.eg.org/handle/10.2312/CGF.v29i2pp723-731)); GTAO with bent normals, 0.5 ms on console ([P] [Jimenez et al. 2016](https://www.iryoku.com/downloads/Practical-Realtime-Strategies-for-Accurate-Indirect-Occlusion.pdf), [P] [XeGTAO](https://github.com/GameTechDev/XeGTAO)); Bend Studio's screen-space sun shadows, used in Days Gone and reportedly Tsushima ([P] [Bend](https://www.bendstudio.com/blog/inside-bend-screen-space-shadows/)).
- **How.** In the ray marcher, march 6–12 steps toward the sun from the hit within the displacement band (the march code exists; `castLight`/`contact` terms exist at `terrain.js` 1618, extent not determined). AO: 4–8 horizon taps of the height function around the hit, or bake cavity into the scan's AO channel. Screen-space contact shadows for scatter.
- **Cheap form.** 4 sun steps and 4 AO taps; the scan's own AO map.
- **Risk.** Low: well-understood; double-darkening if the scan's AO and the marched AO stack.

### 4. Real roughness and specular breakup, with snow, ice and sand specifics
- **What.** Per-layer roughness from the scan; wet darkening and smoothing in hollows; snow and sand glints; ice with a bluish, smoother, wind-polished response; snow's subsurface (blue in shade and troughs).
- **Who.** Journey's sparkle from a Gaussian noisy normal ([S] [Zucconi](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-1/)); physically counted glints on GGX ([P] [Deliot & Belcour 2023](https://arxiv.org/pdf/2306.05051)); HZD's lichen and rock-colour variance maps ([P] [slides](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf)).
- **How.** Ship roughness (and height, AO) with each scan, packed (see textures below). Replace `rough=mix(1.,.6,ice)` (`terrain.js` 1617, one value for all ice) with the scan's roughness × a wind-polish mask. Glints: a hashed per-texel flake normal compared to the half-vector with a footprint-aware count (cheap Journey form) on High/Ultra, the same with fewer flakes on Low.
- **Cheap form.** Roughness map + Journey-style sparkle: one extra fetch.
- **Risk.** Aliasing of sparkle under TAA-less paths; keep it footprint-filtered.

### 5. Kill the low-frequency "painted" markings and the contour stripes
- **What.** Remove sine-driven bands, vein lines and quantised-height steps that read as marbling and contours; get macro variation from enlarged scans and from causes (wind, flow, exposure) instead.
- **Who.** CoD's macro contribution (the same material re-sampled large and lerped by distance) and tile hiding ([P](https://advances.realtimerendering.com/s2023/Etienne%28ATVI%29-Large%20Scale%20Terrain%20Rendering%20with%20notes%20%28Advances%202023%29.pdf)); hex tiling ([P] [Mikkelsen 2022](https://jcgt.org/published/0011/03/05/paper.pdf)); histogram-preserving blend ([P] [Heitz & Neyret 2018](https://hal.archives-ouvertes.fr/LJK/hal-01824773v1)); dithering against banding ([P listing] [INSIDE, Gjøl & Svendsen](https://gdcvault.com/play/1023002/contactUs)).
- **How.** Candidates in the baseline [I, from reading]: the `vein`/`lamina` sine bands on rock (`terrain.js` ~1667–1673), the thin `fracture` bands under `uStress` (~1655–1659), the `contour()` octave function (~623–645), and `glacier.js`'s "illustrative" crevasse/debris bands and firn markings for ice kinds within ~14–42 km. Replace with the scan read at ×9 and ×70 (as the old flight did, `docs/decisions/2026-12-14-a-generated-planets-flats-wear-their-soil.md`) and with wind-aligned anisotropic noise for ice. Add blue-noise dither before any 8-bit quantisation of height or colour. The triangle-lattice scan read (`trScan`, `terrain.js` 1220–1240) is already hex-tiling-like: keep it.
- **Cheap form.** It is cheaper than what it replaces.
- **Risk.** Breaks `tests/elevate-baseline.mjs` unless done behind a switch (Astra's rule).

### 6. Aerial perspective that is zero at 10 m
- **What.** Near objects tinted by haze means inscattering is being applied at metres where it should be negligible in clear air (transmittance over 10 m at sea level is above 0.999 for Rayleigh).
- **Who.** Bruneton's precomputed scattering (in Astra, `CREDITS.md`); Hillaire's aerial-perspective LUT used in UE ([P] [Hillaire 2020](https://diglib.eg.org/handle/10.1111/cgf14050)).
- **How [I].** Under `clouds`, the air and cloud march runs 1 pixel in 16 per frame and a resolve reprojects it with a depth-aware blend (`docs/stack/astra.md`). At a ground edge or a thin object, a far sample's inscatter can be carried onto a near pixel. Compute the near field (under ~200 m) analytically per pixel from the transmittance table and take only the far part from the temporal march; test that a grey card at 10 m keeps its colour within 1%.
- **Cheap form.** Same: analytic near field is cheaper than the march.
- **Risk.** I did not reproduce the tint; this is a hypothesis to check with the judge's foot camera.

### 7. Scatter that belongs to its ground
- **What.** Rocks and plants placed by density from the ground's data, wearing the ground's stone, sunk and blended at their bases, with contact shadow.
- **Who.** HZD density maps from world data and footprint-scaled dither patterns, 250 µs GPU ([P](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf)); Battlefront's terrain colour and normals on assets and scanned bases blending upward ([S](https://www.slideshare.net/slideshow/photogrammetry-and-star-wars-battlefront/60185500)); Star Citizen's per-pixel edge blending from POM depth ([S](https://gamersnexus.net/gg/2636-citizencon-parallax-occlusion-mapping-sean-tracy-interview)); UE RVT mesh blending ([P](https://dev.epicgames.com/documentation/en-us/unreal-engine/runtimevirtual-texturing-quick-start-in-unreal-engine)).
- **How.** Scatter rules ask `cover`'s rule table on the CPU (already done for plants, `grove.js`, `ecology.js`); give rocks (`src/astra/rocks.js`) the cover layer's scan at the spot as their albedo source, tri/biplanar projected; in the rock shader, fade the bottom 10–30 cm into the ground colour and normal sampled at the same world point; seat by `seatOn`. Add pebbles and stones as a dense instanced layer within 20 m.
- **Cheap form.** Fewer instances, same rules; base blend is one extra fetch.
- **Risk.** Instance counts on tablets; seat/height disagreement with displacement (keep displacement under the seat's tolerance).

### 8. Relief with cause: erosion, ice forms, craters
- **What.** Gullies and branching ridges on slopes; sastrugi and wind-scoured crust on ice sheets; pressure ridges, crevasse fields where ice flows fast; penitentes on high dry ice; dunes on sand; craters on airless rock.
- **Who.** Runevision's erosion filter (point-evaluable gullies, MPL-2.0 shader) ([P] [blog](https://blog.runevision.com/), [S] [80.lv](https://80.lv/articles/fast-terrain-erosion-filter-that-emulates-erosion-without-simulation)); GPU hydraulic erosion ([P] [Mei, Decaudin, Hu 2007](https://core.ac.uk/download/52631892.pdf)); HZD's baked erosion wear/flow/deposition maps ([P]); sastrugi run roughly with the prevailing wind ([P] [NSIDC glossary](https://nsidc.org/learn/cryosphere-glossary/sastrugi)).
- **How.** An erosion-filter octave inside `relief.js` (it already has world-anchored octaves and a CPU twin); ice: an anisotropic ridged noise aligned with the world's wind field (`circulation.js` exists), 0.1–1 m amplitude, 1–10 m wavelength, scoured blue-white glaze between ridges; crevasses only where glacier flow speed (`glacier.js`) exceeds a threshold, as real dark slots with depth in the march.
- **Cheap form.** Same functions, fewer octaves at distance (footprint-limited, as relief already is).
- **Risk.** Moves the ground (a `TERRAIN_ELEVATIONS` name, every level); MPL-2.0 is file-level copyleft: the ported file stays MPL with its notice.

### 9. Textures: format, packing and budget
- **What.** Each layer: albedo (sRGB), normal XY, height, roughness, AO. Pack as two textures per layer: A = albedo RGB + height; B = normal XY + roughness + AO. Put all layers in one texture array (as `cover` does).
- **How.** KTX2 with UASTC for normals and ETC1S or UASTC for albedo, transcoded by three.js `KTX2Loader` ([P] [docs](https://threejs.org/docs/pages/KTX2Loader.html)); assemble a `CompressedArrayTexture` (a forum answer, [S](https://discourse.threejs.org/t/texture-atlas-composed-of-basis-compressed-images/38313)). Block-compressed, 2,048² × 6 layers × 2 textures is about 4 MB per layer at 1 byte/texel (BC7/ASTC 4×4) plus mips, against 256 MB uncompressed today [I, arithmetic: 2048² × 4 B × 6 × 2 ≈ 200 MB + mips].
- **Risk.** UASTC files are large on the wire; KTX2 transcoder must match three's version.

### 10. Distant shadows and far cover
- Terrain shadows from ranges at 2–60 km (horizon maps or the existing traced sphere light), impostor cards for far forests (Astra has `canopy.js` cards). Lower priority: the owner's complaint is the near ground.

## What Astra's ground has today, and the gaps

What the site draws on a generated planet is Astra with `plants`, `sea-optics`, `air` and `clouds` on, and nothing that moves or retextures the ground: `src/components/expanse/flight/hosted/levels.js` (`ELEVATE`). `docs/stack/astra.md` says so ("no switch that moves the ground yet"). So the ground the owner flew over is Astra's baseline (commit a9405ee) ground.

Today, from short reads [P for the code; reasons marked I]:
- **Geometry.** A per-pixel ray-marched height field, chart in doubles around the eye (`src/astra/terrain.js` 367–385). Below the DEM there is procedural "talus": rock blocks and gravel added to the height inside 490, 92 and 24 m (`terrain.js` ~820–850), weakened on deserts. No scanned height in the march.
- **Material.** One bedrock scan (`public/astra/strata.webp` and normal) read through a rotated triangle lattice (`trScan`, `terrain.js` 1220–1240). On ice it is cut to 11%: `scan=trActive*(1.-water)*(1.-.89*ice)*…` (`terrain.js` ~1685). Snow and ice albedo is a flat colour mix, `albedo=mix(albedo,vec3(.644,.738,.836)*(.93+.08*detail),ice*near)` (`terrain.js` ~1342). One roughness for ice: `rough=mix(1.,.6,ice)` (`terrain.js` 1617). This is very likely the "painted texture" on the ice world [I].
- **Markings.** Sine "lamina" bands on rock (`terrain.js` ~1667–1673), thin fracture bands under stress (~1655), the `contour()` octave field (~623–645), and `glacier.js`'s "Illustrative surface motion" crevasse, debris and firn bands on ice kinds within about 14–42 km. These are my best candidates for the marbling, dark vein lines and contour-like stripes [I; not verified against the owner's frame].
- **Soils.** `public/astra/soil/` (sand, snow, gravel from Poly Haven) were made for the old flight's ground (`astraStone.js`); no file under `src/astra/` reads them (grep), so the hosted ground does not wear them.
- **Built but off.** `relief.js` (detail to 0.75 m), `cover.js` (six scans in a texture array, height-joined, parallax on High/Ultra), `dunes.js`, `drainage.js`, `plates.js`, `rocks.js`.

Gaps against the owner's standard (`docs/health/GRAPHICS.md`, "A planet's ground"):
1. No relief below ~0.75 m from data, and none from a scan, in the hosted view ("Relief at every scale", "Close-up holds").
2. Ice and snow have no scanned material, one roughness, no grain, glint or subsurface.
3. Layer edges by height exist only in `cover`, which is off.
4. Cover's Low has no parallax: a different picture on Low.
5. The scans ship colour and normal only (`public/astra/cover/*.webp`): no roughness, height or AO files are listed; whether height is packed elsewhere I could not determine.
6. Scatter (`rocks.js`) — whether rocks take the ground's material and blend their bases I could not determine without reading it at length.
7. The judge's reference set has 14 "foot" and 7 "low" photographs, none of temperate or Earth-desert ground at foot level and none at 10 m (`scripts/astra-judge/references.json`); there are no dated run notes on this branch under `docs/superpowers/evidence/astra-judge/`.

## Starter CC0 scans per planet kind

All names were checked against the live catalogues on 2026-12-16: Poly Haven via `api.polyhaven.com/assets?t=textures`, ambientCG via `ambientcg.com/api/v2/full_json`. Both are CC0 1.0 ([Poly Haven licence](https://polyhaven.com/license), [ambientCG licence](https://docs.ambientcg.com/license)). Poly Haven offers per texture: Diffuse, nor_gl / nor_dx, Rough, AO, Displacement, arm (AO/rough/metal packed), at 8k (some 16k) (checked for `snow_02`). ambientCG materials usually ship Color, NormalGL, Roughness, Displacement and AO [S, not checked per asset].

| kind | Poly Haven | ambientCG |
| --- | --- | --- |
| Ice sheet / snowfield | `snow_01`–`snow_05`, `snow_field_aerial` (macro), `snow_floor` | `Snow001`–`Snow015` (several with A/B/C variants), `Ice001`–`Ice004`, `Footsteps001`–`006` (trampled) |
| Desert | `sand_01`–`sand_03`, `red_sand`, `dense_sand`, `aerial_sand`, `aerial_beach_01`–`03` (macro), `cracked_red_ground`, `mud_cracked_dry_03`, `dry_ground_rocks`, `sandstone_cracks` | `Ground*` and `Gravel*` sets (e.g. `Ground037`, `Ground054`), filter on the site by tag "sand" |
| Rocky plain / airless | `rocky_terrain`, `rocky_terrain_02`, `rocky_terrain_03`, `rocks_ground_01`–`09`, `gravelly_sand` (16k), `aerial_rocks_01/02/04` (macro), `rock_boulder_dry` (16k), `rock_face`, `cliff_side` (16k, cliffs), `gray_rocks` | `Rock018`–`Rock064`, `Rocks006`/`007`/`011`/`022`, `Gravel011`–`043` |
| Tundra | `sparse_grass`, `lichen_rock`, `mossy_rock`, `rocky_trail`, `brown_mud_rocks_01`, `stony_dirt_path` | `Ground079S/L`, `Ground062S/L`, `Grass001`–`004` |
| Temperate | `forest_ground_04`–`06`, `forrest_ground_01/03`, `grass_ground` (16k), `leaves_forest_ground`, `brown_mud_leaves_01`, `aerial_grass_rock` (macro) | `Ground103`–`112`, `ScatteredLeaves009`, `Grass001`–`004` |
| Ocean shores | `coast_sand_01`–`05`, `damp_beach_sand`, `low_tide_rocks`, `coast_sand_rocks_02` | `Gravel*`, `Rocks*` |
| Lava / volcanic | `burned_ground_01`, `dark_rock`, `dark_rock_02` | `Lava001`–`Lava005` |

Names do not prove suitability: each should be checked for a real-world scale, a usable height map and no baked directional light before use.

## Real reference: what real ground looks like, and the cues

[I, from fieldwork photographs in general; the sources below let the judge test these.]

| kind | 1.7 m (standing) | 10 m | 100 m | 2 km |
| --- | --- | --- | --- | --- |
| Ice sheet | Wind crust with mm-scale grain, sastrugi 5–50 cm high with sharp upwind faces, glints in sun, blue in cavities | Sastrugi field reads as aligned ridges with hard shadow lines at low sun | Texture of parallel streaks aligned with wind; glazed patches darker and shinier | Very low contrast; tone set by sun angle; any crevasse field is dark lines across flow |
| Snowfield | Granular surface, footprints, sparkle, soft drifts with sharp crests; shaded snow distinctly blue | Drift crests and wind ripples; rocks poking through with dark wet rims | Drifts behind obstacles, avalanche runnels on slopes | Snow line following shade and height, ragged |
| Desert | Ripples 5–20 cm apart, coarse grains on crests, pebbles, desert pavement | Ripple fields change direction across dunes; slip faces smooth and darker in shade | Dune crests sharp; interdune flats paler and harder | Dune trains, rock outcrops dark, haze warm |
| Rocky plain | Clasts of all sizes, lichens, fines between; every stone casts a contact shadow | Clasts become a speckle with strong shadow texture at low sun | Gullies, talus fans at slope feet | Layered outcrops, drainage pattern |
| Tundra | Hummocks 10–50 cm, moss and lichen patches, standing water, stones | Polygonal patterned ground, ponds reflecting sky | Patterned ground and thaw lakes | Lakes and patterned ground dominate; colour muted |
| Temperate | Grass blades, leaf litter, soil, roots | Grass with clumps and colour variation, paths | Fields, hedges, tree shadows | Land-use patchwork, forests darker |

Cues that read as real rather than painted: occlusion and parallax at every scale (things hide each other as the camera moves); shadowed micro-relief at low sun; specular breakup (highlights on grains, wet patches and glazes, never a uniform sheen); objects of known size (stones, plants, footprints) at the right size; contact shadows; edges between materials that follow relief; colour that varies by cause (wet, shade, exposure) rather than by noise.

Sources for the photo set:
- NASA Operation IceBridge Digital Mapping System: nadir frames over Greenland and Antarctica, 2009–2018, raw and orthorectified ([P] [IODMS1B at NSIDC](https://nsidc.org/data/iodms1b), [P] [DMS gallery](https://asapdata.arc.nasa.gov/dms/gallery.html)); data.gov lists them as US government works ([P] [catalog](https://catalog.data.gov/dataset/icebridge-dms-l1b-geolocated-and-orthorectified-images-v001)). These cover 100 m–2 km views of ice.
- NASA images (images.nasa.gov; the judge already pulls GSFC, JSC field-analog and Mars rover frames).
- USGS multimedia gallery: "All items in this gallery are considered public domain unless otherwise noted" ([P] [gallery](https://www.usgs.gov/products/multimedia-gallery/images)).
- NOAA Photo Library: public domain, credit requested, emblem excluded ([P] [NOAA](https://www.noaa.gov/noaa-collections/photo-library)).
- Wikimedia Commons, per-file licences: `Category:Sastrugi` exists with 34 files ([P] [Commons](https://commons.wikimedia.org/wiki/Category:Sastrugi)); other categories (penitentes, desert pavement, patterned ground, ripple marks) I did not open.
- NSIDC's glossary photographs for cryosphere forms ([P] [sastrugi](https://nsidc.org/learn/cryosphere-glossary/sastrugi)).

Wanted for the judge: foot (1.7 m) and 10 m frames for ice sheet, snowfield, Earth desert, rocky plain, tundra and temperate ground, at noon and low sun.

## Sources

Primary:
- Van Muijden, GPU-Based Procedural Placement in Horizon Zero Dawn, GDC 2017: https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf (read)
- Etienne, Large Scale Terrain Rendering (Call of Duty), Advances 2023: https://advances.realtimerendering.com/s2023/Etienne%28ATVI%29-Large%20Scale%20Terrain%20Rendering%20with%20notes%20%28Advances%202023%29.pdf (read)
- Widmark, Terrain in Battlefield 3, GDC 2012: https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc12-terrain-in-battlefield3.pdf (read)
- Fuentes, Designing the Terrain System of Flight Simulator: https://www.asobostudio.com/files/inline-images/Designing_Terrain_System_Fuentes_Lionel.pdf (read)
- Moore, Terrain Rendering in Far Cry 5 (session description): https://gdcvault.com/play/1025480/Terrain-Rendering-in-Far-Cry
- Chen, Adaptive Virtual Texture Rendering in Far Cry 4 (abstract via search): https://gdcvault.com/play/1021761/Adaptive-Virtual-Texture-Rendering-in
- McKendrick, Continuous World Generation in No Man's Sky (description): https://gdcvault.com/play/1024265/Continuous-World-Generation-in-No
- Unreal Engine: Nanite landscapes https://dev.epicgames.com/documentation/en-us/unreal-engine/using-nanite-with-landscapes-in-unreal-engine ; RVT https://dev.epicgames.com/documentation/en-us/unreal-engine/runtimevirtual-texturing-quick-start-in-unreal-engine ; VHM https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/VirtualHeightfieldMesh
- Unity HDRP Terrain Lit https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@12.1/manual/Terrain-Lit-Shader.html ; Layered Lit https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@15.0/manual/Layered-Lit-Shader.html
- Mikkelsen, Practical Real-Time Hex-Tiling, JCGT 2022: https://jcgt.org/published/0011/03/05/paper.pdf ; demo https://github.com/mmikk/hextile-demo
- Heitz & Neyret, High-Performance By-Example Noise, 2018: https://hal.archives-ouvertes.fr/LJK/hal-01824773v1
- Quilez, Biplanar mapping: https://iquilezles.org/articles/biplanar ; texture repetition: https://iquilezles.org/articles/texturerepetition/ (not opened)
- Strugar, CDLOD: https://github.com/fstrugar/CDLOD
- Tatarchuk, POM with approximate soft shadows, 2006: https://www.advances.realtimerendering.com/s2006/Tatarchuk-POM.pdf
- Timonen & Westerholm, Scalable Height Field Self-Shadowing, 2010: https://diglib.eg.org/handle/10.2312/CGF.v29i2pp723-731
- Jimenez et al., GTAO, 2016: https://www.iryoku.com/downloads/Practical-Realtime-Strategies-for-Accurate-Indirect-Occlusion.pdf ; XeGTAO https://github.com/GameTechDev/XeGTAO
- Bend Studio, screen-space shadows: https://www.bendstudio.com/blog/inside-bend-screen-space-shadows/
- Deliot & Belcour, glints, 2023: https://arxiv.org/pdf/2306.05051
- Hillaire, sky and atmosphere, 2020: https://diglib.eg.org/handle/10.1111/cgf14050
- Bruneton & Neyret, vector-based terrains / Proland: https://diglib.eg.org/items/6c9ac337-23f9-4d26-a584-201cc7fc3e3d ; https://proland.inrialpes.fr/doc/proland-4.0/edit/html/index.html
- Mei, Decaudin, Hu, GPU hydraulic erosion, 2007: https://core.ac.uk/download/52631892.pdf
- Runevision erosion filter: https://blog.runevision.com/
- three.js KTX2Loader: https://threejs.org/docs/pages/KTX2Loader.html
- Poly Haven licence https://polyhaven.com/license ; ambientCG licence https://docs.ambientcg.com/license
- NSIDC IceBridge DMS https://nsidc.org/data/iodms1b ; NSIDC sastrugi https://nsidc.org/learn/cryosphere-glossary/sastrugi ; USGS gallery https://www.usgs.gov/products/multimedia-gallery/images ; NOAA https://www.noaa.gov/noaa-collections/photo-library ; Commons https://commons.wikimedia.org/wiki/Category:Sastrugi

Second-hand:
- Wildlands materials: https://80.lv/articles/landscape-and-material-pipeline-of-ghost-recon-wildlands/
- Battlefront photogrammetry (slide bullets via search): https://www.slideshare.net/slideshow/photogrammetry-and-star-wars-battlefront/60185500
- Tsushima terrain tiles: https://gamedeveloper.com/design/using-vorticles-to-simulate-wind-in-i-ghost-of-tsushima-i-
- Star Citizen POM and blending: https://gamersnexus.net/gg/2636-citizencon-parallax-occlusion-mapping-sean-tracy-interview ; https://www.adobe.com/products/substance3d/magazine/star-citizen-texturing-sci-fi-open-world-game-substance.html ; https://theimpound.com/blogs/star-citizen-wiki/planet-tech-v4
- Elite Odyssey masks: https://www.mcvuk.com/odyssey-will-transform-the-multiplayer-experience-in-elite-taking-the-next-step-for-elite-dangerous/
- Outerra: https://www.moddb.com/engines/outerra/images/close-view
- KSP Parallax: https://forum.kerbalspaceprogram.com/topic/209714-112x-parallax-pbr-terrain-and-surface-objects-207
- Journey sand: https://www.alanzucconi.com/2019/10/08/journey-sand-shader-1/
- Erosion filter coverage: https://80.lv/articles/fast-terrain-erosion-filter-that-emulates-erosion-without-simulation

## What I could not verify

- Horizon Zero Dawn / Forbidden West terrain rendering (only placement is documented); RDR2 terrain (no talk found); No Man's Sky terrain shading (session description only); KSP2's planet tech; MSFS's near-ground detail synthesis (not in the Fuentes slides); Ghost of Tsushima's terrain material (grass talk behind login); Battlefront's full blending method (deck not opened in full); the Far Cry 5 and Far Cry 4 slides themselves; Elite Odyssey's own fixes (PC Gamer body did not load).
- Astra: whether `cover` packs height into its normals' alpha; how far `castLight`/`contact` shadow the micro-relief; whether `rocks.js` takes the ground's material; and which exact term makes the owner's marbling and stripes (I name candidates from the code; none was tested against his frame). The haze-on-near-objects cause is a hypothesis.
