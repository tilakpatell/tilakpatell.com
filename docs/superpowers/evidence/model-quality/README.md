# Every model against an 8K map with PBR, 14 December 2026

The owner, 14 December 2026: the 2017 game’s bodies are not good enough either, so audit everything and say what does not have a proper 8K model with PBR and photorealism. Photorealism is not a number; what a file can be measured for is its largest map (the bar: 8,192 texels), whether its materials carry a normal map and a metal-roughness map, and its triangles. Each model is judged by its best cut (`.lo`, `.hq`, `.ultra`, `.lod1` and `.far` are one model), the cuts in the asset bucket included (the 2017 people’s full cuts, the surface’s and the fleet’s `.ultra`). Battlefront’s own kits (`bf2017/` but its `crew/`) are left out, as they are of every rule.

## How to run it again

```
node scripts/model-quality-audit.mjs --bucket https://assets.tilakpatell.com --csv docs/superpowers/evidence/model-quality/models.csv
```

Without `--bucket` it reads only what is on disk (37 seconds for 3,265 files; with it, 47). `models.csv` beside this page is that run: a row a model, its best cut, triangles, largest map, the two maps and its grade.

## What it found

2,058 models. 12 meet the bar, 1,043 have both maps under it, 94 have one of the two, 652 are a colour map alone, 257 have no map at all.

The grades: `meets`, the map at 8,192 with both maps; `pbr-under`, both maps and a smaller one; `partial`, one of the two; `colour-only`, neither; `no-map`, no texture. The last seven columns count models by their largest map.

| area | models | meets | pbr-under | partial | colour-only | no-map | 8K | 4K | 2K | 1K | 512 | under | none |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| models/galaxy | 710 | 12 | 412 | 46 | 75 | 165 | 12 | 1 | 154 | 232 | 135 | 11 | 165 |
| models/universe | 478 | 0 | 429 | 4 | 40 | 5 | 0 | 1 | 100 | 156 | 176 | 40 | 5 |
| games/meshy | 147 | 0 | 10 | 1 | 136 | 0 | 1 | 0 | 64 | 31 | 16 | 35 | 0 |
| models/c137 | 143 | 0 | 0 | 0 | 143 | 0 | 0 | 0 | 72 | 69 | 2 | 0 | 0 |
| models/gen3d | 57 | 0 | 53 | 0 | 4 | 0 | 0 | 24 | 33 | 0 | 0 | 0 | 0 |
| models/hogwarts | 48 | 0 | 12 | 4 | 30 | 2 | 0 | 0 | 4 | 41 | 1 | 0 | 2 |
| models/dickansh | 45 | 0 | 37 | 3 | 3 | 2 | 0 | 0 | 2 | 14 | 26 | 1 | 2 |
| models/cybertron | 44 | 0 | 12 | 15 | 15 | 2 | 0 | 0 | 0 | 27 | 10 | 5 | 2 |
| games/kenney | 38 | 0 | 0 | 0 | 18 | 20 | 0 | 0 | 0 | 0 | 0 | 18 | 20 |
| astra | 34 | 0 | 0 | 0 | 0 | 34 | 0 | 0 | 0 | 0 | 0 | 0 | 34 |
| models/albuquerque | 31 | 0 | 0 | 0 | 31 | 0 | 0 | 0 | 3 | 28 | 0 | 0 | 0 |
| models/middleearth | 29 | 0 | 0 | 0 | 29 | 0 | 0 | 0 | 0 | 29 | 0 | 0 | 0 |
| kit/space | 27 | 0 | 0 | 0 | 27 | 0 | 0 | 0 | 0 | 0 | 4 | 23 | 0 |
| models/office | 21 | 0 | 4 | 0 | 17 | 0 | 0 | 0 | 0 | 17 | 0 | 4 | 0 |
| games/models | 20 | 0 | 14 | 0 | 0 | 6 | 0 | 0 | 0 | 4 | 10 | 0 | 6 |
| kit/naturemega | 20 | 0 | 0 | 9 | 11 | 0 | 0 | 0 | 0 | 13 | 7 | 0 | 0 |
| models/sketchfab | 17 | 0 | 10 | 1 | 3 | 3 | 0 | 0 | 0 | 6 | 8 | 0 | 3 |
| models/invincible | 16 | 0 | 0 | 0 | 16 | 0 | 0 | 0 | 13 | 3 | 0 | 0 | 0 |
| kit/city | 15 | 0 | 14 | 0 | 1 | 0 | 0 | 0 | 0 | 14 | 1 | 0 | 0 |
| hq | 14 | 0 | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 12 | 0 | 0 |
| models/mario64 | 14 | 0 | 5 | 1 | 4 | 4 | 0 | 0 | 0 | 7 | 3 | 0 | 4 |
| models/music | 14 | 0 | 0 | 0 | 14 | 0 | 0 | 0 | 5 | 7 | 2 | 0 | 0 |
| games/caribbean | 12 | 0 | 12 | 0 | 0 | 0 | 0 | 0 | 1 | 10 | 1 | 0 | 0 |
| kit/hogwarts | 10 | 0 | 0 | 4 | 6 | 0 | 0 | 0 | 0 | 6 | 4 | 0 | 0 |
| models/quaternius | 9 | 0 | 0 | 0 | 6 | 3 | 0 | 0 | 0 | 0 | 3 | 3 | 3 |
| kit/farm | 7 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| models/people | 7 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 0 |
| models/flight | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 0 |
| kit/nature | 4 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| kit/street | 4 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 4 |
| models/cockpit | 4 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 2 | 2 | 0 | 0 | 0 |
| models/guests | 4 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 0 |
| models/meshy | 3 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| models/metherria | 3 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| models/deathstar | 2 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 1 | 0 | 1 | 0 | 0 |
| models/marvel | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| models/wardrobe | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| **all** | 2058 | 12 | 1043 | 94 | 652 | 257 | 13 | 26 | 459 | 740 | 423 | 140 | 257 |

- **The 12 that meet it** are all the galaxy’s surface buildings: `cloudtower`, `cloudtower2`, `cloudplaza`, `tipocadome`, `geohive`, `theed`, `sundaridome`, `massassi`, `senate`, `citadel`, `mining`, `wroshyrgreat`. No person, creature or ship does.
- **The 2017 game’s people** (`models/galaxy/bf2017/crew/`, 84 by their full cuts): 81 have both maps, none over 2,048 texels (64 at 2,048, 14 at 1,024, 4 at 512, 2 at 256); the median is about 39,800 triangles, the most 109,841.
- **Colour alone, a whole area:** `models/c137` (143 of 143), `models/albuquerque` (31), `models/middleearth` (29), `models/invincible` (16), `models/music` (14), and 136 of `games/meshy`’s 147.
- **`models/universe`:** 429 of 478 have both maps, none at 8,192, and 216 are 512 texels or under.
- **No map** is not always a fault: a flat-coloured kit piece (`astra`, `games/kenney`, `kit/farm`, `kit/street`) and a distance cut (`models/galaxy/lod`, 61) are made that way. 73 of the 2017 people’s files have none on disk because their maps come with the full cut.

## What it does not say

Whether a model that meets the three numbers looks real; that is judged by eye (`node scripts/model-compare.mjs` puts two side by side). Nor what a device is sent: the tiers cap a map by the device ([the decision](../../../decisions/2026-12-14-native-texture-detail.md)), so an 8,192-texel file is seen whole only where the device takes it.
