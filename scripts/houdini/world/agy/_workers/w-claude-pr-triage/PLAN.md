# PR triage: #3477, #3489, #3498, #3503 (2026-12-18)

## Status (checked this session; `main` = bc1ee065)

| PR | Head | Red checks | Behind main |
|---|---|---|---|
| #3477 | 9b855af1 | Room light: Firefox only | 75 |
| #3489 | 50d192e3 | Room light: all 3 engines | 77 |
| #3498 | e30ffec7 | Room light: all 3 engines | 80 |
| #3503 | e96288df | Tests 1/4, Tests 4/4, Scope (cancelled), Gate | 73 |

All four are open and `MERGEABLE`. #3477, #3489 and #3498 pass `Gate`.

## Room light

**Correction to Pass 1: the failures are not all 600 s timeouts.**

| PR | Chromium | Firefox | WebKit |
|---|---|---|---|
| #3477 (its own, patched script) | pass, all rows lit | timeout (`ready`, line 112) | pass, all rows lit |
| #3489 | **meshes refused** (corridor 27/34, gunnery 31/37, control 81/82) | timeout (line 74) | timeout (line 74) |
| #3498 | **meshes refused** (corridor 27/34, gunnery 30/37, control 81/82, lift 20/23) | timeout (line 74) | timeout (line 74) |

- The timeouts are on the first room (`bridge`): `check-*.json` has `"rooms": {}` and `"errors": []`.
- **Why #3477 differs:** it rewrites `scripts/imperial-room-export.mjs`:
  - Serves the fake sheets from a Vite middleware and a `window.fetch` shim, not `ctx.route`. Its comment says `ctx.route` stalls WebKit's `blob:` decoder workers.
  - Sets `html[data-tour-still]`, holding back the software-GL frame loop.
  - `ready(view)` waits for the requested room.
  - Excludes door leaves, `force-props`, `noLightmap`/`outside` objects and zero-count instances.
- **Inference:** the first three explain the WebKit pass. The exclusions explain the refused meshes (bridge 73 rows vs 85, corridor 21 vs 34). Not reproduced locally.
- **Firefox cause is not established.** The log gives only the timeout. One guess is that headless Firefox gets no usable WebGL on the runner, so the room never reports ready. To test it, on timeout log `.imperial-status` text, `data-room`, `data-ready`, console messages and whether `canvas.getContext('webgl2')` succeeds. Use a shorter timeout (about 120 s) while diagnosing.
- **This check has not passed in the history queried.** `gh run list --workflow room-light.yml --status success` returned 0, and #3409 (which introduced the row signing) failed all three engines. It is separate from `Gate`, so it has not blocked merging there.

## Overlaps and merge order

Each PR merges cleanly with current `main` on its own. Between pairs (`git merge-tree`):

| Pair | Shared files | Conflicts |
|---|---|---|
| #3477 × #3489 | `destroyer-tour.md`, `light.md`, `capital/fightDraw.js` | `destroyer-tour.md` only |
| #3477 × #3498 | `destroyer-tour.md`, `capital/battle.js`, `tour.js` | all three |
| #3489 × #3498 | `destroyer-tour.md` | that file |

**Order: #3477, then #3489, then #3498.**

1. **#3477** first: it carries the script fix. Merge with Firefox red (your call), or diagnose Firefox first.
2. **#3489:** merge `main`, keep both sides' lines in `docs/architecture/destroyer-tour.md`, re-run CI. Expect Chromium and WebKit to pass if the inference above holds; Firefox will likely stay red.
3. **#3498:** merge `main`, then:
   - `src/runtime/imperial/capital/battle.js`: #3498 moves the code to `src/lib/capital/battle.js`. Keep #3498's small re-export and **port #3477's changes into the lib file**: `addFriend`'s extra options, `bolt.damage` in `strike`, and role re-targeting and home orbit in `stepBattle`. Taking either side of the conflict alone loses work.
   - `src/runtime/imperial/tour.js` (one hunk): keep `stepLaunchDeck(launchDeck, watch, fight);` and use #3498's `fight.tick(now);` in place of `fight.step(ms / 1000);`. Check that `tick` steps the fight and that the launch deck still works.
   - `destroyer-tour.md`: combine by hand.
   - Run the capital and tour tests.

Alternative if #3477 has to wait: move only its export-script change into a small PR. It relies on `data-tour-still`, which is already on `main`; check that it runs there.

## #3503

All four test shards finished: **2/4 and 3/4 green, 1/4 and 4/4 red**. No newer CI run than 50428289082.

**1/4** (`scripts/skin-audit.test.mjs:63`): the new `gonk.glb` is no longer flat, so delete its entry from `scripts/skin-audit.known.json`. It is a whole block, not one line:

```json
 "models/galaxy/surface/gonk.glb": {
  "faults": [
   "flat"
  ],
  "owner": "asset lane",
  "why": "the game's own models in the bucket replace these where it has them (model audit table)"
 },
```

**4/4** (`src/lib/three/imperial.test.js:70`): `tie: expected [1024, 1024] to deeply equal [4096, 4096]`. This is a **real quality regression**, not a stale test. The replaced TIE masters are much smaller (fighter 7.4 MB to 2.6 MB). The test stops at the first failure, so the other hulls are unchecked.

Smallest fix, restoring the five replaced TIE masters:

```bash
git checkout origin/main -- public/models/imperial/tie-{advanced,bomber,fighter,interceptor,striker}.glb
```

Or re-export them at 4096 colour and at least 2048 normal/roughness. Also check that `batch-replace-fleet.mjs` will not downscale them again. Whether it downscaled other models was not checked.

**Scope:** cancelled at 5m02s during `git checkout`, probably the job's time limit (not confirmed in `ci.yml`). Pushing the fixes starts a new run. To retry without a push: `gh run rerun 50428289082 --failed`.

## Side effects of this triage
- Nothing in the working tree, on GitHub or in any commit was changed by intent. `git status` matched the session start.
- Git reads did touch `.git`: `merge-tree` wrote loose objects, and a read of a missing blob fetched it and started git's automatic repack. It has since finished (no `.git/gc.pid` or `gc.log`).
