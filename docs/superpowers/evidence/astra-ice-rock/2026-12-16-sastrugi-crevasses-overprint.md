# 2026-12-16: sastrugi, crevasses and craters that overprint

`measure.mjs`, 400 random points a world, seed 4242; an ice world (kind 6, r 2,400 km, climate -200) and an airless rock world (kind 0, r 1,700 km).

RMS height difference (metres) over a distance:

| world, switches | 1 m | 4 m | 16 m | 64 m | 256 m | 1 km | 4 km | 16 km | 65 km | slope at 10 m p50 / p90 / p99 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ice, none (as flown) | 0.047 | 0.188 | 0.748 | 2.96 | 11.7 | 40.1 | 126 | 261 | 444 | 2.6 / 5.8 / 11.3 |
| ice, `relief` | 0.059 | 0.224 | 0.843 | 3.07 | 11.8 | 40.4 | 126 | 261 | 443 | 2.9 / 6.7 / 13.6 |
| ice, `relief,landforms` before | 0.099 | 0.379 | 1.32 | 4.58 | 15.1 | 45.1 | 106 | 245 | 412 | 2.5 / 12 / 22.6 |
| ice, `relief,landforms` now | 0.147 | 0.429 | 1.33 | 4.6 | 15.1 | 45 | 106 | 245 | 412 | 3.2 / 11.8 / 22.2 |
| rock, none (as flown) | 0.112 | 0.447 | 1.79 | 7.08 | 27 | 96.9 | 243 | 583 | 769 | 5.5 / 14 / 23.4 |
| rock, `relief,landforms` before | 0.141 | 0.504 | 1.84 | 6.49 | 23.2 | 91 | 276 | 513 | 846 | 4.5 / 17.7 / 27.7 |
| rock, `relief,landforms` now | 0.139 | 0.492 | 1.82 | 6.36 | 23 | 90.9 | 276 | 513 | 846 | 4.6 / 18.2 / 27.4 |

- As flown, both grow exactly with the distance from 1 m to 256 m: a tilted plane, no feature. `landforms` puts craters and ice ridges in that range; sastrugi add the metre scale on ice (0.10 to 0.15 m at 1 m). For scale, the Moon's highlands at a 17 m baseline have a median slope near 7 to 8 degrees and its maria 2 to 3 (LOLA, Rosenburg et al. 2011); the rock world sits between.
- In the hillshades (old against new), the old ground is one grey sheet at 64 m and 512 m and texel facets at 8 km; the new shows craters at every size on rock and, on ice, ridges, crevasses where the relief is rough, and sastrugi fields between scoured glaze. Before this change two craters of a size showed through each other as two circles; now the younger wipes the older.
- Not yet like real ground: no maria, crater rays or boulders on rock (boulders are the cover lane's); the metre scale on ice is sastrugi alone.
