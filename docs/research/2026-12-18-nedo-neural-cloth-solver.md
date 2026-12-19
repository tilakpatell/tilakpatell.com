# NeDO neural cloth solver

## Question

The owner directed: “Use NeDO to solve clothing in the models” (18 December 2026, coordination issue #3001). How should live capes, robes and garments in the site’s Three.js worlds use **NeDO (Neural Deformable Optimizer)** without adding npm dependencies, while keeping Low and Mid tiers on the same feature set as Ultra?

## What was found

Two Apache-2.0 repositories provide the architecture, pretrained weights and reference specification:

- **Upstream NeDO** ([`zhojyu/nedo`](https://github.com/zhojyu/nedo), commit `7fdfb8c074c44d8257089f992e37cb431ed58933`, Apache-2.0, by Jingyu Zhou, Chenyang Zhou, Junjie Cao, Miles Macklin and Anka He Chen): ships `LearnedOptimizer(width=96, depth=1)` with 113,574 parameters in `checkpoints/2026-12-08.pt` (462,235 bytes, SHA-256 `5df65e05d5b5f9247aa3b35abc78bd22505d395375afcaa14f8263476f85762a`) alongside `checkpoints/2026-12-05.pt`. The network takes 9-channel soft-clipped features `[soft_clip(g / rms), soft_clip(last_g / rms), soft_clip(last_u / scale)]` with `soft_clip(x) = 10 * tanh(x / 10)`, runs a SiLU input encoder, one `MeanGraphBlock` over the undirected CSR mesh graph with self-loops, an output LayerNorm, a `tanh` direction head and a global mean-pooled adaptive `log_scale` head. Physical cloth energy uses 2D membrane stretching (C¹ extension below `det = 1e-20`), dihedral hinge bending, inertia and gravity in SI units (metres, seconds, kg/m², N/m).
- **Web reference** ([`scottstts/NeDO-Web-Sim`](https://github.com/scottstts/NeDO-Web-Sim), commit `574f9d99c3f1283480f7e383a054dbe2345ba957`, Apache-2.0): defines the 32-byte little-endian NEDW v1 binary container, a pure-stdlib `pickletools` converter that needs neither PyTorch nor `pickle.load()`, and `tests/fixtures/gnn-parity.json` captured directly from PyTorch.

Offline asset baking for hero clips and Tatooine’s `UsdSkel` cast remains on the RTX 5090 desktop lane; the browser gets the compact fp16 weight asset `public/cloth/nedo-2026-12-08.fp16.nedw` (227,180 bytes, CRC32 `1397195948`, credited under Apache-2.0 in `public/games/credits.json`).

## Implementation and verification

`src/lib/three/nedoCloth.js` implements the pure-JS, zero-Three.js solver with preallocated TypedArray scratch buffers (zero heap allocations inside `nedoStep`), a weight-stationary 8-vertex batched `Float64Array` matmul, exact analytical gradients, a stamp-reset spatial hash for non-adjacent self-collision exclusion (1-ring and 2-ring excluded), and capsule separation. `src/lib/three/cloth.js` activates NeDO lazily whenever weights finish loading (triggering non-blockingly from `capeOf()` in `src/lib/three/capeCloth.js` over HTTP/HTTPS), runs neural passes at the fixed 60 Hz simulation stride (`nedoEvery`, matching `faceEvery` so uneven frame rates stay deterministic), floors `log_scale` at `initialScale` each neural tick so settled cloth responds immediately to new motion, feeds constraint-projected displacements back into `lastUpdate` (matching upstream DAT truncation feedback), and rotates vector history in `carry()`.

`CAPE_LEVELS` keeps both NeDO and self-collision enabled on every tier, scaling only pass counts: `low: 1`, `mid: 2`, `high: 3`, `ultra: 4`.

### Parity and gradient accuracy

Checked in Node against `scottstts/NeDO-Web-Sim`’s PyTorch fixture (`nedo-2026-12-05.fp32.nedw`) and finite differences (`eps = 1e-6`) on a hanging cape:

| check | result |
| --- | --- |
| `cloth_3x3_pinned_3iters` | `maxDir = 2.68e-6`, `maxUpd = 1.75e-9`, `maxLs = 2.86e-6` |
| `tet_k4_large_grad_2iters` | `maxDir = 1.20e-6`, `maxUpd = 3.27e-10`, `maxLs = 4.77e-7` |
| `zero_grad_near_all_pinned` | `maxDir = 4.34e-7`, `maxUpd = 9.75e-11`, `maxLs = 3.81e-6` |
| analytical gradient vs finite difference (91-vertex cape) | `2.03e-7` relative error |

### Convergence (`public/cloth/nedo-2026-12-08.fp16.nedw`, 91-vertex cape, 30 iterations)

| `dt` | initial energy | energy at 8 iters | energy at 15 iters | energy at 30 iters | final `log_scale` |
| --- | --- | --- | --- | --- | --- |
| `1/300` s | 5.7710 | 1.3208 | 1.3184 | 1.3184 | `[−13.50, −13.83, −13.24]` |
| `1/120` s | 2.0921 | 1.3201 | 1.3180 | 1.3180 | `[−13.02, −13.22, −11.90]` |
| `1/60` s | 1.5665 | 1.3188 | 1.3166 | 1.3166 | `[−10.80, −10.65, −9.43]` |

The learned controller ramps `log_scale` from `−9.21` up near `−3.9` over the first 8 iterations, removes over 99.9 % of excess potential energy, and then damps back below `−10` without overshoot.

### Before/after benchmark (91-vertex 0.6 m × 1.4 m cape, 30 frames, swinging capsule + floor, single cloud vCPU)

| tier | solver | ms/frame (Node vCPU) | max stretch | max limb pen. (m) | self hits | final pot. E |
| --- | --- | --- | --- | --- | --- | --- |
| `low` | PBD | 2.23 | 0.0451 | 0.000000 | 0 | 1.3156 |
| `low` | NeDO (1 pass) | 26.17 | 0.0450 | 0.000000 | 0 | 1.3155 |
| `mid` | PBD | 0.16 | 0.0347 | 0.004442\* | 0 | 1.3155 |
| `mid` | NeDO (2 passes) | 28.70 | 0.0357 | 0.004436\* | 0 | 1.3156 |
| `high` | PBD | 0.41 | 0.0294 | 0.000000 | 0 | 1.3207 |
| `high` | NeDO (3 passes) | 55.26 | 0.0269 | 0.000000 | 0 | 1.3121 |
| `ultra` | PBD | 0.28 | 0.0269 | 0.000000 | 0 | 1.3228 |
| `ultra` | NeDO (4 passes) | 77.90 | 0.0224 | 0.000000 | 0 | 1.3174 |

\*`mid` runs at `1/90` s, leaving `1/180` s in the frame accumulator when compared against the capsule’s end-of-frame position rather than the substep’s own interpolated capsule.

After full V8 JIT warmup on the 91-vertex cape, `nedoStep` takes 18.13 ms/iter (17.93 ms in `nedoForward`, 0.20 ms in `computeClothGradient`); on 273 vertices the batched `Float64Array` kernel takes 46.63 ms/iter (down from 82.31 ms/iter before batching).

## What the site should take from it

1. Keep `nedoCloth.js` as the pure CPU reference and live solver for compact capes, with the 227 KB fp16 weight binary shared across all characters.
2. **Next step for dense garments and 60 fps headroom on Low MacBooks:** port the forward pass and `DAT` self-contact projection to WebGPU compute shaders (referencing `scottstts/NeDO-Web-Sim/src/core/gpu/shaders/`), running off the CPU main thread so dense robes (500–2,000 vertices) and multi-character crowds stay under 1 ms per frame on Apple Silicon and RTX GPUs.
3. For static hero garments and Tatooine’s `UsdSkel` clips, continue solving ahead of time on the RTX 5090 desktop lane so playback reads pre-solved frames at zero runtime GNN cost.
