# F481 (`#13`, `d6277e36e4d3`) USD Shader & Sky Root-Cause Audit

Read-only trace over `renders/2026-12-18-world-W001/diagnostic-terrain-v002/f481.usda`, `f481-v001/render.usda`, `f481-trial-20261218T135722488Z/{beauty.exr,fixed-exposure.jpg,raw-proof.json,fixed-display-proof.json}`, `sky/v004/{sky.usd,morning/dome.exr,morning/suns.json}`, `renders/2026-12-18-scene-W001/judging/camera.py`, and `models/person_townsfolk_a/v001/person_townsfolk_a.usd`.

---

## 1. Blown-Out Pure White Sky (`RGB8 [255, 253, 245]`, `Y_median = 0.9786`)

### Root Cause (Ruled Out Exposure & Rotation Bugs)
- **`sky/v004/morning/dome.exr` (`2048×1024 FLOAT`) is physically calibrated** — integrated upper-hemisphere level irradiance equals `[11432.08, 11911.76, 13963.90] lux` (`11,957.94 lux` luminance), matching `suns.json` to `0.00 lux`.
- **Karma `DomeLight` azimuth/exposure registration matches `dome.exr` to `0.5%`** (zero rotation offset, zero double-scaling):
  - `(640, 25)` (`az=96.63°`, `el=+16.94°`): `beauty=[6.405, 5.588, 4.016]` vs `dome/8192=[6.370, 5.557, 3.996]` (ratio `1.005`)
  - `(1100, 100)` (`az=118.68°`, `el=+12.46°`): `beauty=[5.454, 4.615, 3.251]` vs `dome/8192=[5.447, 4.607, 3.244]` (ratio `1.002`)
  - `(1200, 180)` (`az=122.87°`, `el=+8.57°`): `beauty=[4.523, 3.783, 2.536]` vs `dome/8192=[4.552, 3.805, 2.551]` (ratio `0.994`)
- **Why the sky renders solid white and walls look near-black:**
  - `/World/W001Cameras/inhabited_street` points **`az = 96.63°, el = +0.53°`** (`HFOV 58.72°, VFOV 35.12°`), while `TatooI` is at **`az = 105.37°, el = 18.00°`** (`19.46°` off optical axis!) and `TatooII` is at **`az = 105.97°, el = 20.02°`** (`21.53°` off axis!).
  - The camera is staring directly into the **forward-scattering Mie dust solar aureole** (`32,000–69,000 cd/m²`, `raw 3.9–8.4`), which is `10–18×` brighter than the blue zenith/north/west sky (`1,014–4,233 cd/m²`, `raw 0.124–0.517`).
  - Under `camera.py` (`EV100 = 13.6100`, `scale = 0.000100503`, `raw × 8192 × scale = raw × 0.8233`), `beauty` sky `[4.52–6.40]` becomes **`3.72–5.27` scene-linear** (`>4.1` stops over middle grey), triggering `shoulder` saturation (`0.9996–1.0000`) + `t = 0.6` white desaturation → `RGB8 [255, 254, 248]` (matches actual JPEG `[255, 253, 245]`).
  - Simultaneously, the west-facing `center_wall` and `left_wall` sit in backlit shadow (`Y = 0.0241 / 0.0136`).

### Verified Fix (`f481_fixes.usda`, `over /World/Sky`)
- **Option A (applied in `f481_fixes.usda`):** rigid `double xformOp:rotateY:f481_crosslight = 165` on `/World/Sky` (moves `Dome + TatooI + TatooII` together, keeping `31,258.55 lux` and `-13` stops exact!).
  - Twin suns shift to `az = 300.37°` (`150.2°` from camera axis), cross-lighting the west-facing street walls.
  - Exact `camera.py` simulation of `dome.exr` pixels now in frame:
    - Top center (`el 16.9°`): `raw [0.336, 0.438, 0.623]` → **`RGB8 [124, 149, 190]`** (matches ANH overlook `[131, 150, 194]`!)
    - Mid sky (`el 10.0°`): `raw [0.479, 0.578, 0.704]` → **`RGB8 [145, 168, 199]`**
    - Horizon (`el 3.0°`): `raw [0.664, 0.625, 0.585]` → **`RGB8 [172, 176, 186]`** (warm dust haze)
- **Option B (strict world-north ephemeris):** omit `rotateY` on `/World/Sky` and yaw `/World/W001Cameras/inhabited_street` away from `az = 105°` (e.g. `az = 261.6°`, or switch `/World/Sky` variant to `noon`). Note `rotateY = +120°` gives dramatic 110° side cross-light with `RGB8 [120, 141, 181]` sky.

---

## 2. Black Blotches on Left Yellow-Robed NPC (`prop_01_person_townsfolk_a`)

### Prim & Source
- **Composed prim:** `/World/MosEisley/prop_01_person_townsfolk_a` (`px = 252.5, py = 581.8`, `dist = 9.66 m`, non-instanceable reference to `models/person_townsfolk_a/v001/person_townsfolk_a.usd`). Note: the mesh is `civ_takodana_male_basicrobe_*` (reads visually as a long yellow/ochre robed woman in `agy-review.md`).
- **Affected materials:**
  - `/World/MosEisley/prop_01_person_townsfolk_a/_materials/Civ_Takodana_BasicRobe_01_Civ_Takodana_BasicRobe_01_mat` (`basicrobe_top_01_mesh`)
  - `/World/MosEisley/prop_01_person_townsfolk_a/_materials/Civ_Takodana_BasicRobe_01_Civ_Takodana_BasicRobe_01_mat_001` (`basicrobe_bottom_01_mesh`)

### Root Causes (All 4 Measured Directly)
1. **PRIMARY — Corrupted black blotches baked into `BasicRobe_01` color JPGs (`5.45%` near-black `< 15/255`):**
   - `Civ_Takodana_BasicRobe_01_Civ_Takodana_BasicRobe_01_mat_color.jpg` and `.001.jpg` (`4096×4096`, identical) literally contain jagged pure-black ink patches directly inside the chest, sleeve, and vertical skirt UV islands (`sampled near_black < 20/255`: `2.49%` of `top` verts, **`8.82%` of `bottom` verts**!). By comparison, sibling `townsfolk_b` (`0.11%`), `townsfolk_c` (`0.00%`), and `person_farmer` (`0.04%`) are clean.
   - Bonus UV-flip mismatch: edge-map correlation between `normal.png` and `orm.png` is `+0.1397` (aligned), while `normal.png` vs `color.jpg` raw is `+0.0076` (vs `+0.0435` V-flipped), matching visual inspection of `robe_color_vflip.png` vs `orm.png`/`normal.png`.
2. **SECONDARY — Non-physical metallic cloth mask in `orm.png`:**
   - `Civ_Takodana_BasicRobe_01_..._orm.png` has `B (metallic) > 128` on `6.36%` of pixels (collar/trim UV islands) → **`20.32%` of sampled `basicrobe_top_01` vertices render as metal (`metallic = 1.0`)!**
3. **TERTIARY — Missing `colorSpace = "raw"` on MaterialX `ND_image_vector4` nodes:**
   - Both `bnode__Image_Texture_001_Color` (`orm.png`) and `bnode__Image_Texture_002_Color` (`normal.png`) have empty `colorSpace = ""` (only `UsdPreviewSurface` set `sourceColorSpace = "raw"`).
4. **GEOMETRY — Inverted winding & tight torso overlap:**
   - `basicrobe_top_01_mesh`: `32/7981` faces have normals opposed to winding (`dot_min = -0.931`); `genshirt_02_mesh`: `13/4618` inverted (`dot_min = -0.879`).
   - `genshirt_02` sits `min = 0.5 mm` (`p5 = 4.3 mm`, `37.5% < 1 cm`) inside `basicrobe_top_01`, risking minor z-fighting/poke-through at the chest/collar.

### Verified Fixes
- **Immediate look-dev / F481 override (`f481_fixes.usda`):** disconnects corrupted `color.jpg` and metallic `orm.png` on both `Principled_BSDF` (`UsdPreviewSurface`) and `bnode__Principled_BSDF` (`ND_open_pbr_surface`), sets clean matte ochre-linen cloth (`(0.26, 0.17, 0.09)` top, `(0.22, 0.14, 0.075)` bottom, `metallic=0`, `roughness=0.88/0.90`, `fuzz_weight=0.15`), sets `colorSpace="raw"` on MaterialX ORM/normal nodes, and sets `doubleSided=1` on `basicrobe_top_01_mesh` and `genshirt_02_mesh`.
- **Permanent `mgr-assets` source fix (publish `models/person_townsfolk_a/v002/`, do NOT mutate pinned `v001`):**
  1. Re-extract or inpaint `Civ_Takodana_BasicRobe_01_..._color.jpg` & `.001.jpg` removing all black alpha-bleed patches and confirming V-orientation matches `normal.png`/`orm.png` (check UV correlation `> 0.10`).
  2. Zero the blue (metallic) channel in `BasicRobe_01_..._orm.png` (`orm[..., 2] = 0`).
  3. Set `colorSpace = "raw"` on all MaterialX `ND_image_vector4` ORM/normal texture nodes.
  4. Re-orient the `32 + 13` inverted faces and delete/push inward occluded `genshirt_02` torso triangles where clearance `< 8 mm` (fixes instanced `T25/life.usda` copies globally too).
