# v010: jagged terrain and lookdev polish

Read-only analysis, CPU only. No renders, bakes or edits to scenes, scripts or assets.
Line numbers: `engine` = `work\agy-atmo-dusk-v001\v009_houdini_karma_master\v009_terrain_engine.py`; `build` = `build_v009_master_scenes.py` beside it; `landform` = `wt-tatooine-planet-area-joins-c27\scripts\houdini\world\planet\landform.py`.

## 0. Answer first

1. **The smooth hills in `gal_91` come from the v009 Karma terrain builder.** They are not inherited from `height.bin` or the planet bake.
2. **v009 does not use the planet v003 tiles at all.** It reads the 24.6 km *region* `public\tatooine\land\height.bin` (2049², 12 m/sample, sha256 `cd3b258c…`, identical in the factory and c27 worktrees), and only as a small amplitude modulation.
3. **The live planet has a separate, different limit.** Level 7 is about 251 m/sample (`v003-schema.md`), so the tiles cannot hold ledges, joints or boulders. Jaggedness there has to be added below the tiles.
4. **Stop before the bake.** The bake plan on disk is pinned to commit `634d772017`, whose `landform.py` (CRLF sha256 `5739f9f9…`, matches `v003-bake\plan.json`) **does not contain `e6c55ccd62` or `98effdd45d`**. The ledger has 88 lines, last written 18 Dec 08:30, before `e6c55ccd62` (18 Dec 21:05). A bake resumed from that pin would ship without the area-join and sand-edge fixes.

## Part A. Root cause

### A1. What `height.bin` contains (measured)

| Slope p50 / p90 / p99 / p99.9 | Area >30° | >45° | >60° | Max |
|---|---|---|---|---|
| 1.1° / 30.2° / 65.7° / 77.4° | 10.1% | 4.8% | 1.6% | 84.7° |

At 12 m it has real cliffs, but nothing narrower than about 24 m. It is not the source of the rounded shapes.

### A2. Where v009 loses the shape

**The cliffs are analytic ramps.** Each wall is a `smoothstep` of distance from a centreline or origin, times a height:

| Shot | Lines | Wall |
|---|---|---|
| 1 Lars | engine:202-217 | radial `smoothstep(310,560,d)`; hero mesas are blurred discs |
| 2 Bay 94 | engine:270-277 | `smoothstep(82,290,dc)` |
| 3 Palace | engine:321-326 | `smoothstep(28,165,gorge_edge)` |
| 4 Canyon | engine:399-407 | `smoothstep(38,178,dc)` |

**`height.bin` contributes little.** Its term (`hb_norm` in `raw`, engine:276, 325, 406) measured within ±500 m:

| Shot | p10 / p50 / p90 metres | Wall heights |
|---|---|---|
| 1 | 13 / 15 / 27 | 110–185 m |
| 2 | 10 / 16 / 22 | 145–245 m |
| 3 | 10 / 26 / 47 | 150–255 m |
| 4 | 8 / 40 / 47 | 160–260 m |

The "real Houdini-eroded" wording in the engine's docstring (engine:7) overstates this.

**The noise cannot make rock.** `fbm2` (engine:54-71) is a sum of sine and cosine products. There is no ridged or cellular term. The shortest wavelength in the cliff-height terms is about 18–22 m.

**The stripes are perfectly level.** They are stacked from `apply_terraces` (engine:117-124), the `sin(yy*…)` macro strata (engine:479-484) and a 34 × 26 m repeating cliff texture (engine:719-726).

**The mesh is coarse where it is steep.** A 400² sinh grid with `catmullClark` (engine:854-901; build:311, 424, 512, 602):

| Shot mesh | Area >45° | Long quad edge on steep faces, p50 / p90 |
|---|---|---|
| 1 | 20.1% | 24.2 / 44.7 m |
| 2 | 12.1% | 8.1 / 17.6 m |
| 3 | 14.3% | 6.8 / 17.2 m |
| 4 | 16.2% | 5.8 / 15.5 m |

`catmullClark` then rounds every ledge edge.

**Displacement is too small to see.** Cliff scale is 0.48–0.50 m times `(h − 0.5)`, about ±0.25 m, on walls up to 260 m (engine:247, 298, 374, 432, 792). It is also vertical-shader displacement of one surface, so no overhangs or vertical cracks.

**Talus is not at the cliff feet.**
- Positions are random rings or boxes (build:340-359, 466-480, 544-574, 649-682), not found from the terrain.
- Only slopes ≤ 0.30–0.38 (17–21°) are kept (engine:1047).
- Only five boulder prototypes are used (engine:949-955); `talus1`/`talus2` are absent.
- The override material replaces the scanned PBR maps and projects with `u = (x+z)·0.28` (engine:977-985), which streaks on faces where x+z is near constant.

**Shot 3's pointy cone.** `1 − |sin|` ridge sets with different directions are summed (engine:330-336). Where two crests cross, the heights add into a sharp pyramid (22 m + 11.5 m).

### A3. Fix that keeps `e6c55ccd62`'s 0/51

The "0/51" in that commit is **area-classification** joins over 51 cube-edge pairs, not a height-join figure.

1. **Do not change `level()`, the recipe, or published heights for this.** Re-pin the bake to a commit that contains `e6c55ccd62`, re-run `test_landform.py` and the 51-pair sweep, then bake. Check what a re-pin does to the tiles already in the ledger before resuming. Do not mix pins.
2. **v010 (offline Karma):** build the base from `landform` itself (`generate`/`finish` at 1–2 m over a shot window). It already has jointed walls (`joints`, :1346; `carve(..., jointed=True)`, :1784-1794), gullies and thermal talus (:1485, :2031-2034). Then add the 3D rock layer of Part B on top. This needs no planet-file edits.
3. **Live WebGPU, later and separately:** add a near-field detail layer below level 7.

**`.t3tile` parity** (reader `src/tatooine/land/v003Tile.js`, seen in worktree `wt-fix-press-g-isd`):

| Change | Effect |
|---|---|
| Karma-only meshes and displacement | None. No format or shader change. |
| New noise inside `landform` levels | Heights change: full re-bake and new tile hashes. Every join proof must be re-run. |
| Runtime detail in TSL | No format change if driven from existing channels (`rock`, `talus`, `ledge`, area id). |

Rules for the runtime layer:
- Sample noise in planet-space direction and metres, never tile UV, so cube edges cannot split it.
- Fade it by pixel footprint, as `terrain.js:275-289` already does for its detail tiles.
- One noise definition with fixed test points, matched between Python and TSL, within a stated tolerance.
- Never filter the categorical area or physics bytes.
- If it displaces geometry, collision must use the same function. Otherwise keep it normal-only.

I found no height synthesis beyond tile sampling in `planetTiles.js` or `portGround.js`; this was a search, not a full audit of the web renderer.

## Part B. v010 plan

### B1. Rock asset inventory

Sizes are read from the files with node transforms applied.

**Cliff and wall heroes** (first choice)

| Asset | Tris | W×H×D m | Maps |
|---|---|---|---|
| `desertbase_cliffmudrocklarge_01_b` | 4,195 | 7.6×6.4×9.8 | colour, normal (+`_h` master) |
| `…_02_a` / `_02_a_mirrored` | 4,545 | 19.1×7.4×11.4 | same |
| `…_02_b` | 1,700 | 3.0×2.2×5.2 | same |
| `…_03_a` / mirrored | 9,565 | 16.3×7.7×8.1 | same |
| `…_03_b` / `_03_c` | 7,818 / 3,263 | 15.9×3.2×7.0 / 6.2×3.1×7.0 | same |
| `…_04_a` / `_04_b` | 13,372 / 12,552 | 21.7×6.8×8.9 / 21.3×3.8×7.2 | same |
| `desertcanyon_clifflarge_01_nooccluder` | 5,765 | 15.7×5.7×6.8 | colour, normal |
| `…_02_nooccluder` / `_03_noterrainblend` | 4,157 / 3,162 | 18.0×5.6×5.1 / 12.2×5.8×3.5 | colour, normal (`03` GLB binds a Geonosis terrain colour map: rebind) |
| `geo_desertbase_cliffsandstonehuge_01` (5 tilts) | 7,291 | 50×45–60×20 | none in GLB; bind `_d`, `_n` from masters |
| `desertbase_rockwalllarge_pillar_01` | not counted | 20×47×19 | not checked |

Paths:
- Mudrock GLBs: `C:\Users\tilak\tatooine-master\models\_bucket\work\dec\glb\models\galaxy\bf2017\levels\tatooine\jabba\meshes\*.lod0.glb`
- Canyon and huge-cliff GLBs: `C:\Users\tilak\Downloads\BF2_Extract\trial\models\s5_1\objects\geonosis\nature\_desertcontentclone\`
- Pillar: under `BF2_Extract\trial\models\`; locate by name.
- Full-res maps: `D:\BF2_Assets\masters\objects\nature\desert\{_desertbase,desertcanyon}\…`

**Rubble, edges and ground scatter**

| Asset | Tris | Size m | Path / note |
|---|---|---|---|
| `desertcanyon_rockmedium_03` / `_04` | 1,372 / 546 | 5.2×1.0×2.9 / 3.9×0.7×5.1 | canyon GLB folder |
| `geo_desertcanyon_rockcluster_01a` | 9,966 | 6.5×2.2×1.9 | no maps in GLB |
| `desertbase_rockmudrockmedium_01` | 496 | 1.3×0.7×1.3 | mudrock folder |
| `rancorpit_cave_rocklarge_01`, `rockmedium_03`, `_04` | 4,888 / 2,054 / 1,610 | 1.5–3.5 wide | same folder; cave colouring, regrade |
| `moseisley_rockedge_m_01` a–g | 402–4,121 | 0.7–4.1 long, flat | `BF2_Extract\trial\models\objects\nature\desert\moseisley\…`; CS + NOS packed maps |
| `dirtridge_01` | not counted | 6.7×0.4×0.9 | `…\trial\models\objects\props\objectsets\tatooine\dirtridge_01\` |
| `ms_palace_rockmudrock_02–04`, `ms_desertbase_rockgravel_01_b` | not counted | — | listed as GLB-exported terrain scatter in `D:\BF2_Assets\terrain\terrain-census.json`; only collision GLBs found under `BF2_Extract\web`, so locate the render meshes first |

**Scans (high detail for near camera)**

| Asset | Tris | Source |
|---|---|---|
| `boulder1` / `boulder2` ultra | 234,842 / 60,236 | `models\boulder{1,2}\v001\*.usd` |
| `talus1` / `talus2` ultra | 91,825 / 40,249 | `models\talus{1,2}\v001\*.usd` (flat aprons, about 2 m) |
| `namaqualand_boulder_02–06` | 59k–109k | `models\namaqualand_boulder_0X-limestone\*.usd` |
| `coast_land_rocks_02` / `_04`, `coast_rocks_05`, `sand_rocks_small_01` | 1.29M / 1.09M / 772k / 739k | `models\_src\polyhaven\<name>\source\*_8k.gltf` (diffuse, normal, roughness) |
| `sandstone-01`, `cap-01` | 36,782 / 47,790 | `models\…` (small; no images inside the glTF) |

The treasures JSON (`work\agy-vader-bf2-exact-v001\d_drive_tatooine_treasures.json`) points to placement files, sun and sky data and HDR skies; its only rock-like entry among the top meshes is `dirtridge_01`.

This is what a name search found, not a guarantee of completeness. The BF2-extracted files are EA's game assets: check that is acceptable before any of them leave this machine or reach the public site.

### B2. Terrain build (Houdini 22)

Write everything new into a `v010` folder. Convert GLBs to USD there, from a fresh directory, with `python -I`.

1. **Base.** `landform` window at 1 m inside 150 m, 2 m to 600 m, 8 m beyond. Keep v009's camera corridors and flat hero pads as masks. Delete the `apply_terraces`/`cap_mesa` walls and the `sin(y)` strata.
2. **Rock shell** where slope > 40°, within 700 m. VDB from the surface (0.4 m voxels inside 200 m, 1.0 m to 700 m), displaced in a VOP, then remeshed. Starting values, to tune in clay renders:

| Layer | Method | Size | Amplitude |
|---|---|---|---|
| Buttresses and alcoves | ridged multifractal, horizontal-dominant | 25–60 m | 4–9 m |
| Blocks and vertical joints | Voronoi F2−F1, cells stretched 1 : 2.5 vertically, two joint sets about 90° apart | 4–12 m | 0.8–2.5 m, cracks cut inward |
| Ledges and undercuts | warped beds with uneven thickness (2–14 m), dip 2–5° | per bed | step out 0.5–3 m |
| Fracture faces | ridged, 4 octaves | 0.8–4 m | 0.15–0.6 m |
| Micro | shader displacement | <0.8 m | 0.05–0.15 m |

3. **Kit layer.** Embed cliff meshes 30–50% into the shell along the slope mask: three courses (foot, mid-wall, rim), random yaw ±25°, uniform scale 1.5–3× (huge sandstone 1–2×). Never two copies of one mesh adjacent. Rim pieces must break the skyline.
4. **Rock rendering.** `subdivisionScheme = "none"` with face-normal splits above 35°. Keep `catmullClark` only for sand. Set `displacementbound` above the largest shader amplitude.
5. **Talus.** Find the cliff foot from slope (>40° above, <35° below) and fill a 32–36° apron, 8–40 m wide. Scatter with size grading (small high on the apron, 2–6 m blocks at the toe), bury 20–45%. Add `talus1`/`talus2` as aprons. Keep each asset's own maps, with one shared warm tint.
6. **Dunes (Shot 3 only).** Replace the crossed sines with `dunes.py`/`dunefield.py` barchans: windward 8–15°, slip face 32–34°, sharp crest, wind ripples. Reject any peak where crests cross.
7. **Smooth stays smooth:** chott, playa, pads and dune bodies.

Clay-render each shot (flat grey, one raking sun) before any look render.

### B3. Haze, floors and seams

**Aerial perspective.** The five v009 stages contain no volume or fog. Add a height-falloff Mie volume:

| Setting | Morning | Binary dusk |
|---|---|---|
| Extinction | 4.0e-4 /m | 7.0e-4 /m |
| Approx. blend at 600 m / 1,150 m (at ground level) | 21% / 37% | 34% / 55% |
| Scale height | 150 m | 120 m |
| Anisotropy g | 0.70 | 0.76 |
| Single-scatter albedo | warm, about (0.96, 0.90, 0.80) | about (0.95, 0.80, 0.62) |

Both `TatooI` and `TatooII` should light it. Keep exposure −13 units. Compare against a no-volume frame: foreground contrast should be nearly unchanged.

**Floor tiling.** Replace the two-scale cross-fade with stochastic hex tiling (by-example, height-blended). Check that Houdini 22's XPU supports the MaterialX hex-tiled image nodes; if not, pre-bake a large non-repeating mask and albedo in COPs. v006 showed black hex tearing, so test on a flat plane first. Break the radial streaking by using uniform near-field quads.

**Vertical seams.** The cause is not isolated. The cliff albedo wraps cleanly (edge difference 0.95× / 1.18× of interior), so tile edges in the colour map are unlikely. Suspects: stretched sinh quads, the two-plane `ax⁴/az⁴` blend (engine:728-742), 34 × 26 m repetition. Test with three crops: flat grey, albedo only, one projection only. Then use three-plane blending in world space with hex tiling on the rock.

### B4. Shot fixes

**Characters.** Skeletal assets have a clip bound (`walk`, `idle`, `patrol`, `combat_guard`). `arc_trooper_501st`, `clone_commando` and the C-3PO USD have **no skeleton**, so they cannot be re-posed this way.
- Set a different time offset per character and verify the evaluated pose, not just the binding.
- Replace the two 501st clones and the commando with rigged versions (check `work\agy-bfplus-characters-aaa-v001\usds`), or move them out of frame until rigged.
- Pose C-3PO by adding a skinned version if one exists, or turn it three-quarter so the arm spread does not read.
- Plant feet by ray to terrain; add 3–8° of yaw and weight variation; no evenly spaced lines.

**Lars pit rim.** A collar mesh over the smooth ring: sand banked 0.1–0.45 m, heaviest windward, two or three spill tongues into the pit, pebbles and rim-edge stones. Keep the stair and doorway clear.

**Bay 94 / AT-ST.** Drifted sand against the pad wall and steps, scorch and oil staining, `rockedge` pieces at the base. Move the AT-ST from (−28.5, 0, −5.5) to about (−24, 0, 4), clear of the dome silhouette. The `ndc_check` entry for it (build:492) is stale at (19.5, 4, −8.5): fix it.

**Jabba's Palace.** Asset at scale 0.46 is about 54 m wide on a flat bench. Replace the bench with a fractured spur: huge-sandstone and mudrock `02`/`04` courses from r ≈ 27–45 m, stepping down to talus. Keep the entrance sector clear (angle 0.85–1.32 rad, build:570-571). Recompute `py` after the terrain changes.

**Sail Barge.** Material override on `sailbarge_hull_mat` only: roughness 0.7–0.85, lower saturation by about 35%, rust and sand grime from world-space masks in cavities and undersides. Leave sails and louvers. Recompute its height over the new dunes.

**Sarlacc.** The asset is 22 m wide. Conform a ring from r 9–16 m to its rim so sand overlaps the edge, with radial slump furrows at 30–33°, small debris, and darker damp-looking sand toward the mouth. No circular boundary should be visible.

**Podracer.** The USD has no binder geometry (10 meshes, no energy material). Reuse the existing lightning curve from `work\agy-force-effects-aaa-v002\usd\force_fx_library_v002.usda`, fitted between the two engine clamp points, as a thin emissive arc with a small light in −13 EV units. If it does not read as a binder, ask the owner before making a new effect asset.

**T-16.** At (4, 32, −76) it merges with the Sandcrawler and wall. Start at (12, 48, −70), then require a projected bounding box with at least 20 px of clear sky around it at 1080p (build:647).

### B5. Asset-to-shot bindings

| Shot | Walls | Rim / skyline | Foot and ground |
|---|---|---|---|
| 1, 1B Lars | canyon `01`/`02` on distant mesas; huge sandstone ×1.5 | pillar, 1–2 only | `talus1/2`, namaqualand 02–06; chott stays flat |
| 2 Bay 94 | mudrock `02_a`, `03_a`, `04_a`; canyon `02` | huge sandstone | `rockmedium_03/04`, `rockedge`, `dirtridge` |
| 3 Palace | huge sandstone, mudrock `02`/`04` | pillar | mudrock medium, boulders; dunes clean |
| 4 Canyon | all mudrock variants, canyon `01–03` | huge sandstone, `01_cap` | `talus1/2`, rockcluster, `coast_rocks_05` within 40 m |

### B6. Memory and run plan

**Measured in v009:** Husk peak 5.5–6.2 GiB (from the receipt, shots read: 1, 1B, 2); guarded job commit peak 25.0 GB; physical memory never below 114 GiB free. **VRAM was not logged.**

**Estimates for v010** (not measured):

| Item | VRAM |
|---|---|
| Rock shell plus landform mesh, 8–20M triangles after dicing | 4–9 GB |
| Cliff kit, about 14 unique meshes, 200–500 instances | <0.5 GB geometry; 1.5–3 GB textures |
| Scans and talus, instanced; 8K maps capped to 4K (scan `coast_*` meshes within 40 m only) | 2–4 GB |
| Existing cast, vehicles, buildings | 3–6 GB |
| Volume, framebuffer, AOVs | 1–2 GB |
| **Total** | **about 12–24 GB of 32 GB** |

Do one shot per process. Test at 640×360 first and log VRAM and private memory. If peak VRAM passes 26 GB, cap textures at 2K beyond 100 m and coarsen the far shell. Extra host memory for VDB builds: budget 10–20 GB per shot.

Run each solve and render through the place tool, only after checking that at least 44 GiB of RAM is free (the tool itself only requires more than 38):

```
python -I C:\houdini-space\tools\take_place.py tat "v010 shot 3" 20 solve --gb 26 --memory 40 --host-guard <new.jsonl> --log <log> -- <husk or hython command>
```

### B7. Pass/fail for `gal_99` / `gal_100`

`gal_99`: clay and layer proofs. `gal_100`: final look. Any "no" fails the shot.

**Terrain**
- [ ] Clay: every wall within 700 m shows ledges, vertical joints and at least one overhang or undercut.
- [ ] Skyline is broken: no smooth arc longer than about 5% of frame width on rock.
- [ ] No cone or pyramid on sand; dune crests are sharp lines with one slip face.
- [ ] Every cliff foot has a talus apron; no rock floats or sits on a face with no support.
- [ ] No rounded subdivision mounds; chott, pads and dune bodies remain smooth.
- [ ] Strata are uneven and broken, not parallel contour lines.

**Surface and atmosphere**
- [ ] No vertical seam or projection line at 200% zoom.
- [ ] No visible floor repeat or radial streaks; no black hex tearing.
- [ ] Each farther ridge is lighter and warmer than the nearer one; foreground stays crisp.
- [ ] Dusk haze glows toward both suns.

**Shot items**
- [ ] No A-pose or T-pose; feet touch ground.
- [ ] Pit rim has drifted sand; Bay 94 edge is not a clean disc; AT-ST reads alone.
- [ ] Palace sits in rock, entrance clear.
- [ ] Barge is matte and weathered; Sarlacc has no circular join.
- [ ] Binder visible between engines; T-16 has clear sky around it.

**Technical**
- [ ] 0 unresolved references, 0 Husk errors.
- [ ] RAM, VRAM and time logged per shot.
- [ ] Bake pin contains `e6c55ccd62`; area sweep still 0/51; no published height changed by v010.

## Order of work

1. Re-pin and verify the planet bake (independent of v010).
2. Shot 4 clay test: base, shell, kit, talus. Tune there.
3. Shots 2, 1, 3; then haze and floors; then props and characters.
4. `gal_99` proofs, then `gal_100`.

## Not verified

- Seam cause (B3), Houdini 22 hex-tile support, and all v010 amplitudes and memory figures.
- Texture resolutions of the BF2 cliff maps, and tri counts marked "not counted".
- Poses were judged from the v009 sheet and skeleton bindings, not evaluated per frame.
- Whether the planet bake has been restarted somewhere other than `planet\map\v003-bake`.
