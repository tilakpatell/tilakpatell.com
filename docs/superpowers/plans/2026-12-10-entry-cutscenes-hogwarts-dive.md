# Entry cutscenes, phase 1a: Hogwarts’ dive — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A dive into Hogwarts from the universe map plays its entry cutscene. The map’s own dive comes first, then Hogwarts’ film with your own ship drawn live over it on a worker while the world builds behind it, ending on the world’s own first frame.

**Architecture:**
- The pure parts, with no three.js and no React, are in `src/lib/cutscene/`: the scene’s clock, the shots’ maths, the script’s format, and the film file’s reader.
- The thread’s renderer and its frame loop are in `src/runtime/cutscene/`, so the `renderers` and `loops` budgets don’t move.
- The overlay, the downloading ahead, the worker’s entry and each world’s script and shots are in `src/components/cutscene/`.
- The ship is dressed by one function, `universe/shipDress.js`, taken out of `scene.js`’s `setShip`. The map calls it, and the worker calls it through `universe/shared/ship.js`.
- Hogwarts’ films are made ahead of time by `scripts/cutscene-film.mjs` from the world itself, and committed.

**Tech Stack:**
- React 19
- three 0.186 (the classic `WebGLRenderer` the map draws with, GLSL)
- Web Workers with `OffscreenCanvas`
- WebCodecs `VideoDecoder`
- Vite workers (`new Worker(new URL(…), { type: 'module' })`)
- Vitest, Playwright (`playwright-core`, SwiftShader), `ffmpeg` (libx264), Lean 4 (`lake build`)

**Spec:** `docs/superpowers/specs/2026-12-10-entry-cutscenes-design.md` (read it first; this plan builds its §0–§9 for the dive into Hogwarts; the crash is phase 1b, its own plan).

## Global Constraints

**Writing:**
- British spelling.
- Curly quotes in prose and comments.
- A comment says why, not what.

**Layout:**
- No file over 800 lines.
- A test sits beside its file (`x.test.js`).

**Layers** (`docs/health/RULES.md`):
- `src/lib` imports no React, no three.js in `src/lib/cutscene/`, and no page.
- `src/runtime` imports no `src/components`.
- `new WebGLRenderer(` appears only through `src/lib/three/renderer.js`’s `createRenderer`.
- `requestAnimationFrame(` appears only in `src/runtime/`.

**Worlds are islands.**
- `src/components/cutscene/` reaches the universe only through `src/components/universe/shared/` and Hogwarts only through `src/components/hogwarts/shared/`.
- `boundary-breaks` stays at main’s count.

**Maths.** Proved in `proofs/Proofs/Cutscene.lean`, imported from `proofs/Proofs.lean`, built with `cd proofs && lake build`.

**Constants, from the spec, exactly:**
- `SCENE.most` 30 000 ms from the first clip.
- The dissolve 400 ms.
- A choice’s window at least 1 500 ms.
- Films at 24 fps:
  - 1920 × 1080 at 2.5 Mb/s;
  - 1280 × 720 (`-sm`) at 1.2 Mb/s;
  - H.264 High, Annex B, a keyframe at each clip’s start.

**Films.**
- Under `public/films/cutscenes/hogwarts/`, committed.
- No call to any asset service at run time.

**`WORLD_MB['/hogwarts']`** counts one dive path’s clips at 1080p: its first clip, one branch, the hold and one outro.

**The cutscene plays only where all of these hold:**
- motion isn’t reduced;
- `!worldCheck(WORLD_MB[to]).ask` (`src/lib/device.js`);
- the capability check passes.

Otherwise the way in is today’s (`coverWay`).

**Checking.**
- Every visible change is looked at in the browser, at 1440 × 900 and on a tablet at 1180 × 820 by touch.
- Phones use the classic site.

**Commits.**
- Each says the page it changes, or `Docs: none, <why>`.
- Each ends with the session’s two trailer lines.
- No model name in any commit, comment or pull request.

**Gates before the pull request:**
- `npm run lint`
- `npm test`
- `npm run build`
- `node scripts/health.mjs --check --skip build`
- `node scripts/docs-check.mjs`

## Review Focus

1. **The visitor goes back** (Back, Escape, a link) while the scene plays. The worker, its decoders and its canvas are let go at once, and the page they go to isn’t covered. Task 8 pins it.
2. **The tab is hidden mid-scene and shown again.** The scene picks up where it was, or dissolves if the world got ready meanwhile. It is never a frozen frame. Task 7 (the thread’s clock reads the frames it draws, not the wall) and Task 8 pin it.
3. **The first clip isn’t in at the white-out** (slow network). The way cover’s cloud holds in the same colour until the clip can be drawn, at most 2 000 ms. Then today’s way in takes over for this visit. Task 8 pins it.
4. **The world fails or never gets ready.** At `SCENE.most` the outro plays and the dissolve goes onto the world’s own loader or its message. Task 4 and Task 8 pin it.
5. **A ship with no model** (a garage build) **or the cruiser with its crew’s looks.** The cutscene’s ship is the map’s, stand-in and looks included. Task 2 pins it.

---

### Task 1: A canvas anywhere (`src/lib/canvas.js`)

**Files:**
- Create: `src/lib/canvas.js`, `src/lib/canvas.test.js`
- Modify (the spike’s full list, end of this plan; its 14-line trial is `.superpowers/sdd/2026-12-10-entry-cutscenes-hogwarts-dive/spike/worker-fixes.diff`):
  - canvases made through the page: `src/components/universe/hulls.js:209`, `kit.js:33`, `src/lib/texture.js:44,206`, `src/lib/three/textures.js:271,328,474`, `src/components/rickmorty/cruiser3dCore.js:203`, `src/components/rickmorty/portal/toonCore.js:94`, and `src/lib/three/gltf.js:156` (`probeRenderer`);
  - guards that skip the work with no `document`: `src/components/universe/shipModelsCore.js:235`, `modules.js:110,660`, `src/lib/three/textures.js:324,469`, `src/lib/three/recolour.js:79`.

**Interfaces:**
- Produces:
  - `makeCanvas(width: number, height: number): HTMLCanvasElement | OffscreenCanvas`, a page canvas where there is a `document`, else an `OffscreenCanvas`;
  - `hasCanvas(): boolean`, whether either can be made (false only under Node with no DOM, where the guards skip today).

- [ ] **Step 1: Write the failing tests** in `src/lib/canvas.test.js`:
  - `'makes a page canvas where there is a document'`: under jsdom, `makeCanvas(4, 2)` is an `HTMLCanvasElement` with `width === 4`, `height === 2`.
  - `'makes an offscreen canvas where there is none'`: with `globalThis.document` deleted for the test and a stub `OffscreenCanvas` class, the result is an instance of the stub with the same size.
  - `'has a canvas with either, and none with neither'`: `hasCanvas()` is true under jsdom, true with only the stub, false with neither.
- [ ] **Step 2: Run** `npx vitest run src/lib/canvas.test.js`. Expected: FAIL (no module).
- [ ] **Step 3: Implement `makeCanvas` and `hasCanvas`**, then:
  - replace each `document.createElement('canvas')` with `makeCanvas`, setting the size where the call site set it afterwards;
  - in `gltf.js`’s `probeRenderer`, which keeps its `doc` argument for its callers, use `doc.createElement('canvas')` when given a `doc`, else `makeCanvas(1, 1)`, so a worker’s KTX2 probe finds BC7 instead of quietly decoding to RGBA;
  - replace each `typeof document === 'undefined'` guard in the list with `!hasCanvas()`.
- [ ] **Step 4: Run** `npx vitest run src/lib src/components/universe`. Expected: PASS, with no other test changed.
- [ ] **Step 5: Commit** with `Docs: none, a canvas maker with no behaviour of its own on the page`.

### Task 2: One dressing for the ship (`src/components/universe/shipDress.js`)

**Files:**
- Create: `src/components/universe/shipDress.js`, `src/components/universe/shipDress.test.js`
- Modify: `src/components/universe/scene.js` (`setShip` 2530–2626, `dress` 2359–2366, `refit` 2387–2393, `readyModel` 2461–2471, `putOn`’s model half 2472–2485, the plumes made at 1107–1108), `src/components/universe/shared/ship.js`, `src/components/universe/shared/shared.test.js`
- Doc: the universe’s part under `docs/architecture/` that names `setShip` (find it with `grep -rn 'setShip' docs/architecture/`)

**Interfaces:**
- Produces:
  - `createPlumes({ parent: THREE.Object3D, small: boolean }): { engines, exhaust }`: the same `createEngines({ parent, steps: small ? 8 : 18 })` and `createShipExhaust({ parent, engines, small })` the map makes.
  - `dressShip({ kind, T, build, loadout, tiers, looks, exhaust, take, prepare }): { model, paint(loadout), outfit(loadout, tiers), ready: Promise<{ made } | { none } | null>, dispose() }`, where:
    - `take` is `shipLoad.js`’s `takeShip`, passed in;
    - `prepare(root)` sends a model’s pictures and makes its shaders: the map’s `uploadTextures` and `warm`, the worker’s own;
    - `ready` settles once the model is mounted over the stand-in.
  - `shipMaps(level): Promise<T>`: `loadTextures({ level, only: HERO_MAPS })`, with `HERO_MAPS` moved here from `heroShip.js` (which then imports it), because the worker cannot import `heroShip.js` (its imports reach `Achievements.jsx` and the page).
  - All three are lent through `universe/shared/ship.js`.
- Consumes: Task 1’s `makeCanvas`, through the files it changed.
- The worker has no `window` and no storage, so the page reads what `dressShip` needs and sends it: the kind, `heroFit`’s `{ build, loadout, paint }`, the crew’s `looks` and the detail level. Nothing in `shipDress.js` reads storage, `device()` or the page.

- [ ] **Step 1: Write the failing tests** in `shipDress.test.js`, with `take` a stub resolving to a `THREE.Group` named `'model'`:
  - `'dresses the stand-in in the paint and the fit'`: `dressShip({ kind: 'xwing', … paint 'factory' })`. The model’s group holds the stand-in, `paint` was called with `paintById(loadout.paint)`, and `exhaust.fit` was called with what `model.outfit` returned.
  - `'mounts the model over the stand-in once it is ready'`: `await ready` gives `{ made }`, and the stub group is under the model’s pivot.
  - `'a garage build has no model to come'`: with `build` set, `take` is never called and `ready` gives `{ none: true }`.
  - `'the cruiser wears its crew’s looks'`: `looks` reaches the made cruiser’s `setLooks`.
- [ ] **Step 2: Run** `npx vitest run src/components/universe/shipDress.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** by moving, not rewriting:
  - the body of `buildShip` → `exhaust.mount` → `refit`’s `outfit`/`exhaust.fit` → `dress`’s `paint`/`exhaust.paint`;
  - `readyModel`’s `take` → `model.dress` → `prepare`;
  - `putOn`’s `model.mount` and `exhaust.mounted`.

  `scene.js` keeps everything that is the map’s own (stats, rounds, the cockpit, the flare, `shipMounted`, `performance.mark`) and calls `dressShip`.
- [ ] **Step 4: Run** `npx vitest run src/components/universe`. Expected: PASS (`shared.test.js` pins `createPlumes` and `dressShip` in the `ship` face).
- [ ] **Step 5: Check the map is unchanged.** Before the move, on main, run `node scripts/autopilot-check.mjs --routes /universe --before`. After it, run `node scripts/autopilot-check.mjs --routes /universe`, and also `node scripts/ship-load-check.mjs`. Expected: the shots are identical and the ship-load check passes.
- [ ] **Step 6: Commit**, with the architecture page’s line for `shipDress.js`.

### Task 3: The shots’ maths (`src/lib/cutscene/shot.js`)

**Files:**
- Create: `src/lib/cutscene/shot.js`, `src/lib/cutscene/shot.test.js`

**Interfaces:**
- Produces, over a clip `{ id, seconds, camera: Key[], ship: ShipKey[], fade?: [t, a][], burn?: [t, k][] }`, where:
  - `Key = { t, at: [x, y, z], look: [x, y, z], fov, ease?: 'gently' | 'linear' | 'in' | 'out' }`;
  - `ShipKey = { t, at: [x, y, z], heading, bank, pitch, throttle, ease? }`.
- Functions:
  - `cameraAt(clip, t) → { at, look, fov }`
  - `shipAt(clip, t) → { at, heading, bank, pitch, throttle }` (world frame)
  - `shipInCamera(clip, t, aspect) → { position: [x, y, z], quaternion: [x, y, z, w] }` (the ship in the camera’s frame: what the thread draws)
  - `shipFade(clip, t) → 0…1`
  - `burnAt(clip, t) → 0…1`
- Easing: `gently(k) = k * k * (3 - 2 * k)`, as `universe/scene.js`’s. Times are clamped to `[0, clip.seconds]`.

- [ ] **Step 1: Write the failing tests:**
  - `'is at a key at its time'`
  - `'eases between keys gently'`: halfway between two keys with `ease: 'gently'` is exactly halfway, and at a quarter `gently(0.25) = 0.15625` of the way.
  - `'holds the first and last keys outside the clip'`
  - `'puts the ship in the camera’s frame'`: a camera at the origin looking down −z with the ship at `[0, 0, −10]` gives `position` `[0, 0, −10]`.
  - `'fades and burns by their keys, 1 and 0 with none'`
- [ ] **Step 2: Run** `npx vitest run src/lib/cutscene/shot.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, with no three.js: quaternions by hand, from yaw (heading), pitch and roll (bank), in three’s `YXZ` order, so the thread’s `Quaternion.set` reads them as they are.
- [ ] **Step 4: Run it again.** Expected: PASS.
- [ ] **Step 5: Commit** with `Docs: none, the architecture page comes with the thread (Task 7)`.

### Task 4: The scene’s clock (`src/lib/cutscene/clock.js`) and its proof

**Files:**
- Create: `src/lib/cutscene/clock.js`, `src/lib/cutscene/clock.test.js`, `proofs/Proofs/Cutscene.lean`
- Modify: `proofs/Proofs.lean` (add `public import Proofs.Cutscene`)

**Interfaces:**
- Produces:
  - `SCENE = { most: 30000, dissolve: 400 }`
  - `pathOf(script, way: 'dive', { firstVisit: boolean }) → { first: clipId, choice, hold: clipId, outro: clipId }`, where `choice = { at, window, options: [{ id, clip, key, pad, words }], fallback }`.
  - `sceneAt({ path, clips: { [id]: { seconds } }, ms, chosen: optionId | null, readyAt: ms | null, failedAt: ms | null, skipAt: ms | null }) → { clip, t, act: 2 | 3, beat: 'first' | 'choice' | 'branch' | 'hold' | 'outro', holding, dissolve: 0…1, done }`
    - `ms`: since the first clip’s first frame.
    - `t`: seconds into `clip`.

  The thread and the overlay both call it.

- [ ] **Step 1: Write the failing tests**, with clips `first` 3 s, `towers` 3 s, `water` 3 s, `hold` 4 s, `lawn` 3.5 s. The rules are the spec’s §5.
  - `'plays the whole path when the world is ready at once'`: `readyAt: 0`.
    - 1 000 ms → `first` at 1.0.
    - 4 000 ms → the chosen branch at 1.0.
    - 6 000 ms → `lawn` at 0.
    - 9 100 ms → the dissolve begins (0), over the outro’s last 400 ms.
    - 9 200 ms → the dissolve at 0.25.
    - 9 500 ms → `done`.
  - `'takes the fallback when nobody chooses'`
  - `'holds only while the world isn’t ready'`: `readyAt: 7000`.
    - 6 500 ms → `hold`.
    - 9 999 ms → still `hold`.
    - 10 000 ms → `lawn` at 0: the hold left at a seam, never mid-loop.
  - `'holds no longer than SCENE.most'`: `readyAt: null`. At 30 000 ms the outro starts at the next seam, and once it ends the result is `done` with `dissolve` 1.
  - `'skip, once ready, goes to the outro’s last half second'`
  - `'skip before ready does nothing'`
  - `'a world that fails ends it at once'`: `failedAt: 2000` → `done` at 2 000 ms.
- [ ] **Step 2: Run** `npx vitest run src/lib/cutscene/clock.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `sceneAt` as a pure walk of the path’s clips from `ms`.
- [ ] **Step 4: Run it again.** Expected: PASS.
- [ ] **Step 5: Write `proofs/Proofs/Cutscene.lean`.** State the walk over naturals (milliseconds), with `first`, `branch`, `hold`, `outro` and `most` as variables (`hold > 0`), the house style of `Proofs/Way.lean`. Prove:
  - `length_ge_path`: the scene ends no sooner than `first + branch + outro`.
  - `length_le_most`: it ends by `most + hold + outro`.
  - `outro_at_seam`: the outro starts at `first + branch + n * hold` for some `n`.
  - `dissolve_after_ready`: the dissolve starts no sooner than `readyAt`, unless `most` has passed.
- [ ] **Step 6: Run** `cd proofs && lake build`. Expected: `Build completed successfully`, with no `sorry`.
- [ ] **Step 7: Commit**, adding the theorem list to `proofs/README.md` if it lists the parts (check: `grep -n 'Way' proofs/README.md`).

### Task 5: The script’s format and Hogwarts’ dive

**Files:**
- Create:
  - `src/lib/cutscene/script.js`, `src/lib/cutscene/script.test.js`
  - `src/components/cutscene/worlds/index.js`
  - `src/components/cutscene/worlds/hogwarts/script.js`, `shots.js`, `hogwarts.test.js`
- Modify: `src/components/hogwarts/shared/` (add a face for `SPAWN` and the arrival’s first shot, with its pinning test)

**Interfaces:**
- Produces:
  - `validateScript(script) → string[]`: problems, empty when sound.
  - A script `{ world, to, colour, card: { as, world }, ways: { dive: { first, choice, hold, outros: { first: clipId, later: clipId } } }, clips: { [id]: clip } }`, its clips in Task 3’s shape.
  - `firstVisitOf(world) → () => boolean`: for Hogwarts, `landsInArrival(save)` read through Hogwarts’ shared face.
  - `scriptFor(to) → Promise<script> | null` from `worlds/index.js`: `/hogwarts` only.

`validateScript`’s rules:
- every clip named exists;
- a choice’s window is at least 1 500 ms;
- every branch’s first camera and ship keys equal the lead-in’s last;
- the hold’s last keys equal its first (a seamless loop);
- each outro’s first keys equal the hold’s, and its last camera key is the world’s opening pose for that visit (`outroEnds`).

Hogwarts’ dive, from the spec’s §8:
- `dive-in` 3.0 s, `dive-towers` 3.0 s, `dive-water` 3.0 s, `dive-hold` 4.0 s, `dive-station` 3.5 s, `dive-lawn` 3.5 s.
- The choice: offered at 1 000 ms into `dive-in` for 2 000 ms. Options:
  - `towers`: ← / A / pad left, “Over the towers”;
  - `water`: → / D / pad right, “Down to the water”;
  - fallback `towers`.
- The places come from Hogwarts’ own anchors, read through its shared face:
  - the Astronomy Tower’s crown `[-82, 152, -86]`, the castle’s middle `[-10, 96, -30]`, the boat route over the Black Lake (`ANCHORS_C.route`), and the station;
  - the lawn’s opening pose, from `SPAWN = { at: [196, -14], yaw: 1.36 }` at the walker’s eye height and behind-view;
  - the arrival’s first shot, from `world/arrival/shots.js`’s `shotFor('station', 0)`.

- [ ] **Step 1: Write the failing tests**:
  - `script.test.js`, one test per rule, each on a small bad script.
  - `hogwarts.test.js`: `'Hogwarts’ dive script is sound'` (`validateScript(script)` is `[]`); `'its lawn outro ends on the world’s opening pose'`; `'its station outro ends on the arrival’s first shot'`.
- [ ] **Step 2: Run** `npx vitest run src/lib/cutscene src/components/cutscene`. Expected: FAIL.
- [ ] **Step 3: Implement** the format’s checks, the registry, the shared face, and Hogwarts’ shots as keyframes. Each clip has 3–6 camera keys and 3–6 ship keys. The ship stays in front of the camera and clear of the scenery. In `dive-station` it fades into the Express’s steam (`fade` from 1 to 0 over its last 0.8 s). In `dive-lawn` it sets down beyond the camera and fades as it leaves the shot.
- [ ] **Step 4: Run it again.** Expected: PASS.
- [ ] **Step 5: Commit** with `Docs: none, its page comes with the thread (Task 7)`.

### Task 6: Hogwarts’ films (`scripts/cutscene-film.mjs`, `src/lib/cutscene/annexb.js`)

**Files:**
- Create:
  - `src/lib/cutscene/annexb.js`, `src/lib/cutscene/annexb.test.js` (with a 3-frame fixture made by ffmpeg, under 10 KB: `src/lib/cutscene/fixtures/three.h264`)
  - `scripts/cutscene-film.mjs`
  - `public/films/cutscenes/hogwarts/<clip>.h264`, `<clip>-sm.h264`, `<clip>.json`, `<clip>-sky.webp`
- Modify:
  - `src/components/hogwarts/devFilm.js` (new, with its test): `filmHook({ grounds, scene, renderer, camera }) → { settle(): Promise, light(): { sun: { dir, colour, intensity }, ambient: { colour, intensity }, toneMapping, exposure }, puffs(on: boolean) }`, read from the scene’s own lights, with `settle` waiting on `grounds.settle` and the models near the eye. `module.js` (872 lines already) gains one line: the hook spreads `...filmHook(…)` into `window.__HOGWARTS__`;
  - `docs/stack/assets-pipeline.md` (films made from the site’s worlds, by `ffmpeg`);
  - `public/cc0/README.md` or `src/data/modelCredits.json` only if a Meshy model is made (none is planned).

**Interfaces:**
- Produces:
  - `accessUnits(bytes: Uint8Array) → { offset, length, key: boolean }[]`: split on access unit delimiters (NAL type 9), with `key` true where the unit holds an IDR slice (NAL type 5).
  - The clip index `<clip>.json`: `{ id, fps: 24, frames, width, height, codec: 'avc1.640028', units: [[offset, length, key], …], light: { … from the hook }, sky: '<clip>-sky.webp' }`.

- [ ] **Step 1: Write the failing test** `'splits the fixture into its three frames, the first a key'` in `annexb.test.js`.
- [ ] **Step 2: Run** `npx vitest run src/lib/cutscene/annexb.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `accessUnits`. Run it again. Expected: PASS.
- [ ] **Step 4: Write `scripts/cutscene-film.mjs <world> [--clip <id>] [--size 1080|720] [--fps 24]`:**
  - Launch the browser the way `scripts/clip-shot.mjs` does. Set the viewport to the size at a device scale factor of 1, and `tp-quality` to `high` as `scripts/hogwarts-outside-shots.mjs` does.
  - Run `page.clock.install()` before opening `/hogwarts`. Let the world load with the clock running, then pause it.
  - For each frame `i`:
    - set the camera from `cameraAt(clip, i / fps)` through `__HOGWARTS__.view(at, look)` and `__HOGWARTS__.camera.fov`;
    - `await __HOGWARTS__.settle()`;
    - `page.clock.runFor(1000 / fps)`;
    - screenshot the world’s canvas only (an injected style hides every other node) to `lab/films/<world>/<clip>/<i>.png`.
  - `--clip dive-in` also adds the way cover’s puffs (`jumps/cloudPuff.js`’s `paintPuff`, as sprites in the camera’s path) to the scene through the hook, and nothing else.
  - Then encode:

    ```
    ffmpeg -framerate 24 -i %05d.png -c:v libx264 -profile:v high -pix_fmt yuv420p -b:v 2.5M -maxrate 3M -bufsize 5M -g 9999 -bsf:v h264_metadata=aud=insert -f h264 <clip>.h264
    ```

    and the same with `-vf scale=1280:720 -b:v 1.2M` into `<clip>-sm.h264`. Write the index with `accessUnits`. Render the sky picture: a cube camera at the ship path’s middle, 256 px a face, six faces in a row as one WebP.
  - `lab/` is git-ignored. Check with `git check-ignore lab/films`.
- [ ] **Step 5: Render one clip** as a check: `node scripts/cutscene-film.mjs hogwarts --clip dive-in --fps 24`. Look at frames 0, 36 and 71, and at the encoded clip with `ffprobe -show_frames -count_frames`. Expected: 72 frames, the first a key frame, the cloud breaking onto the loch and castle at dusk.
- [ ] **Step 6: Render the rest** in the background (`run_in_background`): `node scripts/cutscene-film.mjs hogwarts`. This takes hours in software GL; carry on with Tasks 7–9 meanwhile.
- [ ] **Step 7: Look at each clip’s first, middle and last frames**, and at the last frames of `dive-station` and `dive-lawn` beside the world’s own first frames: `node scripts/autopilot-check.mjs --routes /hogwarts` for the lawn, and `/hogwarts?at=station` for the arrival. Expected: the same picture.
- [ ] **Step 8: Commit** the script, the reader, the hook’s two methods and the films, with `docs/stack/assets-pipeline.md`’s new lines.

### Task 7: The thread (`src/runtime/cutscene/`, `src/components/cutscene/thread/`)

**Files:**
- Create:
  - `src/runtime/cutscene/protocol.js`, `protocol.test.js`
  - `src/runtime/cutscene/film.js`, `film.test.js`
  - `src/runtime/cutscene/stage.js`
  - `src/runtime/cutscene/loop.js`
  - `src/components/cutscene/thread/worker.js`
- Doc: a new part, `docs/architecture/cutscenes.md` (the part’s shape: `docs/DOCUMENTING.md`), and its row in `docs/architecture.md`.

**Interfaces:**
- Produces:
  - **`protocol.js`: the messages.**
    - Page → worker:
      - `start { canvas, width, height, ratio, world, way, firstVisit, dress: { kind, build, loadout, paint, looks }, level, tier }`
      - `size { width, height, ratio }`
      - `choose { option }`
      - `ready {}`
      - `failed {}`
      - `skip {}`
      - `hide {}`
      - `show {}`
      - `stop {}`
    - Worker → page:
      - `beat { act, beat, clip, choice?, holding }`
      - `dissolve { ms }`
      - `done {}`
      - `error { why }`
    - `isMessage(m) → boolean`.
  - **`film.js`:** `createFilm({ base, index, decoder = VideoDecoder, fetch }) → { prime(clipId): Promise<void>, frameAt(clipId, t): VideoFrame | null, drop(clipId), dispose() }`.
    - It decodes up to 8 frames ahead of the one asked for.
    - A clip primed early (each one that may follow) has its first 8 frames decoded before it is needed.
    - A dropped clip closes every frame it holds.
  - **`stage.js`:** `createStage(canvas, { ratio, tier }) → { setSize(w, h, ratio), setLight(light, skyBitmap), setShip(group), draw(frame: VideoFrame | null, shipPose, fade, burn), dispose() }`.
    - It uses `src/lib/three/renderer.js`’s `createRenderer`.
    - It draws the backdrop as a screen quad, with no tone mapping, covering the screen as `object-fit: cover` would. Not from a `THREE.VideoFrameTexture`: uploading a `VideoFrame` from a worker waits on a busy main thread (the spike: p95 19 → 283 ms). Each frame is copied out with `frame.copyTo` (its `visibleRect`, so the decoder’s padding is left out) into an I420 buffer, uploaded as three single-channel `DataTexture`s (Y, U, V), and turned to colour in a small shader with the matrix and range of `frame.colorSpace` (BT.709, limited range, as the films are encoded). The frame is closed once copied.
    - It draws the ship with the clip’s light and tone mapping, and a contact shadow where the shot puts the ground within 6 m.
  - **`loop.js`:** `runLoop(step: (now) => boolean) → stop()`, the worker’s frame loop (`requestAnimationFrame` in the worker, `setTimeout` at 1000/60 where it has none).
  - **`worker.js`** wires them together:
    - On `start`: it loads `shipMaps(level)`, dresses the ship through `universe/shared/ship.js`’s `dressShip` and `createPlumes` with the `dress` it was sent, primes the path’s clips, and runs the loop. It never imports `heroShip.js`, `yardPage` or anything that reaches a page.
    - Each frame: `sceneAt` (Task 4) with `ms` taken from the frames drawn, not the wall’s clock. Then `frameAt`, `shipInCamera`, `shipFade` and `burnAt` (Task 3), then `draw`.
    - It posts `beat` on a change, and `dissolve` and `done` as the clock says.
    - On `hide` it stops the loop and the clock. On `show` it starts both again.

- [ ] **Step 1: Write the failing tests:**
  - `protocol.test.js`: every message name round-trips through `isMessage`, and nothing else does.
  - `film.test.js`, with a fake decoder that turns each chunk into a fake frame with `timestamp` and `close()`:
    - `'primes a clip’s first eight frames'`
    - `'gives the frame at a time, decoding ahead'`
    - `'closes every frame of a dropped clip'`
    - `'a decode error rejects prime and frameAt gives null'`
- [ ] **Step 2: Run** `npx vitest run src/runtime/cutscene`. Expected: FAIL.
- [ ] **Step 3: Implement** `protocol.js`, `film.js`, `loop.js`, `stage.js` and `worker.js`, as above, with the spike’s fixes (end of this plan).
- [ ] **Step 4: Run** `npx vitest run src/runtime/cutscene`. Expected: PASS. Then run `node scripts/health.mjs --check --skip build`. Expected: `renderers` and `loops` unchanged.
- [ ] **Step 5: Commit**, with the new part `docs/architecture/cutscenes.md` and its row.

### Task 8: The overlay (`src/components/cutscene/`)

**Files:**
- Create:
  - `src/components/cutscene/store.js`, `store.test.js`
  - `src/components/cutscene/can.js`, `can.test.js`
  - `src/components/cutscene/Cutscene.jsx`, `Cutscene.test.jsx`, `cutscene.css`
- Modify:
  - `src/components/jumps/wayCover.js` and `WayCover.jsx` (move `DRAWING` to `wayCover.js` as an export, and import it back)
  - `src/App.jsx` (mount `<Cutscene />` beside `<WayCover />`, at 439)

**Interfaces:**
- Produces:
  - **`store.js`:**
    - `playCutscene({ to, script, way, firstVisit, dress, colour }) → id`
    - `endCutscene(id?)`
    - `cutscene() → state | null`
    - `onCutscene(fn) → off()`
  - **`can.js`:** `canCutscene() → Promise<boolean>`.
    - It needs `OffscreenCanvas` with `webgl2` in a worker, and `VideoDecoder.isConfigSupported({ codec: 'avc1.640028' })` supported, plus one frame of the fixture decoded.
    - It is remembered for the visit in `sessionStorage` (`tp-cutscene-can`).
  - **`Cutscene.jsx`:**
    - Shows a sheet of `colour` at once.
    - Makes the worker and hands it the canvas (`transferControlToOffscreen`), then fades the canvas in over 300 ms once the worker posts its first `beat`.
    - Shows the card (`as` and `world`, the way cover’s `.way-card` look) through `first`.
    - Shows the choice’s two prompts while `beat.choice` is open: `runtime/hud`’s `Prompt`, keys `←`/`→`, pad left/right, and two touch buttons in the thumbs’ corners on a coarse pointer.
    - Shows Skip (Enter, pad A, a tap) once the world is ready.
    - Posts `ready` when `DRAWING` matches nothing on a page that is up, held `COVER.settle`. Posts `failed` when the page’s `[data-gl=failed]` shows. Posts `hide` and `show` on `visibilitychange`.
    - On `dissolve`, dispatches `window`’s `cutscene:dissolve` event (`{ detail: { to } }`) and fades the whole overlay out over `SCENE.dissolve`. On `done` or on unmount, posts `stop` and terminates the worker.

**Behaviour in failure cases:**
- If no `beat` comes within 2 000 ms of `playCutscene`, it calls `coverWay(colour, arrival)` and ends itself.
- On `error`, likewise: the way cover takes over in the scene’s colour.
- A route change to anywhere but the scene’s `to` ends it at once.

- [ ] **Step 1: Write the failing tests:**
  - `store.test.js`: `'plays one at a time, the latest wins'`, `'ends by id, and only its own'`.
  - `can.test.js`: `'false with no OffscreenCanvas'`, `'false when H.264 isn’t supported'`, `'remembers its answer for the visit'`.
  - `Cutscene.test.jsx`, with a fake `Worker` class:
    - `'shows the colour at once and the canvas once the thread speaks'`
    - `'shows the choice and posts the key pressed'`
    - `'posts ready once the page has drawn'`
    - `'hands over to the way cover if the thread is silent for 2 s'`
    - `'ends at once if the visitor goes elsewhere'` (Review Focus 1)
    - `'pauses the thread while the tab is hidden'` (Review Focus 2)
- [ ] **Step 2: Run** `npx vitest run src/components/cutscene src/components/jumps`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it again.** Expected: PASS, with `wayCover.test.js` unchanged.
- [ ] **Step 5: Commit**, with `docs/architecture/cutscenes.md`’s overlay lines and the way cover’s part updated for `DRAWING`’s new home.

### Task 9: Downloading ahead and the way in (`src/components/cutscene/ahead.js`, `pages/Universe.jsx`)

**Files:**
- Create:
  - `src/components/cutscene/ahead.js`, `ahead.test.js`
  - `src/components/cutscene/wayIn.js`, `wayIn.test.js`
  - `src/lib/pageAhead.js`, `pageAhead.test.js`. Only `App.jsx` may import a page (`scripts/health/boundary-breaks.mjs`), so `App.jsx` registers the same `() => import('./pages/X')` loaders its `lazy()` use: `setPageLoaders({ '/hogwarts': … })` and `pageAhead(path) → Promise`.
- Modify:
  - `src/App.jsx` (share the loader between `lazy()` and `setPageLoaders`)
  - `src/pages/Universe.jsx` (`go()`’s dive branch at 431–436: at most three lines, calling `wayIn.js`; the file is 961 lines already)
  - `src/components/universe/UniverseMap.jsx` and `scene.js`’s API: add `shipDress() → { kind, build, loadout, tiers, looks }`, the inputs `dressShip` took last.
  - The scene’s region entry, where the HUD takes a world’s skin (`universe/hudSkin.js`’s `LINK`, its event to the page).

**Interfaces:**
- Produces:
  - `cutsceneWay({ u, to, leave, colour, map, navigate }) → boolean` (`wayIn.js`): plays the cutscene and navigates, true; or false, and the caller goes on as today.
  - `fetchAhead(to, { first: boolean }) → Promise<void>`.
  - With `first`, it fetches the way’s first clip, its index and its sky.
  - Without it, in order:
    - the route’s code (`pageAhead(to)`);
    - the world module;
    - the world’s pack (`runtime/install.js`) if the build made one;
    - the rest of the way’s clips.
  - At most once a visit for each step, and never where `worldCheck(WORLD_MB[to]).ask`.
- Consumes:
  - Task 5’s `scriptFor`
  - Task 8’s `playCutscene` and `canCutscene`
  - `jumps/wayCover.js`’s `coverWay`

**Changes:**
- In `go()`, for `plan.mode === 'dive'` or `'portal'` with `scriptFor(to)` and the can-check passed (asked as the ship comes within `LINK`, and kept):
  - start `fetchAhead(to, { first: false })` at the press;
  - at `plan.delay`, call `playCutscene({ to, script, way: 'dive', firstVisit, dress: map.current.shipDress(), colour: fadeOf(leave) })` in place of `coverWay`, then `navigate(to, FROM_MAP)`.

  Every other way stays as it is.
- On entering a world’s `LINK`, call `fetchAhead(to, { first: true })` and `canCutscene()`.

- [ ] **Step 1: Write the failing tests** in `ahead.test.js`:
  - `'fetches the first clip alone when asked for it'`
  - `'fetches the page, the module, the pack and the clips in that order'`
  - `'fetches nothing where the gate would ask'`
  - `'fetches each once'`
- [ ] **Step 2: Run** `npx vitest run src/components/cutscene/ahead.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `ahead.js` and the two hand-offs.
- [ ] **Step 4: Run** `npx vitest run src/components/cutscene src/pages src/components/universe`. Expected: PASS.
- [ ] **Step 5: Commit**, with the universe’s way-in lines in `docs/architecture/` and `HANDOFF-universe.md`’s left item at line 49 answered.

### Task 10: Hogwarts waits for its cue

**Files:**
- Modify:
  - `src/components/hogwarts/world/arrival.js` (`start` at 391, and its fade at 335)
  - `src/components/hogwarts/module.js` (526, and the API at 713)
  - `src/components/hogwarts/HogwartsWorld.jsx` (props, and the dissolve’s event)
  - `src/components/worlds/worlds.js` (`WORLD_MB['/hogwarts']`)
- Test: `src/components/hogwarts/world/arrival.test.js` (or the arrival’s rules test, whichever drives `start`)

**Interfaces:**
- Produces:
  - `arrival.start(at, { held: boolean })`: with `held`, the ride stands at its first frame with no fade in, its clock at 0.
  - `arrival.release()`: starts it from there.
  - Props: `cue: 'held'` when `cutscene()?.to === '/hogwarts'`.
  - The page calls `api().release()` on the overlay’s `cutscene:dissolve` window event, `{ detail: { to } }`, which `Cutscene.jsx` dispatches as it starts the dissolve.
  - While held, Hogwarts’ `prepare` sends its pictures and builds its shaders at half its usual slice per frame (`grounds.settle` and `warmUntilQuiet`’s budgets), because the page’s graphics work shares the graphics process with the worker (the spike’s (c): 4096² uploads took the worker’s p95 from 67 to 150 ms). Released, it goes back to its usual slice.

- [ ] **Step 1: Write the failing tests:**
  - `'a held arrival stands at its first frame'`: after `start(null, { held: true })` and `step(1)`, the camera pose equals the pose at 0, and the beat’s fade is 1, not 0.
  - `'released, it rides from there without the fade'`
  - `'held, it prepares at half its slice'`: the budgets `prepare` hands `settle` and `warmUntilQuiet` while held are half those it hands them otherwise.
- [ ] **Step 2: Run** `npx vitest run src/components/hogwarts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Set `WORLD_MB['/hogwarts']` to 35 plus one path’s 1080p clips, rounded up: measure it with `du -cb` on `dive-in`, `dive-towers`, `dive-hold` and `dive-station`.
- [ ] **Step 4: Run it again.** Expected: PASS.
- [ ] **Step 5: Commit**, with Hogwarts’ part under `docs/architecture/` (the arrival’s cue).

### Task 11: In the browser, the record, and the merge

**Files:**
- Create:
  - `scripts/cutscene-check.mjs`
  - `docs/decisions/2026-12-10-a-world-is-come-into-on-film-with-your-own-ship.md`
- Modify:
  - `docs/decisions/README.md`
  - `docs/superpowers/landed/universe.md`
  - `docs/superpowers/HANDOFF-universe.md` (what is left, including the crash (phase 1b), Middle-earth, the films to the bucket once the R2 keys are here, and a reading on the owner’s machine)
  - the spec (phase 0’s findings)
  - `docs/superpowers/evidence/<area>/README.md` (the measurements)
- Remove: this plan, once its work is merged (`docs/DOCUMENTING.md`).

- [ ] **Step 1: Write `scripts/cutscene-check.mjs`.** On the dev server, at 1440 × 900, and at 1180 × 820 with touch:
  - Fly the X-wing (and once the cruiser, through `tp-ship`) to Hogwarts’ planet and press E.
  - Check:
    - the overlay comes up in the dive’s colour;
    - the thread’s first `beat` comes within 2 s;
    - the card shows;
    - the choice shows, and → (or the right-hand touch button) takes `water`;
    - the page under it becomes `/hogwarts`;
    - the scene holds while `DRAWING` matches;
    - the dissolve ends with the overlay gone and the arrival on its first frame (a fresh profile) or the lawn (with `tp-hogwarts` set to a sorted save);
    - no console error.
  - Screenshot each beat to `lab/cutscene-check/`.
  - Post the thread’s frame times, p50/p95/max while Hogwarts builds and once it’s built, and the main thread’s longest task (a `PerformanceObserver` for `longtask`).
- [ ] **Step 2: Run** `node scripts/cutscene-check.mjs`. Expected: every step passes. Write the frame times into the evidence README.
- [ ] **Step 3: Run the gates:**
  - `npm run lint`
  - `npm test`
  - `npm run build`
  - `node scripts/health.mjs --check --skip build`
  - `node scripts/docs-check.mjs`

  Expected: all pass, with `renderers`, `loops` and `boundary-breaks` at main’s.
- [ ] **Step 4: Write the decision, the landed record and the hand-off.** Update the spec with what phase 0 found. Remove this plan.
- [ ] **Step 5: Merge main and push.** Run `git fetch origin main && git merge --no-edit origin/main`, then `git push -u origin claude/quirky-clarke-ien2a1`.
- [ ] **Step 6: Open the pull request** to `main` with `.github/pull_request_template.md`’s headings (What changed / Why / Checks / Docs), the session’s footer, and the screenshots linked from the evidence README. Merge it with a merge commit once every check is green.

## Phase 0’s findings (the spike)

Run in this container: Chrome for Testing 158 (`/opt/pw-browsers/chromium-1243/`), SwiftShader through ANGLE, three r186, 4 cores, the Vite dev server. The spike’s pages, driver, numbers and pictures are in `.superpowers/sdd/2026-12-10-entry-cutscenes-hogwarts-dive/spike/`.

**Q1, three in a worker: yes.** `new THREE.WebGLRenderer({ canvas: offscreen })` gives WebGL 2 in 31 ms and draws a lit cube; the site’s `createRenderer` works there unchanged. A worker has no `document`, `window`, `localStorage`, `Image` or `requestIdleCallback`; it has `OffscreenCanvas`, `createImageBitmap`, `requestAnimationFrame`, `VideoDecoder`, `VideoFrame` and nested workers.

**Q2, the map’s ship in a worker: yes, with Task 1.**
- As it stands, the cruiser (with its crew) and the RV build, load and draw; the X-wing and the Falcon fail on `document` in `hulls.js:209`.
- The Falcon’s KTX2: `gltf.js`’s probe fails on `document`, the failure is caught, and the texture is quietly decoded to RGBA instead of BC7, several times the graphics memory.
- Quiet fallbacks: no `window`, so `device()` never sees the page’s quality; no storage, so the crew wear default looks; the `typeof document` guards skip the garage skins, the parts’ skins, the toon ink line and the texture fitting.
- `heroShip.js` cannot be imported in a worker (it reaches `Achievements.jsx` and React’s refresh in dev).
- With the 14-line trial (an `OffscreenCanvas` where there is no `document`): all four ships draw, the paint and all seven fitted parts work, and the Falcon’s KTX2 becomes BC7, loading in 200–217 ms in the worker against 239 ms on the page.
- `xwing.glb` is not in this checkout (git-ignored), so the X-wing’s own model was not tried.

**Q3, codecs: H.264 decodes here** (Chrome for Testing carries it; open Chromium would not). `isConfigSupported` is true for H.264, VP9 and AV1. 120 frames to I420, in fps:

| codec | 1080p | 720p |
|---|---|---|
| H.264 | 218 | 452 |
| VP9 | 193 | 292 |
| AV1 | 181 | 267 |

The first frame comes out in 7–40 ms. Decoded frames are padded (H.264 1920 × 1090), so the visible size is used. The films stay H.264.

**Q4, the film behind the Falcon at 1280 × 720.** The worker’s frame intervals, p50 / p95 / max in ms (SwiftShader caps the rate; compare rows):

| backdrop | idle | main thread busy | the page uploading 4096² pictures |
|---|---|---|---|
| `VideoFrameTexture`, antialias on | 117 / 150 / 717 | 117 / 367 / 1050 | 133 / 450 / 1333 |
| `VideoFrameTexture`, antialias off | 83 / 100 / 433 | 83 / 350 / 1050 | 217 / 383 / 800 |
| `copyTo`, antialias off | 67 / 67 / 333 | 67 / 67 / 700 | 67 / 150 / 683 |
| `copyTo`, antialias on | 83 / 100 / 433 | 83 / 100 / 717 | – |

- Uploading a `VideoFrame` from a worker waits on a busy main thread (`texImage2D`’s p95 19 → 283 ms; `createImageBitmap(frame)` the same). It is not the CPU: the same busy loops in another worker change nothing. Copying the frame out (`copyTo`, three one-channel textures, a YUV shader) costs about 1 ms and is immune. Task 7 uses it.
- The page’s own graphics work still slows the worker, by either path, because both share the browser’s graphics process. Task 10 halves Hogwarts’ slices while the scene plays, and Task 11 measures it. A real GPU and a tablet are measured by the owner (the hand-off).
