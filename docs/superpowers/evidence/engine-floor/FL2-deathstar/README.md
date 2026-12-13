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

## What moved

| before | after |
| --- | --- |
| `DeathStar3D.js` and `Trench3D.js`: a `WebGLRenderer` each (no alpha, multisampled, sRGB), an `EffectComposer` each, a watchdog each (fewer pixels, then no bloom), a lost-context listener each | one `'glsl'` world module, `module.js` (`sharpness: 'own'`, `calibrate: false`, ratio 1.75: the trench’s, the sharper of the two), mounted by `pages/DeathStar.jsx` with `useWorld`; each picture adds a view of the runtime’s canvas (`runtime/views.js`) with its own state (the house tone map at 1.05, the hero’s shadow map) and draws through `view.draw` on a tick of the world’s loop (`world.tick`, started and stopped as it comes on and off screen); the world’s level is the watchdogs’ steps, from the runtime’s governor or, where every frame is too slow for it to judge, the watchdogs’ own rule (below); a loss reaches each picture through `world.stage` |
| `Hero3D.jsx`: `useFrameLoop`; `TrenchRun.jsx`: one `requestAnimationFrame` loop for the 2D trench and the 3D one | the hero’s frame on its tick; the trench’s frame on its tick while the 3D one is on, the 2D trench on its own loop otherwise |

`health` (`renderers`): 11 → 9, its budget lowered to 9 with it (`docs/health/budgets.json`).

## The pictures: 0 pixels off

`tools/ds-shots.mjs` is Cybertron’s shooter (`../FL2-cybertron/tools/cy-shots.mjs`) on `/deathstar`: the page’s clock installed at 2026-12-06T12:00:00Z and paused, stepped 16 ms a frame; `Math.random` seeded, started again before each shot’s frames, the page’s time put at one moment there; the GPU timer hidden; `tp-worlds`, `tp-3d` and the tier set; 1280 × 800, software WebGL. Each tier: the hero (`.ds-hero`, 40 frames) and the trench at its start card, scrolled to (`.trench-screen`, 40 frames). `--ref` shoots a worktree of a ref, `--root` a checkout as it stands (an experiment’s), `--compare` counts every pixel that differs at all.

`main` at `77dae26e` against the branch with it merged in (`482760be`; the same four were 0 off `main` at `45dfd3c6` against the branch at `e45c9a62` before it):

| shot | pixels | differing |
| --- | --- | --- |
| low: the hero | 1,356,800 | 0 |
| low: the trench | 590,848 | 0 |
| high: the hero | 1,356,800 | 0 |
| high: the trench | 590,848 | 0 |

No console error on either side; `main` against itself, 0. `before/` and `after/` hold them as WebP, 640 wide.

What the compare found on the way, each a bug fixed, none a tolerance:

- **The hero at a fifth of its pixels** (762,925 off at Low). A picture sized its composer at the view’s ratio as it was made, when the runtime’s buffer had not yet grown to the view, so the ratio was what fitted (300 wide of 1,280); the view’s ratio rose with the buffer and the composer never heard. Each picture now sizes again when its view’s ratio moves (`drawnAt`).
- **The trench frozen.** The runtime’s loop runs while its box is on screen (`useWorld`’s observer), and the box was the hero’s, at the page’s top: scrolled to the trench, the loop stopped, and the trench showed the frame it came in on (its camera 314,704 pixels off main’s). The box is held to the screen (`.ds-world`, `position: fixed`).
- **Seven stars a shade off** (1 level, under the hero’s fade). Shown, the fixed box was a layer of its own, and the page’s CSS stars (`.ds-stars`, 420 px tiles at 0.7) under the hero’s mask were blended a level apart. Found by elimination, each an uncommitted experiment shot with `--root`: main’s renderer with an alpha channel, 0 off main (not the canvas’s alpha); the hero’s own canvas hidden, 7 (not the second canvas); the runtime’s canvas in the flow, 7 (not its position); the box back at the page’s top, 0 on the hero (the box). Hidden (`visibility: hidden`, which the observer doesn’t read), 0 on both.

## The probe: no slower

`node scripts/perf-probe.mjs deathstar` (1470 × 956 at 2×), `main` at `45dfd3c6` and the branch, run in turn in the same container on 2026-12-13, software GL; the phases are the probe’s (the load, 4 s settling, 6 s idle on the hero, then the trench, then all of it):

| route | machine | drawn on | quality | ready s | fps | p50 ms | worst 1 % ms | main ms | GPU ms | draws | programs | late pipelines |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| /deathstar | container, main | own: webgl2 | low | 21.3 | 21.9 | 2.9 | 553 | 0 | - | 18 | 86 | 61 |
| /deathstar | container, branch | webgl | low | 18.8 | 31.4 | 2 | 340 | 0 | - | 15 | 71 | 46 |
| /deathstar | container, main | own: webgl2 | high | 22 | 3.7 | 134.6 | 1,063.9 | 0.8 | - | 38 | 74 | 49 |
| /deathstar | container, branch | webgl | high | 20.4 | 7.4 | 151.2 | 834.6 | 1.2 | - | 42 | 73 | 48 |

By phase, p50 ms, main → branch: at Low the hero alone 126.3 → 85.9, the trench 2.7 → 2.0; at High the hero alone 127.4 → 134.4 (within a run’s spread), the trench 496.5 → 153.2. High’s whole-run p50 is higher only as the mix is: the branch draws three times the trench’s frames in the same seconds. The two pictures’ programs are linked once, on one context (programs 86 → 71 at Low).

The first after run read High slower (the hero alone 408 ms p50): the runtime’s governor (`lib/three/pace.js`) takes a frame over 250 ms for a pause and judges none, so where every hero frame took 400 ms it never stepped down, where the hero’s own watchdog had. The world keeps that watchdog’s rule beside the governor (`module.js`’s `watch`: three seconds of four frames or more at a mean of 36 ms or more is a step), the level the lower of the two in quality; the probe above is with it. A frame in software is the CPU’s time: the owner’s machines fill the real rows.
