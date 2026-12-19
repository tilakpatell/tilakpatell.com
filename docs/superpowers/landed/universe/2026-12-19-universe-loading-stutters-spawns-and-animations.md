# Universe loading, runtime stutters, spawns and animations

Date: 2026-12-19

## What landed

- **Shaders and startup loading**:
  - `src/lib/three/gpuWork.js`: `compileSlices` skips already `knownLinked` drawables whose material version matches (`uploaded()` unchanged).
  - `src/lib/three/temporalResolve.js`: exposes `copyMaterial` and reuses scratch `Matrix4` in `reprojection()`.
  - `src/components/universe/post.js`: precompiles `resolve.copyMaterial` and SMAA’s three materials, defers `holePass` until `hole()` activates it, and adds `warmDraw(w, h)` so post warms at viewport size instead of resizing through `64 × 64`.
  - `src/components/universe/startAhead.js` and `scene.js`: split `aheadJobs()` into foreground (decoders, foes, sky, hull worker and active crew GLBs, overlapped with `ready` and `near`) and non-blocking `background` (Meshy props, remaining fleet GLBs and station hull sets). Fixed `hull-ahead` to use `THREE.InstancedMesh` with `instanceColor`, `house.adopt` and `sendSlicedAndWarm`, then dispose only temporary geometries and instances. Removed `&& map` from disposal guards in `startAhead.js`.
  - `src/components/universe/portalSpill.js` and `oddityScene.js`: added `customProgramCacheKey`, kept pool lamps visible at `intensity = 0` with emissive boost so `NUM_POINT_LIGHTS` never recompiles mid-flight, guarded `mapsIn()` against redundant `needsUpdate`, and forwarded optional `prepare`.
  - `src/components/universe/mapSky.js`: dropped unawaited synchronous boot `gas.finish()` so `gas.step(dt)` bakes incrementally, and reused scratch vectors in `update()`.
  - `src/components/universe/sky/starField.js`: coalesced `addUpdateRange` to one min–max range per attribute and time-sliced `sweepOut()` (`SWEEP_SLICE = 1500`).
  - `src/components/expanse/scene/near.js`: kept newly built system groups hidden until every body, ring and companion finishes preparing via `show()`, removing disc double-draw and uncompiled companion flashes.
- **Flight and ship runtime stutters**:
  - `src/lib/three/textures.js`: `sharpen()` only sets `needsUpdate = true` when a setting changed or `version === 0`.
  - `src/lib/three/light/sheetShadow.js`: replaced string-key hashing and per-triangle `.map()` allocations in `openShare()` with typed-array open-addressing tables.
  - `src/lib/three/light/detailShadow.js`: raised angle recast threshold to `0.018` rad with a 2-frame cooldown.
  - `src/components/universe/shipModelsCore.js`: extracted idempotent `prepHeroModel()` called in `dress()` before compilation and reused in `mount()`, posed foils immediately, added frozen-clock fallback `dt`, and replaced `O(M²)` `getObjectById` lookups with `Set`s.
  - `src/components/universe/spaceLight.js` and `skyReflect.js`: set hero shadow roles in `teach()` before compile (`isHero`), kept `shadow.setSize(now.shadow)` stable (stopping 2048 ↔ 4096 thrash), removed the 240-frame forced recompute, raised `SKY_REFLECT` intervals to `6 / 9 / 15 / 24 s` (`ultra / high / mid / low`) and gated probe captures by `120 u` map-space movement.
  - `src/components/universe/seatProbe.js`: raised `turn` to `0.32` rad, `every` to `6` and added `minGap: 1.5 s` cooldown on turn retakes.
  - `src/components/universe/deepScans.js`: switched to `loadTexture` (off-thread decode), `forgetTexture` and `uploadSlices` before binding `uScan`.
  - `src/components/universe/beltCells.js` and `mainBeltDraw.js`: coalesced coarse update ranges, added `beginBatch()`/`endBatch()` in `deal()` and awaited `prepare` (`sendAndWarm`) on Ceres, Vesta and Pallas swaps.
  - `src/components/universe/online/pilots.js`: switched to `loadGLTF` + `cloneScene` + `prepare`, smooth `DRAW` scale fade and ghost hunter GLB swaps.
  - `src/components/universe/scene.js`: switched `sendAndWarm` to `uploadSlices`, wired `prepare` into `mainBelt`, `solar`, `oddities`, `leviathans`, `pilots` and `capitalRoam`, and reduced full-scene `house.adopt(scene)` polling from every 30 to every 240 frames.
- **Spawns and pop-in**:
  - `src/components/universe/traffic.js`: widened `hideAlong` to `Math.max(run * CROWD.farther, type.size * 30)`, routed in-view spawns and departures through `hyperIn`/`hyperOut` with lazy `createJumpFlashes` (preserving deterministic seeding), paused timers while `waiting` or `preparing`, called `place()` inside `spawn()`, added vertical-lane `right` fallback and analytic velocity. Regenerated `src/components/universe/fixtures/traffic-core.json` for `npcFlight.js` changes (`sameIds: 3253`, `diffIds: 0`, `maxT: 0`, `maxLead: 8.68`).
  - `src/components/universe/hunters.js`: replaced `castLookNodes.js` `NodeMaterial` with a WebGL-safe cloned PBR scorch tint (zero `onBeforeCompile`, zero extra GLSL sites), parallel-transported `up`, hid hunters in `pack()` until first `update()`, paused jump timers while pending and added `hyperOut` leaving state.
  - `src/components/universe/wingmen.js` and `skirmishes.js`: added `hyperIn`/`hyperOut` with jump flashes, pending pauses, swap restarts and parallel-transported `up`.
  - `src/components/universe/npcs.js`: added `fleet.loaded()` swap loop, pending guards on both `established` and `hyperIn` and `hyperIn` for close port visitors.
  - `src/components/universe/capitalRoam.js`: wired `prepare`, added post-await abort guards, computed `guideAt` from current `you`, added `jumpSmear` + jump flashes on entry/departure and switched yaw easing to `1 - Math.exp(-0.4 * dt)`.
  - `src/components/universe/setpieces.js`, `mines.js`, `meteors.js`, `leviathans.js`, `farFights.js` and `events/playFar.js`: hid set pieces until first `update()`, eased chopper arrival/departure, added `0.8 s` mine/meteor fades, Purrgil `prepare`/`hyperOut`, Bear/Cromulon smooth fades (fixing Cromulon’s C1 ramp at `age > 9`) and `farFights` smoothstep opacity across `[0.85, 1.15] × FAR`.
- **Approach, flight and docking animations**:
  - `src/lib/flight/npcFlight.js`: parallel-transported `f.upRef`, continuous signed bank `Math.atan2(out, lift)` with side-holding band for negative lift, clamped `dt <= 0.25` (`MAX_STEPS = 32`) and clamped feed-forward `<= 2 × accel`.
  - `src/components/universe/stations.js`, `homeBay.js` and `homeHull.js`: replaced `dt * rate || 1` orientation snaps with exponential damping, wrapped Experience wing angles to `[-π, π]`, wired `homeBay` `prepare` and rigid vertical blast-door sliding, and passed real `dt` in `homeHull`.
  - `src/components/universe/places/bayEntry.js`: made `fast`/`hot` post-touchdown pitch C0-continuous across `u = S.land`.
  - `src/components/universe/pull.js` and `pullScene.js`: eased well bank and Rift grab heading/pitch/bank, and decayed squash/stretch smoothly on release.
  - `src/components/universe/events/temper.js`, `things/creatures.js` and `events/playHerds.js`: eased `alarm`/`lure`, added C1 radial `GIVE` cushion, pure `slerpDir` creature turning, async `prepare` before `ready` and `2.5 s` herd fade-out.
  - `src/components/universe/engines.js` and `shipExhaust.js`: clamped `flowDt`/wall `dt` to `0.1 s` (removing the `0.25 s` snap) and preserved spring state and matching wakes across `mounted()`.
  - `src/components/universe/deepspace.js`: kept `hole.shadow.transparent = true` permanently to avoid mid-approach recompiles.
  - `src/components/universe/solarDraw.js`: batched base-map loads and awaited `prepare` before revealing or changing defines.
  - `src/components/universe/arrivalPulse.js` and `scene.js`: added `follow(at)` for orbiting planets, moved `nowMs`/`spaceT`/`rising.id` ahead of `fly()`/`poseShip()`/`applyView()`, added `handOff(700)` to `dockPress`/`homeLaunch`, switched `homeFilm` to `state.clock`, made non-generated dive easing frame-rate independent and aligned ship-clock `dt * state.catchUp` across `adventure`, `fly` and `exhaust.update`.

## What was measured

- Targeted suites during implementation: shaders and loading 10 files (169 tests), flight and ship stutters 21 files (165 tests), spawns and pop-in 22 files (223 tests after `traffic-core.json` update), approach and flight animations 15 files (216 tests), `near.test.js` (27 tests), `hunters.test.js` (13 tests) and `startAhead.test.js` (12 tests) after PBR scorch update, `oddityScene.test.js` (7 tests) and `sceneLanding.test.js` (27 tests).
- `npm run lint`: passed (`eslint .`).
- `npm run build`: passed (`1m 33s`, 21 world packs); `public/github.json` restored afterwards.
- `node scripts/health.mjs --check --skip build`: all 18 metrics within budget (`glsl-sites` `694 / 694`, `big-files` `25 / 25`, `doc-size` `0 / 0`, `519 files on the island, 76 marked rows, 104 references`).
- `node scripts/docs-check.mjs` and `--tree`: passed (`7 pages changed with the code`; every page in its shape and order).
- Full `vitest` suite (3,611 files): local run and shard 1/2 both hit the 10-minute shell timeout with zero failures logged; full sharded suite runs on GitHub Actions CI for the pull request.
