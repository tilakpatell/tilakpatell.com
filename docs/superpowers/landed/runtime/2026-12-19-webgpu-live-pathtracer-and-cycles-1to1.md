# Wave 1 Unified 3-Tier WebGPU Path Tracing & Hybrid Reflections Core

- **Date:** 2026-12-19
- **Branch:** `agy/webgpu-live-pathtracer-and-cycles-1to1`
- **Design & Shootout:** [WebGPU 3-Tier RT & Path Tracing design](../../specs/2026-12-19-webgpu-rt-pt-tiers-design.md)
- **Stack page:** [webgpu-pathtracing.md](../../../stack/webgpu-pathtracing.md)

## What landed

- Installed lazy-loaded WebGPU RT/PT stack (`three-gpu-pathtracer@0.0.31`, `oidn-webgpu@0.7.1`, `@pmndrs/pathtracer@0.3.0`, `@pmndrs/raytracer@0.3.0`, `@pmndrs/bvh@0.1.5`, `@pmndrs/reflections@0.1.0`, `@pmndrs/upscaler@0.6.2`) with `"overrides"` keeping `npm ci` conflict-free, plus staged `public/oidn/rt_hdr_alb_nrm_small.tza`.
- Added `src/lib/three/hybridReflections.js` (+ tests) wrapping `@pmndrs/reflections/three` for Tier-1 60–120+ FPS hybrid probes + SSR + WebGPU ray-traced reflections with automatic SSR downgrade and r187 clearcoat sanitization.
- Added `src/lib/three/livePathTracer.js`, `src/lib/three/pmndrsSceneBridge.js`, and `src/lib/three/directPathTracer.js` (+ tests) implementing Tier-2 (`?pt=live`, `@pmndrs/pathtracer` ReSTIR DI + `SceneTrees.create` GPU skinning/morph/TLAS refit) and Tier-3 (`?pt=1` / `?pt=settle`, `three-gpu-pathtracer/webgpu` or `?pt_backend=pmndrs` + `oidn-webgpu@0.7.1` + single-pass Blender 5.2 `AgX - Punchy` 33³ LUT + GPU-share fallback guard + instant zero-stutter yield on camera motion).
- Kept `createOptionalPathTracer` in `src/lib/three/webgpuParity.js` 100% backward-compatible while adding `createOidn07Denoiser`, `patchAtlasChurn`, `withPathTracerSafeScene`, `createSaberAreaLights`, `ensureRectAreaLightLTC`, and enhanced `applyHeroMaterialParity`.
- Wired `gfx.attachPathTracer`, `gfx.attachHybridReflections`, raised buffer limits, and zero-rewrite Tier-2/3 `buildPostProcessing` / `buildLitPost` overlay in `src/runtime/webgpu.js`, timestamp auto-enable in `src/runtime/browser.js`, and the `pathTracing` video setting in `src/lib/video.js`.
