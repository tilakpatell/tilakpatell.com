# Ground shaped by water, measured

The numbers behind the terrain lane for wet worlds (valleys, drainage, rivers, lakes, floodplains, coasts) and the ground under cities: how water-shaped a generated world's ground is today, and what each change adds. The owner, 2026-12-16: "The reason why our generated worlds look off or suck is terrain is the biggget thing"; "This is for any generated planet we need it perfect".

The measure is `scripts/terrain-water-measure.mjs` (its header says how to run it, on a generated world or on a real Copernicus DEM tile): square grids of `terrainHeight` at 2 km, 200 m and 20 m a cell, scored by the share of land in hollows water would stand in (each grid filled from its edge first) and by θ in the slope–area law S ∝ A^-θ, fitted where 0.01 km² or more drains: real rivers keep 0.35 to 0.6 there (the first page below says "every scale" and counts raw pits; both were corrected the same day).

Each measurement is a dated file here:

- [2026-12-16: no water shapes the ground below 2 km](2026-12-16-no-water-below-2-km.md)
- [2026-12-16: streams, first measure: valleys where there were none; the numbers not yet a proof](2026-12-16-streams-first-measure.md)
- [2026-12-16: the measure calibrated on real ground: streams match real hollows, and real θ at 320 m](2026-12-16-calibrated-on-real-ground.md)
- [2026-12-16: streams drawn: the first frames, and what they cost in the march](2026-12-16-streams-drawn-first-frames.md)
