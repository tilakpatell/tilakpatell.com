# FL2: the Death Star onto the runtime

Lane FL2 for `/deathstar` (`docs/superpowers/plans/2026-10-15-engine-floor-laneFL2-onto-the-runtime.md`). The page has two 3D pictures, the hero (`deathstar/DeathStar3D.js`) and the trench run (`deathstar/Trench3D.js`), and each makes its own `WebGLRenderer`, `EffectComposer` and watchdog. They become one `'glsl'` module whose pictures are views of the runtime’s one canvas (`runtime/views.js`), as Middle-earth’s are. `/deathstar/inside` is lane FL3’s.

## The before (`main` at 7f624835, 2026-12-12)

- `before/deathstar.webp`: `node scripts/autopilot-check.mjs --skip lint,test,build --routes /deathstar --shots fl2-deathstar --before` (with `CHROMIUM` set to the container’s Chromium), 960 × 600, software WebGL. Every core page and `/deathstar` loaded clean (“everything green”).
- The probe’s rows (`scripts/perf-probe.mjs deathstar`, Low and High, software GL): being run; they go here.
