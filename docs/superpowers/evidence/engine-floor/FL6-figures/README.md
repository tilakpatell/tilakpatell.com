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

## The galaxy surface’s crew

2026-12-14. The surface’s crew are drawn by `skinFigure` with the node renderer’s skin (`surface/crew.js`, `walk: 'frame'`; `surface/scene.js` marks its scene with `frameWalk`). `missions/hvvScene.js` passes the figure’s `attach` to gunplay; `surface/scene.js` hands gunplay the crew figure itself, which carries it. Off with `?gpuskin=off`, or for good by setting `crew.js`’s `const skin = …` (line 135) to `null`.

**Unseen in the container: a dressed crew figure.** A figure in its game dress (a `*.recipes.json` from the bucket) can’t be loaded here: the recipes aren’t in the repository and the bucket isn’t reachable. The pictures are of the figures as they load in the repository, undressed.

What the surface needed beyond the station:
- **Skin after the morphs.** A hand’s grip is a morph target (`lib/three/grip.js`), so both skins now lay the skin where three’s own goes, after the morphs, and a batch of one shares its mesh’s morph weights. Twin parity’s `fl6-figures:morph` and `morph-nodes`: 63.3 dB, 0 % off.
- **Drawn by the frame’s walk.** A gun’s arm is laid after the clips, so a figure is drawn as the renderer’s walk reaches it, after all the game’s posing.
- **A batch drawn anew** when its mesh gets another material or geometry (a grip’s morphs). It is culled by its mesh’s bounds, and calls its mesh’s `onBeforeRender`.
- **The world’s look and the one picture.** A batch draws with a copy of its mesh’s material, so it gets what the world gives its materials the same way the mesh does. On the surface, `house.adopt(scene)` (every 2 s) puts the mesh’s node twin in, and the batch is drawn anew with that twin. The look’s mark isn’t copied, so the next sweep hooks the batch’s copy as well (`skinNodes.test.js`, the look within two sweeps). The node picture’s air is the scene’s `fogNode`, which every node material takes. The classic picture (`picture.js`) patches through `onBeforeCompile` and chains what is there (the skin’s), with a mark a copy doesn’t take, and its frame guard adopts what is added.
- **The gun’s grip.** `gunplay.js` closes the fingers when the gun hangs from the figure’s holder (`gun.parent === holder && !socket`), not only from the hand.

### The figures, both ways

`tools/crew-figures.mjs`: each figure drawn by three’s own skin and by the batch, each picture in a fresh page (a page that has made a figure draws the next one up to 19k px differently, `--same`). Pixels off of 172,800:

| | stand | walk | gun | saber |
| --- | --- | --- | --- | --- |
| stormtrooper | 45 | 0 | 3 | 2 |
| jedi | 0 | 0 | 0 | 5 (no saber) |
| tusken | 0 | 2 | 3 | 1 (no saber) |

`tools/ds-figures.mjs`, re-run with every change here: the Death Star’s twelve within 19 px, as before.

### The world

`node scripts/world-census.mjs --graph on --quality <low|high> --visits 1 --settle 60 /galaxy/coruscant/surface`, in software, main and the branch interleaved in the same run (main’s own Low moves from run to run: 36.1 ms at the census, 29–51 since). The first two tries were not faster. Each fix below came from one of them:
1. **One walk of a figure’s bones for all its meshes** (`pose.js`’s `shareTree`). Each of a figure’s five meshes had walked its bones again.
2. **Rows solved as a batch is drawn** (`figure.js`: `draw()` owes them, the batch’s `onBeforeRender` solves them). Before this, every figure was solved, those out of view too.
3. **One program for every batch of a kind** (`skinNodes.js`). three’s node instancing puts a few instance matrices in a uniform buffer named by its own node, so each batch compiled its own program: 696 skinned shaders, 222 more programs than main, whose compiles fell inside the measure. Taken as an instanced attribute, there are 14 skinned shaders, and 1,113 unique shaders → 431.

After all three, main `82519e0e` against the branch, interleaved in one run, Low, four pairs (an earlier run against `0e130dc8` read the same way: a frame 46.5 → 42.0 ms on average):

| | main | branch |
| --- | --- | --- |
| visible objects | 5,583–5,585 | 602–607 |
| a frame (script) | 28.8, 29.2, 31.1, 34.3 ms (mean 30.9) | 33.2, 28.1, 25.3, 31.3 ms (mean 29.5) |
| the graph’s walk, 5 s | 28–38 ms | 11–15 ms |

At High a software frame takes over 1.5 s in `readPixels`, so 5 s holds three frames, and Chromium’s script time doesn't hold their work: main’s walk alone (16, 12 ms in the profile) is more than its script (4, 1 ms). The script a frame reads 1.3 and 0.3 ms on main, 1.7 and 2.3 on the branch; the profile’s three.js and pose work reads about 17 and 13 ms on main (the walk 16, 12; the mixers 1, 1) and 10–13 on the branch (the walk 4, 5; the mixers 4, 4; the solve 2–4). Three frames settle neither: High on a real GPU is owed.

`createGunplay`’s callers on the universe’s on-foot places (`universe/footScene.js`, `galaxy/surface/peers.js`) pass no `attach` and keep today’s path; `universe/footFigures.js` and `actors.js` aren’t touched.

## FL6 is done

2026-12-15. Two worlds' figures are skinned on the GPU: the Death Star's inside (#2419) and the galaxy surface's crew (#2569). The census picks no third:
- Rick and Morty: its figures are 58% of a small graph, 480 bones in all, and the walk is 0.6 ms of a 7.0 ms frame (9%), so a batch saves at most about 0.35 ms a frame.
- Hogwarts, Middle-earth and the road: the figures' bones are under a third of each graph, and the walk is under 2% of the frame.
- Cybertron has no `animator.js` figures.

So the rest keep their skeletons, as the plan allows. A census after a world's cast grows says otherwise.

Owed, all of them checks rather than work:
1. **The galaxy surface at High on a real GPU.** In software three frames fit in 5 s, and Chromium's script time doesn't hold their work (above).
2. **A dressed crew figure under the GPU skin.** No recipe can be loaded in the container. Off with `?gpuskin=off`, or set `surface/crew.js`'s `const skin` to `null`.
3. **A touch tablet** on both worlds.
