# 19 December: AAA lighting, shadows, bilateral GTAO, procedural PMREM IBL, and volumetric shafts

Branch `agy/aaa-lighting-shadows-ibl-everywhere` (merged with `origin/main` `234481c950`). Architecture notes live in [Astra's air](../../../architecture/astra-air.md).

## Landed

- **`src/astra/light/` (pure JS / Three.js TSL, `+0` raw GLSL, `+0 KB` `src/data/`):**
  - `lightingStandard.js` + `lightingPresets.js`: Kelvin & O–M spectral curves, `0.000` vacuum ambient floor, `0.004–0.008` starlight fill, analytic `sin²(α)` disk-integral planet-shine bounce across the 8 canonical planet archetypes (`0.04–0.14` of key), Houdini 22.0.508 Karma `v009` Tatooine morning/noon/dusk/night presets, Blender Cycles `agy-space-ilm-v002` look-match presets, interior `decay = 2` presets (`6800 K` / `2700 K` / `1800 K`), and texel-scaled shadow bias calibration.
  - `shadowRig.js`: `AaaCSMShadowNode` (`lambda = 0.72` practical-log splits, `fade = true`, per-cascade texel snapping (three’s own), texel-scaled bias, 32-tap IGN Vogel-disk PCSS filter forwarded to cloned cascades), `createAaaShadowRig`, `updateAaaShadowRig`, and `attachContactShadows` wrapping `#3495` `contactShadowNode`.
  - `gtaoNode.js`: reversed-Z-native half-res Jimenez (2016) GTAO (2–4 slices × 3–4 steps, IGN rotation), separable log-depth bilateral blur, `aoMultiBounce` / `aoMultiBounceNode`, and backend/tier scaling.
  - `iblRig.js`: LRU-cached, throttled procedural HDR equirectangular / `PMREM` probe generator (`orbital` with Milky Way + planet-shine + optional ring arc + optional graded `skyPlate`, `surface`, and `interior`).
  - `volumetricShaftsNode.js`: half-res Henyey-Greenstein (`g = 0.72`) screen-space crepuscular shafts with IGN jitter and AgX-safe clamping.
  - `spaceShadingNodes.js` + `public/astra/lut/`: pure-TSL Barré-Brisebois 4-ALU backlit ice wrap-SSS, velvet-black Milky Way plate grade, analytic disk planet-shine, AgX Medium High Contrast look helper, and Blender 5.2 OCIO 2.5.0 baked 33³ RGBA8 LUTs (`agx-medium-high-33.rgba8`, `agx-punchy-33.rgba8`, 143 KB each, `AgX Log2` shaper `[-12.47393, 4.02607]`) via `loadAgxOcioLut` / `agxOcioLutNode`.
- **Live shipped callers wired:**
  - `src/tatooine/world/post.js`: replaced full-res `FloatType` depth-inversion RTT + scalar `GTAONode` with reversed-Z-native multi-bounce `createGtaoNode`, `#3495` `attachContactShadows`, and bounded dusk-weighted `createVolumetricShaftsNode` (auto-tracking the scene's directional sun; `world.js` untouched).
  - `src/tatooine/sky/nodeLight.js`: wired `createAaaShadowRig` / `updateAaaShadowRig` (light-space `csmSnap` replacing world-axis snap, `lambda = 0.72` CSM splits, 32-tap Vogel PCSS).
  - `src/components/galaxy/scene.js`: replaced flat `#0c1220` stand-in `systemEnvironment` with cached `createIblRig`, dropped flat `0.22 + 0.12 * light` ambient mud to subtle starlight fill (`0.006 * key`), added directional `HemisphereLight` planet-shine bounce via `computeDiskPlanetShine`, and switched `houseOn` to `physical: true, mix: 0`.
  - `src/components/universe/spaceLight.js`: fallback planet-shine albedo resolved from `resolvePlanetArchetype` when a world supplies none.
  - `src/lib/three/light/sun.js`: light-space `snapCascadeCamera` on `raysLight.shadow.camera` and optional `lambda` override on `castCascades` / `createSun`.
  - `src/lib/three/light/passes.js`: Jimenez multi-bounce AO compositing (`aoMultiBounceNode`) when diffuse/albedo is present, plus `'agx'` and `'agx-punchy'` methods in `case 'tonemap':` (via `src/lib/three/filmTone.js` `agxToneMapNode`, single-pass `pipeline.outputColorTransform = false`).
  - `src/components/galaxy/systems.js`: shifted `arrival()` horizontal phase from head-on (~10–38°) to a ~78° three-quarter raking terminator (staying at 1,493 lines, under the 1,500-line ceiling).

## Measured

- **CI gates on `234481c950`:** ESLint `0` errors on all new/edited files; Vitest `16` suites, `201/201` tests passing (including `fence.test.js`, `systems.test.js`, `passes.test.js`, `spaceShadingNodes.test.js`); `npm run build` clean (`47.10s`); `node scripts/health.mjs --check --skip build` within budget (`glsl-sites: 694/694`, `big-files: 25/25`, `boundary-breaks: 474/474`, `cycles: 2/2`, `renderers: 10/10`, `loops: 60/60`, `client-json-kb: 649/1260`, `doc-paths: 3/3`, `doc-map: 0/0`, `doc-size: 0/0`); `docs-check.mjs --pre-push` clean.
- **Headless Chromium RTX 5090 WebGPU test scenes (`gal_97`, `gal_97a`, `gal_98`, reversed-Z, GPU-synced `onSubmittedWorkDone`, `0` console errors):** `1280×720` `3.5–8.1 ms` (`123–286 FPS`); `1920×1080` ISD hero `4.5 ms` (`222 FPS`); `gal_97` Panel 3 sub-texel shadow grid drift `0 px` vs `0.37 px` unsnapped; `gal_98` `p5` black floor `0/255` (ISD, Cassini, Naboo) and `5/255` (ring chase); Naboo `litSat` `0.485` vs Cycles `0.486` (`-0.2%`).
- **Actual live in-game SPA routes (`gal_97b`, `vite preview`, HashRouter, `0` page errors):** `/#/galaxy/tatooine` `1.9 ms` (`526 FPS`, `p5=2`), `/#/galaxy/endor` `7.1 ms` (`141 FPS`, `p5=3→2`, `blk<4` `10.3%→19.0%`), `/#/galaxy/hoth` `4.5 ms` (`222 FPS`, `p5=2`). `/#/tatooine?pin=sunset` showed `27.3 ms` (`37 FPS`) before `#3503` (and `118.5 ms` under concurrent `gpu.lock` contention + `#3503` 60-GLB merge vs `12 ms` on pre-`#3503` `bc1ee065`); flagged for idle-GPU follow-up profiling once the pre-existing R2 404 on `tatooine/port/manifest.json` is cleared.

## Not done

- GLB material defects identified by independent audit (`KHR_materials_transmission` on opaque saber auras, 16 `KHR_materials_unlit` GLBs, implicit full-metal `venator`/`lightcruiser`, 8K uncompressed WebP GLBs) remain owned by the model-replacement PRs (`#3503`, `#3475`) and were intentionally left untouched here.
- Switching `/universe` and `/galaxy` default backend from `shading: 'glsl'` to `shading: 'nodes'` (`WebGPURenderer`) is out of scope for this lighting PR; both the live classic `galaxy/scene.js` path and the WebGPU/TSL `tatooine` + `lib/three/light` paths are upgraded here.

- Review fixes: reversed-edge `smoothstep` in the IBL probes (inverted strips and forge glow), shadow bias sign under reversed-Z, the GTAO inner loop’s counter name, cascade box drift, the probe’s PMREM cube size, and a three-quarter arrival at each system (`systems.js`, `arrival`).
