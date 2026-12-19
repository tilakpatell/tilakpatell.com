# Batch-2 fixed full-PBR site model replacements (fleet, TIEs, Tatooine HQ, surface & rigged cast)

Date: 2026-12-19

## What landed

Stacked on PR `#3494` (`claude/replace-all-site-models-with-fixed-aaa` @ `52a2c3ff80`, including its CI budget/contract fixes for `ahsokafig.glb`, `homestead.glb`, `sandcrawler.glb`, and `falcon.glb`). Keeps PR `#3475` `public/models/imperial/star-destroyer*.glb` and `Home.jsx` completely untouched; `0` chrome bugs across every replaced asset; `+0` raw GLSL sites; `+0 KB` bundled `src/data/*.json`.

- **Static fleet, Imperial TIEs, Tatooine HQ & surface pipeline (`scripts/fixed-aaa-models/batch-replace-fleet.mjs`)**:
  - Updated **31** matched static (`skins === 0`) GLBs using Blender 5.2 `convert-usd-to-glb.py`, `optimize-glb.mjs` (packed ORM `R=AO/G=R/B=M`, OpenGL `+Y` normals, `KHR_materials_clearcoat` / `KHR_materials_sheen` / `KHR_materials_ior`), WebP texture re-encoding, exact bbox alignment (checking 90° Y-axis swaps and rejecting aspect mismatches `> 2×`), and `EXT_meshopt_compression` + `KHR_mesh_quantization`:
    - **Fleet, heroes & traffic (10):** `galaxy/{ywing,uwing,vwing,hyena,vulture,trifighter,cloudcar}.glb` (each kept strictly under `models.test.js` `HIGH_CUT_CAP`), `universe/xwing-traffic.glb`, `galaxy/hero/awing.glb`, and `galaxy/hero/xwing.glb` (in-place non-destructive `clearcoat` + `IOR 1.376` preserving exact `620,145` tris, binary geometry, `xwingEngineGlow`/`xwingEngineGlowTrans` nozzle slots, and `foilSplit` compatibility).
    - **Imperial TIEs (5):** `imperial/{tie-fighter,tie-interceptor,tie-bomber,tie-advanced,tie-striker}.glb`. (`imperial/turrets/turbolaser.glb` preserved: already complete PBR and requires articulated pitch/muzzle node hierarchy.)
    - **Tatooine (4):** `tatooine/courtyard.glb` (`61,000` tris, `1.48 MB`), `tatooine/courtyard.hq.glb` (`117,998` tris, `2.27 MB`), `tatooine/homestead.hq.glb` (`119,999` tris, `1.99 MB`), and `tatooine/sandcrawler.hq.glb` (`117,370` tris, `8.40 MB`) — all strictly within `scripts/gen3d/budget.mjs` `mid`/`hq` WebP, meshopt, triangle, and byte budgets.
    - **Static surface vehicles, droids & troopers (12):** `galaxy/surface/{r2d2,astromech,sandtrooper,scouttrooper,deathtrooper,anakin,gonk,mousedroid,probe,superdroid,skiff,sailbarge}.glb` (all `< 2.5 MiB`; `anakin.glb` also patched via `upgradeWithinCap` to `1.71 MB` so every UV'd opaque slot carries full PBR—only untextured `mat_teeth` lacks UVs). Across all 14 replaced starfighters/TIEs and `sandcrawler.hq`, **100% of opaque hull/frame materials** have baseColor + OpenGL `+Y` normal + packed ORM (the remaining `20–25%` sub-materials are strictly glass/window/canopy/emissive slots). Preserved `airspeeder`, `stormtrooper`, `clone`, and `dindjarin` (source USD aspect mismatch `> 2×`), and preserved the 8 `.lod1.glb` weapon cuts (originals smaller than the `0.7×` `catalog.test.js` LOD budget).
    - Logged `AT-AT`, `AT-ST`, `X-34 Landspeeder`, and `74-Z Speeder Bike` as unmapped (fixed USDs exist offline, no matching site GLB in `public/models/` yet).
- **Skeleton-safe rigged full-PBR upgrade (`scripts/fixed-aaa-models/upgrade-rigged-pbr.mjs`, `.test.mjs`)**:
  - Upgraded **30** rigged (`skins > 0`) GLBs by patching materials and images directly in the GLB container so every non-image buffer (positions, normals, `JOINTS_0`, `WEIGHTS_0`, `inverseBindMatrices`, nodes, skins, animations, and `EXT_meshopt_compression`) remains **byte-for-byte identical**:
    - `seven-forms/vader.glb` (`66` bones, `noORM 5 -> 0`, `clearcoat/sheen/ior 2/2/2`, deep jet-black wool `cape`/`robe` tuned to linear `#0b0b0e` / `#141418` sheen, `sheenRoughness 0.85`, `roughness 0.88`, `metalness 0`, all `22` `vader.anim` bones & `2.02 m` height verified) and `seven-forms/duelist.glb` (`70` bones, calibrated linear cloth sheen added).
    - `deathstar/c3po.glb` (`24` bones, mirror-gold PBR + clearcoat + IOR, `noN 2 -> 0`, `noORM 2 -> 0`, `205 -> 361 KB`) and `deathstar/obiwan.glb` (`noN 1 -> 0`, `noORM 1 -> 0`, `sheen`).
    - All `14` `galaxy/crew/*.glb` (`ahsoka`, `dindjarin`, `gamorrean`, `greedo`, `han`, `jango`, `leia`, `luke`, `officer` [cloth-sheen], `palpatine`, `rex` [`noN 8 -> 0`, `noORM 8 -> 0`], `senateguard`, `tiepilot`, `vader`).
    - `galaxy/troops/{battledroid,stormtrooper}.glb`, `galaxy/bf2017/crew/{bantha,battledroid,dewback,grievous,iden,jawa,yoda}.glb` (note: Yoda's untextured `mat_eyes` and `mat_teeth` lack UVs so they keep calibrated scalar PBR without altering geometry), and `galaxy/surface/{bantha,c3po,rebelpilot}.glb`.

## What was measured

- Exact bone/skin/IBM/node/animation/height assertions verified via `upgrade-rigged-pbr.test.mjs`, `duelPoser.test.js`, `cast.test.js`, and `shipPlan.test.js`.
- Verified `eslint`, `vitest` (`models.test.js`, `ship-light-bake.test.mjs`, `src/astra/materials/`, `scripts/fixed-aaa-models/`, `duelPoser.test.js`, `cast.test.js`, `shipPlan.test.js`, `catalog.test.js`, `scripts/tatooine/assets.test.mjs`, `falconHull.test.js`, `foilSplit.test.js`, plus X-wing & Falcon `heroMounts`), `vite build`, `health.mjs --check --skip build`, and `docs-check.mjs --pre-push < NUL`.
- Captured and inspected `gal_89_site_fixed_models_batch2_fleet_and_rigged_before_after.png` (`2400×1600`, RTX 5090 headless Chromium).
