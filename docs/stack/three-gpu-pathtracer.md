# three-gpu-pathtracer

**Version** optional (`three-gpu-pathtracer/webgpu`, not in `package.json`; loaded lazily via Vite-ignored dynamic `import()`) · **Page owner** `src/lib/three/` · **Decision** none recorded

## What it is, and why it is here

`three-gpu-pathtracer` provides a compute-based WebGPU path tracer (`WebGPUPathTracer`) that traces physically based light transport over Three.js scenes and node materials. The site keeps it strictly optional so default WebGL 2 bundles stay small and zero-error when WebGPU or the package is absent, while capable desktop WebGPU sessions can progressively rest-refine interiors and hull views up to 16 spp.

Without it, every world and interior continues to render through the real-time WebGPU/TSL or WebGL 2 raster path with zero behavioural change.

## Where it is used

This package is not listed in `package.json` and has no row in the census table in `docs/stack/README.md`. All access goes through Vite-ignored dynamic imports in:

- `src/lib/three/webgpuParity.js` (`createOptionalPathTracer`): lazy dynamic loader, default bounce/sample configuration, `patchAtlasChurn`, and clean `{ available: false, reason }` fallback.
- `src/runtime/imperial/capital/outside.js` (`enablePathTracer`): exterior Star Destroyer hull opt-in hook.
- `src/runtime/imperial/tour.js`, `src/components/cockpit/scene.js`, `src/components/universe/aboard/falconWalk.js` and `src/components/universe/ride/ride.js`: lazy opt-in interior and gunner-station rest-refine hooks through `createInteriorPathTracer`.

## How the site uses it

- Always enter through `createOptionalPathTracer` in `src/lib/three/webgpuParity.js` (or the shared rest-refine controller in `src/lib/three/interiorPathTrace.js`); never import `three-gpu-pathtracer/webgpu` statically.
- Keep `renderToCanvas: false`, `renderDelay: 0`, `fadeDuration: 0`, `maxBounces: 8`, `clampIndirect: 12`, and `minSamples: 1` / `maxSamples: 16` so converged beauty output can pass once through the site’s single-pass `AgX Punchy 33³` look LUT (`agxLutNode` with `outputColorTransform = false`) without double tone mapping.
- Apply `applyAnisotropy` and selective `smoothCreaseNormals` (skipping skinned rigs, pre-baked tangents and transparent/exterior panes) before tracing.
- Gate tracing behind the rest-refine state machine and GPU-share guard so movement, aiming, clicks, combat or GPU contention immediately drop back to real-time rendering.

## What the site does not use, and why

- **Static imports or forced startup loading**: excluded so default WebGL 2 visitors never download path-tracing code or fail when optional packages are missing.
- **Built-in canvas tone mapping (`renderToCanvas: true` by default)**: avoided because the site’s single-pass AgX Punchy display transform owns exposure and sRGB encoding.
- **Unmasked high-clearcoat presets on matte or brushed metals**: avoided to prevent specular wash; hero material presets apply selectively by material/object role.

## Rules

- Never import `three-gpu-pathtracer` statically; only Vite-ignored dynamic imports inside `src/lib/three/webgpuParity.js` (`src/lib/three/webgpuParity.test.js` checks fallback when absent).
- Fall back cleanly with `{ available: false, reason }` whenever `renderer.backend.isWebGPUBackend` is false or the package is unavailable (`src/lib/three/webgpuParity.test.js`).
- Drop back instantaneously to real-time rendering on camera, walk, aim, click or combat input, and back off when GPU frame time or samples/sec collapse (enforced by unit tests beside the rest-refine controller).
- Keep zero extra `requestAnimationFrame` loops and zero new raw GLSL shaders (`scripts/health.mjs --check --skip build`).

## Upgrading

Not recorded; record the next install or upgrade here. When testing a new `three-gpu-pathtracer` release on a WebGPU desktop, run `npx vitest run src/lib/three/webgpuParity.test.js` and re-verify `patchAtlasChurn` and `trackTimestamp` behaviour against the installed `three` version.

## Gotchas

- **`trackTimestamp: true` is required for `frameTime` budgets**: on `three` r187 there is no `GPUTimer` export, so `three-gpu-pathtracer@0.0.31` relies on WebGPU timestamp queries for adaptive budgets and `frameTime` reporting.
- **Texture atlas churn in `0.0.31`**: cloning node-graph textures bumps shared `Source.version`, causing per-frame atlas repacks unless entries are keyed by `source.uuid:colorSpace` (`patchAtlasChurn` in `src/lib/three/webgpuParity.js`).
- **GPU contention**: when a GPU is shared with other heavy work, sample cost can spike sharply; the rest-refine controller monitors frame time and sample rate and backs off automatically so interactive FPS remains smooth.
