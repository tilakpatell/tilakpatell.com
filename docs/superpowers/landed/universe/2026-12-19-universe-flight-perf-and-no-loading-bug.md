# Universe flight lag, and the loading screen over a flight

Date: 2026-12-19

Branch `agy/fix-universe-lag-and-loading-screen` (Lane A). Its pull request is opened by the manager once the RTX 5090 check passes.

## What landed

Six causes, each fixed where it starts:

- **The loading screen over a flight** (`src/runtime/useWorld.js`, `src/runtime/runtime.js`, `src/components/universe/UniverseLoading.jsx`, `UniverseMap.jsx`, `module.js`, `scene.js`).
  - A page mounted over a world of its module already up (handed over, parked, React’s second run) is near its box from its first render (`nearAtOnce`), so it never says “not drawing” for the frame its margin’s observer takes.
  - `useWorld` returns `hasDrawn`, latched once the world draws for a module and `rebuild` (`drewFor`), and `recovering`, from a loss the runtime can come back from till the world made again draws (`recoveringNow`). `UniverseMap.jsx` passes both to its loading page, keeps the 3D page (not the flat map) while it is made again, and tells the launch the map is drawing once it has drawn.
  - `UniverseLoading.jsx` shows its veil on a first load only (`loadingShown`). Made again after a loss, a `notice universe-recovering` line (`role="status"`, top left, over the canvas) says “Restoring graphics…” instead (`restoringShown`).
  - `runtime.lost()`, on a loss it can come back from, asks the world for `snapshotState()` and keeps it a minute for the same module’s mount again (`consumeRecoveryState(id)`, once). It also keeps the lost canvas’s last picture (`gfx.snapshot`, taken before the canvas comes off) over the box until the world made again draws, then fades it over 400 ms as a handover’s cover. The picture goes for another module, a failed mount or `unmount()`.
  - The universe module’s `snapshotState()` is the scene’s. In flight (not on foot, docked, diving, crashing or jumping) that is `flightOf(ship)`, the ship’s own numbers, its kind and its seat. `useWorld` hands it back as `recoverState`, and `setShip` flies the same ship on from there, not from its spawn.
- **A lag spike’s step** (`scene.js`). The ship’s catch-up share is clamped by `clampFlightStep` to `MAX_FLIGHT_STEP = 0.06` s a frame (`handling.js`’s `catchUp` allowed 0.15 s). A frame after a spike sets `hitchHeld` for `HITCH_SETTLE = 2` frames. A spike is over `HITCH_MS = 100` ms of wall clock and over twice the frames’ running mean, so a device slow throughout is never one. While `hitchHeld` is set, `fly()` starts no dive into a world’s air (the segment’s and the auto dive), no crash from a step’s events, no ship hit, no late run’s landing and no Maw capture.
- **The pace see-sawing** (`src/lib/three/pace.js`, `module.js`, `scene.js`, `spaceLight.js`).
  - `pace.tune()` now sets `settle` and `wait` too. The universe module’s pace is `{ target: 1000 / 60, strikes: 4, climb: true, settle: 2500, wait: 12000 }`, where it was two slow runs 0.6 s apart and a 4 s climb.
  - `paceTo` holds the post’s sharpness at 1 on High and Ultra (`holdsSharp()`) above the floor, so a step no longer makes the post’s 4K buffers, multisampling and glow again.
  - The planets keep their shell air above the floor (`setAir('shell')`), so the halo mesh’s shaders are never compiled in flight.
  - `spaceLight.setStep(step, floor)` keeps the shadow map at the plan’s size and halves it only at the floor.
- **Wave 2’s session every frame on WebGL 2** (`src/lib/space/rtPtContract.js`, `scene.js`).
  - The session has `isActive()`: a live tracer or live reflections bound. Without either, `step()` does no work, gathers nothing and returns one refilled object.
  - A frame’s step bakes probes at most every `PROBE_BAKE_COOLDOWN_MS = 1500` ms, and none while the ship is boosting or flying past `FAST_FLIGHT_SPEED = 6` (`state.boosting`, `fastFlight`, `speed`). A move left unbaked is baked by a later frame. `updateSceneState()` still bakes at once.
  - The scene asks `rtPt.isActive()` before `rtStateNow()`. That state is one object refilled: the four nearest worlds are found by insertion into scratch arrays, with `boosting` and `speed` passed. The picture’s closures are made once.
- **The whole scene walked every 240 frames** (`scene.js`). `house.adopt(scene)` every 240 frames is gone. Three’s `childadded` is heard on every node once, and only what was added since the last frame is adopted (`adoptAdded`). `houseFrames` still counts each frame (`__universe().drawnFrames`). The frame guard’s adopt hook still takes a late material before its shader is made.
- **4K multisampling and a frozen map** (`src/components/universe/post.js`, `scene.js`).
  - `samplesFor` caps the finish’s samples at `MSAA_4K = 4` on a target 3,000 px wide or 1,700 px tall, as drawn. `samplesAt` already asked no more than four, so this holds the cap whatever asks later.
  - Frozen (`props.frozen`: the Shipyard or a dialog over the map), the scene draws its frozen frame once, then nothing, light, trace or passes, until a resize or the menu lifting (`frozenHeld`).

Notes:

- The held picture is whatever the lost canvas still gives. On a WebGL context loss that may be clear, and the page then shows its background and the status line, never the veil.
- After a recovery the arrival’s first-minute plan is not started again. Its periodic saves in the first minute don’t run, and saves on events still do.
- The view is not restored: the ship comes back in the controls’ seat, its cockpit cab not yet built.

Tests:

- `src/components/universe/scene.perf.test.js` is new: `clampFlightStep`, `flightOf` and the scene’s wiring.
- Added to: `useWorld.test.js`, `runtime.test.js`, `pace.test.js`, `rtPtContract.test.js`, `spaceLight.test.js`, `post.test.js`, `module.test.js` and `UniverseLoading.test.js`.
- `landing/sceneLanding.test.js`’s air line now has the hitch guard.

## What was measured

- Measured in this worktree, without a GPU. The manager runs the live check on the RTX 5090.
- `npx eslint` on the 20 changed files: clean.
- `npx vitest run` on 24 files, including `rtPtContract`, `pace`, `useWorld`, `runtime` (with park, antialias and tier), `looks`, `scene.perf`, `module`, `post`, `spaceLight`, `UniverseLoading`, the three `rtPtAdapter`s, `tatooineRtPt`, `dive`, `planets`, `qualityStep` and `handling`: 472 passed.
- The universe, runtime, `lib/three`, `lib/space`, worlds, galaxy, Death Star and Tatooine suites, run with these sources and with `main`’s (both with LF endings, as CI checks them out): no test fails with these that passes with `main`’s.
  - The 25 that fail with both are this machine’s: `heroMounts`, `imperialMounts` and `bayMouth` look for model files at a doubled `D:\D:\` path; `astraRows`, `flight` and a last digit in `flatLitterNodes`.
  - In a CRLF checkout, six of `sceneLanding.test.js`’s source checks fail with `main`’s sources as well.
- `node scripts/docs-check.mjs`: the change and the tree ok.
- `node scripts/health.mjs --check --skip build`: within budget. `glsl-sites` stays 685 / 694 and `big-files` 25 / 25, `scene.js` at 9,735 lines.
