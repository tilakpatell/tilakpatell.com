# FL2: the Death Star onto the runtime

Lane FL2 for `/deathstar` (`docs/superpowers/plans/2026-10-15-engine-floor-laneFL2-onto-the-runtime.md`). The page has two 3D pictures, the hero (`deathstar/DeathStar3D.js`) and the trench run (`deathstar/Trench3D.js`), and each makes its own `WebGLRenderer`, `EffectComposer` and watchdog. They become one `'glsl'` module whose pictures are views of the runtime’s one canvas (`runtime/views.js`), as Middle-earth’s are. `/deathstar/inside` is lane FL3’s.

## The before (`main` at 7f624835, 2026-12-12)

- `before/deathstar.webp`: `node scripts/autopilot-check.mjs --skip lint,test,build --routes /deathstar --shots fl2-deathstar --before` (with `CHROMIUM` set to the container’s Chromium), 960 × 600, software WebGL. Every core page and `/deathstar` loaded clean (“everything green”).
- The probe (`CHROME=<the container’s Chromium> QUALITY=<q> node scripts/perf-probe.mjs deathstar`), software GL (SwiftShader), so the frames are the CPU’s; the owner’s machines fill the real rows:

| route | machine | drawn on | quality | ready s | fps | p50 ms | worst 1 % ms | main ms | GPU ms | draws | programs | late pipelines |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| /deathstar | container | own: webgl2 | low | 21.4 | 23.7 | 2.4 | 543.8 | 0 | - | 14 | 86 | 61 |
| /deathstar | container | own: webgl2 | high | 22.8 | 3.2 | 207.2 | 1074.9 | 1.2 | - | 42 | 74 | 49 |

  By phase at Low: load 0.7 ms p50, idle (the hero alone) 139 ms p50, the trench 2.3 ms p50 with hitches to 1.1 s (its shaders linked as it comes on screen, 14 links in one frame). At High, the trench at 518 ms p50. The hero and the trench are two contexts today (`trench-gl` in the probe’s GL calls), each linking its own programs.
