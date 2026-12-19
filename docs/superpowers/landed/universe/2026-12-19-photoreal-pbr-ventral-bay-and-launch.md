# Photoreal 2K PBR ventral bay, launch choreography and path-tracer hook

Date: 2026-12-19

## What changed

- **Native 2K PBR WebP bay texture baker (`scripts/bake-imperial-bay-textures.mjs`):** Synthesised 18 deterministic, seamless, physically calibrated WebP maps under `public/textures/imperial/bay/` obeying `docs/health/RULES.md` (“Use native texture detail across the site” and “Textures are WebP”). Colour, emissive and RGBA mag-con maps ship as high-quality lossy WebP (`quality: 92`). Normal and ARM (`R`=AO, `G`=Roughness, `B`=Metalness) maps ship as **lossless WebP** (`lossless: true`), with re-normalised unit-length vectors in `.lo.webp` normal cuts for Low tier.
- **Ventral bay architecture & PBR dressing (`src/lib/three/destroyerFixtures.js`):** Replaced flat untextured grey boxes with 2K/1K world-space UV-mapped durasteel armour bulkheads (`boxWorldUV` duplicating `uv` → `uv1` for AO), enclosed inward-facing inner bay walls, recessed louver-grilled fluorescent ceiling banks, paired TIE dorsal launch rack tracks and hydraulic clamps flanking `x = ±10.5 m` (`z = −194 … −150`), recessed lip coaming and perimeter gantry catwalks, a bilateral translucent atmospheric mag-con containment field membrane (`userData.magField = true`, pure alpha map, `NormalBlending`, `depthWrite: false`, `DoubleSide`, zero transmission, recessed inside `bayLipY`) and crease-smoothed tractor emitter bezels (`smoothCreaseNormals`, 32 radial segments). Zero custom GLSL, zero extra `PointLight`s and zero edits to `Hull` buffers (`destroyerAO.bin` stays valid).
- **Cinematic launch crane, lighting & smooth transitions (`sortieRules.js`, `sortieView.js`, `outside.js`, `tour.js`):** Added pure C2 quintic launch camera choreography (`launchCameraState`, `magFieldPulse`, `ionFillIntensity`, `smootherstep`) replacing the binary `held` camera snap with a three-stage gantry crane that converges exactly onto the flight chase offset, target and FOV before hand-over, paired with FOV breathe (`54° → 60° → 56°`, `62°` boost), a dynamic ion-ignition `PointLight` (`0 → 38 → 0`) lighting nearby durasteel ribs and clamps, and mag-con field crossing ripples. Applied 16× anisotropy (`applyAnisotropy`) to both the Star Destroyer and launching craft, exposed lazy opt-in `enablePathTracer(opts)` via `createOptionalPathTracer` (`src/lib/three/webgpuParity.js`, zero WebGL overhead) plus `window.__imperialTour.pathTracer` in dev, and replaced the abrupt Bridge Hologram exit snap in `tour.js` with a 0.55 s quintic ease-in-out glide on both enter and exit (skipped under reduced motion).
- **World pack (`src/components/deathstar/inside/pack.js`):** Added `'/textures/imperial/bay/*.webp'` to `globs`.

## Generated WebP assets

| File | Dimensions | Format | Size |
| --- | --- | --- | --- |
| `bulkhead.color.webp` | 2048×2048 | RGB lossy q=92 | 146.4 KB (149,916 B) |
| `bulkhead.normal.webp` | 2048×2048 | RGB lossless | 1,842.3 KB (1,886,556 B) |
| `bulkhead.arm.webp` | 2048×2048 | RGB lossless | 1,480.2 KB (1,515,750 B) |
| `bulkhead.color.lo.webp` | 1024×1024 | RGB lossy q=92 | 63.2 KB (64,682 B) |
| `bulkhead.normal.lo.webp` | 1024×1024 | RGB lossless | 662.1 KB (678,036 B) |
| `bulkhead.arm.lo.webp` | 1024×1024 | RGB lossless | 545.9 KB (559,044 B) |
| `rib.color.webp` | 2048×2048 | RGB lossy q=92 | 151.9 KB (155,524 B) |
| `rib.normal.webp` | 2048×2048 | RGB lossless | 2,132.1 KB (2,183,296 B) |
| `rib.arm.webp` | 2048×2048 | RGB lossless | 1,511.5 KB (1,547,822 B) |
| `rib.color.lo.webp` | 1024×1024 | RGB lossy q=92 | 66.1 KB (67,722 B) |
| `rib.normal.lo.webp` | 1024×1024 | RGB lossless | 787.8 KB (806,728 B) |
| `rib.arm.lo.webp` | 1024×1024 | RGB lossless | 575.6 KB (589,426 B) |
| `light.color.webp` | 1024×1024 | RGB lossy q=92 | 45.3 KB (46,394 B) |
| `light.emissive.webp` | 1024×1024 | RGB lossy q=92 | 41.9 KB (42,864 B) |
| `light.color.lo.webp` | 512×512 | RGB lossy q=92 | 20.6 KB (21,104 B) |
| `light.emissive.lo.webp` | 512×512 | RGB lossy q=92 | 21.4 KB (21,864 B) |
| `magfield.webp` | 1024×1024 | RGBA lossy q=92 | 164.5 KB (168,432 B) |
| `magfield.lo.webp` | 512×512 | RGBA lossy q=92 | 62.4 KB (63,848 B) |

Total on disk: 10.08 MB across both tiers. High-tier clients (`mid`, `high`, `ultra`) fetch the native 2K/1K set; `low` fetches only the `.lo.webp` cuts.

## Verification

- `npx eslint` on all 9 changed JS/MJS files: exit 0 (0 errors, 0 warnings).
- `npx vitest run` (14 suites, 110 tests including `destroyerFixtures.test.js`, `destroyerAO.test.js`, `webgpuParity.test.js`, `sortieRules.test.js`, `bayMouth.test.js`, `launchRules.test.js`, `roomLightDeterminism.test.js`, `exterior.test.js`, `shading.test.js`, `pack-check.test.mjs`, `pack-size.test.mjs`, `packs.test.mjs`, `src/components/worlds/packs.test.js`, `docs/docs.test.js`): 14/14 passed, 110/110 passed.
- `node scripts/health.mjs --check --skip build`: exit 0 (`within budget`; `glsl-sites` 688/694, `faceted` 0/0, `doc-size` 0/0, `doc-map` 0/0, `doc-paths` 3/3).
- `node scripts/pack-check.mjs`: zero undeclared or missing `/textures/imperial/bay/*.webp` entries (remaining missing warnings are existing bucket-only `bf2017` and `galaxy/surface` assets).
- `node scripts/docs-check.mjs`: exit 0 (both change and tree ok).
- Build and live Chromium screenshot verification deferred to coordinator.
