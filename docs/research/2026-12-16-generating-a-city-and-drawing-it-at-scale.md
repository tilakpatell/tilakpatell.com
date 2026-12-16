# Generating a city, and drawing one at scale in a browser

The detail behind [cities and the planet-wide city](2026-12-16-cities-and-the-planet-wide-city.md), read on 2026-12-16 for the Cities on Astra lane by a wide-reading pass and checked by the lane. The question: how are cities generated (the papers, and what shipped games did), how can one be generated tile by tile over a whole sphere, and how is a city drawn at every distance in three.js. A source follows each claim; **(est.)** marks an engineering estimate that nobody measured. Its closing section was written before the lane had read how Astra draws its ground: where it speaks of terrain meshes, tile textures and cube-sphere tiles, the lead note says what changes on Astra, which marches its ground a pixel at a time.

## Part 1. Procedural city generation: the methods

### 1.1 Parish and Müller 2001, "Procedural Modeling of Cities"

- The street map is grown by an L-system extended with **global goals** and **local constraints**, which also keeps the production rules simple ([SIGGRAPH archive](https://history.siggraph.org/?p=116923)).
- Global inputs: street pattern maps and population density. Local inputs: land/water/park boundaries, elevation, existing street crossings ([Purdue SIGGRAPH 2011 course, urban layouts](https://www.cs.purdue.edu/cgvlab/urban/sg_2011_course/umc_SG11_02_urban_layouts.pdf)).
- Segments grow like tree branches until they meet an existing street ([Benes et al. survey](https://www.cs.purdue.edu/homes/bbenes/papers/Benes11CGF.pdf)). Streets branch only where population exceeds a threshold ([Purdue lecture](https://www.cs.purdue.edu/homes/aliaga/cs334-23fall/lec/lec-proc-modeling.pdf)).
- Patterns per region: basic (follow density), New York (rectangular grid), Paris (radial around centres), San Francisco (follow elevation, minimise slope) ([Purdue course](https://www.cs.purdue.edu/cgvlab/urban/sg_2011_course/umc_SG11_02_urban_layouts.pdf)).
- The L-system is **self-sensitive**: it queries its own output, which is how snapping works ([CGA paper, Müller 2006](https://course.khoury.northeastern.edu/cs5150f14/readings/muller_buildings.pdf)).
- Lots are recursively subdivided; buildings come from a parametric stochastic L-system ([Purdue course](https://www.cs.purdue.edu/cgvlab/urban/sg_2011_course/umc_SG11_02_urban_layouts.pdf)).

Local-constraint pseudo-code (the well-known three cases; snapping radius is a tuning constant, the paper gives no value we could verify):

```
localConstraints(seg):
  if seg crosses water/park: try rotate ±N deg or shorten; else delete
  if seg crosses existing road:        truncate at crossing, add intersection
  elif endpoint within R_snap of node: move endpoint to node
  elif seg extended by R_ext hits road: extend, add intersection
globalGoals(seg): sample density along K rays ahead; continue toward max;
  highways branch rarely and seek density peaks; streets follow pattern map
```

Weakness for us: it is a **sequential growth** process with a global priority queue. It cannot generate one tile without its neighbours. Use it only inside a bounded cell (Section 1.7).

### 1.2 Shape grammars: Instant Architecture (2003), CGA shape (2006), CityEngine

- **Instant Architecture** (Wonka, Wimmer, Sillion, Ribarsky 2003) introduced **split grammars**, a parametric set grammar with restricted rules, plus an **attribute matching system** and a separate **control grammar** that picks rules ([TU Wien](https://www.cg.tuwien.ac.at/research/publications/2003/Wonka-2003-Ins/), [PDF](https://www.cg.tuwien.ac.at/research/vr/instantarchitecture/instant_architecture.pdf)).
- **CGA shape** (Müller, Wonka, Haegler, Ulmer, Van Gool 2006) starts from volumetric masses and adds detail by production rules; it adds **split** (divide scope along an axis), **repeat** (tile a product as often as fits), **component split** (volume to faces/edges/vertices), **occlusion queries** (is this window inside another mass?) and **snapping** to align splits across masses ([paper PDF](https://course.khoury.northeastern.edu/cs5150f14/readings/muller_buildings.pdf), [TOG 25(3) 614-623](https://www.doi.org/10.1145/1141911.1141931)).
- CityEngine ships CGA as the product language; Epic's City Sample buildings are "generated from volumes using a shape grammar", one rule set per style, with a volume able to split into a base style and a top style ([Epic City Sample docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration)).

Example facade rule set (CGA-style; `~` marks floating sizes, `*` repeat):

```
Lot        --> extrude(h) Mass
Mass       --> comp(f){ front: Facade | side: Facade | top: Roof }
Facade     --> split(y){ 4.5: Ground | {~3.4: Floor}* | 1.2: Cornice }
Floor      --> split(x){ 0.6: Wall | {~2.8: Tile}* | 0.6: Wall }
Tile       --> split(x){ ~0.4: Wall | 1.6: WindowBay | ~0.4: Wall }
WindowBay  --> split(y){ 0.9: Wall | 1.9: Window | ~0.6: Wall }
Window     --> case occlusion("noparent") == "part": Wall
               else: s('1,'1,-0.15) t(0,0,-0.15) i("win_frame") Glass
Ground     --> split(x){ {~5.0: Shopfront}* }
```

For a GPU city we do not run the grammar per frame. We run it once per building at generation time (worker), and the output is a list of instance transforms into a small kit plus per-instance attributes.

### 1.3 Tensor-field streets: Chen, Esch, Wonka, Müller, Zhang 2008

Source: [paper PDF](https://web.engr.oregonstate.edu/~zhange/images/street_sig08.pdf), [project page](https://www.sci.utah.edu/~chengu/street_sig08/street_project.htm).

- A symmetric traceless tensor `T = R [cos2θ sin2θ; sin2θ −cos2θ]` at each point; its **major** and **minor** eigenvectors give two orthogonal road families. The field lives on a 512×512 grid with bilinear interpolation.
- **Grid basis**: direction (ux,uy), `l = |u|`, `θ = atan(uy/ux)`, `T = l[cos2θ sin2θ; sin2θ −cos2θ]`.
- **Radial basis** at p0: `T = [y²−x², −2xy; −2xy, −(y²−x²)]` with x,y relative to p0. Major lines are circles.
- **Boundary basis**: polyline the coast; at each segment AB put a grid element with major eigenvector AB. **Height field**: θ = atan(Hy/Hx)+π/2 so minor follows the gradient (roads follow contours, "San Francisco").
- **Blend**: `T(p) = Σ_i exp(−d‖p−p_i‖²) T_i(p)`, d a decay constant. Laplacian smoothing removes degenerate points.
- **Tracing**: adaptive Runge-Kutta (Cash-Karp); sign ambiguity resolved against the previous direction. Stop at domain edge, degenerate point, loop, max length, or closer than **dsep** to an existing line; continue **dlookahead** to find a join. Major and minor tracing is interleaved: seed the next line dsep along the previous one. Seeds sit in a priority queue, `ω = e^−db + e^−ds + e^−dp` (distance to water, degenerate points, population centres). **Density maps drive dsep**, giving thinner networks at city edges.
- Productivity reported: a city in about 5 minutes, plus 30 to 60 minutes of refinement ([project page](https://www.sci.utah.edu/~chengu/street_sig08/street_project.htm)).

Open implementation: ProbableTrain's MapGenerator (TypeScript, RK4, `grid_storage` enforcing dsep, polygon finder that turns right at each intersection, lots by recursive longest-edge split) ([algorithm overview](https://raw.githubusercontent.com/ProbableTrain/MapGenerator/master/docs/algorithmoverview.md), [itch.io](https://probabletrain.itch.io/city-generator)). Defaults, in map units ([main_gui.ts](https://raw.githubusercontent.com/ProbableTrain/MapGenerator/master/src/ts/ui/main_gui.ts)):

| class | dsep | dtest | dstep | dlookahead | other |
|---|---|---|---|---|---|
| main | 400 | 200 | 1 | 500 | dcirclejoin 5, joinangle 0.1, pathIterations 1000, seedTries 300, simplifyTolerance 0.5 |
| major | 100 | 30 | 1 | 200 | same |
| minor | 20 | 15 | 1 | 40 | same |
| coast/river | 20 | 15 | 1 | 40 | pathIterations 10000, simplifyTolerance 10 |

`dtest` is the distance below which a growing line stops near an existing one; it is smaller than dsep so lines can approach before terminating. With 1 unit ≈ 1 m, minor dsep 20 to 80 m matches real block faces **(est.)**.

### 1.4 Parcels: Vanegas et al. 2012

- Two subdivision schemes inside a block: **OBB** (recursively split the block's oriented bounding box across its longer axis, jitter the split, stop at a target area/width, discard parcels with no street access) and **skeleton** (straight-skeleton of the block gives strips that each touch the street, then split the strips into lots along the street) ([paper PDF](https://www.cs.purdue.edu/cgvlab/papers/aliaga/eg2012.pdf), [Eurographics](https://diglib.eg.org/handle/10.1111/v31i2pp681-690)).
- Attributes (target area, aspect, irregularity) can be extracted from real cities; results resemble real parcel data ([Purdue](https://cs.purdue.edu/cgvlab/www/publications/vanegas2012procedural)). OBB is widely reused ([arXiv 2212.06783](https://arxiv.org/pdf/2212.06783)).
- The straight skeleton also gives hip roofs and setbacks for free (roof ridge = skeleton edges; offset polygon = setback).

```
obbSplit(poly):
  if area(poly) < Amax and width(poly) < Wmax: emit lot if touchesStreet(poly); return
  box = minAreaOBB(poly); axis = box.longAxis
  t = 0.5 + hashJitter(poly.id) * 0.2
  (a,b) = cut(poly, line ⟂ axis at t); obbSplit(a); obbSplit(b)
```

### 1.5 Other methods worth knowing

- **Inverse procedural modelling**: fit a facade grammar to an image (Wu, Yan, Dong, Zhang, Wonka, "Inverse procedural modeling of facade layouts") ([SIGGRAPH archive](https://history.siggraph.org/?p=103601)). Useful to author our grammars from photos once, offline.
- **Model synthesis / WFC**: Merrell's model synthesis (i3D 2007) and Gumin's WaveFunctionCollapse (2016) are "two versions of the same algorithm"; Merrell scans in order, Gumin picks the lowest-entropy cell ([Merrell comparison](https://paulmerrell.org/wp-content/uploads/2021/07/comparison.pdf), [WFC repo](https://github.com/mxgmn/WaveFunctionCollapse), [Wikipedia](https://en.wikipedia.org/wiki/Model_synthesis)). Stålberg used it for Bad North islands (modules spanning several cells) and Townscaper ([Wikipedia](https://en.wikipedia.org/wiki/Model_synthesis)). Use: rooftop clutter, street furniture, podium kits. Avoid at planet scale: backtracking makes cost unbounded and cross-tile agreement hard.
- **Citygen** (Kelly and McCabe): interactive C++/OGRE generator, user draws primary roads, then picks a fill style per enclosed region ([Khronos wiki](https://wikis.khronos.org/collada/Citygen)); ports exist with a population heat map driving density ([citygen-godot](https://github.com/t-mw/citygen-godot)).
- **Agent-based land use** (Lechner et al., Northwestern): developer agents place residential/commercial/industrial use over time against land value and road access ([paper](https://ccl.northwestern.edu/testsite/rp/cities/papers/midgraph.cities.pdf), [TR 2007-33](https://ccl.northwestern.edu/papers/2006/TR-2007-33.pdf)). For us: replace the simulation with a closed-form land-value field (distance to centres, roads, water).
- **Height-field cities**: a skyline is a 2D function `h(x,y)` = zoning × noise × lot mask. Every far-field technique below (relief, shadows, AO) reads this one texture.
- **Voronoi districts**: jittered seeds per cell, one district type per site; borders become arterial roads. Deterministic and local (Section 1.7).

### 1.6 Comparison

| method | local (tile-independent)? | cost | use for |
|---|---|---|---|
| Parish-Müller L-system | no | sequential | inside one sector, offline |
| Tensor field + streamlines | per cell, yes if field is global-analytic | O(roads) | arterials, organic districts |
| Jittered grid / Voronoi | yes | O(1) per query | planet-wide skeleton |
| OBB / skeleton parcels | yes per block | O(lots log) | lots |
| CGA split grammar | yes per lot | O(elements) | massing and facades |
| WFC | weak | unbounded | small props only |

### 1.7 Cities on a sphere at planetary scale

Requirements: any quadtree tile is generated alone, in any order, with no global pass, and streets are continuous across tile borders.

**Rules we recommend (synthesis; the hashing approach is standard practice in planet engines, e.g. Star Citizen's planet tech, see Part 2):**

1. **Coordinates**: cube-sphere, 6 faces, face UV in [0,1]². Each level L divides a face into 2^L × 2^L cells. A cell id is `(face, L, i, j)`. Everything random is `hash(face, L, i, j, salt)` (e.g. PCG / xxHash32 on integers, never on floats).
2. **Hierarchy** (sizes at Earth radius 6371 km; face edge ≈ 10,000 km):
   | level | cell size | content |
   |---|---|---|
   | sector | ~160 km (L≈6) | zoning class, centre count, land-value peaks |
   | district | ~5 km (L≈11) | Voronoi district type, arterial lattice |
   | superblock | ~600 m | collector roads |
   | block | ~80-200 m | local streets, parcels |
   | lot | 10-60 m | one building |
3. **Arterials on a jittered lattice**: arterial nodes sit at district-cell corners, offset by `hash(corner) * 0.3 * cellSize`. A corner is shared by four cells, so its jitter is the same whoever computes it: **border agreement for free**. Edges connect neighbouring corners; optional diagonals by `hash(edge) < p`. This is the Wang-tile idea expressed as shared-vertex hashes.
4. **Edges belong to the edge, not the cell**: road curvature along a border edge is seeded by `hash(min(cellA,cellB), max(...))`, so both tiles trace the identical polyline.
5. **Tensor fields only inside a district**, with its arterial polygon as a hard boundary field (Section 1.3 boundary basis) so organic streets terminate on shared arterials. Seeds come from the district hash. Never trace across a district border.
6. **Face seams**: lattice indices are converted to the neighbour face's (i,j) before hashing for corners on a cube edge, so corners on seams have one canonical id. Cube-sphere distortion is at most ~1.4× area at corners with tangent-adjusted mapping; keep street widths in metres, not UV.
7. **Density from closed-form fields**: `density(p) = Σ_centres w·exp(−|p−c|²/σ²) × coastMask × slopeMask`, centres from sector hashes in the 3×3 neighbourhood. A planet-wide city (ArcCorp-style, Part 2) sets the base density > 0 everywhere and adds peaks.
8. **Coarse-to-fine determinism**: a coarse tile (orbit) must agree with fine tiles. Derive the far-field height texture from the same lot hashes: `h_far(cell) = mean of building heights` computed analytically from zoning (not by generating every building). Accept small mismatch, hidden by the cross-fade.

```
tileContent(face,L,i,j):
  district = districtOf(cell)                  // pure function
  arterials = latticeEdges(district.corners)   // shared hashes
  if L >= L_streets: streets = traceTensor(district, seed=hash(district.id))
                     blocks = polygons(arterials ∪ streets) ∩ tileRect
                     lots = parcels(blocks) ; buildings = cga(lot, hash(lot.id))
  return clipToTile(...)  // generate whole district, keep what overlaps the tile; cache per district
```

Cache unit = district (5 km), not render tile. A render tile asks its 1 to 4 overlapping districts.

---

## Part 2. How shipped work did it

### Marvel's Spider-Man (Insomniac, 2018)

- Manhattan was authored with procedural tools on a hand-marked layout; GDC 2019 open-world pipeline talk by David Santiago covers how each procedural system was built for iteration and dependency ([Game Developer](https://gamedeveloper.com/programming/video-procedurally-creating-manhattan-for-i-marvel-s-spider-man-i-), [GDC Vault](https://gdcvault.com/play/1026496)). Elan Ruskin's technical postmortem: asset counts, streaming, lighting, fitting NYC on a Blu-ray, living-city systems built from simple beginnings ([80.lv](https://80.lv/articles/marvels-spider-man-a-technical-postmortem)).
- Procedural lighting tools talk ([Gamasutra](https://gamasutra.com/programming/video-dive-into-i-marvel-s-spider-man-i-procedural-lighting-tools)); later Houdini talks on Miles Morales / Rift Apart and Spider-Man 2 ([GDC Vault](https://gdcvault.com/play/1027521/Procedural-Systems-for-Marvel-s), [GDC 2024](https://schedule.gdconf.com/session/marvels-spider-man-2-10-years-of-procedural-content-creation/900288)).
- Windows show rooms that are not there: interior mapping; van Dongen notes Spider-Man made the technique famous, though Insomniac's exact variant is not public ([van Dongen](https://gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry), [Automaton](https://automaton-media.com/en/?p=23558)).

### The Matrix Awakens / City Sample (Epic, 2021-22)

- Numbers: **7,000 buildings** of thousands of assets; **45,073 parked cars** (38,146 drivable); **17,000 traffic vehicles**; **35,000 MetaHuman pedestrians**; **27,848 lamp posts**; **260 km of roads**, 512 km of sidewalk, 1,248 intersections, **15.79 km²**; ~10 million asset instances ([GamingBolt](https://gamingbolt.com/?p=502630)). The City Sample Buildings pack has 2,000+ modules ([Digital Production](https://digitalproduction.com/2022/04/12/mit-diesem-download-paket-in-die-matrix-abtauchen/)).
- Pipeline: Houdini City Layout node takes a city outline, arterial splines, zone curves (height, falloff); controls road density and angle; lot processor sets lot size and setbacks; buildings tab sets style, height, size; PDG parallelises building generation; export is Alembic point clouds ([Epic Houdini quick start](https://dev.epicgames.com/documentation/unreal-engine/city-sample-quick-start-for-generating-a-city-and-freeway-using-houdini)).
- In engine: every static mesh is Nanite with no LODs; each building is hundreds of instances made by a Rule Processor from point clouds; custom geometry only for collision, freeway deck, decals, non-rectangular roofs; World Partition grid streaming; lighting = sun + sky + **emissive materials** only via Lumen; Virtual Shadow Maps instead of cascades; distant crowd = vertex-animated static meshes; Mass AI traffic from Houdini ZoneGraph; native 4K 57.5 ms, 1080p→4K TSR 33.4 ms on recommended RTX 2080-class ([Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration)).
- Lesson for WebGL: the **pipeline** (outline → arterials → zones → lots → grammar → instance points) transfers; Nanite, Lumen and VSM do not.

### Cyberpunk 2077 Night City

- Built almost entirely **by hand**, with visual styles encoded as historical "time layers" ([80.lv](https://80.lv/articles/interview-how-cyberpunk-2077-s-night-city-was-built-almost-entirely-by-hand/)); vertical megabuildings and many ways up and down ([PC Gamer](https://pcgamer.com/cyberpunk-2077-interview-we-wanted-to-test-ourselves-as-a-studio-to-make-a-game-so-different-than-the-witcher), [Wccftech](https://wccftech.com/cyberpunk-2077-has-lots-of-ways-to-go-up-and-down-as-cdpr-really-took-advantage-of-verticality/)); megabuildings used modular exterior/interior kits ([Olborski, ArtStation](https://krzysztofolborski.artstation.com/projects/WmWPDQ)). Lesson: art direction by layered districts; a procedural city needs the same layered "eras" as grammar styles.

### Ubisoft: Watch Dogs, AC Unity, AC Syndicate, Wildlands

- Watch Dogs: Legion's London tools are procedural mostly for population and characters ([Ubisoft News](https://news.ubisoft.com/en-us/article/4po3S9Pwp1YcgBmGPmQxAh/watch-dogs-legion-the-tools-that-built-london)). AC Syndicate's toolset generated road meshes, placed buildings and dressed sidewalks ([GDC Vault](https://gdcvault.com/play/1023305/contactUs)). Wildlands used Houdini road and settlement builders ([80.lv](https://80.lv/articles/procedural-technology-in-ghost-recon-wildlands/)).
- AC Unity: crowds of 5,000+ on screen versus 200 before; only the ~100 nearest get full animation; AI LOD "recycling" for persistent NPCs; 1 in 4 buildings has a real interior ([GDC Vault](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s), [Game Informer](https://gameinformer.com/b/features/archive/2014/08/25/watch-the-largest-crowd-assembled-in-assassins-creed-unity), [TechRadar](https://techradar.com/news/gaming/inside-assassin-s-creed-unity-ubisoft-s-leap-of-faith-1268435/2)). Lesson: LOD by **behaviour** as well as mesh.

### Microsoft Flight Simulator 2020 / 2024

- Blackshark.ai reconstructed ~**1.5 billion buildings** by finding footprints in 2D imagery (a vision task), estimating floors, then placing windows and night lights procedurally; runs on Azure; errors in height accepted ([TechCrunch](https://techcrunch.com/2020/08/17/meet-the-startup-that-helped-microsoft-build-the-world-of-flight-simulator), [Air & Space](https://www.airspacemag.com/flight-today/flight-box-180977303)).
- 2024: photogrammetry in 500+ cities and 100,000+ km² streamed; elsewhere procedural buildings from a preset library of buildings and textures; community reports visible LOD transitions over photogrammetry ([FlyAwaySim](https://flyawaysimulation.com/ask/answers/msfs-2024-photogrammetry-cities-areas/), [MSFS forum](https://forums.flightsimulator.com/t/massive-lod-changes-visible-on-ground-when-flying-over-photogrammetry-areas/738065)). Lesson: footprint + height + facade library is enough to read as a real city from 1 km up; night lights come from the same building data.

### Star Citizen: ArcCorp

- Planet Tech v3 ("Procedural Cities") added city tools to planet tech; shipped across Alpha 3.3 and 3.5; ArcCorp is a planet-spanning city with the Area18 landing zone and NPC traffic ([The Impound wiki](https://theimpound.com/blogs/star-citizen-wiki/planet-tech-v3), [StarCitizen.tools](https://starcitizen.tools/ArcCorp_(planet))). A City Builder tool makes "massive cities in seconds"; a Layout Editor builds interiors from room flowcharts ([Player.One CitizenCon 2017](https://www.player.one/star-citizen-citizencon-2017-recap-pioneer-procedural-cities-121224)). Players may land only at designated zones and airspace, through ATC ([Game Informer](https://gameinformer.com/b/news/archive/2017/10/30/star-citizen-unveils-earth-sized-city-planet.aspx)). PlanetTech v4 (CitizenCon 2019) chose terrain by temperature and humidity ([GameStar](https://www.gamestar.de/artikel/star-citizen-planettech-v4,3350751.html)).
- Lesson: a planet-wide city works by **repeating tiled city blocks everywhere** and spending hand-made detail only at a few landing zones; **no-fly / no-low-flight** rules bound how close the camera gets to generic tiles. We should consider the same: the street-level budget is spent in designated districts.

### Cities: Skylines II (cautionary)

- Characters shipped **without LODs**; the developer confirmed missing LODs hurt performance; analysis found far too much geometry for lack of culling and LOD variants; a hotfix made LOD independent of render resolution ([PC Gamer](https://www.pcgamer.com/cities-skyline-2-dev-says-yes-our-characters-have-teeth-no-the-characters-teeth-are-not-affecting-performance), [Tom's Hardware](https://www.tomshardware.com/pc-components/gpus/cities-skylines-2-performance-autopsy-highlights-massive-optimization-failures)). Lesson: every generated asset gets its LOD chain at generation time, and a CI budget fails the build without it.

### GTA V and distant light

- Distant lights are quads with a 32×32 texture, heavily batched and instanced; distant cars are reduced to two headlights; a several-km² hillside is one 2,500-triangle draw; several city blocks are one low-poly draw; cubemaps render the low-poly world ([Courrèges, GTA V study part 2](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/)).
- The "LOD lights" list has a hard cap; modders report 6,144 as the default visible limit and flicker/pop when exceeded in dense areas ([gta5-mods LodLightLimitPatch](https://www.gta5-mods.com/misc/lodlightlimitpatch); community finding). Lesson: our light field must not have a cap that pops; aggregate instead (Part 3.4).

---

## Part 3. Rendering a city at scale in three.js

Budget numbers below for WebGL2 at 60 fps are our estimates from three.js practice **(est.)**: integrated GPU (Intel Iris Xe / Apple M1-class at 1080p): ~150-300 draw calls, 1-3 M triangles, ~1.5 GB texture memory at most; discrete RTX-class at 1440p-4K: 1,000-3,000 draws, 10-30 M triangles.

### 3.1 InstancedMesh, BatchedMesh, merged kits

- `InstancedMesh`: one geometry, N transforms, one draw. Per-instance data via `instanceMatrix`, `instanceColor`, or extra `InstancedBufferAttribute`s (hash, height, style id). Best for a modular kit: one draw per kit piece per LOD.
- `BatchedMesh`: many geometries in one buffer, drawn with `WEBGL_multi_draw` (one call submits many ranges); per-instance matrices in a data texture; falls back to a slower path without the extension ([three.js docs](https://threejs.org/docs/pages/BatchedMesh.html), [MDN](https://developer.mozilla.org/docs/Web/API/WEBGL_multi_draw), [Khronos](https://registry.khronos.org/webgl/extensions/WEBGL_multi_draw)). Per-instance custom data needs your own DataTexture keyed by instance id ([three.js forum](https://discourse.threejs.org/t/how-can-i-use-datatexture-for-batchedmesh-to-access-per-instance-data-in-shader/72996.md)); per-instance CPU culling can be the bottleneck ([forum](https://discourse.threejs.org/t/why-did-the-performance-worsen-significantly-when-i-used-multidrawinstances-in-batchedmesh/78581)). Extensions: [batched-mesh-extensions](https://github.com/agargaro/batched-mesh-extensions/) (BVH culling, LOD).
- **Merged static tile**: for districts beyond ~1 km, bake all building shells of a tile into one geometry with per-vertex building id. One draw, zero per-object CPU. Rebuild in a worker.
- Integrated GPU rule: **draws per tile ≤ 4**, tiles visible ≤ ~60 **(est.)**.

### 3.2 HLOD, impostors, far-field relief

- **HLOD**: a parent node replaces its children with one merged simplified mesh plus a baked atlas (GTA's "several blocks in one draw" is the same idea, [Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/)). Our quadtree is the HLOD tree.
- **Octahedral impostors** (Brucks, Epic, used in Fortnite): capture N×N views on a (hemi)octahedron, blend the 3 nearest frames, optional depth for parallax ([Brucks, shaderbits](https://shaderbits.com/blog/octahedral-impostors), [Zucconi](https://www.alanzucconi.com/2018/08/25/shader-showcase-saturday-7/), [three.js port](https://discourse.threejs.org/t/octahedral-impostors-for-three-js/80318)). Good for **landmark** towers (one atlas each), wasteful for 10⁶ generic buildings: atlas memory scales with unique buildings.
- **Relief far field** (our recommendation for 2-60 km): one height texture per tile (building heights, 2-8 m texels) plus albedo/emission textures; render the tile's top surface as a terrain mesh and use **parallax occlusion / relief mapping** (ray march the height field in tangent space, 8-32 steps, binary refine 4-6 steps) so towers occlude each other at grazing angles. Cost: 1 draw per tile, ~20-40 texture fetches per pixel; fine on integrated GPU at reduced steps. Silhouettes are flat at grazing angles; fix by extruding a coarse "prism" mesh (one box per block) and relief-mapping its sides.
- Atlas baking: in a worker or offscreen render, rasterise the lot plan into height/albedo/emission at tile creation; store in KTX2 cache.

### 3.3 Interior mapping (van Dongen 2008)

Origin and description ([van Dongen](https://gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry), [blog](https://joostdevblog.blogspot.com/2018/09/interior-mapping-real-rooms-without.html)); SimCity 2013 used one atlas texture and rooms of varying depth (Willmott, via [Zucconi](https://www.alanzucconi.com/?p=10105)); Unreal ships `InteriorCubemap`; non-uniform rooms need UV scale plus inverse scale on the camera vector ([UE forum](https://forums.unrealengine.com/t/using-textures-on-the-new-interiorcubemap-mf/78464), [UDK gem](https://docs.unrealengine.com/udk/Three/DevelopmentKitGemsInteriorMapping.html)). Unigine and Dagor ship nodes too ([Unigine](https://developer.unigine.com/docs/latest/content/materials/graph/node_library/misc/interior_mapping_cubemap), [Dagor](https://gaijinentertainment.github.io/DagorEngine/assets/shaders/rendinst_interior_mapping.html)).

Box-intersection form (one room = unit box, facade at z=0, interior along +z):

```glsl
// uvFacade: facade UV in metres / room size -> room cell coords
// vT: view direction in facade tangent space, pointing INTO the building (vT.z > 0)
vec3 roomInterior(vec2 uvRooms, vec3 vT, float depth, float roomHash) {
  vec2 cell  = floor(uvRooms);
  vec3 p     = vec3(fract(uvRooms), 0.0);          // entry point on facade
  vec3 d     = vT / vec3(1.0, 1.0, depth);          // scale so room is a unit cube
  vec3 boxHi = step(vec3(0.0), d);                  // far plane on each axis: 0 or 1
  vec3 t     = (boxHi - p) / d;                     // distance to each far plane
  float tHit = min(min(t.x, t.y), t.z);
  vec3 hit   = p + d * tHit;                        // in [0,1]^3
  // cubemap variant: direction from room centre
  vec3 dir = hit * 2.0 - 1.0;                       // [-1,1]^3
  // atlas variant: which plane was hit
  //   t.z==tHit -> back wall, uv = hit.xy
  //   t.x==tHit -> side wall, uv = hit.zy ; t.y==tHit -> floor/ceiling, uv = hit.xz
  float lit = step(roomHash, litFraction);           // hash per (building, cell)
  vec3 col = textureCube(rooms[int(roomHash*8.)], dir).rgb; // or atlas lookup
  float blind = smoothstep(0.0, 0.05, p.y - blindsHeight(roomHash)); // blinds layer in front
  return mix(col * mix(ambient, lampLum, lit), blindsCol, blind);
}
```

- Cost: ~15 ALU ops plus 1-2 texture fetches per window pixel; flat furniture card at mid-depth adds one plane test and one fetch ([van Dongen](https://gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry)). Fine on integrated GPU when limited to the ~500 m nearest band.
- Per-window state from `h = hash(buildingId, cell)`: room style index, lit (h < litFraction(t)), curtain height, lamp colour temperature (2700-4000 K). `litFraction(t)` by time of night: e.g. 0.6 at 19:00, 0.35 at 23:00, 0.08 at 03:00, office towers falling faster than residential **(est.)**.
- Beyond ~500 m the room parallax is sub-pixel: replace by the aggregate window term (3.4).

### 3.4 Emissive windows at distance: energy-conserving aggregation

Goal: a tower at 20 km emits the same total light as at 200 m; no sparkle, no dimming.

- Analytic filtering: the window pattern is a box function in facade UV. Compute the pixel footprint `w = fwidth(uvWindows)` and fade from the pattern to its **mean** as w approaches the period:
```glsl
vec2 w = fwidth(uvW);                       // windows per pixel
float pattern = windowMask(uvW) * lit(uvW);  // exact, near
float meanE  = windowAreaRatio * litFraction; // what the pattern averages to
float k = smoothstep(0.25, 0.75, max(w.x, w.y));
float E = mix(pattern, meanE, k);            // energy conserved by construction
```
  This is the procedural equivalent of a correct mip; a box-filtered integral of the window mask (clamped `fract` integral) is the exact form. Fragment-shader antialiasing with `fwidth` is the standard approach ([Inigo Quilez, filtering procedurals](https://iquilezles.org/articles/filtering/)).
- Mean must use the **same hash statistics** as the near field: lit fraction per floor band, colour temperature mean. Precompute per building `(ΣE, mean colour)` at generation and store per instance.
- Beyond ~5 km, one tower is < 10 px: emit one **point sprite per building** (or per block) with intensity = `ΣE × facade area visible / distance²` handled by physically sized sprites, HDR, additive. This is GTA's LOD lights without a cap: sprites come from the tile's building list on the GPU, not a CPU-visible list ([Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/)).
- Beyond ~60 km, sprites go into the tile's emission texture; at orbit, the city is an emission map on the planet (MSFS places night lights from building data the same way, [TechCrunch](https://techcrunch.com/2020/08/17/meet-the-startup-that-helped-microsoft-build-the-world-of-flight-simulator)).
- Bloom: threshold in scene-linear HDR at ~1-2× the adapted white, soft knee; never threshold the LDR image, or distant aggregated light falls below threshold and the city dims.

### 3.5 Glass facades and the sky

- Fresnel (Schlick, F0 ≈ 0.04 for clear glass, higher for coated) makes a tower at grazing view a near-mirror; most of a skyline is seen at grazing angles, so glass towers read as **sky-coloured** by day. Reflections from a **PMREM** env map of the procedural sky ([three.js PMREMGenerator](https://threejs.org/docs/#api/en/extras/PMREMGenerator)), regenerated when sun moves (~1-3 ms, amortise over frames **(est.)**).
- Street canyons: **box-projected** cubemaps (parallax-corrected) per block, the box = street canyon; probes rendered from the low-poly city (GTA renders cubemaps from the low-poly world, [Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/)). Cheap alternative: reflect a "mirror city" by ray marching the height field for 8-16 steps in the reflected direction, sky if no hit.
- SSR: full-screen pass, 16-64 steps; Ultra only. Integrated GPU: PMREM + per-building roughness/tint variation + fake mullion grid.

### 3.6 Atmosphere between towers

- Aerial perspective: precomputed scattering LUTs (Bruneton, [paper](https://inria.hal.science/inria-00288758/document); Hillaire 2020 [sky/atmosphere LUTs](https://sebh.github.io/publications/egsr2020.pdf)) applied per pixel by distance; a 32×32×32 froxel aerial-perspective LUT costs well under 1 ms.
- Height fog: analytic exponential `∫ exp(−h/H)` along the ray, closed form; add a canyon term that thickens fog below the local mean roof height (sample the city height texture).
- God rays: screen-space radial blur from the sun position masked by depth (one 1/4-res pass); or shadow-map-sampled 8-16 step march in the fog on Ultra.

### 3.7 Traffic as moving light

- Store road splines (or straight segments) per tile in a texture: start, end, lanes, direction. A single instanced quad strip per road draws streaks; the fragment shader computes `phase = fract((s − speed·t)/spacing + hash(lane))`, gives a short gaussian blob per car, **white** for lanes towards the camera's side heading and **red** for the opposite direction (sign of road tangent · lane direction), headlights only when `dot(view, laneDir) < 0` ([GTA reduces distant cars to headlights](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/)). Zero CPU per vehicle. Skylanes for flying traffic use the same shader on 3D splines.
- Near the camera (< 300 m) spawn real instanced vehicles in the lanes whose phases match the streaks (same hash), so cars do not pop.

### 3.8 Avoiding repetition

- Per-instance hash drives: albedo tint (±8% hue, ±15% value), dirt amount, window-frame colour, lit pattern, blinds, signage index.
- Trim sheets + texture arrays (`DataArrayTexture`/KTX2 arrays) so a whole kit is one material.
- Stochastic tiling: Heitz-Neyret histogram-preserving blending, 3 fetches per pixel on a triangle lattice ([HAL](https://hal.archives-ouvertes.fr/LJK/hal-01824773v1)); Mikkelsen's hex-tiling drops histogram precomputation, samples the source texture 3 times with variance-preserving blend, rotates normals per tile ([JCGT 11(3)](https://jcgt.org/published/0011/03/05/paper.pdf), [demo](https://github.com/mmikk/hextile-demo)). Use on concrete, asphalt, roof gravel; never on window grids (breaks alignment).
- Wear by cause (shader terms on facade UV and world normal): rain streaks below ledges = `ledgeMask(y above) × noise(x) × exp(−Δy/L)`; soot near vents/roof edges; AO-driven grime from the baked block AO; sun bleaching = desaturate by `max(0, dot(n, sunAvgDir))`; ground splash band 0-0.5 m.

### 3.9 Shadows across a city

- Cascaded shadow maps: 3-4 cascades cover ~1-2 km well; beyond that texel size exceeds tower width. Virtual shadow maps are Unreal's answer ([Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration)), not available in WebGL.
- Far field: **height-field shadows**: for each texel of the city height texture march toward the sun (8-32 steps, horizon-angle early out) and store a shadow mask; recompute when the sun moves > ~0.5° (one 512² compute-like pass per tile, amortised). Cost per frame ≈ 0.
- AO: horizon-based AO on the height field (8 directions × 8 steps) baked per tile gives canyon darkening; multiply into ambient and sky reflection.

### 3.10 Textures and aliasing

- KTX2 + Basis Universal via `KTX2Loader` ([three.js docs](https://threejs.org/docs/#examples/en/loaders/KTX2Loader)): ETC1S for albedo/masks (~4-8× smaller downloads), UASTC for normals; transcodes to BC7/ASTC/ETC2 on device. Integrated budget: ~256-512 MB resident textures; Ultra: 2-4 GB **(est.)**.
- Window-grid aliasing: analytic filtering (3.4), mip bias ≤ 0 on facade atlases, specular anti-aliasing by widening roughness with normal variance (Toksvig / Kaplanyan-style `roughness² += k·(fwidth(n))²`), TAA or SMAA on Ultra; MSAA 4× costs bandwidth on integrated GPUs.

---

## What the site should take from it

1. **One city function, many resolutions.** A pure function `city(face, L, i, j) → content` on the cube-sphere, built from integer hashes; no global pass, no shared mutable state (Section 1.7).
2. **Hierarchy**: sector (~160 km: zoning, centres) → district (~5 km: Voronoi type, jittered arterial lattice) → block → lot → building.
3. **Arterials on shared-corner jittered lattices**; edge curvature seeded by the edge's two cells. Streets agree across tile and face borders by construction.
4. **Local streets by tensor fields inside each district** (grid / radial / boundary / height basis, `exp(−d r²)` blend, RK4 tracing, dsep from density: main 400, major 100, minor 20-40 m), bounded by the district's arterial polygon.
5. **Parcels by OBB split** (skeleton split for irregular blocks); roofs and setbacks from the straight skeleton.
6. **Buildings by a CGA-style split grammar** run in a Web Worker per district, output = instance lists into a kit of ~200-400 modules in 6-10 styles plus per-building attributes (height, style, hash, ΣE, mean colour).
7. **Cache per district**, generated on demand, LRU in memory, optional IndexedDB/KTX2 for baked tiles.
8. **Quadtree = HLOD tree.** Each node has: height/albedo/emission/shadow/AO textures; deeper nodes add prism blocks, then building shells, then kit instances.
9. **Orbit**: city is only an emission + albedo layer on the planet terrain shader; night lights from the same density field.
10. **60 km band**: tile relief mapping on the terrain mesh, baked height-field shadows and AO, emission texture.
11. **2-10 km band**: one prism mesh per tile (box per block or per building, merged), relief-mapped sides, aggregated window emission, one point sprite per building at night.
12. **0.3-2 km band**: merged building shells per tile (1-2 draws), facade shader with analytic window filtering, PMREM reflections, cascades for the nearest km.
13. **Street band (< 300-500 m)**: `InstancedMesh` per kit module (or `BatchedMesh` where multi-draw exists), interior mapping on windows, real vehicles, props via small WFC/grammar kits.
14. **Cross-fade** every band with dithered alpha over 10-20% of its range, keyed by tile, not object.
15. **Traffic as shader streaks** on road-segment textures at every band beyond 300 m; real cars near, same hashes.
16. **Atmosphere**: LUT sky and aerial perspective, exponential height fog with a canyon term from the height texture.
17. **Variation** by per-instance hash; trim sheets in texture arrays; hex-tiling on bulk materials; wear by cause.
18. **Landing zones**: hand-tuned or rule-forced hero districts with landmark impostors and more street detail; elsewhere camera minimum altitude near generic districts on Low.
19. **Budgets enforced in CI**: per tile triangle and draw caps, LOD chain required for every generated asset (the Cities: Skylines II lesson).
20. **WebGPU later**: move tracing/culling/height-field shadow baking to compute; keep the same data layout so WebGL2 stays the fallback.

### What is drawn at each distance

| view | content | technique | draws (est.) |
|---|---|---|---|
| Orbit (> 200 km) | city as colour and night light on planet | planet shader layer: albedo + emission textures from density field | 0 extra |
| ~60 km | district fabric, skyline relief, light fields | per-tile relief map (POM) on terrain, baked HF shadows/AO, emission texture, aerial perspective | 1 per tile |
| ~2 km | individual towers, streets as lines of light | merged prism/shell mesh per tile, analytic window emission, point sprite per building, traffic streak shader, PMREM glass | 2-4 per tile |
| Street (< 300 m) | modules, rooms behind windows, cars, props | InstancedMesh/BatchedMesh kits, interior mapping, cascaded shadows, box-projected probes, real vehicles | 50-150 total |

### Cost: Low (integrated GPU) vs Ultra (RTX-class), 60 fps target (est.)

| item | Low | Ultra |
|---|---|---|
| resolution / AA | 1080p × 0.75 scale, FXAA | 1440p-4K, TAA or MSAA 4× |
| draw calls | ≤ 250 | ≤ 2,500 |
| triangles | ≤ 2 M | ≤ 25 M |
| street band radius | 200 m | 600 m |
| interior mapping | 1 fetch, no furniture layer, ≤ 200 m | cubemap + furniture + blinds, ≤ 600 m |
| relief steps | 8 + 3 refine | 32 + 6 refine |
| shadows | 2 cascades × 1024², HF shadows beyond | 4 cascades × 2048², HF shadows beyond, contact shadows |
| reflections | PMREM only | PMREM + box-projected probes + SSR |
| fog / god rays | analytic fog, no rays | froxel aerial perspective, 1/4-res god rays |
| traffic | streaks only beyond 300 m, 50 real cars | streaks + 500 real cars |
| textures resident | ~400 MB KTX2 ETC1S | ~3 GB, UASTC normals |
| bloom | 4 mips, half res | 6 mips, full res |
