# FL2, the page scenes: the paper plane on the pages’ world

The first group of lane FL2’s page scenes ([the hand-off](../../../HANDOFF-engine-floor.md), [the decision](../../../../decisions/2026-12-13-the-page-scenes-are-views-of-one-pages-world.md)), pull request #2080, 2026-12-13, against `main` at `c2257295`.

## What moved

The contact page’s paper plane (`src/components/contact/PaperPlane.jsx`, `plane/scene.js`) drew on a `WebGLRenderer` and a loop of its own through `lib/three/useScene`. Now:
- it is a view of the runtime’s canvas, on a tick of the loop of one world for the pages (`src/runtime/pageWorld.js`);
- `src/runtime/usePageScene.js` is useScene with that world as its `drive`;
- App mounts `src/runtime/PageWorldSlot.jsx` beside the ambience, which loads `PageWorldMount.jsx` and the runtime only once a scene wants the world (`pageWants.js`).

On a handheld the plane keeps its own renderer (`onRuntimeHere`) until the owner rules.

## The pictures: 0 pixels off

`tools/pages-shots.mjs`, the Death Star’s shooter (`../FL2-deathstar/tools/ds-shots.mjs`) on the page scenes. It runs the page’s clock paused and stepped, with a seeded `Math.random`. It shoots the plane’s box, or the window where there is no 3D, on `main` (`--root`, a worktree at `c2257295`) and on the branch.

| shot | pixels | differing | most off (0–255) |
| --- | --- | --- | --- |
| low-plane | 200260 | 0 | 0 |
| high-plane | 200260 | 0 | 0 |
| low-still-plane (reduced motion) | 200260 | 0 | 0 |
| high-still-plane (reduced motion) | 200260 | 0 | 0 |
| phone-on-plane (390 × 844, a phone’s agent, 3D on) | 72930 | 0 | 0 |
| phone-auto-plane (the same, Auto: no 3D) | 329160 | 0 | 0 |

The branch’s desktop shots have two canvases in the plane’s box: the plane’s own, and the world’s laid under it as the lead view (`runtime/views.js`). The phone has one, its own renderer’s, as on `main`: the switch holds. A copy of each, 640 wide, is in `before/` and `after/` with each run’s `report.json`.

## The handover

`tools/handover.mjs`: Contact, then `/deathstar`, whose world takes the runtime, then Contact again, twice over. At each stop it waits for the picture’s `data-gl="on"`.

| stop | drawn in (ms) | canvases in the plane’s box |
| --- | --- | --- |
| /contact | 1357 | 2 |
| /deathstar | 3249 | 0 |
| /contact | 1342 | 2 |
| /deathstar | 2598 | 0 |
| /contact | 1235 | 2 |

Every stop drew, and the page logged no error but the network this container is refused.

## The probe

`tools/probe.mjs --built`, the built site (`vite preview`), software GL. It measures the plane’s first frame from the page’s start, then ten seconds of frame gaps, and counts the WebGL contexts made. Three runs each, main and branch interleaved:

| | first frame, Low (ms) | first frame, High (ms) | frames a second | p50 (ms) | p95 (ms) | WebGL contexts |
| --- | --- | --- | --- | --- | --- | --- |
| main | 590, 641, 587 | 541, 661, 596 | 59.5–60 | 16.7 | 16.7–16.8 | 3 |
| branch | 692, 691, 659 | 711, 906, 754 | 59.6–60.1 | 16.7 | 16.7–16.8 | 3 |

The pace is the same. On a fresh visit the first frame is about 0.1 s later: the runtime’s chunk loads and makes its renderer before the plane is drawn (in the plane’s place, so the contexts stay three).

The first build was 0.42 s later (about 1,040 ms). Marks across the chain found the cause: the world’s mount waited about 300 ms for React to reveal the `Suspense` boundary it was lazy-loaded behind (React throttles that reveal against flashes). The slot now imports the mount itself.

On the dev server (`tools/probe.mjs` without `--built`) both draw 60 a second.

## The second group: the projects’ cartridges

Pull request #2329, 2026-12-13, against `main` at `b924262c`. `src/components/projects/Cartridges.jsx` draws through `usePageScene`, and `cartridges/scene.js` calls `ctx.createRenderer`, with its neutral tone passed as an option where it had set it on the renderer it was given.

The renderer is the world’s, shared by every view, and what the scene sets on it stays its own. `views.js` keeps each view’s state: its tone mapping, exposure, colour space and shadow map (`STATE`, `readState` and `putState`). `add` enters the new view, so what its maker sets next is its own. The pages’ world enters a view before each of its ticks, and `draw` enters it again. `views.test.js` pins it (“gives each view its own renderer state”). A first version of this change kept the tone a second time in `viewRenderer`, and was taken out before merging: it was the same thing again.

### The pictures

`tools/pages-shots.mjs --scenes cartridges`:

| shot | pixels | differing | most off (0–255) |
| --- | --- | --- | --- |
| low-cartridges | 177792 | 0 | 0 |
| low-still-cartridges | 177792 | 0 | 0 |
| high-cartridges | 177792 | 28319 | 211 |
| high-still-cartridges | 177792 | 25234 | 199 |
| phone-on-cartridges | 92730 | 0 | 0 |
| phone-auto-cartridges | 329160 | 0 | 0 |

High differs only along the edges, of the cards and of the labels’ letters, and the reason is `main`’s own rounding:

- At High the cartridges draw at 1.25 pixels a CSS pixel into a box 462.4 CSS pixels wide.
- `lib/three/renderer.js` rounds the box to 462 and sizes the buffer to 577 (462 × 1.25 = 577.5, floored). three then rounds the same 577.5 the other way for the viewport, 578.
- So `main` draws the scene a pixel wider than its buffer and loses the last column. The view’s viewport is its buffer’s width, 577.
- At Low the ratio is 1, and both come to 462.

With `main`’s 578 put on the view for a run (`views.js`’s viewport from the rounded box times the ratio), both High shots were 0 pixels off. The branch keeps the buffer’s width. The phone keeps its own renderer, as on `main`.

### Pointing, the handover and the probe

**Pointing.** On `/projects` at High, the pointer swept along the fan names a cartridge (“DEVSPACE · HACKATHON”), and the click opens `/projects/devspace`. It is the same on `main` and the branch, with no page error. The world’s canvas takes no pointer events while it leads, so the wrap gets them as before.

**The handover.** `tools/handover.mjs --scene cartridges`: Projects, the Death Star, Projects, twice over. Every stop drew (2.0, 3.0, 2.8, 2.6 and 2.7 s), with 2 canvases in the box on Projects and no page error.

**The probe.** `tools/probe.mjs --built --scene cartridges`, three runs each, `main` and the branch interleaved:

| | first frame, Low (ms) | first frame, High (ms) | frames a second | p50 (ms) | p95 (ms) | worst gap (ms) | WebGL contexts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| main | 1720, 1789, 1787 | 2419, 1965, 2105 | 56.7–59.2 | 16.7 | 16.7–16.8 | 133–283 | 3 |
| branch | 1818, 1769, 1830 | 2204, 2157, 2163 | 56.5–59.2 | 16.7 | 16.7–16.8 | 83–167 | 3 |

The pace is the same. The first frame is within the runs’ spread: Low 1765 ms against 1806 averaged, High 2163 against 2175.

## The third group: the experience page’s motifs

Pull request #2354, 2026-12-14, against `main` at `aecd2253`. `src/components/experience/Motif3D.jsx` draws its six motifs (capacity, roadmap, stream, spectrum, heatmap, graph) through `usePageScene`. `motif3d/stage.js`, which every motif builds on, calls `ctx.createRenderer`. The shadow map it turns on is its view’s own (`views.js`’s state for each view, as for the cartridges).

### The pictures

`tools/pages-shots.mjs --scenes motifs`: each motif’s box, Low and High, in flight (the paused clock) and still (reduced motion), and the phone’s two.

- **Still, and the phone.** Every shot is 0 pixels off, but two. Low’s still capacity is 4 pixels off by 1. The phone’s auto capacity, which draws no 3D, is 15 pixels off by 1, `main`’s own noise.
- **In flight.** Capacity, roadmap, stream and heatmap are 0 pixels off. The spectrum is off by up to 132 (Low 50,319 pixels, High 50,816), and the graph by up to 24 (Low 7,274, High 8,562).
- **Why those two.** The world’s renderer has the frame guard (`lib/three/frameGuard.js`): a new material stays out of the frame until its shader is ready, and under the shots’ paused clock some were not yet ready. With the guard off for a run (`window.__tpGuardOff`), all twelve were 0 pixels off. In real time, on the dev server, the branch’s spectrum is its blue at 0.3, 0.7, 1.2 and 4 s.
- On the branch the box holds 2 canvases (the scene’s, the world’s); on `main`, 1.

### The probe

`tools/probe.mjs --built --scene motifs`: the first motif brought into view for its first frame, then the page scrolled top to bottom over 10 s, so each motif comes into view and draws. Three runs each, `main` and the branch interleaved:

| | first frame, Low (ms) | first frame, High (ms) | frames a second, Low | frames a second, High | worst gap (ms) | WebGL contexts | motifs drawn |
| --- | --- | --- | --- | --- | --- | --- | --- |
| main | 954, 951, 926 | 1411, 1549, 1442 | 48.3–49.1 | 38.1–41.3 | 217–267 | 9 | 6 |
| branch | 1094, 961, 897 | 1573, 1457, 1219 | 55.6–55.9 | 45.9–51.5 | 100–250 | 3 | 6 |

Six scenes of their own made six renderers and contexts. As views they share the world’s one, so the page holds three contexts in place of nine, and the scroll runs faster on both tiers. The first frame is within the runs’ spread (Low 944 against 984 averaged, High 1467 against 1416).

### The handover, and what it found

`tools/handover.mjs --scene motifs`: Experience, the Death Star, Experience, twice over, three runs with #2353’s `useScene`. Every stop drew: the first motif in 1.3 to 2.8 s, the Death Star in 2.6 to 3.4 s, with 2 canvases in the motif’s box and no page error.

Run with more rounds, the way back sometimes left the first motif undrawn, on `main` as on the branch. Back on the page, `restoreScroll` put the scroll back in the very frame `useScene`’s on-screen observer worked out its first entry. The entry came stale, and Chromium never worked it out again. #2353 fixed that in `useScene` before this group landed (`landed/runtime.md`, “A scene seen again on the way back to its page”).

## The fourth group: the travel page’s scenes

Pull request #2369, 2026-12-14, against `main` at `8a572198`. All four are on `/travel`:
- the mist over the hero and over the band (`mist/Mist.jsx`);
- the globe (`travel/globe3d/Globe3D.jsx`);
- the lamplight (`peace/Lamplight.jsx`);
- Akshardham (`travel/akd3d/AkdStage.jsx`).

Each draws through `usePageScene`, and its `scene.js` calls `ctx.createRenderer`.

The move found one gap in `viewRenderer`. Outside a draw, a view’s renderer passed `getDrawingBufferSize` through to the world’s whole canvas. The mist sizes its shader from it as it is resized, and Akshardham its freeze picture. It now says the view’s buffer, as `views.js` does while the view draws (`pageWorld.test.js`, which fails on `main`).

Akshardham sets its own pixel ratio at create (`setPixelRatio`), which a view ignores. On `main`, `createRenderer`’s first `setSize` put the ratio back, so nothing changes.

### The pictures

`tools/pages-shots.mjs --scenes travel`. The tool now brings each travel box into view, since below the fold a scene isn’t made. It skips the picture of a box that never drew, because the globe’s is hidden until it draws.

| scene | Low, Low still, High, High still | phone on, phone auto |
| --- | --- | --- |
| the globe | 0 px off | 0 px off |
| the lamplight | 0 px off; once, Low in flight 92,737 px off by up to 5, and 0 in the next run | 0 px off |
| Akshardham | Low 0 px off; High 364,321 px off by up to 73, at edges only | 0 px off |
| the mist over the hero | 407,740 to 470,584 px off, by up to 76 | 0 px off |
| the mist over the band | 343,630 to 347,988 px off, by up to 60 | 0 px off |

Each difference was run down:

- **Akshardham at High.** This is `main`’s own rounding, as with the cartridges. Its box is 631 CSS pixels tall, 788.75 at 1.25: the buffer is floored to 788, and three’s viewport is rounded to 789. With `main`’s rounded viewport put on the view for a run, both High shots were 0 px off.
- **The mist’s clock.** The mist starts at `40 + Math.random() * 200` s, and the pages’ world draws on `Math.random` before the mist is made. The shots’ seeded random therefore gives the branch another start. With the start pinned in both checkouts for a run, the hero’s mist and the lamplight were 0 px off, Low, High and Low still.
- **The band’s copy.** With the start pinned, the band’s mist was still 77,364 to 77,399 px off, by up to 3, ±1 a channel. That stayed with the mist’s dither pinned, and with it taken out. The band isn’t the world’s lead: it is shown by `views.js`’s copy into its own canvas, a 2D `drawImage`, which rounds the mist’s half-transparent pixels. The hero, which leads, goes through no copy and is 0 px off.

On the branch, each box but the band’s holds 2 canvases (the scene’s and the world’s); on `main`, 1.

### Pointing, the handover and the probe

**Pointing.** On `/travel` at High, the element at the globe’s centre is its own canvas, as on `main`. The world’s canvas takes no pointer events. A drag turns the globe, the wheel zooms it, the canvas takes focus, and two arrow keys turn it, on `main` and the branch alike, with no page error.

**The handover.** `tools/handover.mjs --scene travel`: Travel, the Death Star, Travel, twice over, two runs. Every stop drew: the globe in 1.4 to 2.6 s (`main` 1.1 to 2.5), the Death Star in 3.8 to 5.2 s, with no page error.

**The probe.** `tools/probe.mjs --built --scene travel`: the hero’s mist first, then the page scrolled top to bottom over 10 s. Three runs each, `main` and the branch interleaved, and three more on Low over 4 s:

| | first frame, Low (ms) | first frame, High (ms) | frames a second, Low | frames a second, High | p50, Low (ms) | WebGL contexts | scenes drawn |
| --- | --- | --- | --- | --- | --- | --- | --- |
| main | 987, 964, 989; 1090, 958, 1018 | 1423, 1859, 1383 | 28.0–29.0 | 21.5–23.1 | 33.3 | 8 | 5 |
| branch | 1594, 1278, 1113; 1360, 1152, 1153 | 1524, 1772, 1373 | 32.8–36.4 | 22.4–27.1 | 16.7 | 3 | 5 |

- The page holds 3 WebGL contexts in place of 8, and the scroll runs faster.
- On High, the first frame is the same: 1556 ms averaged against 1555.
- On Low, the hero’s mist draws its first frame about 0.3 s later on a fresh load: 1275 ms averaged against 1001. Its box is on screen from the start, so the pages’ world is made before it draws, where `main`’s mist made a small renderer of its own. The CSS fog is there meanwhile, and the page isn’t held.

## The ambience: measured, and kept out

2026-12-14, against `main` at `a586a323`. The ambience is the fan themes’ scene, full-screen behind every portfolio page. Its move was two lines: `ambience/Layer.jsx` called `usePageScene` in place of `useScene`, and `kit.js`’s one renderer was `(ctx.createRenderer ?? createRenderer)(canvas, …)`. That change was built and measured, then dropped ([the decision](../../../../decisions/2026-12-14-the-ambience-keeps-its-own-renderer.md)). The tools stay:
- `tools/probe.mjs --scene ambience` (or `ambience-travel`) `--theme jedi`: the theme pinned for the session (`tp-theme-pin`, a plain id), the ambience’s first frame, then the page scrolled with its own scenes over it. The ambience is off on Low, so it runs `--tiers mid,high`.
- `tools/pages-shots.mjs --scenes ambience`: four families (Star Wars, Stark, Dunder Mifflin, Middle-earth) on `/resume`, a page with no scene of its own.

### The probe

`--built`, 10 s, `main` and the branch interleaved. All numbers are from **software GL** in the container, where `views.js`’s copy of a view is a readback.

| page | | first frame, mid (ms) | first frame, High (ms) | frames a second, mid | frames a second, High | worst gap (ms) | WebGL contexts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/experience` (2 runs) | main | 1265, 1275 | 1134, 1306 | 45.4, 43.2 | 29.5, 33.1 | 1017–1117 | 4 |
| | branch | 1338, 1320 | 1433, 1309 | 43.6, 48.4 | 33.0, 28.7 | 1000–1083 | 3 |
| `/travel` (4 runs) | main | 1323, 1131, 1531, 1447 | 1682, 1638, 1291, 1344 | 22.5, 26.3, 22.8, 21.6 | 19.1, 20.5, 20.2, 17.8 | 333–467 | 4 |
| | branch | 1830, 1672, 2004, 1757 | 1738, 1768, 1801, 1976 | 22.7, 22.2, 23.3, 23.1 | 17.7, 17.2, 19.1, 18.2 | 317–450 | 3 |

- On `/experience` it was even: a context fewer, and the same pace.
- On `/travel`, the scroll at High ran 7% slower (19.4 → 18.1 frames a second averaged). The ambience’s first frame came 0.46 s later at mid (1358 → 1816 ms) and 0.33 s later at High (1489 → 1821 ms). It waited for the pages’ world to be made, where on `main` it made a small renderer of its own.
- Why: the ambience covers the screen, so as a view it becomes the world’s lead. The hero’s mist, which led before, is then shown by the per-frame copy, as are the band’s mist, the globe, the lamplight and Akshardham.

### The pictures

`tools/pages-shots.mjs --scenes ambience --runs high,mid,high-still,phone-on --frames 20`, `main` against the branch. On a phone’s width, all four families were 0 px off (each keeps its own renderer there). Elsewhere the Middle-earth shots were 0 to 4 px off. The others were 13 to 9,945 px off in 1,024,000, at thin lines and edges, by up to 150. That is most likely the multisampling: the world’s canvas takes the tier’s, while the ambience multisamples only Middle-earth, and only at High. It was not run down further once the change was dropped.

### What would reopen it

A measurement on a real graphics chip, where the copy is not a readback, or the pages’ world asked for as a page opens, so that a scene in view on load does not wait for it.

## FL3: the pages’ world on the node renderer, held

2026-12-14, against `main` at `a4e49cc0` ([the decision](../../../../decisions/2026-12-14-the-pages-world-holds-on-the-classic-renderer.md)). The pages’ world is one renderer for every page scene, so it is ported whole. Before any twin was written, `runtime/pageWorld.js` was set to `shading: 'nodes'` on a scratch build: the node renderer over WebGL 2, as the container has no WebGPU. It was measured on the one group with no GLSL, the experience page’s six motifs.

`tools/probe.mjs --scene motifs --built --seconds 8`, the classic and the node renderer interleaved, five runs each; the last two runs with `--main` (the main thread’s script and task time over the scroll, from Chrome’s own counters). All numbers are from **software GL**.

| run | first frame, Low (ms) | first frame, High (ms) | frames a second, Low | frames a second, High | worst gap (ms) |
| --- | --- | --- | --- | --- | --- |
| classic | 1193, 995, 1094, 867, 1280 | 1689, 1433, 1650, 1605, 1243 | 53.6, 54.3, 55.6, 55.1, 52.6 | 51.1, 50.0, 51.5, 49.8, 42.0 | 100–250 |
| node renderer | 1405, 1156, 1400, 1302, 1457 | 1820, 1863, 1722, 1776, 2080 | 51.4, 52.0, 52.9, 54.9, 51.4 | 42.9, 44.9, 40.1, 43.9, 38.9 | 200–367 |

| `--main` run | script, Low (ms over 8 s) | script, High | script a frame, High (ms) |
| --- | --- | --- | --- |
| classic | 558, 710 | 668, 1001 | 1.7, 3.0 |
| node renderer | 716, 992 | 1109, 1153 | 3.2, 3.7 |

- High ran 14% slower (48.9 → 42.1 frames a second averaged), Low 3% slower (54.2 → 52.5). The p95 at High went from 33 to 50 ms in four runs of five.
- The first frame came 0.26 s (Low) and 0.33 s (High) later, averaged.
- All six motifs drew on the node renderer, with 3 WebGL contexts on both.
- The main thread’s script a frame went up with no twin in the scene. That is the node renderer’s own cost a draw, which the design found on /fly (§1.7), so twinning the other scenes cannot win it back.

What would reopen it: the same probe with the module flipped, run on WebGPU on the owner’s machine.

## Left

The page scenes are done but the ambience, which stays on its own renderer on measurement (above). FL3 for the pages’ world is held for the owner’s WebGPU row (above). A scene in view as its page loads waits for the pages’ world to be made (the travel page’s mist, 0.3 s on Low): the world could be asked for as such a page opens. Phones are the owner’s ruling.
