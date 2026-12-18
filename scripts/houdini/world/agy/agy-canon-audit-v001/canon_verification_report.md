# Tatooine Canon & Source-Accuracy Audit (`agy-canon-audit-v001`)

**Mandate:** Owner 18 Dec 18:45:35 UTC — *"Make sure everything is accurate to the actual source."*  
**Hierarchy:** Films (`ANH`, `TPM`, `AOTC`, `ROTJ`) → Series → StarWars.com Databank / official books → Legends → Real filming locations → Project choices (`sources/corrections.md`, `planet/canon.md`).  
**Tolerance:** `±5%` of canonical meter dimensions (`FINISH.md`).  
**Audit Date:** 2026-12-18

---

## 1. Studio Plate Audit (7 Nano Banana 2 → Meshy Image-to-3D Plates)

All 7 plates in `C:\Users\tilak\.gemini\antigravity\brain\c83c8ab3-e165-4320-aef6-f4233a303113\` were inspected visually and cross-checked against `hero_models/launch_meshy_7.py` (which already converted all 7 into 3.2–5.7 MB `.usd` meshes).

| # | Plate / Asset | Score | Source Truth | Defects Found |
|---|---|---|---|---|
| 1 | `kenobi_hermitage_studio_model_1797619495678.jpg` (`ben_kenobi_home`) | **CANON FIX REQUIRED** | ANH 1977: Amghar Mosque near Ajim, Djerba (`13×8 m` roof, `7.7 m` front, `2.8 m` parapet, **twin parallel smooth barrel vaults** to `3.7 m`, `5×2.3×6 m` lower west wing, `1.5×1.9×2.5 m` rounded corner buttress, **plain rectangular `1.0×1.9 m` dark plank door**, flaking lime whitewash). | Single **stepped/ribbed wedding-cake dome**, industrial iron pipes/gauges/vents bolted to wall, heavy riveted steel blast door, flat square sand diorama slab. *(Older Blender #1 in `hero_districts_preview.png` actually matched the twin-vault silhouette far better than the Meshy replacement! Note: 1997 SE cliffside hut differs; repo `ben_kenobi_home.json` specifies Amghar twin-vault.)* |
| 2 | `escape_pod_studio_3_4_front_v2_1797619507836.jpg` (`escape_pod`) | **CANON FIX REQUIRED** | ANH 1977 ILM Class-6 pod (`Tantive IV`, built from 2 stacked paint buckets): `4.0 m` L × `2.6 m` aft dia (tall enough for C-3PO `1.75 m` + R2-D2 `1.09 m` standing), **weathered off-white/light-grey** hull with soot/rust streaks, round recessed porthole hatch, **4 primary aft thruster bells + 8 flared rectangular flaps/retro vents**. | Prominent **wide orange belly stripe** not seen on screen; aft rim looks like a **ribbed turbine gear collar** instead of beveled hull + 8 flared airbrake flaps & 4 engine nozzles. Fit `height: 3.4 m` in `launch_meshy_7.py` is `-15%` short vs `4.0 m` length. |
| 3 | `t16_skyhopper_miniature_3quarter_1797619497683.jpg` (`t16_skyhopper`) | **CANON FIX REQUIRED** | 1977 Colin Cantwell / Incom T-16 (`10.4 m` **height**, `5.2 m` **length**): slender **inverted-Y 120° tri-wing** layout, tall skinny tapered dorsal fin, **narrow triangular/pyramidal cockpit** with recessed dark slit viewport bisected by central strut/fin, **single ventral pneumatic cannon** under nose. | **Sloped fighter-jet/X-Wing canopy** with red stripe; **twin side-by-side nose laser cannons**; fat Lambda-like rectangular dorsal fin & stubby wide lower wings; oversized wide **ski landing skids**. Plus `planet/sizes.json:235` misread `10.4 m` *height* as *length*! |
| 4 | `sarlacc_mouth_centerpiece_studio_1797619494689.jpg` (`carkoon_rib_beak`) | **CANON PASS** *(minor polish)* | ROTJ 1997 SE Great Pit of Carkoon: `22 m` sand funnel (`6 m` deep, `32°` slope), `3.0 m` fleshy purplish-pink pulsing mouth, inward-curving pale yellow-white spear-tooth tiers, central dark-horn hooked beak, ridged tan-brown `3–5 m` tentacles. | Silhouette, teeth tiers, sand crater, and SE central beak pass canon. Minor polish: cookie-cutter outer turntable edge (must sink seamlessly into DEM pit) and slightly short/tucked tentacles + uniform teeth symmetry. |
| 5 | `tosche_pylon_tower_studio_1797619513025.jpg` (`tosche_power_pylon`) | **CANON FIX REQUIRED** | ANH deleted scenes / `sources/tosche_station.json`: Tosche feeds Anchorhead via **underground power conduits**, NOT overhead utility towers! Industrial vertical silhouette is **12 m cooling fins/reactor stack** matching GX-8 / Star Wars moisture-condenser aesthetic. | **100% real-world Earth high-voltage electric utility pylon**: steel angle-iron lattice tower, **ceramic bell-disc insulators**, **twin pole-mounted cylindrical oil transformers**, **yellow/black OSHA hazard stripes**, poured concrete footing. |
| 6 | `mos_espa_podrace_archway_miniature_1797619517338.jpg` (`arena_banner_gantry`) | **CANON FIX REQUIRED** | TPM Boonta Eve Grand Arena (`sources/mos_espa_grand_arena.json`): **`70 m` track width at starting grid** (`18 m`-long, `4–5 m`-wide podracers racing abreast), `12 m` clear height, **`70×18×8 m` Start/Finish bridge with Starters' Box on top** joining two `18 m` towers. | Sandstone/banner/greeble aesthetic is **excellent TPM craft**, **but** at `27.6 m` outer span minus thick battered pylons, **inner clear opening is only `~12–15 m`** (causes crashes for twin-engine podracers!). Missing elevated Starters' Box (uses thin pedestrian guardrail truss). |
| 7 | `tatooine_lars_gravesite_markers_prop_1797619516342.jpg` (`lars_shmi_graves`) | **CANON FIX REQUIRED** | AOTC funeral scene (`sources/lars_homestead.json`): **3 low, plain, rough-hewn sun-bleached stone slabs** (`~0.5×0.9×0.15 m`) pushed directly into sand mounds, `~1.5 m` apart (`~3.5–4.0 m` total span): 1 newer (Shmi) + 2 older wind-worn (Gredda & Lef Lars, Edern Lars). | Tall cemetery obelisks on **two-tier stepped stone pedestals** with **sci-fi etched circuit lines**. Plus `launch_meshy_7.py` fits `span: 6.2 m` (old Blender build `2.01 m` tall — **>2× Anakin kneeling height**!). |

*(Exact replacement Nano Banana 2 prompts for all 6 `CANON FIX REQUIRED` plates + optional SE/polish variants are recorded in `canon_fixes.json`.)*

---

## 2. District Layout Audit (`work/agy-map-districts-v001/*.usda`)

| District / Sub-site | Score | Findings & Required Fixes |
|---|---|---|
| `homestead_anchorhead_tosche.usda` → `LarsMoistureFarm` | **CANON FIX REQUIRED** | **Critical bug at L379–395:** `garage_standin` places **`town/kit/anchor_garage/anchor_garage.usd` (`20×5×15 m` above-ground Anchorhead town building!)** at `(14, -0.03, -14)`. **Strip immediately!** Lars Homestead on the Chott el Djerid must contain **only**: low `5.5 m` entry igloo dome (`7.0 m` w/ porch, `3.4–3.6 m` tall), sunken `16.5 m` rim / `13.5 m` floor / `7.5 m` deep Matmata courtyard pit (note `courtyard.ultra.glb` at `22 m` and `sizes.json` `site.metres: 18` must align to `16.5 m`), flush/low `6 m` round garage skylight/elevator hatch mound, optional shallow hangar crater, 3 low `0.9 m` stone graves, and `2.7 m`–`3.5 m` GX-8 vaporators (16 placed). |
| `homestead_anchorhead_tosche.usda` → `ToscheStation` | **CANON FIX REQUIRED** | References 4× flawed `tosche_power_pylon.usd` Earth electric utility towers (`pylon_nw/ne/sw/se`). Replace with Star Wars GX-8–style reactor cooling condenser masts & underground conduit hatches (`tosche_station.json`). |
| `mos_espa_district.usda` → `SlaveQuarters_AnakinHome` | **CANON FIX REQUIRED** | Uses `town/kit/espa_cell_dome/espa_cell_dome.usd` (`6×4.5×6 m` **single dome** cells) for `neighbor_ghorfa_w/e` instead of **stacked 2–4 storey barrel-vaulted *ghorfa* rows with exterior unrailed stone stairs**! **Key filming-location correction:** Episode I location manager confirmed **Ksar Ouled Soltane was NEVER filmed** (`sources/skywalker_hovel.json:149`); actual sets were **Ksar Ommarsia (Medenine)** (street + hovel front, 9 Aug 1997) and **Ksar Hadada** (NW corner back porch + backyard, 10 Aug 1997). `build_districts.py` correctly cites `Hadada/Ommarsia`. |
| `mos_espa_district.usda` → `GrandArenaApproach` | **CANON FIX REQUIRED** | `arena_banner_gantry_hero` too narrow (`~12–15 m` clear opening vs `70 m` grid width); keep `arena_bridge_ref` (`70×18×8 m`!) as primary start/finish bridge and rebuild/widen gantry to `≥48 m` outer / `≥32 m` clear (or replace with `70 m` Starters' Box bridge). |
| `jabba_carkoon_district.usda` | **CANON PASS** *(kit note)* | `sarlacc` seated at `-5.45 m` in `22 m` pit, `khetanna` `30 m`, twin `bantha_ii_skiff` `9.5 m`, `jabba` `3.9×1.75 m` on barge deck. Minor kit note: `bf_jabba_palace` tallest tower is `64 m` vs `32–36 m` Legends (`+88%`, `sizes.json:629`). |
| `outlands_camps.usda` | **CANON FIX REQUIRED** | `hermitage_hut_hero` uses flawed stepped-dome Meshy `ben_kenobi_home.usd`; `escape_pod_hero` uses orange-stripe pod; `beggars_skyhopper` uses jet-canopy T-16; `outpost_shelter` (L3392) places non-canon `anchor_house.usd` in Beggar's Canyon (remove or swap to rock overhang). |
| `town/*/v001/layout.json` vs `planet/places.json` v4 | **CANON FIX REQUIRED** | **4 verified stale coords** (`delta`): `anchorhead` (`-1.96, +22.37 km`), `tosche_station` (`+0.64, +23.87 km`), `mos_espa` (`+111.35, -68.32 km`), `bestine` (`+4.17, -166.14 km`). (`freetown` matches v4; `mos_entha`, `mos_taike`, `wayfar` use alternate schema keys — audit & resync too!) |

---

## 3. Ship, Creature & Character Canon Meter Audit

| Asset | Canon Target (m) | Current Disk Measure (m) | Δ% | Verdict |
|---|---|---|---|---|
| Imperial-class Star Destroyer (`imperial_stardestroyer`) | `1,600` L (Databank) | `1,605.7` L (`905×410×1605.7`) | `+0.4%` | **CANON PASS** |
| Lambda T-4a Shuttle (`imperial_lambda`) | `20.0` L (Databank), `~21–23` H folded | `19.98` L / `22.34` H / `11.63` W folded | `-0.1%` | **CANON PASS** |
| TIE/ln Starfighter (`imperial_tie_ln`) | `7.24` L × `6.7` W × **`8.8` H** (modern canon) / `7.2` H (old DB) | `5.45` W × `7.20` H × `5.91` L | **`-18%` vs `8.8 m` H / `7.24 m` L** | **CANON FIX REQUIRED** *(reconcile `sizes.json` `7.2` vs `8.8 m`)* |
| AT-ST Walker (`imperial_atst`) | `8.6` H (DB) / `9.04` H (alt) | `8.60` H (`4.28×8.60×5.89`) | `0.0%` | **CANON PASS** |
| X-34 Landspeeder (`hero_models/landspeeder_x34.usd`) | `3.4` L × `1.9` W × `1.0` H | `3.29` L × `2.52` W × `1.01` H (Blender fallback) | `-3.2%` L / **`+32.6%` W** | **CANON FIX REQUIRED** *(BF2 GLB `KHR_texture_basisu` import failed; peach-plastic shader!)* |
| T-16 Skyhopper (`t16_skyhopper`) | **`10.4` H** × `5.2` L (Databank) | `launch_meshy_7.py` fits `span: 10.4`; `sizes.json:235` says *length* | Axis swap | **CANON FIX REQUIRED** *(fix `sizes.json` + regenerate plate + fit `height=10.4`)* |
| Sandcrawler (`bf_sandcrawler`) | `40.0` L (DB; Legends `36.8`) × `20` H × `18` W | `40.0×20.0×18.0` | `0.0%` | **CANON PASS** |
| Khetanna Sail Barge (`khetanna`) | `30.0` L (Databank) | `30.0` L (`21.3×20×30` w/ rig) | `0.0%` | **CANON PASS** |
| Bantha-II Skiff (`bantha_ii_skiff`) | `9.5` L × `3.3` W (Databank) | `9.50` L (`4.40×2.60×9.50` w/ plank) | `0.0%` | **CANON PASS** |
| Escape Pod (`escape_pod`) | `4.0` L × `2.6` aft dia (`sources/escape_pod.json`) | `launch_meshy_7.py` fits `height: 3.4` | **`-15%` L** | **CANON FIX REQUIRED** *(fit `4.0 m` L + new plate)* |
| Bantha (`rigged` / `models/bantha`) | `2.5` H shoulder (DB), `3.6` L | `2.596` H (rigged) / `2.521` H × `3.6` L (static) | `+3.8%` / `+0.8%` | **CANON PASS** |
| Dewback (`rigged` / `models/dewback`) | `2.0` H (DB), `5.8` L w/ tail | `1.935` H (rigged) / **`1.358` H × `3.0` L** (static!) | `-3.3%` / **`-32%` H, `-48%` L** | **PASS (rigged) / FIX (static)** |
| Ronto (`rigged` / `hero_models/ronto.usd`) | `4.5` H (Databank) | `4.42` H (rigged) / **`4.20` H** (hero GLB) | `-1.8%` / **`-6.7%`** | **PASS (rigged) / FIX (hero GLB)** |
| Eopie (`rigged` / `hero_models/eopie.usd`) | `2.0` H head (`1.6` back) | **`1.709` H** (rigged) / **`2.15` H** (hero GLB) | **`-14.6%`** / **`+7.5%`** | **CANON FIX REQUIRED** *(normalize to `2.0 m`)* |
| Jawa (`rigged` / `models/jawa`) | `1.0` H (`0.9–1.2`) | `1.044` H (rigged) / `1.00` H (static) | `+4.4%` / `0.0%` | **CANON PASS** |
| R2-D2 (`rigged` / `hero_models/r2d2.usd`) | `1.09` H (Databank) | `1.091` / `1.090` | `0.0%` | **CANON PASS** *(smooth faceted dome normals on `hero_models/r2d2.usd`!)* |
| C-3PO (`rigged` / `hero_models/c3po.usd`) | `1.75` H (film; books `1.67–1.77`) | `1.750` / `1.750` | `0.0%` | **CANON PASS** |
| R5-D4 (`hero_models/r5d4.usd`) | `0.97` H | `0.970` | `0.0%` | **CANON PASS** *(tone down mirror-chrome shader to painted off-white/red!)* |
| Jabba the Hutt (`rigged` / `hero_models/jabba.usd`) | `3.9` L × `1.75` H | `3.90×1.753×1.291` (hero GLB), `1.75` H (rigged) | `0.0%` | **CANON PASS** |
| Gamorrean Guard (`rigged_usds/bf_gamorrean_guard`) | `1.8` H (`sizes.json:592`) | **`1.554` H** | **`-13.7%`** | **CANON FIX REQUIRED** *(verify crouch vs scale `1.158×`)* |
| Obi-Wan (`rigged` / `hero_models/obiwan.usd`) | `1.78` H (Guinness) / `1.77` (McGregor) | `1.751` / `1.82` | `-1.6%` / `+2.2%` | **CANON PASS** |
| Anakin Adult / TPM (`rigged` / `hero_models`) | `1.88` H (adult) / `1.36` H (age 9) | `1.856` / `1.32` | `-1.3%` / `-2.9%` | **CANON PASS** |
| Lars Pit & Dome (`sizes.json`) | Dome `5.5` dia / `3.4–3.6` H; Pit `16.5` rim / `7.5` D | `homestead`: `6.42×3.53×7.2`; `courtyard.ultra.glb`: `22` m; `site.metres`: `18` | **`+33%`** (old GLB) | **CANON FIX REQUIRED** *(align pit to `16.5 m` rim)* |
| Moisture Vaporator GX-8 | `2.7` H filmed (`3.5` DB max) | `gx8`/`vaporator`: `2.7`; `bf_moisturevaporator_01`: `3.5` | `0.0%` | **CANON PASS** |

---

## 4. Open Notes & Priorities

1. **P0 Blockers:** Strip `anchor_garage.usd` from `LarsMoistureFarm`; regenerate & re-Meshy `ben_kenobi_home`, `t16_skyhopper`, `tosche_power_pylon`, `escape_pod`, `lars_shmi_graves`, and widened `arena_banner_gantry` (or `70 m` bridge); fix `landspeeder_x34` BF2 GLB import (`KHR_texture_basisu` decode to PNG before Blender import).
2. **P1 Scale & District Fixes:** Fix `planet/sizes.json` (`t16_skyhopper` height vs length, `imperial_tie_ln` `7.2` vs `8.8 m`, `models.dewback` `1.36` vs `2.0 m`, `lars_homestead_pit` `16.5 m`); normalize `bf_gamorrean_guard`, `eopie`, `hero_models/ronto.usd`; replace `espa_cell_dome` with stacked barrel-vaulted *ghorfa* rows at `SlaveQuarters_AnakinHome`; sync stale `town/*/v001/layout.json` coordinates to `places.json` v4.
3. **Owner Decision:** Confirm ANH **1977 Amghar Mosque (twin-vault)** (current `ben_kenobi_home.json`) vs **1997 Special Edition** cliffside hut (single smooth dome + cylindrical side turret) for `ben_kenobi_home`.
