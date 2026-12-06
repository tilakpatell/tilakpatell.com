# FL2, Cybertron: onto the runtime

Lane FL2 of the engine floor (`docs/superpowers/plans/2026-10-15-engine-floor-laneFL2-onto-the-runtime.md`; the design’s §4.3) for Cybertron’s world, `/cybertron`. Branch `claude/engine-floor-fl2-cybertron`, from `main` at `77a7e282` with `main` merged in at `aae0d89f` (the places lane’s last piece, `game/effects.js`, landed in between: every shot and number below is against `aae0d89f`). Measured in the cloud container on 2026-12-06: headless Chromium, SwiftShader WebGL, no WebGPU device. The WebGPU rows are the owner’s machines’ and are left empty.

## What moved, and what did not

| before | after |
| --- | --- |
| `game/scene.js`: a `WebGLRenderer` of its own (no multisampling, sRGB, the tier’s pixel ratio, the shadow map at High), a frame guard on it, a lost-context listener, `lib/three/pace` setting the post’s sharpness | the same scene on the runtime’s renderer (`rt.gfx.renderer`): no tone mapping by the renderer and `renderer.info` counted over the frame, set only while it draws and put back after (`during`), the shadow map lent for its life and given back as it goes; the runtime’s governor’s level as the post’s sharpness (`lowerQuality`, `qualityStep.js`, the pace’s own steps in order) |
| `GameWorld.jsx`: its own `requestAnimationFrame` loop, its canvas, a `ResizeObserver` fitting it | `game/module.js`, a `'glsl'` world module (`antialias: false`, `sharpness: 'own'`, `canvas: 'screen'`, the tier’s ratio, `calibrate: false`), mounted with `useWorld` in a `WorldHost` (`.cyw-canvas`); the page’s frame (the keys, a pad, the thumbs, the sim’s step, the sounds, the HUD) handed over in `props.frame` and run from the world’s draw; its setting up (the first area, ready on the chip) in `props.setup`, awaited from the world’s prepare, the canvas sized to the box first |
| the post: the universe map’s (`universe/post.js`, an `EffectComposer` with its own grade) | the same, on the runtime’s renderer: `rt.gfx.post` has no pass that reads depth on the classic backend (the universe map’s FL2 left its own the same way); it goes with the port (FL3) |

The six lanes’ work is as they left it: the warm-up (`ready.js`), the letting go (`held.js`), the tier cuts (`catalog.js`’s `fileFor`), the HUD through refs (`GameHud.jsx`, `hudWrite.js`, `sim.gauge()`). The keys stay the page’s own, as the Avengers’ HQ games kept theirs (`rt.input` is a step of its own, owed with the port).

Not moved, and why: one canvas a page (`runtime/useWorld.js`’s header, Middle-earth’s rule). A second `useWorld` takes the runtime from the first, so the page’s other pictures can come onto it only as views of the world’s canvas (`runtime/views.js`), each a change to the picture to be shot again: the city behind the page (`world/CybertronBackdrop3D.js`, its own `WebGLRenderer` and `CybertronBackdrop.jsx`’s loop), the planet and the transformation stage (`useScene`, lane FL4’s, and the owner’s rule keeps page scenes on it till then) and Roll out (`rollout/RollOut3D.js` on `lib/stage3d`). Written into `docs/superpowers/HANDOFF-worlds.md` (Cybertron) and the engine floor’s hand-off.

## The pictures: a repair changes no pixel

`tools/cy-shots.mjs` shoots the world on Vite’s dev server of a checkout, the same way on both:

- the page’s clock installed at 2026-12-06T12:00:00Z and paused, stepped 16 ms at a time; `Math.random` a seeded sequence, started again before each shot’s frames, and the page’s time put at one moment there (a minute apart a shot);
- nothing of the game steps before the world is shown (its frame starts with `gl === 'on'`, on both floors), and a bridge crossed holds the scene’s render as GameWorld holds the sim, so the frames the far side took to load, which differ from run to run, step nothing;
- after each frame, real time till what it asked for is in (the scene’s objects counted and the frame guard’s pending, the same three times running);
- the GPU timer hidden; only the world’s box (`section.cyw`, its HUD with it) shot, as a lossless PNG; `--compare` counts every pixel that differs at all.

Each tier: Iacon at rest (40 frames), the change to the truck half way (24 frames after Q) and done (40 more), then Kaon, the base and Jasper (40 frames each after the crossing). The tablet (820 × 1180, touch, an iPad’s agent, mid): Iacon at rest, then playing with its thumbs. 1280 × 800 otherwise.

`main` at `aae0d89f` against the branch at `91bf90d2`:

| shot | pixels | differing |
| --- | --- | --- |
| low: Iacon, the change, the truck, Kaon, the base, Jasper | 926,720 each | 0 each |
| high: Iacon, the change, the truck, Kaon, the base, Jasper | 926,720 each | 0 each |
| tablet: Iacon at rest | 905,280 | 0 |
| tablet: Iacon, playing, the thumbs up | 967,600 | 0 |

No console error on either side. `before/` and `after/` hold them as WebP, 640 wide (360 the tablet’s), with each run’s `report.json` (the state at each shot: the area, the form, where he stands, the frame’s calls and triangles, the same on both). `main` moved again before the merge, in nothing the world reaches; shot again at Low and on the tablet, `main` at `d0c645d4` against the branch with it merged (`91961bf4`), the eight shots are 0 pixels off too. Before that, `main` at `77a7e282` against the branch’s first commit gave 0 on the first four shots at Low too.

What the method met on the way: `go(area)` returns the crossing’s promise, which waits on the page’s clock, so it is called and not awaited; and the world’s gate (`tp-worlds`) and `tp-3d` are set, or the page shows its classic half only.

## The probe

`scripts/perf-probe.mjs cybertron` (the default 1470 × 956 at 2×; the journey now waits for the world’s loading line to go and plays it with `?autoplay`: it waited for any canvas, which the city behind the page is long before the world, and walked a world that wasn’t being played), `main`’s dev server (a worktree at `aae0d89f`) and the branch’s, run in turn, main first each time, the branch’s scripts driving both. The phases are the probe’s: the load, 4 s settling, 6 s idle, then 7.5 s walked and turned.

| quality | side | ready s | p50 ms | worst 1 % ms | main-thread ms a frame | draws |
| --- | --- | --- | --- | --- | --- | --- |
| low | main | 47.0 (a cold cache), 16.2, 16.3 | 868.8, 958.0, 960.2 | 1,334.7, 1,308.0, 1,357.7 | 9.5, 9.5, 9.5 | 129, 123, 126 |
| low | branch | 15.5, 15.3, 14.9 | 876.9, 951.5, 1,014.9 | 1,179.1, 1,411.6, 1,346.7 | 9.3, 9.4, 10.4 | 121, 163, 163 |
| high | main | 20.0, 19.2 | 3,507.0, 3,191.8 | 3,918.1, 3,355.1 | 15.0, 15.0 | 422, 422 |
| high | branch | 18.1, 16.9 | 3,323.5, 3,217.2 | 3,875.6, 3,755.8 | 13.1, 13.6 | 422, 379 |

No slower: at Low the main thread is 9.5 ms a frame on main and 9.7 on the branch (9.3 and 9.4 on two runs of three), the frame’s p50 929 against 948 ms, inside main’s own spread from run to run (869 to 960), the worst 1 % 1,334 against 1,313 ms; at High 15.0 against 13.4 ms on the main thread. The world is up a second or two sooner on the branch. Programs (78 at Low, 86 at High) and the pipelines made late (14 and 13) are the same. A frame in software is the chip’s time, not the page’s: these compare a before with an after and are not a real chip’s. An earlier single pair, the branch right after main’s long cost run, read Low slower (main thread 7.5 against 9.2 ms); the interleaved runs above are the ones to go by.

## The cost

`scripts/cybertron-cost.mjs` (the performance lane’s: every area at every tier, 1440 × 900, then `--tiers high --bridges 10`), main and the branch on their own dev servers in turn:

| tier | area | calls | triangles | programs | textures | MB on the chip | slips | seconds to the area, main → branch |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| low | iacon | 75 | 165,544 | 78 | 215 | 128.5 | 0 | 28.6 → 28.5 |
| low | kaon | 83 | 149,543 | 74 | 143 | 60.6 | 0 | 22.7 → 22.5 |
| low | base | 52 | 54,077 | 76 | 82 | 43.4 | 0 | 16.0 → 16.8 |
| low | jasper | 41 | 74,661 | 98 → 100 | 51 → 52 | 68.0 | 0 | 18.1 → 21.2 |
| mid | iacon | 80 | 178,600 | 78 | 215 | 152.5 | 0 | 34.1 → 35.2 |
| mid | kaon | 86 | 159,681 | 89 | 143 | 60.6 | 0 | 22.0 → 26.9 |
| mid | base | 52 | 57,467 | 91 | 82 | 43.4 | 0 | 16.4 → 15.9 |
| mid | jasper | 41 | 108,681 | 113 → 115 | 52 | 68.0 | 0 | 20.8 → 23.1 |
| high | iacon | 80 | 178,600 | 86 | 219 | 403.5 | 0 | 32.4 → 34.6 |
| high | kaon | 86 | 174,122 | 97 | 147 | 185.8 | 0 | 24.9 → 25.6 |
| high | base | 52 | 79,548 | 91 | 82 | 100.4 | 0 | 19.9 → 20.8 |
| high | jasper | 41 | 129,368 | 120 | 55 | 71.0 | 0 | 19.1 → 16.7 |

Where one number is given it is the same on both. Jasper’s two programs more at Low and Mid, and its one picture, are the run’s, not the branch’s: the Low pass again, one main and one branch after a first of each, gave 98 programs at Jasper on both and 52 textures on both (the branch’s first, 98 and 51); the seconds move by as much between two runs of one side. The change to a vehicle held 2 frames at Low and Mid and 3 at High on both (`changeHeld`), with no shader made mid-frame (`changeSlips` 0); the guard held nothing back at the first frame seen (`heldAtShow` 0); the downloads are the same to the hundredth of a megabyte. Ten crossings of Iacon and Kaon at High hold their counts on both, crossing after crossing (programs 132 and 127, textures 219 or 220 and 147, geometries 118 and 81; the heap 217 to 226 MB on main, 220 to 229 on the branch).

## The checks

- `npm run lint`: clean. `npm test`: 2,478 files and 26,460 tests pass (8 skipped); one test failed on a first run made while the cost script and a dev server shared the machine, and the whole suite passed run again alone. `npm run build`: green. `node scripts/health.mjs --check --skip build`: within budget. `node scripts/docs-check.mjs`: ok.
- The measure: `renderers` 13 → 12 (the world’s `WebGLRenderer` gone; left: `world/CybertronBackdrop3D.js`, Metherria’s, the Death Star’s two and the rest), `loops` 58 → 57 (`GameWorld.jsx`’s); `docs/health/budgets.json` lowered to them (14 → 12 and 58 → 57).
- `node scripts/autopilot-check.mjs --skip lint,test --routes /cybertron`: everything green, `/cybertron` in 13 s.
- `scripts/cybertron-cost.mjs`: above. `scripts/cybertron-cast.mjs`: the nine contact sheets, every robot in every state (it draws on a harness page of its own, which this change does not reach).
- `scripts/rollout-check.mjs`: three of the four bots play their campaigns; the fourth, Breakdown as a recruit by touch, misses on a button click timing out after 30 s, on main too (main’s run of that bot alone threw the same timeout). Roll out’s files are not touched here.
- `src/runtime/shading.test.js`: green (`'glsl'`).
- GitHub: `CI`, `AI`, `Docs`, the three `Worlds` and `Multiplayer` green on the branch.

## Left

- The city behind the page, the planet, the transformation stage and Roll out: each a view of the world’s canvas (`runtime/views.js`) or, for the page scenes, lane FL4’s `useScene` replacement; shot with this tool extended to the page, pixel for pixel.
- The keys through `rt.input`, the sounds through `rt.audio.bus()`, the saves through `rt.saves` (the record’s keys keep their names).
- FL3: the post (`universe/post.js`) as the runtime’s chain on the node renderer, then `shading: 'nodes'`, by this world’s port.
- The WebGPU rows: the owner’s machines.
