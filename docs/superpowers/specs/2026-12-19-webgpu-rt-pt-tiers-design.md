# WebGPU 3-Tier Ray-Traced Reflections & Live Path Tracing (Waves 1–3)

Date: 2026-12-19
Scope: Wave 1 shared WebGPU core (`src/lib/three/`, `src/runtime/webgpu.js`, `src/runtime/browser.js`, `src/lib/video.js`) with zero-rewrite inheritance for Wave 2 (`/universe`, `/galaxy/*`, `/deathstar`, Star Destroyer) and Wave 3 (`/tatooine`). Wave 4 (`/hogwarts`, `/middle-earth`, `/c-137`, `/albuquerque`) is explicitly deferred.

## Goal

Close the live WebGPU vs Blender 5.2 Cycles parity gap with one shared, lazy-loaded 3-Tier architecture that preserves 60–120+ FPS gameplay, adds zero raw GLSL (`+0` `glsl-sites`), leaves WebGL2 fallbacks and initial JS chunks untouched, and keeps `createOptionalPathTracer` in `src/lib/three/webgpuParity.js` 100% backward-compatible.

## RTX 5090 Head-to-Head Engine Shootout

Measured on RTX 5090 (`three@0.187.0`, Playwright Chromium WebGPU D3D11, `take_place.py` guarded, 16 spp + OIDN small weights `rt_hdr_alb_nrm_small.tza`, Vite 8 net lazy chunk brotli sizes):

| Engine | Vader (36.7K tris, 800×810) | Naboo N-1 (51K tris, 1280×720) | ISD (807K tris, 1280×720) | Refit / Dynamic | Lazy Chunk (brotli) | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| `@pmndrs/reflections@0.1.0` (`rayTracing: true`) | **885 FPS** (`1.13 ms/f`), build `498 ms` | **1,367 FPS** (`0.73 ms/f`), build `517 ms` | **331.5 FPS** (`3.02 ms/f`), build `1,132 ms` | `7.3–13.1 ms` hero / `336 ms` ISD | `655.8 kB` (7 chunks) | **Tier 1 Winner** (real-time hybrid probes + SSR + RT fallback) |
| `@pmndrs/pathtracer@0.3.0` (`@pmndrs/raytracer@0.3.0` + `@pmndrs/bvh@0.1.5` + OIDN) | **`2.54 ms/spp`** (`40.6 ms` / 16 spp), OIDN `447.5 ms`, compile `19.3 s` | **`2.76 ms/spp`** (`44.1 ms` / 16 spp), OIDN `544.6 ms`, compile `19.0 s` | **`3.23 ms/spp`** (`51.7 ms` / 16 spp), OIDN `549.1 ms`, build `8.3 s` | `40.1 ms` GPU TLAS refit (807K tris) | `579.4 kB` (5 chunks) | **Tier 2 Winner (`?pt=live`)** & high-spp `?pt_backend=pmndrs` |
| `three-gpu-pathtracer@0.0.31` + `oidn-webgpu@0.7.1` | Build `135 ms`, OIDN `412 ms` | Build `173 ms`, OIDN `407 ms` | Build `1,151 ms`, `112.5 ms/spp` (shared GPU), OIDN `258 ms` | `18–28 ms` hero / `642 ms` ISD | **`145.3 kB`** (1 chunk) | **Tier 3 Default (`?pt=1` / `?pt=settle`)** — fastest cold start, smallest chunk, 100% native Three.js scene fidelity |
| `@meimu/mutracer@0.4.0` (OpenPBR 1.1 + TinyBVH WASM + bundled OIDN) | Build `123 ms`, `195.1 ms/spp` (incl. OIDN), `3,122 ms` total | Build `836 ms`, `188.1 ms/spp`, `3,010 ms` total | Build `1,228 ms`, `268.9 ms/spp`, atlas downscaled 57.1% | `19.9–23.5 ms` | `2,838.3 kB` (27 chunks) | **Not installed** (dominated on both ms/spp and 20× bundle weight) |

## Unified 3-Tier Architecture

1. **Tier 1 — Real-Time Gameplay & Flight (60–120+ FPS):**
   - Three.js `r187` `WebGPURenderer` + TSL (`SSGINode`, `GTAONode`, `TRAANode`, single-pass Blender 5.2 `AgX - Punchy` 33³ LUT in `public/luts/agx_punchy_33.cube`).
   - `src/lib/three/hybridReflections.js` (`createHybridReflections`) lazily loads `@pmndrs/reflections/three` with `rayTracing: true` on `ultra`/`high`, SSR+probes on `mid`, disabled on `low`/WebGL2, and automatic downgrade if device limits reject ray tracing.
   - `src/lib/three/webgpuParity.js` applies `applyHeroMaterialParity`, `smoothCreaseNormals`, `applyAnisotropy(16)`, `ensureRectAreaLightLTC`, and `createSaberAreaLights`.
2. **Tier 2 — Interactive Real-Time Path Tracing (`?pt=live` on RTX 5090 Ultra):**
   - `src/lib/three/livePathTracer.js` + `src/lib/three/pmndrsSceneBridge.js` lazily load `@pmndrs/pathtracer@0.3.0`, `@pmndrs/raytracer@0.3.0`, `@pmndrs/bvh@0.1.5`, and optional `@pmndrs/upscaler@0.6.2`.
   - Runs `mode: 'realtime'` 1-spp per-frame dispatches with ReSTIR DI (automatically guarding fuzz/thin-film lobes), `SceneTrees.create` GPU-refit TLAS/BLAS, and `nextFrame` motion reprojection.
3. **Tier 3 — Converged Cycles 1:1 / Auto-Refine on Camera Rest (`?pt=1`, `?pt=settle`, `?pt=<spp>`):**
   - Defaults to `three-gpu-pathtracer/webgpu` + `oidn-webgpu@0.7.1` (`public/oidn/rt_hdr_alb_nrm_small.tza`), or `?pt_backend=pmndrs` for ultra-fast high-spp studio runs (2.5–3.2 ms/spp + AOV albedo/normal OIDN).
   - Presents HDR output through a single-pass `RenderPipeline` (`outputColorTransform = false`) with Blender 5.2 `AgX - Punchy` 33³ LUT, `patchAtlasChurn`, per-frame `getSampleCountsAsync`, GPU-share fallback guard, and instant zero-stutter yield back to Tier-1 raster on camera or input motion.

## Zero-Rewrite Site-Wide Contract (Waves 1–3)

- `src/runtime/webgpu.js` raises `maxStorageBufferBindingSize` and `maxBufferSize` in `RAISED_LIMITS` so single-pass OIDN and GPU BVH run without tiling stalls, exposes `gfx.attachPathTracer(scene, camera, opts)` and `gfx.attachHybridReflections(scene, camera, opts)`, and automatically layers the lazy Tier-2/3 overlay onto `buildPostProcessing` and `buildLitPost` whenever `?pt=` is active (`opts.pathTracing !== false`).
- `src/runtime/browser.js` enables `trackTimestamp: true` on WebGPU when `?pt=` is present.
- `src/lib/video.js` adds the `pathTracing` choice (`off` | `settle` | `live` | `on`, defaulting to `settle` on Ultra and `off` on low/mid/high) in the `Lighting` group.
- **Wave 2 (`/universe`, `/galaxy/*`, `/deathstar`, Star Destroyer):** inherits `buildPostProcessing` / `buildLitPost` automatically on `?pt=` and calls `gfx.attachHybridReflections` / `applyHeroMaterialParity` / `createOptionalPathTracer` without rewriting render loops.
- **Wave 3 (`/tatooine`):** inherits `gfx.attachHybridReflections` and `gfx.attachPathTracer` over its floating-origin WebGPU scene with zero extra renderer or rAF loop.

## Star Wars Asset Parity Guarantees (Waves 1–3)

- **Alpha-cutout fur, foliage & wind-cloth (`alphaMode = 1`):** `src/lib/three/pmndrsSceneBridge.js` maps `alphaTest > 0` to `ALPHA_MODE.mask` (`1`) with exact `alphaCutoff`, packs separate `alphaMap` textures into the `baseColorTexture` alpha channel, and enables `doubleSided` / `thinWalled` so BF2017 Banthas, desert foliage, and wind-cloth capes never render as opaque black haircard blocks.
- **Skinned rigs & dynamic transforms:** `src/lib/three/livePathTracer.js` passes `{ renderer, deforming: true }` into `@pmndrs/bvh/three` `SceneTreesObject3DSync` (GPU `BvhPosePass` + `setPose` + `setDeformBounds`) and exposes `refitDynamic()` for moving 80k Sandcrawlers, Lambda/TIE/AT-ST craft, animated Banthas, and capes.
- **Emissive meshes & interior lights (ReSTIR DI + NEE):** `src/lib/three/pmndrsSceneBridge.js` extracts `emissiveMap` (`texturedEmitters: 'uniform'`), `DirectionalLight`, `PointLight`, `SpotLight`, and `RectAreaLight` for lightsabers, engine bars, Mos Eisley Cantina lanterns, and amber bar glow.
- **Multi-bounce ochre sand GI:** Preserves OpenPBR `baseDiffuseRoughness` (Oren-Nayar rough desert sand/sandstone), `chunkData: true` for large terrain + landmark geometry, and 6–8 bounce indirect transport with `clampIndirect: 12`.
