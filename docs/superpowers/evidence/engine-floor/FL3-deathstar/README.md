# FL3, the Death Star: the hero and the trench on the node renderer

Lane FL3 for the Death Star ([the plan](../../../plans/2026-10-15-engine-floor-laneFL3-ports.md), [the hand-off](../../../HANDOFF-engine-floor.md)), from `main` at `1f17f216` (2026-12-13), after FL2 (#1994) put both pictures on the runtime as views and #2076 gave the station its glow sprites (`glowMap()`). In progress.

## The closure

The module (`components/deathstar/module.js`) makes the world. The pictures are loaded by the page’s components (`Hero3D.jsx`, `TrenchRun.jsx`), so the closure is that of the two scenes (`docs/superpowers/evidence/perf/tools/glsl-closure.mjs`):

| file | GLSL | twin |
| --- | --- | --- |
| `components/deathstar/DeathStar3D.js` | two `ShaderMaterial`s (the atmosphere’s shell, the stars’ points); `EffectComposer`, `RenderPass`, `OutputPass` | this lane’s: the two materials’ twins; the composer becomes the node renderer’s post with `bloomNode` |
| `components/deathstar/Trench3D.js` | `EffectComposer`, `RenderPass`, `OutputPass` | this lane’s: the node renderer’s post |
| `lib/three/house.js` | `onBeforeCompile` | `lib/three/houseNodes.js` |
| `lib/three/groundmap.js` | `onBeforeCompile` | `lib/three/groundmapNodes.js` |
| `lib/three/bloomPass.js` | `UnrealBloomPass` | `lib/three/bloomNode.js` |

## Still to come

The before (the pictures and the probe on the classic renderer), the twins and their parity, the flip, the after.
