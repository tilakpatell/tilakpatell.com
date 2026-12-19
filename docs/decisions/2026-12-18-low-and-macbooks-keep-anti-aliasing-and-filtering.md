# Low and MacBooks keep anti-aliasing and filtering

## Context

On 18 December 2026 the owner asked that low-quality MacBooks and weaker laptops “run perfect and look good and aliasing etc”. Three gaps hurt those machines specifically:

- `src/lib/video.js` still defaulted `aa` to `'off'` and `anisotropy` to `'1'` on Low, leaving node-renderer worlds with jagged 1× pixels upscaled across 2× Retina displays and smeared, shimmering oblique floors and hulls.
- `src/lib/device.js` kept `BUDGETS.low.aniso` at `1` on real graphics chips as well as software renderers, even though 4× anisotropic filtering is near-free on Apple Silicon and Intel integrated GPUs.
- `src/lib/three/temporalResolve.js` clamped every pixel with the same tight 1.25σ neighbourhood box and full `TEMPORAL.blend` even when reprojected motion was zero, clipping sub-pixel stars and thin hull highlights every beat of the 8-phase Halton jitter cycle into a 7.5 Hz shimmer at rest.

## Decision

1. `src/lib/video.js` changes Low’s defaults from `aa: 'off'` to `aa: 'smaa'` and from `anisotropy: '1'` to `anisotropy: '4'`.
2. `src/lib/device.js` raises `BUDGETS.low.aniso` from `1` to `4` for hardware graphics chips, while `SOFTWARE_LOW` explicitly pins `aniso: 1` alongside `antialias: false` and `samples: 0` so CPU software renderers (SwiftShader, llvmpipe) pay zero extra texture taps.
3. `src/lib/three/temporalResolve.js` measures reprojected motion in texels (`length((was - vUv) / uTexel)`), easing a stillness factor from `1` at `0.02` texels down to `0` at `0.35` texels (`STILL`, `stillWeight`, `resolveBox`). While still, the neighbourhood box widens smoothly toward `2.75σ` and the frame blend eases to `0.45× uBlend` so all eight Halton phases settle flat; moving pixels snap back to the tight `1.25σ` box clamped to `[lo, hi]` and full `uBlend` with no ghosting.
4. `src/lib/three/finish.js` stays unchanged in logic: at ratio 1.75 and above on Retina MacBooks `edgesAt` turns multisampling off and runs SMAA; under load on Low and Mid (`small: true`), `samplesAt` keeps 2× MSAA with FSR 1 upscaling and cheap one-tap temporal history reads.

## Consequences

- Older Intel and capped MacBooks at Low receive SMAA edge smoothing on node-renderer worlds and 4× anisotropic filtering on oblique surfaces across both classic and node worlds, matching the rule that Low and Mid keep the same features as Ultra.
- Software renderers in headless CI keep `antialias: false`, `samples: 0` and `aniso: 1`, protecting software frame times.
- On static cameras and steady ship-follow views, the modelled 8-phase sub-pixel star ripple drops by more than half while vanished highlights (zero 3×3 neighbourhood) still snap straight to black.
- Low’s `anisotropy` in `src/components/galaxy/surface/level/levelGltf.js` (`sharpenPack`) follows `BUDGETS.low.aniso` from 1 to 4 automatically.

## Revisit when

A real weak MacBook or integrated GPU measures unacceptable frame cost from 4× anisotropy or SMAA at Low, or when the universe map moves to the node renderer’s TRAA.
