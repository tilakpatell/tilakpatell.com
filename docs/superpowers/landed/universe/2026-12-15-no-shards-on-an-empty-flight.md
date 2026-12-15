# The map leaves the shard models alone until needed

2026-12-15, `codex/smooth-reveal`. The [last measurement](../../evidence/loader-reveal/README.md) found three rock files still coming after the map opened on desktop. Even with the sight shut and no shards, `src/components/universe/cataclysm/rays.js` sent its empty list to `glow.js` on every frame. The first such call asked for all three models. The list now clears only vacated slots and commits only when it draws a shard. The sight still warms the models as it opens.

The test beside it saw three requests before and none after on an empty flight. It checks the first shards, their disappearance and the next smaller group. The files on disk total 811,112 bytes (`wc -c public/models/universe/props/{chunk,shard,slab}.glb`).

## The first sky also had a late upload

The 9 Mbit/s tablet run on software GL showed a 512 × 512 upload of `/astra/galaxy-turbulence.webp` 493 ms after the veil lifted. The request began during the warm draw, after the loader had already collected its textures. `mapSky.js` now waits for the volume texture with the survey plates. That gives `prepareScene` the full texture to send in its upload slices. A separate 256 × 340 upload animates the terminal station’s prompt and cursor and continues during flight.

`mapSky.test.js` and `sky/galaxyField.test.js` cover that wait, the upload list, a failed request, a late exit and the flat disc path. All three new tests failed before the change and passed after.
