# Photoreal space bodies, KTX2 VRAM pool and frame-budgeted shader warmup

Date: 2026-12-19

## What landed

- **Hapke airless moons (`src/astra/space/hapkeMoonNode.js`, `.test.js`)**:
  - Pure TSL (`three/tsl` + `three/webgpu`, zero raw GLSL) Hapke (1981/1993) photometry node graph (`hapkeBrdfNode`, `createHapkeMoonMaterial`, `createHapkeMoon`) with Lommel-Seeliger limb behaviour, shadow-hiding opposition surge, two-term Henyey-Greenstein particle phase, Chandrasekhar isotropic multiple-scattering approximation, dual-sun support (`N <= 2`), multi-octave procedural crater relief, and optional `albedoMap`/`normalMap`/`heightMap` texture hooks.
  - Five presets (`lunar`, `mare`, `icy`, `regolith`, `volcanic`) with matching pure CPU twins (`hgPhase`, `hapkePhase`, `chandrasekharH`, `hapkeReflectance`, `craterProfile`).
- **Mie-scattered planetary rings with analytic planet shadow (`src/astra/space/mieRingNode.js`, `.test.js`)**:
  - Pure TSL double-sided transparent ring shader (`createMieRingMaterial`, `createPlanetaryRing`) with radial-UV annulus geometry (`ringGeometryUV`), Saturn-like C/B/Cassini/A/Encke/F optical-depth bands (or `radialMap` texture override), dual-lobe Henyey-Greenstein forward/back-scattering plus opposition surge, Beer-Lambert grazing transmittance, dual-sun support, and analytic ray-sphere planet umbra/penumbra shadow.
- **Single-draw-call fractured asteroid field (`src/astra/space/asteroidField.js`, `.test.js`, `src/astra/space/index.js`)**:
  - Replaces multi-mesh belts with one `THREE.InstancedMesh` drawing a seeded planar-cleaved, Voronoi-fractured, creased polyhedron (`fracturedRockGeometry`) with optional `customGeometry` hook.
  - Interleaved per-instance attributes (`aTumble`, `aSeed`, `aMineral`, `aCenter`) stay within WebGPU's vertex-buffer limit and tumble purely on the GPU via `uTime` with Lommel-Seeliger diffuse, GGX metallic glints, and realistic dark mineral palettes (`silicate`, `carbonaceous`, `metallic`, `icy`).
- **KTX2 VRAM byte-budget pool (`src/astra/perf/ktx2VramPool.js`, `.test.js`)**:
  - Zero-dependency KTX2 v2 header parser (`parseKtx2Header`), format selector (`selectKtx2Format` reusing `src/lib/three/ktx2.js` formats), exact mip-chain byte estimator (`estimateTextureBytes`), and `createKtx2VramPool` with in-flight deduplication, pinned entries, strict LRU eviction, `loadProgressive` (`lowUrl -> highUrl` background swap), and savings telemetry.
- **Frame-budgeted async shader warmup (`src/astra/perf/warmFirstPacer.js`, `.test.js`, `src/astra/perf/index.js`)**:
  - Deterministic `shaderSignature` and `collectWarmTargets` deduplicating identical permutations before compiling, `createFramePacer` tracking bounded-window `p50`/`p95`/`p99`/hitch ratios, and `warmFirstPaced` adapting batch sizes to a per-slice `budgetMs` over `compileAsync` (with `compile` fallback, `AbortSignal`, and timeout safety).

## What was measured

- `npx vitest run src/astra/space/ src/astra/perf/`: 5 test files, 59/59 passed.
- `npx eslint src/astra/space/ src/astra/perf/`: 0 errors, 0 warnings.
- Headless Chromium proof on `nvidia / blackwell` (RTX 5090, `gal_83_site_photoreal_space_bodies_and_perf_before_after.png`, `2400×1600`):
  - Asteroid field: 2,000 fractured rocks (360,000 triangles) in 1 draw call with GPU-side tumble (down from 4 draw calls in the baseline belt).
  - KTX2 mip-chain VRAM (three 4K PBR maps, two 2K maps, one 1K map): `304.0 MB` RGBA8 -> `75.3 MB` BC7/ASTC/BC1 (`4.04×` smaller, 75% saved).
  - `warmFirstPaced` dedup & pacing: 48 duplicate-material meshes collapsed to `2` unique compiles (`46` skipped), `maxBatchMs = 0.6 ms` (`0` budget overruns), steady draw `p50 = 0.5 ms`, `p95 = 1.2 ms`, `p99 = 2.6 ms`, `0` hitches (cold first compile+draw was `143.0 ms`).
- Health & GLSL: `+0` raw GLSL sites (pure TSL), `0 KB` `client-json-kb`, every new module under 350 lines.
