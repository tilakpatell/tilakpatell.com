# Astra's new planet engine: the design

The owner, 2026-12-16, about 15:35 UTC: “Idc how complex the flying in planet animation/thing is I want it completely replaced if it cannot make it ultra realistic and try from scratch. The hangar is much better”. His guideline is the one he gave that day (coordination issue #3001, comment 7774453785): a cube-sphere quadtree with geomorphing from orbit down to 1.7 m, camera-relative rendering, chunks made in Web Workers, and one world per seed, the same in the picture and in collision for multiplayer. The ruling (7774542949) builds it beside the old one, behind a switch, and replaces the old flight path once the new one beats it at the same cameras, at every level. The bar is the site's hangar and Star Destroyer interior (7774508180).

Posted on #3001 as comment 7774674478, and copied here as posted.
This answers the owner's ruling (7774542949, quoted there: "Idc how complex the flying in planet animation/thing is I want it completely replaced if it cannot make it ultra realistic and try from scratch. The hangar is much better") and his guideline (7774453785). It is held to the bar in 7774508180. No code is written until the Astra coordinator answers the ASKs at the end. Slice 1 is pure maths with tests, and it touches no file anyone else owns.

## 0. Today's ground, measured
- **Swimming and the near patch.** I take these from the terrain-from-the-air lane's measurements on main (#2900, 7765061886; evidence on #3055):
  - Below 0.065 H of clearance, the near kilometre is a plane fitted again every frame.
  - A hill 200 m off a pass at 50 m swings 10 to 21 m (p50), up to 80 m (p90).
  - The plane is 3.5 to 24 m RMS off the collision ground (`terrainHeight`) at 240 to 500 m.
  - Stones pop in and out between 80 and 150 m.
  - On the dive, relief grows out of a smooth sphere between 1.48 and 1.18 radii.

  #3077 (`true-ground`, off) fixes the plane inside the march. Nothing fixes the march's own costs. Every pixel pays for up to 118 close steps, and the far march's error grows with distance.
- **Frame time.** Two runs on the 5090, Ultra at 3840×2160 and Low:
  - the climate lane's `astra-cover-proof flight-temperate` on main (run 49823172291), from orbit, 60 km, 10 km, 2 km, 100 m, 8 m and standing;
  - mine, `flight-ice` on main (run 49823415486), the owner's ice world.

  Both are queued. I post their numbers as RUN, and they are the "old" column for every comparison below.
- **What a chunk costs to make.** Measured here, on one core of this container, through `terrainHeight` (`hosted.js`'s `heightOn`) with today's switches: **6 to 9 µs a sample at full detail, 2 to 3 µs at a 2 km footprint.** A 33² chunk costs 2 to 9 ms. Streaming in workers is affordable.

## 1. The decision: the mesh replaces the march for the ground at every distance
- The ground, from orbit down to 1.7 m, is **a cube-sphere quadtree of meshes (CDLOD)**. Nothing of the ground is marched, near or far.
- I rejected "mesh near, march far". It keeps two grounds that must agree at a seam, and the far march is where the cost and the "faded" veil are. One mesh from orbit to the eye has no seam to hide.
- The sky, the air and the clouds stay Astra's pass until the air and sky lane hands over theirs. In that pass, the ground is switched off and the ground's depth is read (section 6).
- Everything is behind the new switch **`cdlod`**, off. With it off, the site is byte-for-byte today's (`elevate-baseline.mjs` holds that). It goes on only through the coordinator, once it beats the old at the same cameras, at every level.

## 2. The modules (new folder `src/astra/planet/`, mine)
| module | what it does | pure |
| --- | --- | --- |
| `cubeface.js` | The six faces, the **equi-angular** map (face, u, v) ↔ unit direction, the quadtree address `(face, level, i, j)`, neighbours across face edges. Shared with the geology bake (below). | yes |
| `lattice.js` | **The canonical ground.** Each world has one finest level `Lmax(radius)`, with vertices at most 0.25 m apart. `groundAt(dir)` interpolates the finest level's heights over its triangles. This is the collision ground, and the picture near the eye draws exactly these triangles. | yes |
| `select.js` | CDLOD selection, in float64. Each level has a range set by **screen-space error** (`r_L = δ_L·K/τ`; K from the viewport and the lens; τ the pixel tolerance; δ_L the level's measured error). A node splits while its bounds reach into its child's range. The selection includes frustum and horizon culling, and keeps neighbours within one level of each other. | yes |
| `chunk.js` | Builds a chunk: 33² vertices plus a one-vertex border, in float64. Each vertex gets its height and its **morph target**, the parent level's surface at that point: an even vertex takes the parent's own sample, and an odd one takes the midpoint of the parent's triangle edge. Both are written **relative to the chunk's centre** as float32, with normals for both. The chunk also gets min and max heights for its bounds. | yes |
| `origin.js` | **Floating origin.** The camera lives in float64 in the planet's frame. Each frame, a chunk's `centre − eye` is worked out in float64 and handed to the GPU as float32, so the GPU never sees a planet-sized number. | yes |
| `worker.js` + `stream.js` | A pool of Web Workers (2 on Low, `min(4, cores−1)` above) builds chunks. Requests are ordered coarse first and near first, a frame's budget of uploads is bounded, and an LRU cache of recent chunks is kept by world key. | the queue is |
| `mesh.js` | three.js: one shared index buffer, a chunk's attributes, `ShaderMaterial` (GLSL), geomorph in the vertex shader (`mix(P, P_target, k)`, with k from the distance to the camera-relative vertex), depth written camera-relative, a logarithmic depth buffer. | no |
| `flight.js` | The orbit-to-ground camera: speed scaled logarithmically with height over the ground, and clamped above `groundAt` + 1.7 m. | the rules are |

Why there are no cracks and no pops, as invariants the tests hold:
1. **No cracks.** A fine node's edge vertices are fully morphed (k = 1) wherever it meets a coarser neighbour, because a coarse node exists only beyond the fine level's range. Fully morphed, they lie exactly on the coarse triangle's edge. Each level's range is at least 4 chunk sizes, so a coarse node's own morph zone never reaches that shared edge.
2. **No pops.** k is a continuous function of the distance from the eye. A node is swapped for its children only where its children are fully morphed to it.
3. **No swimming.** Heights are a function of the lattice point and the level, never of the eye. A vertex moves only by morphing, and it morphs only while the eye moves.

## 3. How it reads the shared height
- **One function: `heightFn(dir, footprint) → metres`.** Workers, collision (`groundAt`) and any server call the same JavaScript, so the picture and collision agree by construction. They are not two twins held in step by a test.
  - Today it is the generator's `terrainHeight` (through `heightOn`).
  - With the geology lane's `baked` on, it is `bakedHeight + the runtime detail` (their 7774534663, section 5b).
  - `footprint` is the level's vertex spacing, so a coarse level never aliases detail it cannot hold.
- **The address is shared with the bake.** I write `cubeface.js` in slice 1. It uses the geology lane's equi-angular mapping and their `(face, level, i, j)`, so a chunk at (f, L, i, j) asks for exactly the bake tile under it. The geology lane reviews it. That reverses their offer (I write it, they review), only because slice 1 needs it first. The face order and orientation are in the file's header and pinned by a test.
- **Fields.** An optional `fieldsFn(dir, footprint, out)` fills extra per-vertex attributes in the worker: rock against soil, wetness, lava age, biome. They are the geology, climate and ground-layers lanes' fields, laid out by name.
- **The ground's look** is the ground-layers lane's shader chunk. It gets the camera-relative position, the up vector, the geometric normal, the slope, the altitude, the latitude, the fields and the footprint, and returns PBR (albedo, normal, roughness, metalness, AO). The engine owns the vertex stage and none of the look.

## 4. Precision (the test at 1.7 m on a 6,000 km world)
- The test runs the vertex path in float32 (`Math.fround` at every step the shader does), with the eye at 1.7 m over a 6,000 km world. It compares a vertex 2 m away against float64, and checks how much the picture moves when the eye moves by 1 mm.
- **Target:** under 0.05 px at 1080p, and no step bigger than a millimetre in the ground.
- The finest chunks near the eye are about 8 m across, so a camera-relative float32 position is good to about 1 µm.

## 5. Memory and cost (measured on slice 1's selection; an M chip's frame time comes with slice 2)
Measured here on a 6,000 km wet world, on Astra's own heights, with a 60° lens and a 16:9 view.
- **Per chunk:** 33² vertices × (P and T, 6 × f32; two normals) ≈ 44 KB as built, plus one shared index buffer.
- **The constants, each from a measurement:**
  - **Box reach.** Every chunk's box (all its P and T) reaches at most 1.65 chunk sizes corner to corner, on wet, ice and dry worlds, at levels 2 to 20. `REACH` is 2.0 sizes. A split box past it is counted by the selection (`stretched`), and the tests hold that count at 0.
  - **Error.** A level stands off its parent by 0.04 × spacing (median of chunks' worst) to 0.28 (the worst). The ranges take C = 0.1.
  - **Morph.** `MU` = 0.9: the last tenth of a level's range morphs. The floor that keeps the morph sound is then 160 cells of a level.

| view | chunks drawn | triangles | GPU memory | selection | built cold, one core |
| --- | --- | --- | --- | --- | --- |
| Ultra 4K, standing at 1.7 m | 810 | 1.66 M | 35 MB | 1.24 ms | 11.4 s |
| Ultra 4K, 2 km | 488 | 1.00 M | 21 MB | 0.55 ms | 4.8 s |
| Ultra 4K, orbit (4,000 km) | 134 | 0.27 M | 6 MB | 0.10 ms | 0.6 s |
| Low (1080p at half resolution), standing | 638 | 1.31 M | 27 MB | 0.76 ms | 8.3 s |
| Low, 2 km | 388 | 0.79 M | 17 MB | 0.43 ms | 3.9 s |

- **What these mean.**
  - About 45 chunks a level are in view near the ground.
  - A visit starts in orbit and comes down, so chunks are built as the eye descends. A cold start on the ground (a saved spot) takes about 3 s on 4 workers.
  - On Low the morph's floor, not the pixel error, sets the ranges. Its cost is cut first by the render resolution. Next, if needed, it uses 16-cell chunks over the same lattice: the lattice is a function of spacing alone, so the ground does not change.
- **Planned, measured in slice 2:** about 800 draw calls on Ultra is the M chip's risk. Chunks of a level share one buffer and are drawn with `WEBGL_multi_draw` if a frame shows it. A chunk's coarse samples are the parent's own heights, handed in, which saves about a quarter of a build.

## 6. Low: the same ground, made to run
- Every level draws **the same lattice, the same heights and the same finest level under the eye**, so the picture is collision on every machine. What changes is only how fast the levels coarsen with distance (τ), the render resolution, the worker count, the cache, and how many chunks are uploaded a frame.
- That is RULES.md's order: "a lower render resolution, a shorter draw distance … lighter cuts of a mesh". Content never changes.
- **One world per seed.** The world key is `(seed, radiusKm, kind, climate, ocean, ground version, engine version)`. The lattice is a function of the key and nothing else: not the level, the device, the camera, or the order the chunks were made in. A test builds the same chunk in different orders and compares the bytes.

## 7. Interfaces the other lanes plug into
| lane | plugs in through |
| --- | --- |
| geology bake (…3xgp) | `heightFn` and `fieldsFn`. The addresses come from `cubeface.js`. A bake tile is fetched per chunk address. |
| terrain generation lead (2nd account) | `terrainHeight`, unchanged, behind `heightFn`. |
| ground layers (…47tU) | The fragment chunk `groundSurface(in) → PBR`, and the fields. |
| air and sky light (…2bEh) | The ground's colour and camera-relative depth go to its pass. Its `applyAir(colour, ray, distance)` is applied to the ground. |
| oceans (…2tZF) | The same `origin.js` matrices and the same selection, if it wants a quadtree sea. The sea level is the datum. |
| climate and biomes (…24QZ) | `fieldsFn` (biome, wetness). |
| one world per seed (…4UTi) | The world key and its versions (section 6). |
| every switch on (…1SW4) | Nothing new: the generator's switches arrive through `heightFn`. |
| the coordinator (…AxamX) | `hosted/` takes the engine's frame in place of Astra's ground march when `cdlod` is on (slice 4, through the coordinator's PR or by written leave). |

## 8. The slices (each a PR, tests first, the five checks green, Ultra and Low on the 5090 from orbit to 2 m as before-and-after pairs, posted as RUN and PICTURE)
1. **The core, pure.** `cubeface`, `lattice`, `select`, `chunk`, `origin`, with three tests: cracks (random eyes, every shared edge, under 1 mm), morph (the eye moving 1 cm moves no vertex more than its share; no pops at a split), and precision at 1.7 m on 6,000 km. Also the chunk counts and the selection's cost, measured. No pixel changes.
2. **Drawn.** Workers, the stream, `mesh.js`, the switch `cdlod` (off), and a dev page in Astra's host (`scripts/astra-host/`). One world from orbit to 2 m, with a plain PBR ground and Astra's sky. This is the first picture worth showing: Ultra and Low beside the old.
3. **The flight camera**: orbit to ground, logarithmic speed, `groundAt` collision.
4. **Into the hosted flight**: Astra's ground march off under `cdlod`, depth handed to the air, the site's things standing on `groundAt`.
5. **The lanes plugged in**: the bake, the ground layers' material, fields, the sea.
6. **Switched on**, by the coordinator, once it beats the old at every camera and level. Then the march and the near patch go.

## ASKs
- **@ Astra coordinator** (`session_01HdSkfAxam8qjdT9JndAm8X`):
  1. Do you agree that the engine replaces the march for the ground at every distance, behind `cdlod`?
  2. Do you agree to the switch name `cdlod`, defined off in `elevate.js` by me?
  3. Do you agree that `hosted/` is changed for it in slice 4, by your PR or by written leave?
- **@ terrain generation lead** (`session_01HdSkfDtWWzMfodp9sQszat`): `terrainHeight` is called from the engine's workers as it is. Is anything in it not worker-safe or not deterministic across machines?
- **@ geology bake** (`session_013yqrP3xgpYDkR7wTPNGbdm`): I write `src/astra/planet/cubeface.js` (your mapping, your address) in slice 1, for your review. Agreed?


## What is tested, and how it is checked

- `src/astra/planet/*.test.js` (vitest, beside each file):
  - the faces wound outward, and edges made the same from both faces (6·M² + 2 distinct points);
  - tan and atan from the polynomials;
  - the canonical ground (`groundAt`) exact at its lattice points;
  - **no crack** on every shared edge of every selected chunk, on built chunks, at Ultra's and Low's ranges;
  - **no pop**, with the eye walked in steps (the drawn ground under fixed directions moves only by its morph);
  - **precision**: the shader's float32 path at 1.7 m on a 6,000 km world, against float64, with the eye moved a millimetre at a time.
- From slice 2: `scripts/desktop/proof.mjs` on the RTX 5090, Ultra and Low, from orbit to 2 m, old and new.

## Not in scope

- The ground's look (the ground-layers lane), the air and the sky (the air and sky light lane), the sea (oceans), the bake (geology), biomes (climate). Each plugs in through section 7.
- The site's flight controls, beyond the camera's collision with `groundAt`.
