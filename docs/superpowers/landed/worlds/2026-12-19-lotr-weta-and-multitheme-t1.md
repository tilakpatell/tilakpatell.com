# Multi-theme overhaul slice T1 — LOTR Weta photoreal pass & disjoint Rick & Morty / Hogwarts upgrades

Date: 2026-12-19

## What landed

Strictly disjoint from `Home.jsx`, PR `#3497` (`albuquerque/`, `hogwarts/rooms/{candles,greatHall,parts/light}`, `docs/architecture/worlds.md`), `claude/rm-c137-interiors-and-citadel` (`lab`, `smiths`, `basement`, `concourse`, `district`, `docs/architecture/rickmorty.md`), and `astra/cruiser-street-and-rv-plumes`. `+0` raw GLSL sites (100% pure TSL `three/tsl` & `three/webgpu`), `+0` `requestAnimationFrame` loops, `+0` `WebGLRenderer` instances, `+0` `art-mix`, `0` `flatShading: true`, `+0` `big-files`, `+0` `boundary-breaks`, `+0` `cycles`, `+0 KB` bundled `src/data/*.json`.

- **Gorgoroth constant-light-count & zero-GC pass (`src/components/middleearth/Gorgoroth3D.js`)**:
  - Hoisted orc patrol torch `PointLight`s outside toggleable patrol groups so the active light count stays constant (fading `intensity` to `0` when inactive instead of toggling visibility — eliminating runtime shader-recompile hitches).
  - Replaced per-frame `new THREE.Color` allocations in `render()` with pre-allocated scratch colors.
- **Bidirectional dynamic quality recovery (`src/components/middleearth/nodes/stage.js`, `stage.test.js`)**:
  - Added hysteresis recovery stepping quality back up by one rung after `90` consecutive frames under `11 ms` (never thrashing on 60 Hz / jittery frames), and synchronized shadow toggles across mounted `rooms` as well as the main `scene`.
- **Shadows across 5 dark LOTR chapters + `InstancedMesh` casting (`src/components/middleearth/towns/chapterShadows.js`, `sunlight.js`, `sunlight.test.js`, `grounded.js`, `towns/{moria,doom,orthanc,cirithungol,marshes}/scene.js`)**:
  - Enabled texel-stable shadows across Moria, Mount Doom, Orthanc, Cirith Ungol, and the Dead Marshes on High and Ultra tiers via shared `chapterShadows.js`, and enabled `InstancedMesh` static shadow casting on `LIGHT_LAYER` (with clean shed/restore hooks for bidirectional recovery).
- **Sculpted forged-steel `Sting` & 24K mirror-gold One Ring (`src/components/middleearth/redbook/stingBlade.js`, `study.js`, `public/models/middleearth/sting.glb`, `scripts/middleearth/{build_sting_glb.py,pack_sting.mjs}`, `src/components/middleearth/Ring3D.js`, `nodes/fx/{ringGoldNode.js,tengwarStrokes.js}`)**:
  - Replaced the `0.02 × 0.42 × 0.006 m` rectangular box in the Red Book study with a sculpted Blender 5.2 leaf-blade `Sting` (`84 KB` Meshopt/WebP, recessed fuller, curved quillon crossguard, fluted grip, tulip pommel) backed by a matching high-detail procedural leaf-blade geometry and pure-TSL proximity cerulean Elven Tengwar rune glow (`#3da8ff`, `6.5×` HDR).
  - Upgraded the One Ring to a pure-TSL `MeshPhysicalNodeMaterial` (`ringGoldNode.js`) with `24K` mirror gold (`[1, 0.782, 0.344]`, `metalness: 1`, circumferential polish roughness, clearcoat, Gulbrandsen complex-Fresnel grazing edge tint) and heat-reactive HDR fiery Black Speech cursive Tengwar calligraphy (`tengwarStrokes.js`, ramping from dark ember to `14×` HDR white-gold fire).
- **Blazing TSL Eye of Sauron & Minas Tirith triplanar stone micro-detail (`src/components/middleearth/nodes/fx/{sauronEyeNode.js,stoneDetailNode.js}`, `nodes/gorgorothShaders.js`, `nodes/towns/minastirith/propsShaders.js`, `towns/minastirith/scene.js`, `road/backdrop.js`)**:
  - Built layered domain-warped coronal plasma TSL `sauronEyeMaterial()` with radial fiery iris fibers, tracking razor obsidian slit pupil (`uLook` / `uAnger`), and curved flame-shell geometry in Gorgoroth.
  - Added world-space triplanar multi-scale limestone/ashlar detail micro-normals and mortar/roughness breakup (`stoneDetailNode.js`) on Minas Tirith's procedural white-stone shader and loaded `minas-tirith.glb` backdrop (eliminating stretched `512²` rock blur across `378.5 m`).
- **Disjoint Rick & Morty & Hogwarts upgrades (`scripts/multitheme/upgrade-guests-and-express.mjs`, `public/models/guests/{rick,morty}.glb`, `src/components/rickmorty/world/{lipSync.js,lipSync.test.js}`, `public/models/hogwarts/props/express-engine.glb`, `src/components/hogwarts/cast/{houseDyeNode.js,houseDyeNode.test.js,figures.js}`)**:
  - Upgraded `guests/rick.glb` (`1.04 -> 1.63 MB`) and `guests/morty.glb` (`0.91 -> 1.39 MB`) with offline `1024²` OpenGL `+Y` normals, lossless packed ORM, masked cloth sheen, and IOR while preserving their exact `256`-joint rigs, geometry, animations, and albedo byte-for-byte.
  - Added pre-allocated Web Audio RMS/3-band formant viseme driver `lipSync.js` (`172` lines, `0.000421 ms/sample` median, `14` tests). Note: original `rick`/`morty` rigs have jaw bones with zero jaw-weighted vertices and zero mouth morphs, so visible mouth deformation awaits rig weights/morphs; runtime hookup stays outside this PR's file fence.
  - Collapsed `hogwarts/props/express-engine.glb` from **`114` meshes down to `11` material-bucketed meshes (`-90.35%` draw calls)** (`1.63 -> 1.38 MB`, `65,446` tris, `0.20 mm` max vertex deviation, all `11` materials & UVs preserved).
  - Replaced per-house CPU `getImageData` canvas recoloring and texture cloning in `hogwarts/cast/figures.js` with cached pure-TSL uniform `houseDyeNode.js` (`107` lines, `10` tests) sharing one protection mask.

## What was measured

- Added `src/components/middleearth/nodes/fx/lotrNodes.test.js`, `src/components/rickmorty/world/lipSync.test.js`, `src/components/hogwarts/cast/houseDyeNode.test.js`, plus recovery/instanced-shadow assertions in `stage.test.js` and `sunlight.test.js`.
- Verified `eslint`, `vitest`, `vite build`, `node scripts/health.mjs --check --skip build` (zero budget regressions), and `node scripts/docs-check.mjs --pre-push < NUL`.
- Captured and inspected `gal_93_site_lotr_and_multitheme_live_overhaul_before_after.png` (`2400×1600`, RTX 5090 headless Chromium WebGPU/WebGL comparison against `origin/main`).
