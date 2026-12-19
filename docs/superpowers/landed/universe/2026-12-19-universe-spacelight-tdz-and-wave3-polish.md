# Fix universe spaceLight TDZ crash and Wave 3 bridge/bay visual polish

Date: 2026-12-19

## What changed

- **Fix `#/universe` startup `ReferenceError` (`src/components/universe/spaceLight.js`, `src/components/universe/spaceLight.test.js`):** Guarded `hero()` resolution inside `teach(root)` with `safeHero()` catching only `ReferenceError` when `scene.js` calls `createSpaceLight(...)` before `footOn` and `state` are initialised, and hoisted the `hero()` lookup once per `teach()` traversal rather than per mesh. Added a unit regression test confirming `createSpaceLight` survives an uninitialised deferred `hero` thunk while still assigning hero shadow roles on subsequent `house.adopt(scene)` calls and when `hero` is ready up front.
- **Instant deep-link bridge hologram framing (`src/runtime/imperial/tour.js`):** Added `{ immediate = false }` to `setHoloMode` and passed `{ immediate: true }` on direct `?ship=destroyer&station=holo` entry so the camera frames `HOLO_TABLE.view` cleanly on frame one without dropping from horizontal `pitch = 0`. Interactive `E` and `H` bridge transitions retain the 0.55 s quintic glide.
- **Ventral bay mid-tone and mag-con calibration (`src/lib/three/destroyerFixtures.js`):** Tuned bulkhead/rib albedo (`0x545e6d` and `0x657183`) and lowered idle mag-con field opacity (`0.24 → 0.17`, `emissiveIntensity: 1.15`) after live Chromium inspection so the 2K durasteel seams blend naturally with the lit upper bay and stars read cleanly through the atmospheric containment membrane.

## Verification

- `npx vitest run src/components/universe/spaceLight.test.js src/components/universe/destroyer.test.js src/lib/three/destroyerFixtures.test.js src/runtime/imperial/capital/sortieRules.test.js`: 4/4 files, 63/63 tests passed.
- `npx eslint` on all changed files: 0 errors, 0 warnings.
- `node scripts/health.mjs --check --skip build` and `node scripts/docs-check.mjs`: clean.
