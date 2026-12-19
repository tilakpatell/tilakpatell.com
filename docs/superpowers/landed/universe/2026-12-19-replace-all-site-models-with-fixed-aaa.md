# Fixed AAA full-PBR site model audit, exporter and flagship replacements

Date: 2026-12-19

## What landed

- **Full-site Star Wars PBR audit & 1:1 replacement manifest (`scripts/fixed-aaa-models/pbr-audit.mjs`, `.test.mjs`, `build-manifest.mjs`, `manifest.json`)**:
  - Zero-WebGL GLB JSON-chunk auditor checking `baseColorTexture`, OpenGL `+Y` `normalTexture`, packed ORM (`metallicRoughnessTexture` + `occlusionTexture`), `emissiveTexture`, `KHR_materials_clearcoat`, `KHR_materials_sheen`, `KHR_materials_ior`, `EXT_meshopt_compression`, `KHR_texture_basisu`, `KHR_materials_unlit`, bounding boxes, triangle counts, and accidental `chromeBug` flags.
  - Audited `1,240` site GLBs (`2,610` materials, `0` unreadable) against all 10 fixed AAA source bundles: matched `168` 1:1 USD conversions, `8` direct GLB weapon replacements, `3` locked PR `#3475` Star Destroyer files (`public/models/imperial/star-destroyer*.glb`, untouched), and `428` new R2/site additions. Flagged `1,257` materials missing `normalTexture` and `1,327` missing packed ORM.
- **Blender 5.2 USD→GLB full-PBR exporter & `@gltf-transform` Meshopt optimizer (`scripts/fixed-aaa-models/convert-usd-to-glb.py`, `optimize-glb.mjs`, `.test.mjs`)**:
  - Imports USDs with embedded textures, packs separate AO/Roughness/Metallic into ORM, flips DirectX `-Y` normals when hinted, enforces class defaults (`clearcoat`, `sheen`, `ior 1.376`, mirror metals, zero non-mirror chrome accidents), preserves skeletons/morphs/extensions, resizes/WebP-encodes textures, and writes `EXT_meshopt_compression` + `KHR_mesh_quantization` GLBs.
- **Runtime multi-lobe physical PBR material upgrader (`src/astra/materials/physicalPbrUpgrade.js`, `.test.js`)**:
  - Pure Three.js / TSL (`+0` raw GLSL) helper upgrading `Standard`/`Lambert`/`Phong`/`Basic` materials to `MeshPhysicalMaterial` / `MeshPhysicalNodeMaterial` with class presets (`mirror-metal`, `clearcoat-armor`, `cloth-sheen`, `cornea-glass` IOR `1.376`, `skin-sss` via `wrapScatterNode`), color-space correction, chrome-bug clamping, and `auditPbrTree`.
- **10 flagship static site GLBs replaced in-place (preserving PR `#3475` Star Destroyer & rigged `deathstar/c3po.glb` / `seven-forms/vader.glb` skeletons)**:
  - `public/models/galaxy/surface/vader.glb` (Exact BF2 upright Vader, 2-layer cloth sheen, obsidian clearcoat, `8,064 -> 36,684` tris)
  - `public/models/galaxy/surface/ahsokafig.glb` (seated eyelids, dual sabers, `5,216 -> 81,219` tris, `25% -> 56.3%` PBR)
  - `public/models/galaxy/surface/yoda.glb` (clear eyes, wool robe sheen, `5,997 -> 19,004` tris)
  - `public/models/galaxy/surface/battledroid.glb` (`noN 1/1 -> 0/4`, `noORM 1/1 -> 0/4`, `2,592 -> 4,284` tris)
  - `public/models/galaxy/n1.glb` (`0.69 -> 0.62 MB`, `4,285 -> 17,206` tris, clearcoat + mirror chrome + canopy IOR `1.376`)
  - `public/models/galaxy/arc170.glb` (`3,729 -> 55,030` tris, clearcoat + canopy IOR `1.376`)
  - `public/models/universe/arrivals/falcon.glb` (`15.75 -> 10.22 MB`, exact `0.0000` bbox alignment to `falcon-sm.glb`, matte weathered hull `met: 0.28 / rgh: 0.88`, `25% -> 50%` PBR)
  - `public/models/universe/slave1.glb` (`12,014 -> 84,125` tris, clearcoat + IOR `1.376`)
  - `public/models/tatooine/homestead.glb` (`60,000 -> 119,999` tris, `0/1` missing normal/ORM, clearcoat)
  - `public/models/tatooine/sandcrawler.glb` (`112,777 -> 153,130` tris, clearcoat + IOR)
  - `public/models/universe/props/asteroid-archetypes-aaa.glb` (6 LOD0/LOD1 baked fractured chondrite/metallic asteroid archetypes from `agy-space-orbital-asteroids-rings-v001`, WebP + Meshopt packed `9.10 -> 0.79 MB`, `5,196` tris, `noN: 0`, `noORM: 0`)

## What was measured

- `npx vitest run src/components/galaxy/models.test.js scripts/ship-light-bake.test.mjs src/astra/materials/ scripts/fixed-aaa-models/`: **109/109 passed** (`2` pre-existing skips in `ship-light-bake.test.mjs`).
- `npx eslint src/astra/materials/ scripts/fixed-aaa-models/`: **0 errors, 0 warnings**.
- `gal_86_site_all_fixed_models_replaced_before_after.png` (`2400×1600`, RTX 5090 headless Chromium turntable): `beforePhys: 0 -> afterPhys: 39/39` (`MeshPhysicalMaterial`), `0` chrome bugs across all 11 converted assets (including rigged showcase `c3po` at `100%` PBR mirror gold, kept staged pending skeleton retarget).
- Rigged `public/models/seven-forms/vader.glb` and `public/models/deathstar/c3po.glb` remain untouched until their matching `.anim` / crew skeletons are retargeted; `public/models/imperial/star-destroyer*.glb` remain locked at PR `#3475`.

CI budget fixes: `ahsokafig.glb` re-encoded under 2.5 MiB; `homestead.glb` decimated to 57,000 triangles;
`sandcrawler.glb` mid is back to the previous 55,678-triangle cut (decimating the new one tore its plates).
`arrivals/falcon.glb` is back to the 591,103-triangle hull with `Main_Shader1`, `Details_Shader1` and the
13-slot `Drive` nozzles; only `Windows_Shader1` gained IOR and clearcoat.
