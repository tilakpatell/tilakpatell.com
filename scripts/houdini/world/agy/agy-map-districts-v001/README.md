# `work/agy-map-districts-v001/`

Drop-in OpenUSD district assemblies, regional compacted-sand road/track network, and 55-place coverage audit produced by `Neon Hero Settlements, Map Districts & Road Network Session`. Zero edits to active Codex manager worktrees, zero `hython` launches, peak RSS **`111.36 MiB`** (budget `<= 819.2 MiB`).

## Deliverables

| File | Description |
| --- | --- |
| `mos_espa_district.usda` | Espa Market & Civic plaza, Watto's 22×19 m junkshop yard (`podengine`×2, scrap/crates/awnings), Anakin & Shmi's slave-quarters courtyard + backyard podracer bay (v4 `EspaQuarters` split-A `Y=-97.655 m`), Grand Arena ceremonial approach plaza + banner pylons + pit-crew bay, 26 life/droid anchors (`236` refs). |
| `jabba_carkoon_district.usda` | Jabba's Palace sculpted rock bastion plinth collar (eliminates floating skirt), terraced canyon approach road, torches/cages/skiff staging + rigged Gamorrean guards; Great Pit of Carkoon 22 m depressed rim concentric talus/rib rings, `sarlacc` at `carkoon/v002` `-5.45 m`, `khetanna` sail barge + twin `bantha_ii_skiff`s (`163` refs). |
| `homestead_anchorhead_tosche.usda` | Lars Moisture Farm pit-rim berm (`r>9.5 m`), garage yard, Shmi's 3 graves, 16-unit canon perimeter vaporator array & Jawa droid-sale sandcrawler halt; Tosche Station power pylons/condensers/conduits/6 speeders; Anchorhead main street + 12 vaporators; Bestine capitol square/starport/junkyard; plus Freetown, Wayfar, Mos Taike & Mos Entha outposts (`277` refs). |
| `outlands_camps.usda` | Kenobi's Jundland Hermitage on the 100%-rock bench (`33.9239°N, 6.4771°E`), Kenobi's Cave, Tusken Camps (Shmi 7-hut + Needles 4-hut, fire rings, bantha pens, rigged raiders), Beggar's Canyon Outpost, Jawa Sandcrawler Halt + 120 m twin-caterpillar track corridor + droid line-up, Escape Pod debris site (no 95 m `wreckhull` misuse!), Krayt Skeleton, and 4 Boonta Eve checkpoints (`270` refs). |
| `regional_roads_and_tracks.usda` / `.json` | 25 terrain-conforming compacted-sand/wheel-rut splines (`776.4 km` total, incl. `143.58 km` Jawa twin-caterpillar tracks gauge `13 m` and full Boonta Eve Classic loop). |
| `coverage_audit_55.json` | Complete audit of all `55` places in `geography-v005/lock-v001/lock.json` vs `places.json` v4, `town/*`, `land/region/v002/places/*`, and session ownership. |
| `missing_hero_meshes.json` | Prioritized Meshy/Blender queue + 4 existing GLBs to promote (`r2d2`, `c3po`, `r5d4`, `landspeeder_x34`). |
| `build_districts.py` | Reproducible single-threaded builder (`OPENBLAS/OMP/MKL/PXR_WORK_THREAD_LIMIT=1`). |
| `receipt.json` | SHA-256 hashes, byte counts, prim/ref counts, and peak RSS verification. |

## Sublayer Integration Instructions

All `.usda` files use **unbent flat chart metres** (`+X east, +Y radial up, +Z south = -north`, `metersPerUnit=1.0`, `upAxis=Y`). **Do NOT double-bend onto the sphere.**

- **`mgr-landmarks`**: Sublayer `mos_espa_district.usda`, `jabba_carkoon_district.usda`, `homestead_anchorhead_tosche.usda`, `outlands_camps.usda` alongside `espa-seats.usda`, `lars.usda`, `low-tower-seat.usda`, and `carkoon-w001-overlay.usdc`. Prims marked `tatooine:suppressWhen*Active = true` (or `purpose=proxy`) avoid duplicate geometry over already-active hero seats (`anakin_home`, `arena_*`, `garsa_sanctuary`, `espa_cityhall`, `watto_shop`, `sarlacc`). **Fix stale `regionX/regionZ`** in 7 of 8 `town/*/v001/layout.json` files (`anchorhead`, `bestine`, `mos_entha`, `mos_espa`, `mos_taike`, `tosche_station`, `wayfar`).
- **`mgr-land` / `mgr-ground`**: Consume `regional_roads_and_tracks.json` (`pointsENH_chartM` = `[E, N, H]`, `USD Z = -N`) for compacted sand/gravel albedo+roughness blending and twin-tread sandcrawler displacement carving (`trackGaugeM=13.0, treadWidthM=2.6`). Re-seat any child prims using `tatooine:reseatMode = "raycast_local_y"` once 1 m regional DEM tiles publish.
- **`mgr-world`**: Compose all 5 `.usda` layers above terrain / below `f481_fixes.usda` (keeping `person_townsfolk_a` avoided here; only `b`/`c`/`farmer` are referenced). Extract `*/LifeAnchors/*` (`tatooine:isSpawnAnchor = true`) for `mgr-life` crowd/droid dispatch and `hook_*` guide prims for missing hero swap-ins.
