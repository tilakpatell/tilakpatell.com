# 2026-12-16: from scratch against adding causes

The owner asked each terrain lane to rip the current ground apart and compare it, built from scratch, against adding to it. `from-scratch.mjs` here is the from-scratch candidate at runtime: the noise-library recipe (value noise, FBm, Musgrave's ridged multifractal, a domain warp) at Astra's relief's amplitudes. Same probe as `measure.mjs`, 400 points, seed 4242.

| world | 1 m | 4 m | 16 m | 64 m | 256 m | 1 km | 4 km | 16 km | 65 km | slope at 10 m p50 / p90 / p99 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ice, from scratch | 0.037 | 0.144 | 0.57 | 2.11 | 6.77 | 17.4 | 31.9 | 46.6 | 49.4 | 2 / 4 / 6.7 |
| ice, causes (this branch) | 0.147 | 0.429 | 1.33 | 4.6 | 15.1 | 45 | 106 | 245 | 412 | 3.2 / 11.8 / 22.2 |
| rock, from scratch | 0.127 | 0.439 | 1.54 | 5.25 | 17.3 | 52.2 | 123 | 169 | 165 | 7.1 / 12.9 / 18.2 |
| rock, causes (this branch) | 0.139 | 0.492 | 1.82 | 6.36 | 23 | 90.9 | 276 | 513 | 846 | 4.6 / 18.2 / 27.4 |

- The numbers alone cannot tell the two rocks apart: both are rough at every scale. The hillshades can: the noise is an eroded hillside with no crater; the causes are craters at every size.
- The noise ice is smoother than the ground the owner flew (slopes p99 7 against 11 degrees) and its warp draws broad swirls: the marbling, as height.
