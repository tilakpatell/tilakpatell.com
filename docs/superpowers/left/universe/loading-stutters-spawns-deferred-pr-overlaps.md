# Deferred items from universe loading, stutters, spawns and animations

Follow-ups intentionally left out of the 2026-12-19 fix branch so each stays scoped cleanly:

- **`src/lib/three/destroyer.js` (`lightDestroyer`)**: still adds and removes 3 local `PointLight`s (`Ventral bay`, `Port watch`, `Starboard watch`) on the Star Destroyer model. Mounting or swapping it alters `NUM_POINT_LIGHTS` and triggers a scene-wide shader recompile. Route those lamps through `spaceLight.js`’s light pool or reserve 3 slots from startup (keeping `src/runtime/imperial/exterior.test.js` green).
- **`src/components/universe/deepScans.js`**: decodes off-thread with `loadTexture` and gates binding via `uploadSlices`, but an 8192 × 4096 scan still performs one `initTexture` upload call. Tiling or mip-streaming would smooth peak upload cost further.
- **`src/components/universe/online/pilotsNodes.js`**: node-renderer twin was left untouched; mirror `prepare`, `DRAW` fade and ghost hunter GLB swaps for parity.
- **`src/components/universe/homeBay.js`**: blast doors now slide rigidly vertically instead of squashing `scale.y`. No clipping plane was added because `renderer.localClippingEnabled` lives outside the bay module; add deeper door pockets or local clipping if a lower leaf peeks beneath the bay floor mid-closure.
- **`src/components/galaxy/models.js`**: `LOD_FAR = 900 * size` switches fighters to an empty `Object3D` at 180–324 u. Held off while PR #3518 was open; now that #3518 has merged, replace with a billboard/impostor or wider threshold.
- **`src/components/universe/nebula/shaders.js`**: vertex raymarch optimisation held off behind draft PR #3286.
- **`src/pages/Universe.jsx`**: optional jump-context deferral follow-up now that PR #3523 has merged.
