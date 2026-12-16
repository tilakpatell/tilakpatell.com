# No water shapes the ground below 2 km

2026-12-16, branch `claude/terrain-water-and-city-ground`, main c00dbaa. `ASTRA_ELEVATE=<switches> node scripts/terrain-water-measure.mjs u1:mw:0:2 128`: Pelara (ocean world, kind 1, r 6,626 km), six land sites over 150 m, a 128 × 128 grid of `terrainHeight` at each cell size, D8 receivers on the grid as sampled (no filling).

| switches | cell | closed pits, share of land | θ (S ∝ A^-θ) |
| --- | --- | --- | --- |
| none (as flown) | 2 km | 1.45% | 0.24 |
| | 200 m | 0.62% | 0.05 |
| | 20 m | 0.02% | 0.04 |
| `drainage` | 2 km | 2.16% | 0.35 |
| | 200 m | 0.62% | 0.10 |
| | 20 m | 0.02% | 0.04 |
| `relief` | 2 km | 2.27% | 0.30 |
| | 200 m | 2.07% | 0.17 |
| | 20 m | 2.29% | 0.22 |
| `relief`, `drainage` | 2 km | 3.16% | 0.38 |
| | 200 m | 2.01% | 0.22 |
| | 20 m | 2.29% | 0.22 |
| `relief`, `drainage`, `plates` | 2 km | 4.17% | 0.39 |
| | 200 m | 2.64% | 0.20 |
| | 20 m | 2.14% | 0.22 |

Real wet land: θ 0.35 to 0.6 (Flint's law; 0.45 is the usual value), closed pits rare outside lakes and karst.

What it says:
- As flown, the ground below 2 km is a tilted plane: θ 0.04 to 0.05. Nothing collects water into hollows and channels, so from 8 m to 2 km a forest world has no valley, gully or stream that the ground itself was cut by.
- `drainage` (the 20 km network) makes the 2 km scale water-shaped (θ 0.35) and nothing below it: its nodes are 20 km apart.
- `relief` adds slope at every scale, but as value noise: θ stays near 0.2 and closed pits rise to 2% of land, hollows no water would leave.
- So the band from about 20 m to 20 km needs a network of its own, finer levels that branch off the 20 km rivers and are cut into the ground, evaluated where they are seen (a table per world at 20 m a node would be about 10^12 nodes).
