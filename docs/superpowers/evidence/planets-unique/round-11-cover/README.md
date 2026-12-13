# No two generated planets alike, round 11: ground cover beyond the plant

Lane P1’s eleventh round, its second part, 2026-12-13, with the flying lane’s yes on `expanse/flight/pack.js`. Every picture is headless software GL’s (SwiftShader), the page’s clock pinned, so its timings are relative only. Every count here is exact.

## What changed

- **More cover.** A vegetated world’s ground cover was one of `plant.glb`’s plants. Now `landmarkTables.js`’s `COVER_KIT` adds the naturemega kit’s ferns (`fern.glb`), grasses (`grass.glb`) and clover (`clover.glb`), each cover with a `wet`: how damp a ground it fits.
- **Chosen by family, then by climate.** The flora family names the list: a forest’s plants and ferns, a temperate world’s plants, grasses and clover, an ocean world’s plants and grasses, a desert’s dry plants and its wispy grass. `coverWet` reads a world’s wetness from its weather (its kind and amount) and its flora’s density, and `coverOf` picks among the three covers nearest it, by the flora’s own seeded pick, so a world’s cover is the same on every load.
- **Kept to the plant’s weight.** Grass_Wheat (1,190 triangles), Grass_Wispy_Tall (622) and Clover_2 (615) are left out: each is heavier than the heaviest plant, Plant_4’s 560.
- **Recoloured.** `floraLook.js` recolours the cover’s `Leaves` (plants, ferns, clover) and now `Grass` (`grass.glb`’s only material), so no grass keeps the kit’s own green.
- **Over the sea only.** The cover had been placed with no regard to the sea: on Ouzhio, 39 of the plants loaded round the ship stood under it, one 49 m down. A generated world’s cover row is now `dry` (`generated.js`), and `leafMesh.js` places no `dry` placement under 0.3 m over the sea’s level, the rest where they stood. No other row is `dry`, so the fifty and every other kind are placed as they were.
- **The checks.** `landmarkTables.test.js`: every cover at or under the plant’s triangles, no Grass_Wheat, two worlds of one family with different climates picking differently, a world’s pick stable, every family growing more than one cover across 200 systems. `floraLook.test.js`: every material every cover wears is recoloured (it fails without `Grass`). `leafMesh.test.js`: a `dry` row keeps over the sea, the rest where they stood. `landmarkFiles.test.js`: a fern, a grass and a clover world each ask for their file, and the pack lists it. `flight-shore-shot.mjs` gains the `low` and `plant` views, the plant view finding the nearest cover above the sea.

## The picks

| cover | file | triangles (LOD0 / LOD1) | families |
| --- | --- | --- | --- |
| Fern_1 | fern | 288 / 71 | forest |
| Fern_2 | fern | 180 / 54 | forest |
| Clover_1 | clover | 379 / 89 | temperate |
| Grass_Common_Short | grass | 155 / 38 | temperate, ocean |
| Grass_Common_Tall | grass | 326 / 81 | temperate |
| Grass_Wide_Short | grass | 370 / 92 | temperate |
| Grass_Wide_Tall | grass | 506 / 126 | temperate, ocean |
| Grass_Wispy_Short | grass | 494 / 123 | temperate, desert |
| the plants, as before | plant | 112 to 560 | every vegetated family |

Over the real universe’s first worlds scanned: Clover_1 2, Fern_1 1, Fern_2 2, Grass_Common_Short 7, Grass_Wide_Short 1, Grass_Wide_Tall 7, Grass_Wispy_Short 1, the rest plants. A desert’s flora is too thin for cover on the worlds scanned.

## The worlds pictured, two of each family

| world | family | wetness | cover |
| --- | --- | --- | --- |
| Noufou `e:-12,0:2:0@-15.5619,-127.6395` | forest | 1 | Fern_1 |
| Ouzhio `e:-12,-12:5:0@-64.0120,-141.3138` | forest | 0.882 | Fern_2 |
| Yeaooei `e:-12,-9:2:1@13.3117,-66.8949` | temperate | 0.729 | Clover_1 |
| Nyannee `e:-12,-11:7:0@-3.0690,-25.2198` | temperate | 0.39 | Grass_Common_Short |
| Skokytust `e:-12,-10:0:1@-15.8383,27.3937` | ocean | 0.28 | Grass_Wide_Tall |
| Uluafu `e:-12,-10:8:1@38.0570,133.2769` | ocean | 0.287 | Grass_Wide_Tall |

[cover-mid.jpg](cover-mid.jpg): each world’s nearest cover by the ship, main’s plant (left) and this branch’s cover (right), at mid, the plant just by the ship’s left. Ouzhio’s left is main’s nearest plant, 49 m under the sea (the ship sent back up); its right is the nearest fern over it.

## The frame, on the heaviest pick of each file

The `here` view (40 m over the spot), 1280 × 720, before (main’s cover) and after. Fern_1, Clover_1 and Grass_Wide_Tall are the heaviest picks of their files.

| world | level | calls | triangles | mean frame |
| --- | --- | --- | --- | --- |
| Noufou (Fern_1) | mid | 95 → 95 | 643,225 → 640,737 | 256.7 → 272.7 ms |
| Ouzhio (Fern_2) | mid | 104 → 104 | 604,847 → 600,016 | 249.6 → 234.5 ms |
| Yeaooei (Clover_1) | mid | 108 → 108 | 583,896 → 583,864 | 156.9 → 157.1 ms |
| Nyannee (Grass_Common_Short) | mid | 90 → 90 | 475,015 → 472,159 | 167.1 → 166.6 ms |
| Skokytust (Grass_Wide_Tall) | mid | 93 → 93 | 572,539 → 573,655 | 312.6 → 310.5 ms |
| Uluafu (Grass_Wide_Tall) | mid | 100 → 99 | 573,578 → 571,454 | 188.9 → 193.0 ms |
| Noufou (Fern_1) | high, 60 frames | 96 → 97 | 1,130,486 → 1,129,896 | 2,154.1 → 1,947.1 ms |
| Yeaooei (Clover_1) | high, 60 frames | 109 → 109 | 1,073,494 → 1,073,462 | 1,749.1 → 1,646.3 ms |
| Skokytust (Grass_Wide_Tall) | high, 60 frames | 95 → 95 | 1,005,640 → 1,006,270 | 2,817.7 → 2,731.3 ms |

No new draw: a world’s cover is one model in one pool, as before. These frames were taken before the cover was kept over the sea, which only takes placements away. The triangles move by under 0.5 %, and the frame by software GL’s noise.

## The bytes

| file | raw | gzip |
| --- | --- | --- |
| fern.glb | 70,180 | 61,259 |
| grass.glb | 85,040 | 50,574 |
| clover.glb | 74,868 | 63,703 |
| the three | 230,088 | 175,536 |

The `/fly` pack lists about 118 MB; it has no declared budget (`pack-size.test.js` budgets the worlds that declare `mb`), and `landmarkFiles.test.js` keeps the flight’s download over the heaviest planet’s, measured, still passing.

## Credits

The naturemega kit is Quaternius’ Stylized Nature MegaKit, CC0-1.0 (its `index.json`’s `licence`), credited in [`docs/assets/quaternius.md`](../../../../assets/quaternius.md), whose row names the ferns, clover and grasses. No `credits.json` names the kit’s files, the plant included: the kits are credited by their pack’s page, and CC0 asks for none.
