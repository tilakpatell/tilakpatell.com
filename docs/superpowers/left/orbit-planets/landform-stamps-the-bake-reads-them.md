# Landform stamps: the bake reads them

For the baked-geology lane, with the landform presets lane. `src/astra/stamps/` places stamps and blends them (`placeStamps`, `blendStamps`), but no bake calls them yet. Still to do:
- `bake/stamps.js` builds `site(texel)` from `tectonics.js`'s fields (land, coast, boundary, uplift, old belts, hotspots, `along`) and the climate lane's aridity and cold.
- At each level of the chain, the bake calls `blendStamps` for the placements entering there.
- The stamps go to R2 by hash, with the manifest committed. That waits on R2 keys in the session's environment, or on a desktop job running `scripts/stamps/fetch.py` and `build.mjs` and then `scripts/assets-publish.mjs`.

Then the proof: Pelara baked with and without its signature list, from orbit, at 10 km and at 1 km, beside photographs of each place, on the owner's RTX 5090 at 3840 × 2160 Ultra.
