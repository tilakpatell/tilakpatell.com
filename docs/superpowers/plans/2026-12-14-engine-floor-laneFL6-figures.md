# Engine floor, lane FL6: the living figures skinned on the GPU

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The worlds’ live-animated figures (`lib/three/animator.js`’s, a mixer each) drawn as instances. One mesh per (body, LOD, material group) with a count, every figure’s bone palette in one buffer, skinned on the GPU. Their bones leave the scene graph, so the frame no longer walks and recomposes them. The world that gains most goes first, as the census (Task 1) says, then the rest a world a pull request.

**Why the lane is rescoped:** the design’s §4.9 aimed FL6 at Battlefront’s three.js world: 101 soldiers, a graph of 5,617 objects, 6.7 ms of JavaScript a frame at High on the RTX 5090. That world was removed on 2026-10-29 ([Battlefront is bf2-web’s engine](../../decisions/2026-10-29-battlefront-is-bf2-webs-engine.md)), and its gate went with it. Since then `lib/three/crowd.js` skins the crowds on the GPU from baked clips (one draw a body, no skeleton, no mixer). What still costs a skeleton and a mixer each is the figures `animator.js` drives live: layers, look-at, one-shots, the walk paced to the ground. The rescope and its new gate are [a decision](../../decisions/2026-12-14-fl6-is-rescoped-to-the-living-figures.md), and the owner can change it.

**Architecture:** N8’s shape, as §4.9 has it, on the figures that remain. The animators stay on the CPU in this lane, and a clip-sampling compute is the lane after.
- **The pose.** An animator poses a skeleton that is not in the scene graph: its bones in a flat array in parent-first order. One pass a frame turns their local transforms into the palette (bone world × inverse bind), with no `updateMatrixWorld` walk.
- **The palette.** Every figure of a batch writes its rows into one texture, which samples the same way on both renderers. A world on the node renderer may read an `instancedArray` of `mat4` instead, behind the same face.
- **The draw.** One `InstancedMesh` per (body, LOD, material group). Its skinning reads the palette by instance id:
  - classic: an `onBeforeCompile` chunk, as `crowd.js`’s `crowdShader` does;
  - nodes: a TSL twin, `gpuFigures/skinNodes.js`, picked by the renderer it is made on.
- **What else follows the pose.** What is held on a bone (a staff, a lamp, `crowd.js`’s `boneOf`) reads the bone from the CPU-side pose. Shadows draw with the same skinning (`customDepthMaterial`). Last frame’s palette is kept only where the world has a velocity pass.
- **What stays.** `crowd.js` keeps the baked crowds. A world’s figures keep their logic, AI, dialogue and places; only how they are drawn changes.

**Tech Stack:** three r186 (`InstancedMesh`, `DataTexture`, `onBeforeCompile`), `three/tsl` for the twin; `lib/three/animator.js`, `rig.js`, `animBudget.js`, `crowd.js` (its bone-texture packing, `packRows`, `bonesTexture`); `scripts/world-census.mjs`, `scripts/perf-probe.mjs`, `scripts/twin-parity.mjs`, `scripts/autopilot-check.mjs`.

**Spec:** `docs/superpowers/specs/2026-10-15-engine-floor-design.md`, §1.7 and §4.9; the living characters’ design, `specs/2026-10-07-living-characters-design.md` (`animator.js`, `animBudget.js`).

## Global Constraints

- **Every FL6 pull request’s file list goes to the orchestrator before its first edit.** The living cast’s sessions (`HANDOFF-living-cast.md`) work in the same figure files, and the orchestrator clears each list against their open pull requests.
- **Out of the lane:**
  - Scranton and Albuquerque (`office/`), which belong to another lane;
  - the small worlds (the Caribbean, the music room, Dickansh, Dot Matrix), unless the orchestrator clears one;
  - Battlefront, which is `bf2-web`’s;
  - `ThemeProvider.jsx`, `ui.jsx`, the Feed.
- **Phones use Classic.** No Universe entry point opens for a phone. A figure’s touch play is tested on a supported tablet (`docs/health/RULES.md`, “Device support”).
- **The draw changes, the figure doesn’t.** Its clip, its blend, its look and its place are the same, frame for frame, as its skeleton’s. A pose that differs is a bug in the pose pass, never “close enough”.
- **The numbers say which machine they are from.** The container draws in software (SwiftShader), with no WebGPU device. A cloud session fills the software rows; the WebGPU and 5090 rows are the owner’s, left empty, never estimated.
- **Slower is reported, not merged.** A pull request that measures slower at High in software is reported to the orchestrator before it merges. This is the rule FL3’s galaxy (#1018), the ambience (#2384) and the pages’ world (#2396) were held by.
- The five checks of `CLAUDE.md` before every push; `public/github.json` restored after a build; never `--no-verify`.

## Review Focus

1. The palette is bone world × inverse bind in the figure’s own space, as `Skeleton.update()` computes it, and the instance matrix places the figure. A figure scaled by its `h` (`rig.js`’s `figure(template, { h })`) must not be scaled twice.
2. Parent-first order: a bone’s world transform is computed after its parent’s, in one pass, with no recursion and no allocation in the frame.
3. A figure `animBudget` skips this frame keeps last frame’s rows. Nothing is written for it, and nothing is drawn differently.
4. A figure out of view still writes nothing. The instance count is the figures drawn, compacted, not every figure made.
5. Anything that read `bone.matrixWorld` from the graph (a held prop, a look-at target, a hit test, a nameplate) reads the pose pass’s result instead. Each reader is found by grep before the switch, and listed in the pull request.

## Task 1: The census, and the first world

**Files:**
- Create: `src/lib/three/gpuFigures/census.js` (pure: `countGraph(scene) → { objects, visible, skinned, bones, lights }`), its test.
- Modify: `scripts/world-census.mjs` (`--graph`: each stop’s row adds the last drawn scene’s counts and the live animators); one development-only line where the frame is drawn, so the census can read the scene (named in the file list, as it is a shared file); `lib/three/animator.js` (a development-only count of live animators).
- Create: `docs/superpowers/evidence/engine-floor/FL6-figures/README.md`.

- [ ] **Step 1:** List every `createAnimator` caller (today: the galaxy surface’s actors, the universe’s foot figures and home folk, Middle-earth’s cast and road cast, Hogwarts’ figures, the Death Star’s inside, Cybertron’s and Rick and Morty’s `meshyCast`, the Caribbean’s captain, Dickansh’s hero; `office/people.js` is out of the lane). For each, note the world, its shading (`'glsl'` or `'nodes'`) and how many figures it can hold at once.
- [ ] **Step 2:** `countGraph` and its test: a fixture scene of two skinned figures and a prop gives known counts.
- [ ] **Step 3:** For each world of Step 1, on the dev server at Low and at High, on the desktop view, after `--settle 10` at a place where its figures are:
  - the graph’s objects, its skinned meshes and its bones;
  - the live animators;
  - `perf-probe`’s main thread a frame, and the share of it in `updateMatrixWorld` and the mixers (a CPU profile of 5 s, summed by function).
- [ ] **Step 4:** The table in the evidence README. The first world is the one where the figures’ bones and mixers are the largest share of the main thread at High. Its gate is set from its row: the graph’s objects down by the figures’ bones, and the main thread a frame at High down by at least half the figures’ share, in software. The owner’s 5090 row, when filled, replaces the software one.
- [ ] **Step 5:** The pull request: the census tool, the table, the chosen world and its gate, and this plan’s Task 3 to 5 rows filled for it. It merges on green; it changes no world.

## Task 2: `lib/three/gpuFigures/`, the pose pass and the instanced skin

**Files:**
- Create:
  - `src/lib/three/gpuFigures/pose.js` (pure, tested: `flatten(skeleton) → { parents, order, inverseBind }`; `solve(flat, locals, out)` → the palette rows);
  - `palette.js` (the texture: `crowd.js`’s `packRows` and `bonesTexture` layout, a row of figures by bones);
  - `batch.js` (`createFigureBatch({ body, lod, material, max }) → { mesh, add(rig) → slot, remove(slot), write(slot, pose, matrix), commit(), dispose() }`);
  - `skin.js` (the classic `onBeforeCompile` chunk) and `skinNodes.js` (its TSL twin);
  - their tests;
  - `scripts/twin-parity/cases/fl6-figures.js` (a figure at the gallery poses: `SkinnedMesh` on the classic side against the batch on the node renderer, and the batch on both).
- Modify: none. `animator.js` and `rig.js` read world transforms only through `getWorldPosition` and `getWorldQuaternion`, which climb a figure’s own parents in a scene or not, so a figure is posed off the graph by keeping its model out of the scene. No `offGraph` option was needed (found in Task 2).

- [ ] **Step 1: Failing tests.** `solve` against three’s own `Skeleton.update()`: the same figure, `rig.js`’s Meshy and Mixamo skeletons, five clips at three times each; every row equal to within 1e-5.
- [ ] **Step 2:** `pose.js` until they pass: no allocation a frame (a test counts it, as `crowd.js`’s `frameAt` test does).
- [ ] **Step 3:** `palette.js` and `batch.js`: slots compacted as figures come and go, the instance count the drawn figures, `commit()` uploading only the rows written this frame (`addUpdateRange`).
- [ ] **Step 4:** `skin.js`, then `skinNodes.js` beside it; `twin-parity` at the gallery poses: the batch against `SkinnedMesh` at or above 32 dB and under 2 % off, on the classic renderer and on `nodes-webgl`.
- [ ] **Step 5:** ~~`animator.js`’s `offGraph`~~: not needed. The batch reads a figure’s bones where its animator moves them, and the model stays out of the scene.
- [ ] **Step 6:** The pull request: no world uses it yet; the twin table and the tests. It merges on green.

## Task 3: The first world on the batch

The census chose the Death Star’s inside (`deathstar/inside/scene/figures.js`), on the classic renderer; its gate is in the evidence README. The galaxy surface is second, after the TSL skin. Its object count is “visible (walked and drawn) objects under 500”: the bones stay in the tree, neither walked nor drawn, so every world read stays current (found in Task 3; the tree’s own count, 3,380 → 3,415, is given beside it).

**Files:** the first world’s figure file or files (Task 1 names them), and its check script’s expectations where they read bones. Nothing else of the world.

- [ ] **Step 1:** Grep the world for every reader of a figure’s bones (`getObjectByName`, `boneOf`, `matrixWorld` of a bone, `attach`, held props, hit tests, nameplates) and list them in the pull request.
- [ ] **Step 2:** The figures made as batch slots with `offGraph` animators; the readers moved to the pose pass; shadows through the skin’s depth material; the batch per (body, LOD, material group), the far model its own batch as `crowd.js`’s `lo`.
- [ ] **Step 3:** The world’s shots (`autopilot-check.mjs`, the world’s own check script) against `main`: the figures at the same poses within the parity bar; anything else 0 px.
- [ ] **Step 4:** The census row again, and `perf-probe` at Low and High, five runs each, interleaved with `main`; `--main`’s script a frame.
- [ ] **Step 5:** Against the gate of Task 1. Met: the pull request with both tables, merged on green. Not met, or slower at High: reported to the orchestrator first.

## Task 4: The other worlds, one pull request each

In the census’s order, each as Task 3. A world with one or two figures (a hero, a captain) is left on its skeleton when the census says the batch saves nothing; the evidence README says so.

## Task 5: What comes after (not this lane)

- The clips sampled in a compute pass (§4.9’s “the lane after”).
- A ragdoll’s pose written into the same rows, in the world that first has one.
- The light pool as a list, which §4.9 named for Battlefront’s 1,057 placed lights. It went with that world, and comes back only if a world’s census shows a pool like it.

## Done when

- The census table is in the evidence README.
- Every world the census chose draws its live figures through `gpuFigures`, each within the parity bar and at or under its gate.
- The WebGPU and 5090 rows are named for the owner.
- `HANDOFF-engine-floor.md`’s FL6 row says what merged and what is left, and this plan is deleted once its work is merged (`docs/README.md`).
