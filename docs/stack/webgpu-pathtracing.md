# WebGPU Path Tracing & Hybrid Reflections

**Version** `three-gpu-pathtracer` ^0.0.31 · `oidn-webgpu` ^0.7.1 · `@pmndrs/pathtracer` ^0.3.0 · `@pmndrs/raytracer` ^0.3.0 · `@pmndrs/bvh` ^0.1.5 · `@pmndrs/reflections` ^0.1.0 · `@pmndrs/upscaler` ^0.6.2 (`package.json`, lazy dynamic imports) · **Page owner** `src/lib/three/` and `src/runtime/` · **Decision** [WebGPU 3-Tier RT & Path Tracing design](../superpowers/specs/2026-12-19-webgpu-rt-pt-tiers-design.md)

## What it is, and why it is here

This group supplies real-time WebGPU hybrid reflections (Tier 1, 60–120+ FPS), interactive WebGPU compute path tracing with ReSTIR DI and GPU-refit BVH (Tier 2, `?pt=live`), and converged Cycles-parity progressive path tracing with Intel Open Image Denoise on WebGPU (Tier 3, `?pt=1` / `?pt=settle`). Without these packages the site would be limited to screen-space approximations and offline Blender renders instead of live on-canvas ray-traced reflections and multi-bounce path tracing on WebGPU devices.

## Where it is used

- `src/lib/three/webgpuParity.js`: backward-compatible `createOptionalPathTracer` (used by Wave 1–3 callers and the Star Destroyer bay/tour lanes), `createOidn07Denoiser`, `patchAtlasChurn`, `loadAgxLut`, `agxLutNode`, `applyHeroMaterialParity`, and `createSaberAreaLights`.
- `src/lib/three/livePathTracer.js`: unified Tier-2 (`@pmndrs/pathtracer`, `@pmndrs/raytracer`, `@pmndrs/bvh`, optional `@pmndrs/upscaler`) and Tier-3 (`three-gpu-pathtracer/webgpu`, `oidn-webgpu`) frame-driven controller with single-pass Blender 5.2 `AgX - Punchy` 33³ LUT presentation and instant zero-stutter yield on camera motion.
- `src/lib/three/pmndrsSceneBridge.js`: Three.js `Scene` to `@pmndrs/raytracer` OpenPBR scene/texture/environment converter and RGB3-to-RGBA4 AOV packer for `oidn-webgpu`.
- `src/lib/three/directPathTracer.js`: zero-rewrite `?pt=` wrapper for full-screen WebGPU `'nodes'` worlds drawing directly through `renderer.render(scene, camera)`.
- `src/lib/three/hybridReflections.js`: Tier-1 `@pmndrs/reflections/three` lazy wrapper (`createHybridReflections`) with automatic SSR+probe downgrade and Three.js r187 clearcoat sanitization.
- `src/runtime/webgpu.js`: exposes `gfx.attachPathTracer`, `gfx.attachHybridReflections`, raised WebGPU buffer limits (`maxStorageBufferBindingSize`, `maxBufferSize`), and automatic Tier-2/3 overlay in `buildPostProcessing` and `buildLitPost`.

## How the site uses it

- Every package in this group is loaded exclusively via dynamic `import(...)` inside `src/lib/three/webgpuParity.js`, `src/lib/three/livePathTracer.js`, and `src/lib/three/hybridReflections.js` so initial page chunks and WebGL2 fallbacks pay zero download cost.
- Converged path-traced HDR buffers bypass renderer tone mapping (`RenderPipeline.outputColorTransform = false`) and run through a single-pass Blender 5.2 `AgX - Punchy` 33³ LUT (`agxLutNode` in `src/lib/three/webgpuParity.js`) to prevent double tone-mapping.
- `oidn-webgpu` loads the bundled small HDR+albedo+normal weights (`public/oidn/rt_hdr_alb_nrm_small.tza`, 641 kB) for single-pass WebGPU denoising when adapter limits are raised in `src/runtime/webgpu.js`.
- `package.json` sets `"overrides": { "@pmndrs/reflections": { "@pmndrs/raytracer": "$@pmndrs/raytracer" } }` so `@pmndrs/reflections@0.1.0` shares `@pmndrs/raytracer@0.3.0` (`BVH_LAYOUT_VERSION === 2`) cleanly under `npm ci`.

## What the site does not use, and why

- `three-gpu-pathtracer` WebGL2 entry (`three-gpu-pathtracer` root): only `three-gpu-pathtracer/webgpu` is imported because live path tracing targets WebGPU compute and WebGL2 keeps its existing raster path.
- `@meimu/mutracer`: evaluated in the RTX 5090 head-to-head shootout (see the design doc) and intentionally excluded from `package.json` because its 2.84 MB brotli / 27-chunk footprint and ~188–269 ms/spp pace are dominated by `three-gpu-pathtracer` (145 kB brotli, 135 ms cold start) and `@pmndrs/pathtracer` (579 kB brotli, 2.5–3.2 ms/spp).

## Rules

- Never statically import any package in this group from app shell, page routes, or WebGL2 modules; `src/runtime/shading.test.js` and the lazy-chunk build check keep initial bundles free of path-tracing code.
- Never allocate a second `WebGPURenderer` or a private `requestAnimationFrame` loop inside path-tracing or reflection wrappers; `scripts/health.mjs` (`renderers` and `loops` budgets) enforces this.
- Keep zero raw GLSL (`+0` `glsl-sites` budget in `scripts/health.mjs`); all presentation and LUT passes use `three/tsl`.
- Keep `createOptionalPathTracer` in `src/lib/three/webgpuParity.js` backward-compatible; verified by `src/lib/three/webgpuParity.test.js`.

## Upgrading

`npm install --save-prod <pkg>@<version>` (keeping the `@pmndrs/reflections` override in `package.json` aligned with `@pmndrs/raytracer`), then run `npm ci`, `npx vitest run src/lib/three/ src/runtime/webgpu.test.js docs/stack/stack.test.js scripts/stack-census.test.mjs`, `node scripts/health.mjs --check --skip build`, and `npm run build`. Added on 2026-12-19 alongside Three.js r187.

## Gotchas

- `three-gpu-pathtracer@0.0.31`: `patchAtlasChurn` in `src/lib/three/webgpuParity.js` patches `TextureAtlasManager._renderTextures` so camera moves do not leak GPU texture atlases; `WebGPUPathTracer.getSampleCountsAsync()` is required because `.samples` stays `0` on the WebGPU backend.
- `oidn-webgpu@0.7.1`: `rt_hdr_alb_nrm_small.tza` requires both `albedo` and `normal` RGBA Float32 inputs alongside `color`, and `PtAovs` from `@pmndrs/pathtracer` outputs 3-channel RGB/XYZ arrays that `rgb3ToRgba4` in `src/lib/three/pmndrsSceneBridge.js` pads to RGBA4.
- `@pmndrs/raytracer@0.3.0` and `@pmndrs/pathtracer@0.3.0`: texture inputs require `colorSpace: 'srgb' | 'linear'` (not boolean `srgb`), `sun.direction` is the light travel vector (`target - position`), `SceneTrees.create(device, ...)` and `trees.update(encoder)` / `kernel.reset(encoder)` require a `GPUCommandEncoder`, and ReSTIR DI currently rejects `sheenWeight > 0` (fuzz) and `thinFilmWeight > 0` (thin-film) lobes.
- `@pmndrs/reflections@0.1.0` on Three.js r187: assigning a `clearcoat` property onto a non-physical `MeshStandardMaterial` triggers `context.setupClearcoatNormal is not a function` in the TSL G-buffer; `sanitizeClearcoatMaterials` in `src/lib/three/hybridReflections.js` strips rogue properties before `Reflections.create`.
