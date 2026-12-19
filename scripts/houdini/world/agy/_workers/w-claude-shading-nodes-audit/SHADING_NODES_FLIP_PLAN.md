# `shading: 'nodes'` flip plan

**Audited:** `origin/main` @ `bc1ee06521` (2026-12-18), read from git objects. three `^0.186.1`.
**Not the working tree:** the local checkout is at `2a9fc6b310` (2026-10-21), far behind (shallow clone). Start any PR from `origin/main`.
**Method:** static. The repo's own `shadingClosure.js` (import closure; `src/runtime/` and its 3 exempt files left out), plus a grep for things its guard misses. Nothing was built or run.

## Short answer

- **No world can be flipped by changing only the string.** Every `'glsl'` world module reaches at least 22 GLSL sites. Tier 1 is empty.
- **Cheapest first move:** a node-renderer foundation for the Avengers HQ games. After it, `repulsor`, `ricochet` and `trickshot` have no GLSL of their own left.
- `docs/stack/webgpu-tsl.md:28` ("no shipped world is `'nodes'`") is stale: 11 are. The convention at lines 34 and 58 still holds.

## 1. Inventory (30 `module.js` under `src/components/`, plus `pageWorld.js`)

`'nodes'` already (11):

| Module (`src/components/…/module.js`) | Line |
|---|---|
| avengers/citadel | 66 |
| avengers/incursion | 27 |
| deathstar | 201 |
| earth | 82 |
| galaxy/surface | 13 |
| hogwarts | 167 |
| mario64 | 84 |
| middleearth | 219 |
| middleearth/redbook | 78 |
| middleearth/road | 108 |
| minecraft | 108 |

Lacking `'nodes'`. "Sites" and "files" count GLSL reached through imports, shared files included.

| World | Where `shading` is set | Value | Sites / files |
|---|---|---|---|
| avengers/repulsor, ricochet, trickshot | `avengers/hq/module.js:46` (shared) | `'glsl'` | 22 / 6 |
| avengers/widow (Widow) | same | `'glsl'` | 23 / 6 |
| avengers/thwip (Spider-Man) | same | `'glsl'` | 25 / 7 |
| avengers/lawn | same | `'glsl'` | 26 / 8 |
| avengers/smash | same | `'glsl'` | 28 / 8 |
| avengers/titan | same | `'glsl'` | 28 / 9 |
| avengers/tesseract | same | `'glsl'` | 33 / 9 |
| avengers/world (compound) | same | `'glsl'` | 84 / 23 |
| deathstar/inside | `module.js:100` | `'glsl'` | 25 / 14 |
| rickmorty/world (C-137, one module per landing) | `module.js:39` | `'glsl'` | 44 / 21 |
| rickmorty/citadel | `module.js:22` | `'glsl'` | 55 / 19 |
| cybertron/game | `module.js:27` | `'glsl'` | 66 / 25 |
| curve | `module.js:14` (`fromScene`) | missing → `'glsl'` | 117 / 49 |
| expanse/flight (`/fly`) | `module.js:205` | `'glsl'` | 126 / 69 |
| galaxy | `module.js:17` (`fromScene`) | missing → `'glsl'` | 162 / 75 |
| universe | `module.js:22` (`fromScene`) | missing → `'glsl'` | 337 / 172 |
| pages (portfolio scenes) | `src/runtime/pageWorld.js:258` | `'glsl'` | not in its closure, see below |

Notes:
- `avengers/hq/module.js` is a factory, not a world. Its one line covers all 10 Avengers modules.
- **pages** shows 0 sites only because its scenes are injected at runtime. Lines naming GLSL in the scene files (under `src/components/`): `travel/globe3d/scene.js` 7 (plus `shaders.js`, 371 lines), `contact/plane/scene.js`, `mist/scene.js`, `peace/scene.js`, `travel/akd3d/scene.js` 1 each; `experience/motif3d/stage.js` and `projects/cartridges/scene.js` 0. These are grep counts of the direct files, not a closure.
- **`/tatooine`** (`src/App.jsx:637`) is not a world module and has no `shading` field. It builds its own `WebGPURenderer` (`src/tatooine/world/renderer.js:22`), so there is nothing to flip. One thing to check: its closure still reaches 2 sites in `src/tatooine/land/groundMesh.js` (`onBeforeCompile`, lines 331 and 337). I did not check whether that path runs.
- `GROUND_TRUTH_ADDENDUM.md` lists 8 remaining `'glsl'` worlds. It agrees on the 11 `'nodes'` ones, but counts `/tatooine` (see above) and omits `curve` and `pages`.

## 2. Blockers

### Shared by many worlds (port once)

| File | Lines | Worlds | Sites | TSL twin today |
|---|---|---|---|---|
| `src/lib/three/house.js` | 613 | 17 | 2 | `houseNodes.js` |
| `src/lib/three/groundmap.js` | 231 | 17 | 2 | `groundmapNodes.js` |
| `src/lib/three/bloomPass.js` | 95 | 15 | 3 | runtime node bloom |
| `src/lib/stage3d.js` | 503 | 11 | 12 | `stage3dNodes.js` (helpers), `middleearth/nodes/stage.js` (a full stage, 446) |
| `src/components/avengers/hq/vfx.js` | 400 | 10 | 1 | none |
| `src/components/avengers/hq/kit/impostor.js` | 135 | 7 | 2 | none |
| `lib/three/{ink,matcap,grounding,puffs,wind,foliage}.js` | 126–526 | 4–6 | 2–7 | all have `*Nodes.js` |
| `lib/three/grounding-bake.js` | 659 | 4 | 3 | none |
| `components/universe/post.js` | 1145 | 4 (curve, cybertron, galaxy, universe) | 12 | none at that path |

### Per world (beyond the shared files)

| World | Own blockers (sites; file length) |
|---|---|
| repulsor, ricochet, trickshot | none |
| widow | `widow/scene.js` (3; 1443) |
| thwip | `smash/models.js` (4; 1449), `lib/three/facade.js` (1; 133) |
| lawn | `lawn/models.js` (3; 373), `lawn/scene.js` (1; 891) |
| titan | `lawn/models.js`, `titan/scene.js` (2; 515), `titan/models.js` (1; 429) |
| smash | `smash/models.js`, `lawn/models.js`, `smash/scene.js` (1; 948) |
| tesseract | `tesseract/models.js` (5; 1279), `tesseract/scene.js` (3; 954), `lawn/models.js` |
| compound | `world/scene/kit.js` (9), `world/scene/terrain.js` (8), grounding/foliage/matcap set, `grass`, `grounds`, `swing`, `surface`, `roomGlass`, smash and lawn models |
| deathstar/inside | `scene/views.js`, `scene/fx.js` (3 each), `saber.js`, `rooms/hangar.js`, `dye.js`, `explosions.js`, `gpuFigures/skin.js` (has a twin), 4 small room files, `middleearth/towns/ghosts.js` (has a twin) |
| c-137 world, citadel | `grounding`, `matcap`, `ink`, `dress` (twins), `grounding-bake` (no twin), plus local room and city files |
| cybertron, curve, fly, galaxy, universe | large sets, 25 to 172 files. Fly reaches 19k GLSL-file lines, galaxy 26k, universe 59k (whole files, not GLSL lines) |

"Twin exists" means a file is there. API parity was not checked.

### What the guard does not catch

`FORBIDDEN` in `shadingClosure.js` covers materials, `onBeforeCompile` and composer passes only. A world can pass it and still fail on the node renderer:

- **HQ:** `avengers/hq/stage.js:226` uses the classic `THREE.PMREMGenerator`. Lines 130–150 drive an `EffectComposer` through the runtime (`composer.insertPass(occlusion)`, `renderTarget1/2`), and it also calls `precompilePasses`. None of this trips the guard.
- **Elsewhere:** closures also name `WebGLRenderTarget`, `WebGLCubeRenderTarget`, `ShaderChunk`, `gl_Position`/`gl_FragColor` strings and `readRenderTargetPixels` (curve, cybertron, galaxy, universe, fly, both Rick and Morty worlds, compound, deathstar/inside in part). Check each when porting.

So a passing test is necessary, not sufficient. Shoot each flipped world on WebGPU and on `?gpu=webgl`.

## 3. TSL modules in three 0.186.1

All eight exist under `node_modules/three/examples/jsm/`. None is imported anywhere in `src/`. **Flipping a world turns none of them on**; each needs wiring through `src/lib/three/light/` (addons are imported only there).

"Candidate worlds" is my judgement from the module's purpose, not tested.

| Module | Use | Candidate worlds |
|---|---|---|
| `SSSNode` | screen-space contact shadows, one directional light | HQ games, deathstar/inside, citadel |
| `OITPassNode` | order-independent transparency (MSAA only on WebGPU) | effect-heavy HQ games, deathstar, curve |
| `OutlineNode` | outline selected objects | C-137, citadel, HQ targets |
| `TemporalReprojectNode`, `RecurrentDenoiseNode` | denoise SSGI/SSR; need velocity history | galaxy, fly, cybertron, after their ports |
| `ImportanceSampledEnvironment` | HDR environment sampling for screen-space effects | fly, galaxy, universe |
| `TileShadowNode` | tiled shadow maps (no VSM) | compound, fly |
| `GroundedSkybox` (`objects/`) | ground-projected sky | compound, HQ lawn. It uses `MeshBasicMaterial`, so it **does not need a flip** |

## 4. Flip order

Effort is relative: S = import swaps and a flag; M = one or two local materials; L = a subsystem; XL = several PRs.

**Tier 1 (zero-blocker instant flips): none.**

### Tier 2: small conversions

**PR-A: HQ foundation + repulsor, ricochet, trickshot (L; the foundation is nearly all of it)**
1. `avengers/hq/module.js`: add a `shading = 'glsl'` parameter to `hqModule`. Each converted room passes `shading: 'nodes'` literally in its own `module.js`, which is what the guard test reads.
2. Add `avengers/hq/stageNodes.js` beside `stage.js` (454 lines), following `middleearth/nodes/stage.js`: runtime node chain, `ao` in place of the inserted pass, `PMREMGenerator` from `three/webgpu`.
3. In it, import `stageBloomGroups` from `lib/three/stage3dNodes.js` (this drops the whole `stage3d.js` + `bloomPass.js` chain) and `house` from `houseNodes.js`.
4. Add node twins of `vfx.js` and `impostor.js`; use `groundmapNodes.js`.
5. Keep the classic files: unconverted rooms still import them.
6. Point the three rooms' `scene.js` (`import { createStage, hot } from '../hq/stage'`, lines 6, 6, 7) at the new stage.

**Decide before PR-A:** the compound (`avengers/world`) is `keep: true` and stays made while you are inside a building. A `'nodes'` room over a `'glsl'` compound makes the runtime dispose the renderer and build another on each entry and exit (`runtime.js`, `backendFor`), and the kept compound is lost. Either accept a reload on the way out, or hold the rooms back and ship all ten with the compound.

**Then, each its own PR:**

| Order | World | Work | Effort |
|---|---|---|---|
| B | widow | `scene.js`, 3 sites | M |
| C | thwip | twins of `smash/models.js` and `facade.js` | M |
| D | lawn | twins of `lawn/models.js` (also unblocks titan, smash, tesseract) | M |
| E | titan, smash | local scene and model files | M each |
| F | tesseract | 8 own sites | M–L |

`smash/models.js` and `lawn/models.js` are shared with the compound, so add twins rather than editing them in place.

### Tier 3: dedicated conversion PRs

Order chosen by reuse, then size:

1. **deathstar/inside** (25 sites, 14 files, mostly local; `module.js` is 732 lines). L. Independent of the HQ work, so it can run in parallel.
2. **avengers/world** (84 sites). L–XL. Do it last of the Avengers set, or with the rooms (see the decision above).
3. **rickmorty/citadel** then **rickmorty/world** (55, 44). L each. First write the `grounding-bake` twin. They share files with PR #3501 (below).
4. **cybertron/game** (66). XL. Needs `universe/post.js` and its effect files.
5. **expanse/flight** (126, 69 files). XL.
6. **curve → galaxy → universe** (117, 162, 337). XL, several PRs each. They share the post chain, hull, engine and sky files, so port those shared files first.
7. **pages**: can run any time in parallel, but `shading` is one flag for all its scenes, so every scene must be ported before it flips. L.

## Coordination

- Open PR #3501 (`agy/lotr-weta-and-rickmorty-tactile-t1`, title from a `gh pr list` read) edits `middleearth/nodes/stage.js`, the file PR-A copies from, and `rickmorty/world/lipSync.js`. Branch from after it merges, or expect to re-copy.
- `cybertron/game/module.js:15` and `universe/module.js:16` both say their port is its own PR.

## Checks per flip

`npx vitest run src/runtime`, `node scripts/health.mjs --only glsl-sites` (should fall), then pictures on WebGPU and `?gpu=webgl`. The doc warns that TSL bloom is about a third the strength of `UnrealBloomPass` (multiply by 3). Update `docs/stack/webgpu-tsl.md:28` in PR-A.
