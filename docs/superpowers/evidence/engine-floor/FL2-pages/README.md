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

## Left

The rest of the page scenes, a pull request a group: the travel scenes (the mist, the globe, the lamplight, Akshardham), the ambience last. Each opts in with `usePageScene` and `ctx.createRenderer`. Phones are the owner’s ruling.
