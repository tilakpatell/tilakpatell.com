# Tatooine Photogrammetry Cliff Kit & 4K PBR Surfaces — License & Provenance Audit

**Audit Date:** 2026-12-19  
**Staging Root:** `D:\tat-port-staging\assets\`  
**Policy:** Export **ONLY verified CC0 / Public Domain** assets for unrestricted public web distribution. Any non-CC0 (including CC BY, CC BY-SA), unclear, or proprietary reference asset is explicitly flagged and **SKIPPED** from all exported asset packs.

---

## 1. Exported 4K PBR Surface Packs (`D:\tat-port-staging\assets\surfaces\`) — ALL VERIFIED CC0

All 7 exported `4096x4096` seamless PBR surface packs (`color.4k.webp`, `normal.4k.webp`, `arm.4k.webp` with `R=AO, G=Roughness, B=Height`) are derived exclusively from verified **Poly Haven CC0 1.0** photogrammetry scans and original procedural/physics simulation code built on top of those CC0 scans.

| Export ID | Source Asset(s) | Author(s) | Source URL(s) | License | Verified Status |
|---|---|---|---|---|---|
| `sand` | `dense_sand` (`tat_sand` / `dense_sand`, 8K scan) | Dimitrios Savva | https://polyhaven.com/a/dense_sand | **CC0 1.0** | **EXPORTED (4K Ultra)** |
| `ripples` | `wash_sand_rippled` (8000x8000 Nishimori-Ouchi wind-ripple sim + Poly Haven `sand_02`, `sand_03`, `dense_sand`) | Charlotte Baglioni (`sand_02`, `sand_03`); Dimitrios Savva (`dense_sand`); procedural ripple sim | https://polyhaven.com/a/sand_02 <br> https://polyhaven.com/a/sand_03 <br> https://polyhaven.com/a/dense_sand | **CC0 1.0** | **EXPORTED (4K Ultra)** |
| `hardpan` | `dry_ground_01` (`tat_hardpan`, 4K scan) | Rob Tuytel | https://polyhaven.com/a/dry_ground_01 | **CC0 1.0** | **EXPORTED (4K Ultra)** |
| `desert_pavement` | `rocks_ground_03` (`tat_pavement` / `desert_pavement_fine`, 8K scan) | Rob Tuytel | https://polyhaven.com/a/rocks_ground_03 | **CC0 1.0** | **EXPORTED (4K Ultra)** |
| `wash_gravel` | `dry_river_pebbles` (`surfaces/wash_gravel`, 4K scan) | Amal Kumar | https://polyhaven.com/a/dry_river_pebbles | **CC0 1.0** | **EXPORTED (4K Ultra)** |
| `limestone_rock` | `limestone_cap` (8192x8192 procedural jointed limestone cap + Poly Haven `rock_boulder_dry`, `worn_rock_natural_01`, `rock_surface`) | Dimitrios Savva & Rico Cilliers (`rock_boulder_dry`); Rob Tuytel & Dimitrios Savva (`worn_rock_natural_01`); Amal Kumar (`rock_surface`) | https://polyhaven.com/a/rock_boulder_dry <br> https://polyhaven.com/a/worn_rock_natural_01 <br> https://polyhaven.com/a/rock_surface | **CC0 1.0** | **EXPORTED (4K Ultra)** |
| `salt_crust` | `mud_cracked_dry_03` (`tat_saltcrust`, 4K scan) | Dario Barresi, Dimitrios Savva | https://polyhaven.com/a/mud_cracked_dry_03 | **CC0 1.0** | **EXPORTED (4K Ultra)** |

### Color Calibration Reference Data
- **Sentinel-2 L2A 2024 Linear Surface Reflectance Medians:** `C:\Users\tilak\tatooine-master\work\_workers\w-claude-earth-engine-dem-groundtruth\targets.json` — ESA Copernicus Sentinel-2 open data (free, full, and open access under Copernicus Sentinel Data Terms and Conditions). Used solely as scalar RGB linear reflectance targets (`sand: [0.493, 0.302, 0.179]`, `hardpan: [0.410, 0.266, 0.168]`, `rock: [0.300, 0.209, 0.143]`, `salt_crust: [0.326, 0.241, 0.174]`).

---

## 2. Exported RTX 5090 Ultra Modular Photogrammetry Cliff Kit (`D:\tat-port-staging\assets\cliffs\`) — ALL VERIFIED CC0

All 7 exported `LOD0` cliff-wall and canyon-rim GLBs are sourced exclusively from verified **Poly Haven CC0 / CC0 1.0** photogrammetry models in `C:\Users\tilak\tatooine-master\walls\kit\` and their matching original AO/PBR maps in `C:\Users\tilak\tatooine-master\walls\scans\`.

| Export ID | Original Asset | Role | Author(s) | Source URL | License | Verified Status |
|---|---|---|---|---|---|---|
| `namaqualand_cliff_02` | `namaqualand_cliff_02` (v001) | Blocky jointed limestone cap wall (19.8m x 9.0m) | Dario Barresi (Photography), Rico Cilliers (Modeling) | https://polyhaven.com/a/namaqualand_cliff_02 | **CC0 1.0** | **EXPORTED (`LOD0`)** |
| `rock_face_01` | `rock_face_01` (v001) | Sandstone ledge outcrop (7.1m x 5.2m) | Dario Barresi | https://polyhaven.com/a/rock_face_01 | **CC0 1.0** | **EXPORTED (`LOD0`)** |
| `rock_face_02` | `rock_face_02` (v001) | Thin-bedded sandstone ledge (5.1m x 3.5m) | Dario Barresi, Rico Cilliers (Processing) | https://polyhaven.com/a/rock_face_02 | **CC0 1.0** | **EXPORTED (`LOD0`)** |
| `mountainside` | `mountainside` (v001) | Broken sandstone cliff face (12.0m x 13.2m) | Dario Barresi (Photography), Rico Cilliers (Processing) | https://polyhaven.com/a/mountainside | **CC0 1.0** | **EXPORTED (`LOD0`)** |
| `coastal_cliff_04` | `coastal_cliff_04` (v002) | Hero 86.8m bedded canyon/mesa rim wall (de-greened & desert-graded) | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/coastal_cliff_04 | **CC0** | **EXPORTED (`LOD0`)** |
| `coastal_cliff_01` | `coastal_cliff_01` (v002) | Hero 92.1m bedded canyon wall (de-greened & desert-graded) | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/coastal_cliff_01 | **CC0** | **EXPORTED (`LOD0`)** |
| `coastal_cliff_02` | `coastal_cliff_02` (v002) | Mid-scale 40.9m bedded cliff buttress (de-greened & desert-graded) | Rob Tuytel | https://polyhaven.com/a/coastal_cliff_02 | **CC0** | **EXPORTED (`LOD0`)** |

*Note on `coastal_cliff_01`, `coastal_cliff_02`, and `coastal_cliff_04`:* All three are verified Poly Haven **CC0** scans whose coastal vegetation/moss pixels were already removed and desert-graded in `walls/kit/*/v002`, and further calibrated to the Sentinel-2 Tatooine sandstone envelope (`[0.300, 0.209, 0.143]` median, warm ochre/rust strata). Visually inspected prior to export to confirm zero residual green vegetation.

*Note on `walls/kit/detail/v001`:* Derived from Poly Haven `cliff_side` (`https://polyhaven.com/a/cliff_side`, James Ray Cock, Jenelle van Heerden, Dario Barresi, **CC0 1.0**). Not separately exported in this pack, documented for completeness.

---

## 3. Flagged & SKIPPED Assets (Non-CC0 / ShareAlike / Proprietary References)

The following assets were discovered during the audit and **EXCLUDED** from all exported packs:

### A. Non-CC0 Cliff Scan — SKIPPED
| Asset ID | Location | Author | Source URL | License | Action & Reason |
|---|---|---|---|---|---|
| `al_khubayb_cliff` | `C:\Users\tilak\tatooine-master\walls\kit\al_khubayb_cliff\` | Amerigo Corradetti (`https://sketchfab.com/amergeo`) | https://sketchfab.com/3d-models/al-khubayb-cliff-oman-5401459480994ca0877a7eb0abc58c06 | **CC BY 4.0** (`http://creativecommons.org/licenses/by/4.0/`) | **SKIPPED (Non-CC0).** While CC BY 4.0 permits redistribution with attribution and modification notice, it is NOT CC0 and requires visible end-user attribution on public web pages. Omitted to guarantee a 100% CC0-only export pack. Can be enabled in a future attribution-tracked pass if desired. |

### B. Surface Reference Photographs (`C:\Users\tilak\tatooine-master\surfaces\refs\credits.json`) — NOT EXPORTED
These Wikimedia Commons photographs exist only as offline visual/measurement reference files and were **NOT** copied, baked, or derived into any exported surface texture:

| File | Author | Source URL | License | Status |
|---|---|---|---|---|
| `Desert-pavement-with-varnish.jpg` | Mark Marathon | https://commons.wikimedia.org/wiki/File:Desert_pavement_with_varnish.jpg | **CC BY-SA 4.0** (ShareAlike) | **SKIPPED / REF ONLY** |
| `Desert-pavement-2.jpg` | Mark Marathon | https://commons.wikimedia.org/wiki/File:Desert_pavement_2.jpg | **CC BY-SA 4.0** (ShareAlike) | **SKIPPED / REF ONLY** |
| `Karren-Monte-Rai.jpg` | Antonov | https://commons.wikimedia.org/wiki/File:Karren_Monte_Rai.jpg | **CC BY-SA 4.0** (ShareAlike) | **SKIPPED / REF ONLY** |
| `Asymmetrically-rippled-sand-Great-Sand-Dunes-.jpg` | James St. John | https://commons.wikimedia.org/wiki/File:Asymmetrically_rippled_sand_(Great_Sand_Dunes).jpg | **CC BY 2.0** | **SKIPPED / REF ONLY** |
| `Asymmetrically-rippled-sand-between-Medano-Creek-Great-Sand-Dunes-southern-Colorado-USA-1.jpg` | James St. John | https://commons.wikimedia.org/wiki/File:Asymmetrically_rippled_sand_between_Medano_Creek_%26_Great_Sand_Dunes,_southern_Colorado,_USA_1.jpg | **CC BY 2.0** | **SKIPPED / REF ONLY** |
| `Asymmetrically-rippled-sand-between-Medano-Creek-Great-Sand-Dunes-southern-Colorado-USA-3.jpg` | James St. John | https://commons.wikimedia.org/wiki/File:Asymmetrically_rippled_sand_between_Medano_Creek_%26_Great_Sand_Dunes,_southern_Colorado,_USA_3.jpg | **CC BY 2.0** | **SKIPPED / REF ONLY** |
| `Desert-Pavement-Mojave-2000.jpg` | Leaflet | https://commons.wikimedia.org/wiki/File:Desert_Pavement_Mojave_2000.jpg | Public domain | **REF ONLY (Not exported)** |

### C. Proprietary Third-Party Reference Extracts — STRICTLY SKIPPED
| Path | Status | Reason |
|---|---|---|
| `C:\Users\tilak\tatooine-master\surfaces\refs\bf2017\*` | **STRICTLY SKIPPED** | Third-party proprietary game textures; never opened, read, or used in any exported asset. |
| `D:\Custom BFEngine` | **NEVER TOUCHED** | Clean-room guardrail enforced with zero access. |

---

## 4. Exported File Summary
- **Surfaces (7 CC0 packs x 3 maps = 21 4K WebP maps):** `D:\tat-port-staging\assets\surfaces\<id>\{color,normal,arm}.4k.webp`
- **Cliffs (7 CC0 LOD0 GLBs with embedded 4K WebP PBR maps):** `D:\tat-port-staging\assets\cliffs\<id>_lod0.glb`
- **Machine-Readable Manifest:** `D:\tat-port-staging\assets\CLIFF_KIT_MANIFEST.json`
