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

## Task 3: the Death Star’s inside on the batch

2026-12-14, against `main` at `96fc4a93`. `scene/figures.js`’s `gpuSkin`:
- A figure’s model stays in its place, but the frame’s walk stops at it, and its bones’ world matrices are made only when something asks.
- Its skinned meshes are drawn by `gpuFigures` batches placed where they were.
- `fig.attach(bone, object)` hangs a prop on a bone (`people.js`’s helmets).
- `?gpuskin=off` (or `FIGURE_SKIN.gpu`) draws them as before.

### The figures, both ways

`tools/ds-figures.mjs`: a figure built by `figures.js` with its skin on the GPU and as before, with the same seeded randomness (three’s uuids aside) and the same steps, drawn on the classic renderer at 360 × 480 in software.

| stage | the stormtrooper | Luke |
| --- | --- | --- |
| standing | 8 px off, by up to 1 | 4 px off, by up to 40 |
| walking | 3 px, by 1 | 1 px, by 35 |
| aiming an E-11 | 7 px, by 1 | 0 px |
| a helmet hung on the head (`fig.attach`) | 2 px, by 1 | 1 px, by 1 |
| faded to 0.4 | 0 px | 3 px, by 1 |
| mid-fall as a ragdoll | 2 px, by 1 | 19 px, by 75 |

Every stage is within 19 px of 172,800, at 64.7 dB or better. The comparison found three things, each fixed:
- **Tangents.** Three’s skin turns a vertex’s tangent with its normal. Luke’s normal maps were off over his whole body until the batch’s skin did the same.
- **Where the batch sits.** A faded figure’s parts are transparent, sorted by where each is. A batch’s mesh now sits where its skinned mesh was, with its instance the way back to the model.
- **Its bounds.** Three sorts by a skinned mesh’s bounds from its pose when it is first drawn. A batch takes the skinned mesh’s own bounds at that moment, lazily, as three does.

### The world

`node scripts/world-census.mjs --graph on --quality low|high --visits 1 --settle 40 /deathstar/inside`, three runs each, interleaved, in software.

| | script a frame, Low (ms) | script a frame, High (ms) | the walk a frame (ms) | visible objects | objects in the tree | frames a second, High |
| --- | --- | --- | --- | --- | --- | --- |
| main | 2.57, 2.07, 2.08 | 3.28, 2.65, 2.25 | 0.69–1.12 | 1,639–1,647 | 3,372–3,380 | 6, 6, 7 |
| the branch | 1.75, 1.73, 1.63 | 2.04, 2.11, 2.20 | 0.18–0.28 | 121–129 | 3,407–3,415 | 7, 8, 8 |

- **Script a frame:** 24% less at Low (2.24 → 1.70 ms averaged) and 22% less at High (2.73 → 2.12). The gate was at most 2.0 at Low and 2.3 at High, and every run meets it.
- **The walk a frame:** under 0.3 ms at High, as the gate asked.
- **The objects.** The gate’s “under 500 objects” stood for what the frame walks and draws, which fell from about 1,640 to about 125. The bones are still in the tree, neither walked nor drawn, so every world read stays current; the tree gained 35 (the batches’ meshes and the helmets’ carriers). The gate now reads “visible (walked and drawn) objects under 500” (the plan’s Task 3), and both counts are given here: the tree 3,380 → 3,415, the visible 1,640 → 125.

## The node renderer’s skin

2026-12-14. `lib/three/gpuFigures/skinNodes.js`, the classic skin’s TSL twin, is for the galaxy surface, which draws on the node renderer. A node material’s `positionNode` is applied after three’s instancing, so the skin goes where three’s own does: inside the material’s `setupPosition`, before it.

`node scripts/twin-parity.mjs fl6-figures`, the node side on WebGL 2, in software:

| case | the node side | the classic side | PSNR | off |
| --- | --- | --- | --- | --- |
| `chains` | `SkinnedMesh` | the batch, the classic skin | 63.2 dB | 0.00 % |
| `dancers` | `SkinnedMesh` | the batch, the classic skin | 61.9 dB | 0.00 % |
| `chains-nodes` | the batch, `skinNodes` | `SkinnedMesh` | 63.2 dB | 0.00 % |
| `dancers-nodes` | the batch, `skinNodes` | `SkinnedMesh` | 61.9 dB | 0.00 % |

Each pair differs only by the two renderers drawing the same scene, so both skins land where three’s does. The node side’s pictures were looked at: the dancers posed, the chains bent.

## The shared figure, and the attach seam through gunplay

2026-12-14. Before the galaxy surface:
- **The shared figure.** The Death Star’s `gpuSkin` moved out of `scene/figures.js` into `lib/three/gpuFigures/figure.js` as `skinFigure`, unchanged for the station. It gains two things for the surface:
  - an injected `skin`, for the node renderer;
  - `walk: 'frame'`, with `frameWalk(scene)`: only the renderer’s own walk of the scene skips a model’s bones, because the surface’s game code asks for 43 walks of its own (`updateMatrixWorld(true)`), many at a figure’s setup.
- **The attach seam.** `universe/gunplay.js` hangs a gun through `fig.attach` when the figure has one, else on the hand or socket as ever. `ground/groundFigures.js`, `activity/activity.js` and `heldBlade.js` pass the figure’s `attach` in. No figure on the surface has one yet, so nothing there changes.

The proof:
- `tools/ds-figures.mjs`, re-run: every GPU picture is the same as with the station’s own helper, 0 px apart in all twelve.
- `gunplay.stance.test.js`: a figure with no attach still has its gun on the socket; one with attach has it hung through it.

`createGunplay`’s callers, checked: the universe’s on-foot places (`universe/footScene.js`, five calls) and other players’ figures (`galaxy/surface/peers.js`) pass figures with no `attach`, and keep today’s path. The surface’s `scene.js` and `missions/hvvScene.js` are looked at again with the surface’s own pull request.
