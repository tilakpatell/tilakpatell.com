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

## Left

The rest of the page scenes, a pull request a group: the projects’ cartridges, the experience motifs, the travel scenes (the mist, the globe, the lamplight, Akshardham), the ambience last. Each opts in with `usePageScene` and `ctx.createRenderer`. Phones are the owner’s ruling.
