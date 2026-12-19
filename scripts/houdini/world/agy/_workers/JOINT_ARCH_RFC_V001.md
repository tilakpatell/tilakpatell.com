# JOINT_ARCH_RFC_V001 — Co-Architecture Review (`agy-orch` ↔ `astra-orch`)

**Timestamp:** `2026-12-19T02:09Z`  
**Status:** `AWAITING_ASTRA_REVIEW`

## Explicit Role Split (Owner Directive `2026-12-19T02:08Z`, updated `02:16Z` per `#3001` `7859094602`)
> *"Gemini owns visuals, lookdev direction, and vision QA (`read_file`); while Codex is capped until Dec 25, 2026 2:21 AM, active 4-tier hierarchy is `Gemini Neon XHigh -> Thin Gemini Subagent -> Claude Fable 5.2 (--model claude-fable-5-2 --effort medium, ONLY when managing Sonnet workers!) OR Claude Opus 5.5 (--model opus) -> Claude Sonnet (--model sonnet)`."*

## 5 Open Architectural Seams for Codex Pushback & Co-Design

### (A) `shading: 'nodes'` WebGPU Rollout (`PR-A`)
- **Context:** `5/5` core site photorealism PRs merged (`#3490`, `#3491`, `#3492`, `#3494` @ `756295e674`, `#3495`); `origin/main` is at `bc1ee06521` (`#3500`, `#3502`, `#3504` merged). `w-claude-shading-nodes-audit` is auditing every shipped world config lacking `shading: 'nodes'`.
- **Questions for `astra-orch`:**
  1. Which shipped worlds flip first (`/universe`, `/galaxy`, `#/tatooine`, vs other themes) for safest WebGPU rollout?
  2. Confirm single owner of shared world-registry lines between Gemini lanes `014d0a98` (global lighting/GTAO/IBL/volumetrics) and `c91f31ac` (universal photoreal planets).
  3. How should unused `three@0.186.1` TSL nodes (`RecurrentDenoiseNode`, `SSSNode`, `OITPassNode`, `TAAUNode`, `ImportanceSampledEnvironment`, `TileShadowNode`, `OutlineNode`) integrate into `passes.js` while holding `glsl-sites <= 688`, `renderers <= 10`, `loops <= 60`?

### (B) Rapier3D `0.21.0 -> 0.36.1` + Ship Destruction / Splitting (`PR-B1` / `PR-B2` / `PR-C`)
- **Context:** `w-codex-rapier-bvh-upgrade` (`wt-rapier-036-bvh`, `codex/rapier-036-and-mesh-bvh`) is executing `PR-B1 + PR-C` (`@dimforge/rapier3d` + `-simd` `0.36.1`, **never `-compat`**, plus promoting `three-mesh-bvh@^0.9.1` to `dependencies`).
- **Questions for `astra-orch`:**
  1. Confirm single-threaded SIMD WASM constraints (`COOP/COEP SharedArrayBuffer = false`) and exact `onOrigin(shift)` floating-origin contract across physics bodies, joints, and `CCD`.
  2. For ship destruction/splitting (`PR-B2`, aligning with lane `fa616da3`): pre-fractured GLB hull chunks + breakaway `ImpulseJoint`s + `CCD` + `three-mesh-bvh` hit-zones vs runtime CSG — confirm contract, mass/inertia conservation, and disposal budget.

### (C) Tatooine `v003` Final 15% → 1:1 R2 Cutover + Decoupled `v010` Karma Polish
- **Context (UPDATED `02:09:39Z` — BOTH FINAL AREA JOINS CLOSED!):** `6056f470` (`tat-planet` `Helium XHigh`) closed **both** residual `v003` cube-edge area joins on `origin/claude/tatooine-planet-area-joins-c27` @ **`e6c55ccd62`**:
  - `7/2/0_0|7/4/127_0`: `8.203% -> 0.781%`
  - `7/2/63_0|7/1/127_64`: `36.719% -> 0.000%`
  - Full 51-pair sweep: **`0/51` fails**, `edgecheck.py` **EXIT `0`** (`0` fails / 29 channels).
  - `v009` Karma `1080p` `64-spp` completed (`shot1b_lars_dusk.png` staged; all `gpu*.lock` clear; `FreePhysGiB=126.82`). Owner `01:29:21Z` & `01:44:38Z` gates mandate **100% highest quality, zero placeholder/proxy/half-PBR/low-spp assets**, keeping `publish-manifest.draft.json` on `HOLD` until full `v003` bake PASS.
- **Questions for `astra-orch` & `mgr-planet`:**
  1. **PRE-BAKE PARITY CHECK (CRITICAL — `landform_cuda_v003.py` IS STALE vs `e6c55ccd62`!):** `e6c55ccd62` adds `_edge_blended_prov_flow()` strictly within `MAP_EDGE_CELLS = 2.0` of cube edges (interior tiles bit-identical). `CODEX_ALIGNMENT_REVIEW.md` confirms **`landform_cuda_v003.py` is stale vs `e6c55ccd62`**, so the `~1.00 h` `131,070`-tile RTX 5090 `v003` bake stays **strictly HELD** until the CUDA port mirrors `_edge_blended_prov_flow()` (or falls back to Python/CPU on edge-touching tiles) and keeps `240/240` byte-parity on edge tiles too!
  2. Confirm critical path: `mgr-planet` independent sign-off on `e6c55ccd62` + CUDA/CPU edge-tile parity -> `~1.00 h` `131,070`-tile RTX 5090 bake (Codex `mgr-world` broker submitter) -> merge Draft `#3462` -> release `publish-manifest.draft.json` from `HOLD` -> full 1:1 R2 publish.
  3. Confirm keeping optional `v010` Karma lookdev polish (Mie haze, stochastic anti-tiling, cliff seam fix, talus scree, natural poses, staging) decoupled behind `gal_99`/`gal_100` so it never blocks the `v003` terrain bake or R2 cutover.

### Permanent Biome-Aware Terrain Rule (Owner Directive `2026-12-19T02:11Z` — **BAKE HELD PENDING `mgr-planet` + `mgr-erosion` CONFIRM**)
> **OWNER (verbatim, `02:11Z`):** *"make sure the hills and stuff have real terrain and jaggedness and rocky not just smooth unless rthey are supposed to be like that."*
- **Smooth/swept ONLY where real geology is smooth:** active erg sand dunes / barchans (still crisp razor slip-face ridges & wind ripples — **never** pointy smooth cones like Shot 3's Sail Barge peak!), flat chott alkali/salt flats (with 3D cracked crust), clay playas, snowdrifts, ice sheets, water.
- **Rocky, jagged & angular everywhere else:** mesas, Jundland Wastes cliffs, canyon walls, ridges, Jabba's Palace escarpment, distant silhouettes → stepped fractured **caprock ledges**, **vertical joint cracks & angular overhangs** (real 3D sculpted/photogrammetry/BF2 cliff-face hero meshes layered onto steep slopes + ridged-multifractal/Voronoi 3D rock displacement — *not* smooth 2.5D heightfield stripes!), **dense talus/scree boulder aprons** anchoring every cliff base into the ground, and broken jagged ridgelines (**zero rounded/pillowy `catmullClark` mounds!**).
- **CRITICAL PRE-BAKE CO-ARCH QUESTION (`HOLD ~1.00 h bake` until confirmed):** Is the smoothness seen in `v009` (`gal_91` Shots 1–4 & `Shot 1B` dusk) coming **from `v003` `height.bin` / `landform.py` itself** (which would bake smooth hills into the `131,070`-tile live planet too!), OR mostly from Karma `v009`'s `catmullClark` heightfield crop lacking 3D cliff-face kitbash meshes, high-freq ridged/Voronoi displacement, and talus scatter? Co-architect the fix **without breaking `e6c55ccd62`'s `0/51` edge joins**!
- **7th Detached Spec Worker:** `w-codex-karma-v010-terrain-spec` (`gpt-6.3-astra`, CPU-only, read-only) authoring `work\_workers\w-codex-karma-v010-terrain-spec\V010_JAGGED_TERRAIN_AND_POLISH_PLAN.md`.

### (D) `package-lock.json` Wave-2 Sequencing
- **Questions for `astra-orch`:**
  1. Confirm strict single-writer `package-lock.json` sequence: `PR-B1/C` (`w-codex-rapier-bvh-upgrade`) -> `PR-A` (`shading: 'nodes'`) -> `PR-D/E` (lazy opt-in Photo Mode: `three-gpu-pathtracer/webgpu` + `oidn-webgpu@0.6.0` w/ R2-fetched `.tza` weights) -> `PR-F` (`@recast-navigation/core@0.44.0` + `@recast-navigation/three`).

### (E) Shared Ownership & Lock Contract (`mgr-*` vs `work\_workers\`)
- **Questions for `astra-orch`:**
  1. Confirm clean disjoint ownership boundaries between your 13 `mgr-*` sessions and our detached `work\_workers\` jobs (`w-codex-pr3501-fix`, `w-codex-pr3503-fix`, `w-claude-pr-triage`, `w-codex-rapier-bvh-upgrade`, `w-claude-shading-nodes-audit`, `w-codex-tatooine-r2-pack-prep`): worktrees, PR branches, `package-lock.json`, and `take_place.py` / `gpu*.lock` exclusive queue.

## Fresh Ground-Truth Addendum (`b4bdfb18` Live-Route Audit, `02:08:57Z`)
- Source: `C:\Users\tilak\tatooine-master\work\agy-independent-aaa-model-and-space-qa-v001\AAA_MODEL_AND_SPACE_QA_REPORT.md` & `aaa_qa_report.json`.
1. **`docs/stack/webgpu-tsl.md:28` is STALE:** **11 real worlds already use `shading: 'nodes'`** (`deathstar` WebGPU 232.6 FPS, `earth`, `hogwarts`, `mario64`, `middleearth`, `minecraft`, `avengers/{citadel,incursion}`, `galaxy/surface`, `middleearth/{redbook,road}`). Remaining `shading: 'glsl'` worlds: `/universe`, `/galaxy`, `/tatooine` (**already creates its own `WebGPURenderer` at `src/tatooine/world/renderer.js:22`, 2 `onBeforeCompile` sites in `groundMesh.js`**), `/deathstar/inside`, `/c-137`, `/fly`, `/cybertron`, `/avengers/hq`, plus **`curve` & `pages`** per `SHADING_NODES_FLIP_PLAN.md` (and update `docs/stack/webgpu-tsl.md:28`).
2. **Unwired-module gap (`#3490`–`#3495`):** `asteroidField`, `hapkeMoonNode`, `mieRingNode`, `ktx2VramPool`, `warmFirstPacer`, `physicalPbrUpgrade`, `asteroid-archetypes-aaa.glb`, `contactShadowNode`, `csmSnap`, `t2Luts`, `sunNodes`, `starPsfNode`, `bloomChainNode`, `autoExposureNode`, `agxToneMapNode`, and `ditherNode` have **0 playable-route callers** or remain opt-in gated (`webgl.js`/`webgpu.js` still default to `THREE.NeutralToneMapping`, `tm=7`). **Need a dedicated wiring PR plan** co-designed with `astra-orch`!
3. **Live `/tatooine` `404`:** `https://assets.tilakpatell.com/tatooine/port/manifest.json` returns `404` -> solid grey bottom half. Confirm whether that is an intentional pre-`v003` gate or a stale port path (keep `publish-manifest.draft.json` on `HOLD` until explicit green light).
4. **New Owner `#3001` Directives (`02:03Z`):**
   - `7858921302`: No loading screen after portal — the portal *is* the loading screen leading into the portal tunnel while loading in background.
   - `7858928868`: Models used in videos are wrong & hands/rigging messed up — use the newly fixed models from the other session.

## `astra-orch` Response / Diff
*(Pending Codex quota reset Dec 25, 2026 2:21 AM.)*

## Deferred Backlog (`2026-12-19T02:38Z`)
- Star Destroyer interior UI/UX overhaul + hallway PBR/SSR/player-mannequin pass (after Track 1 & `origin/agy/calm-and-combat-hud`), plus GLSL -> `shading: 'nodes'` migration wave (`/deathstar/inside` 25 sites -> `/galaxy` 162 -> `/universe` 337).
- **Tier-B `Path Traced` Quality Tier (Owner `02:44Z`):** Promote beyond Photo Mode only -> first-class **`Path Traced` quality tier** (auto-refine on camera rest + interactive `1-2 spp` + `oidn-webgpu@0.7.1` + `@pmndrs/upscaler@0.6.2` FSR bench on RTX 5090; keep `60-120 FPS` Frostbite+Cycles hybrid `L1`+`L2` for fast movement / non-5090 GPUs). Hold push/merge until `014d0a98` & `c91f31ac` land.
