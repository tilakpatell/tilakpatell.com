# Astra's streams: drainage in three levels below the network, behind a switch

**Astra's streams: drainage in three levels below the network, behind a switch** (2026-12-16, `claude/terrain-water-and-city-ground`, #3051). `src/astra/streams.js`, the ground switch `streams`, off by default. It cuts three levels of drainage into a generated wet world's land, about 2.5 km, 320 m and 40 m apart on a world of Earth's size, below `drainage.js`'s 20 km network, as a function of the point. Each level's nodes drain to their lowest neighbour on the ground the coarser levels cut; channels start at a head of 4 cells; hollows breach only where the ground falls on below them. A bed rises from its receiver's water at S = 0.026 A^-0.45: concave profiles, hollows filled to their rim. Valleys have walls up to 45° and rounded shoulders, and ease back into the ground within 0.8 cells.

The CPU cut sits in `terrain.js` right after `drainage` and before `relief`. The shader's twin, `streamsGLSL`'s `trStreams`, reads the tables `window()` packs round a direction; it is not yet called from `trHeight`, so nothing drawn changes.

Held by `src/astra/tests/streams.mjs` (in the suite) and, by hand, `streams-gpu.mjs`: depth worst 0.35 m and nearest channel worst 0.22 m over 320 points, software GL. Measured by `scripts/terrain-water-measure.mjs`, calibrated on a Copernicus 30 m tile of the Appalachian Plateau (`docs/superpowers/evidence/terrain-water/`):

| | 40 m grid: hollows, θ | 320 m grid: hollows, θ |
| --- | --- | --- |
| real ground | 3.4%, 0.39 | 10.4%, 0.19 |
| Pelara today | 0.3%, 0.11 | 2.9%, 0.10 |
| Pelara with `streams` | 3.6%, 0.09 | 9.3 to 10.1%, 0.19 |
