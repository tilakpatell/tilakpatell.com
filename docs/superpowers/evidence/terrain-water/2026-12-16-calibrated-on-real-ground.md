# The measure calibrated on real ground: streams match real hollows, and real θ at 320 m

2026-12-16, branch `claude/terrain-water-and-city-ground`. The same measure (`scripts/terrain-water-measure.mjs`) run on a real elevation tile and on Pelara (u1:mw:0:2), so its numbers have a reference.

The real ground is the Copernicus DEM tile `Copernicus_DSM_COG_10_N37_00_W082_00_DEM.tif` (1 arc-second, about 30 m; the public `copernicus-dem-30m` bucket). It covers the Appalachian Plateau of eastern Kentucky and south-west Virginia, 192 to 1,445 m: humid, forested hill country cut by rivers into ridges and hollows, which is what a forest world should be. `CELLS=40,320 SITES=6 DEM=<the tile> node scripts/terrain-water-measure.mjs`: six 128 × 128 grids resampled from the tile. It is a surface model, so the forest's canopy is in it; that adds small hollows.

| ground | grid | hollows, share of land | θ (where ≥ 0.01 km² drains) |
| --- | --- | --- | --- |
| real: Appalachian Plateau | 40 m | 3.36% | 0.39 |
| | 320 m | 10.42% | 0.19 |
| Pelara today (no ground switch) | 40 m | 0.27% | 0.11 |
| | 320 m | 2.86% | 0.10 |
| Pelara, `drainage` | 40 m | 0.27% | 0.11 |
| | 320 m | 2.36% | 0.14 |
| Pelara, `streams` (with or without `drainage`) | 40 m | 3.55 to 3.63% | 0.08 to 0.09 |
| | 320 m | 9.32 to 10.11% | 0.19 |

Pelara: `CELLS=40,320 SITES=3 ASTRA_ELEVATE=<switches> node scripts/terrain-water-measure.mjs u1:mw:0:2 128`.

What it says:
- Real ground on these grids does have hollows: 3.4% at 40 m and 10% at 320 m (narrow valleys between grid points, and the canopy). Today's ground has fewer because it is smoother than real ground, not because it drains better. The earlier pages read more hollows as worse; against real ground, `streams` lands on the real share at both scales.
- At 320 m, `streams` matches the real plateau on both numbers (θ 0.19 against 0.19). Today's ground and `drainage` are at 0.10 and 0.14.
- At 40 m, θ is still far under the real one (0.09 against 0.39): real hillslopes between valleys a few hundred metres apart stand at 20 to 35°, and the 320 m level's valleys here are shallow on gentle ground. That is the next thing to tune.
- Feeding the 2.5 km level's profiles from `drainage`'s floors (each node reads the bank the ground left) changes the numbers by a few hundredths. The deep valleys the real ground has at that scale need more than this.
