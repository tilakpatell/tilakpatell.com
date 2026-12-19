# oidn-webgpu

**Version** optional (`oidn-webgpu`, not in `package.json`; loaded lazily via Vite-ignored dynamic `import()`) · **Page owner** `src/lib/three/` · **Decision** none recorded

## What it is, and why it is here

`oidn-webgpu` runs Intel Open Image Denoise (OIDN) neural denoising directly on WebGPU compute queues so path-traced beauty, albedo and normal buffers reach film-clean smoothness around 16 spp instead of hundreds of samples. The site keeps it strictly optional so default WebGL 2 builds carry zero denoiser code or model weights, and missing packages or weight files fall back silently to undenoised accumulation or real-time rendering.

Without it, path-traced frames remain optional and undenoised when `three-gpu-pathtracer` is present, and real-time WebGPU/WebGL 2 rendering is unaffected.

## Where it is used

This package is not listed in `package.json` and has no row in the census table in `docs/stack/README.md`. All access goes through Vite-ignored dynamic imports in:

- `src/lib/three/webgpuParity.js` (`createOptionalPathTracer`): optionally loads `oidn-webgpu` only when `opts.denoise !== false` and either `opts.oidnWeightsUrl` or `opts.enableOidn` is provided, and catches missing modules or initialisation failures cleanly.

## How the site uses it

- Load `oidn-webgpu` only through `createOptionalPathTracer` in `src/lib/three/webgpuParity.js` with a caller-supplied `makeDenoiser(oidnMod, renderer)` adapter and weights URL.
- On WebGPU renderer creation for path-tracing sessions, pass adapter `maxStorageBufferBindingSize` and `maxBufferSize` in `requiredLimits` via `recommendedWebGPUOptions` in `src/lib/three/interiorPathTrace.js` so OIDN can denoise 1080p frames in a single submission instead of falling back to slow multi-tile execution.
- Prefer the `oidn-webgpu` 0.7 promise-based API (`loadDenoiser(url, { device, hdr: true })` and `unet.denoise({ color, albedo, normal }, { signal, progress })`) with `AbortController` cancellation whenever input interrupts refinement.

## What the site does not use, and why

- **Static imports or bundled model weights**: excluded to keep default client downloads lean and prevent errors when weights are not hosted locally.
- **Deprecated `oidn-webgpu` 0.6 `initUNetFromURL` calls**: replaced by the 0.7 `loadDenoiser` promise API when wiring a denoiser adapter.

## Rules

- Never import `oidn-webgpu` statically; keep it behind Vite-ignored dynamic imports inside `src/lib/three/webgpuParity.js`.
- Always fail soft (`denoiser = null`) when the package, weights URL or WebGPU device is unavailable (`src/lib/three/webgpuParity.test.js`).
- Dispose denoiser GPU resources and abort in-flight runs when leaving a room, switching ships or interrupting rest-refinement (nothing enforces the weights URL externally; verified via unit tests on mock handles).

## Upgrading

Not recorded; record the next install or upgrade here. After any upgrade, re-verify `loadDenoiser` and `unet.denoise` signatures and run `npx vitest run src/lib/three/webgpuParity.test.js`.

## Gotchas

- **Default WebGPU buffer limits force slow tiling**: WebGPU’s default 128 MiB storage buffer binding limit forces 1080p OIDN activations into ~15 tiles (multiple seconds). Requesting the adapter’s `maxStorageBufferBindingSize` and `maxBufferSize` enables single-submission denoising.
- **Abort on movement**: denoiser runs are asynchronous; wrap each invocation with an `AbortController` and ignore `AbortError` when the camera moves or combat starts.
- **Missing weights**: `createOptionalPathTracer` intentionally swallows load errors when `oidn-webgpu` or weights are absent so interiors never throw or log noisy startup errors.
