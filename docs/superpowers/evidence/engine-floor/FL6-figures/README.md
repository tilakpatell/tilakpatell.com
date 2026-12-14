# FL6, the living figures: the census

Lane FL6’s first task ([the plan](../../../plans/2026-12-14-engine-floor-laneFL6-figures.md), [the decision](../../../../decisions/2026-12-14-fl6-is-rescoped-to-the-living-figures.md), [the hand-off](../../../HANDOFF-engine-floor.md)), 2026-12-14, against `main` at `6d8ca2c3`. It covers every world whose figures `lib/three/animator.js` drives live, a mixer and a skeleton each: what they put in the scene graph, and what they cost the main thread. It picks the first world and sets its gate.

## How

```sh
node scripts/world-census.mjs --graph on --quality high --visits 1 --settle 40 /hogwarts /middle-earth /middle-earth/road /deathstar/inside /galaxy/coruscant/surface /cybertron /c-137
node scripts/world-census.mjs --graph on --quality low --visits 1 --settle 40 /deathstar/inside /galaxy/coruscant/surface
```

`--graph on` serves the dev server, because the hook (`animator.js`’s `window.__tpFigures`) is in development only; a production build carries none of it (`grep` of `dist/`: 0 files). On the first visit in, after 40 s:
- the live animators;
- each scene holding them (`lib/three/gpuFigures/census.js`): objects, skinned meshes, bones, and the figures’ own bones;
- a CPU profile of 5 s, summed by function: the main thread’s script, three’s matrix walk (`updateMatrixWorld`, `multiplyMatrices` and the like, for the whole graph), the mixers (three’s animation system and its other `update` calls), and `animator.js`.

All numbers are from **software GL** in the container, at 1280 × 800, on the dev server, which is unminified: read the shares, not the milliseconds. The counts are everyone’s.

## The graph

| world | live animators | the scene’s objects | its bones | the figures’ bones | share of the graph |
| --- | --- | --- | --- | --- | --- |
| the galaxy surface (Coruscant) | 64 | 9,345 | 8,127 | 8,127 (58 figures) | 87% |
| the Death Star’s inside | 14 | 3,380 | 3,024 | 3,024 (14 figures, 216 bones each) | 89% |
| Rick and Morty (C-137) | 22 | 755 + 71 | 456 + 48 | 432 + 48 | 58% |
| Middle-earth (Bag End and the map’s scenes) | 33 | 1,298 + 846 + 384 + 365 | 408 + 264 + 24 + 96 | the same | 27% |
| the road | 11 | 1,417 | 656 | 264 | 19% |
| Hogwarts | 5 | 684 | 120 | 120 | 18% |
| Cybertron | 0 | | | | (its figures are its own rig) |

A figure that is not in a scene yet counts as a scene of its own. On the galaxy surface, six figures of 24 bones were standing by.

## The main thread

Over 5 s, after 40 s in. A run whose frames stalled on a readback (the galaxy surface at High: 3 frames, 21 s in `readPixels`) is left out.

| world, tier | frames | script a frame (ms) | the walk a frame | the mixers a frame | the walk’s share of the script |
| --- | --- | --- | --- | --- | --- |
| the Death Star’s inside, Low | 104 | 2.5 | 1.17 | 0.13 | 47% |
| the Death Star’s inside, High | 47, 47 | 2.4, 3.1 | 0.77, 1.02 | 0.13 | 32%, 33% |
| the galaxy surface, Low | 17 | 36.1 | 4.1 | 1.8 | 11% |
| Rick and Morty, High | 14 | 7.0 | 0.6 | 0.7 | 9% |
| Hogwarts, High | 8 | 9.5 | 0.6 | 1.0 | 7% |
| Cybertron, High | 10 | 9.6 | 1.6 | 0.2 | 17% (no animated figures) |
| Middle-earth, High | 16 | 153 | 1.2 | 0.2 | 1% (its frames are the copy of its views) |
| the road, High | 5 | 169 | 0.6 | 2.4 | under 1% (its frames were building shaders) |

## What it says

- **The Death Star’s inside goes first.** Its graph is 89% its figures’ bones: 14 figures of 216 bones each, every one recomposed every frame. The walk is a third of its main thread at High and almost half at Low. It is the clearest case, and the world is on the classic renderer, so the first batch needs only the classic skin (`gpuFigures/skin.js`). Its figures are in `deathstar/inside/scene/figures.js`.
- **The galaxy surface is second.** It has the most to save in absolute terms: 8,127 bones, about 4 ms of walk and 2 ms of mixers a frame at Low in software. But that is 16% of a frame that costs more elsewhere, and it is on the node renderer, so it waits for the TSL skin (`skinNodes.js`).
- **The rest keep their skeletons**, as the plan allows for a world where the batch saves little:
  - Hogwarts, Middle-earth and the road: the figures’ bones are under a third of the graph, and the walk is under 2% of the frame;
  - Rick and Morty: 9%;
  - Cybertron has no `animator.js` figures.

  A census after either of the first two changes this.

## The gate for the first world

From the Death Star inside’s rows, in software:
- the scene’s objects from 3,380 to under 500;
- the walk a frame at High from 0.77–1.02 ms to under 0.3;
- the script a frame at High from 2.4–3.1 ms to at most 2.3, and at Low from 2.5 to at most 2.0. That is the plan’s “down by at least half the figures’ share”: the bones are 89% of a walk of 0.9 ms at High and 1.17 at Low, and the animators stay on the CPU.

The owner’s 5090 row replaces these when it is filled.
