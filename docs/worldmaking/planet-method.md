# The planet method

Part of [making a world](README.md). Held by `tat-planet`. Written 18 December 2026 from what was actually done for Tatooine.

This page is the order in which a whole planet is made photoreal, from its sources to the site. It covers what each step takes in, the tool that runs it, what it gives out, the check that proves it, how long it took and what had to be done by hand. It also says what failed and how that was fixed. Tatooine is the worked example; no step names Tatooine’s numbers except as the example, so the next planet (Hoth, later; not now) is made the same way from a recipe of its own. How the causes themselves work (the old sea, the rivers, the winds, the sand) is in [the planet](planet.md) and is not repeated here.

The owner’s order, relayed by the orchestrator on 18 December: the recipe is written planet-agnostic, with “radius, area map, recipes per area, texture sets, sky as inputs”, and the map is published “in a form site-planet can stream and run: cube-sphere tiles … plus the recipe as documented parameters”. The site’s port must be exact.

Marks used below: **done** (with the file or frame that proves it), **failed, fixed** (the cause and the fix), and **Not done yet (18 Dec)** (the plan, to be filled in when it is done). Nothing marked not done has a result yet.

Paths: `M/` is the shared master folder, `C:/Users/tilak/tatooine-master/`. The tools are in `scripts/houdini/world/planet/` and the recipes in `scripts/houdini/world/recipes/<planet>/`. Every heavy job goes through the desktop’s queue: `take_place.py <lane> "<what>" <minutes> solve --memory <GB> --log <file> -- <command>` (`C:/houdini-space/QUEUE.md`).

## What a planet must supply

Every number is in the recipe; the tools hold none (the exceptions still in code are listed under [reuse boundaries](#still-tied-to-tatooine-in-code)). A new planet copies the shape of each row and fills it from its own sources.

| input | where it lives | Tatooine’s value | how it was chosen |
| --- | --- | --- | --- |
| the body: radius, gravity, day, year, tilt, water | `planet.json` `body` | 5,232.5 km, 1.0 g, 23 h, 304 days, 12°, 1% | Legends for the radius, day and gravity; the tilt is ours (no source gives one) |
| one sphere and one datum: the anchor and its chart | `planet.json` `region`; `M/FINISH.md`, “The sphere” | anchor 33.6 N, 8.0 E; heights radial over the 5,232.5 km sphere; azimuthal equidistant chart about the anchor, x east, z true north, metres of arc | ours: the latitude of the Chott el Djerid, so the suns climb as they did over the set. The chart is the site’s own (`src/lib/land/flight/sphere.js`, `chartOf`) |
| the sources, ranked | `M/planet/canon.md` | film as seen, then series, then the Databank and official books, then Legends, then real filming places, then ours | the owner’s rank (`M/sources/corrections.md`); every row carries its source, rank and confidence |
| anchors and places | `planet.json` `anchors`, `places` | 2 anchors, 35 places and areas | five ways to give a place (step 1) |
| the area map | `planet.json` `areas.order`, `areas.fromProvince` | seven areas: erg, jundland, mesas, chott, flats, ranges, canyons | from the map’s provinces and the named areas in `places` |
| a recipe per area, with real places as its reference | `planet.json` `areas.<area>.sources`, `.numbers` | see step 7 | each number names its real-world analog or is marked ours |
| texture sets per area | `planet.json` `areas.<area>.textures` | erg: sand, ripples, lag; jundland: sandstone, bedded, softrock, rubble, badlands, mudstone; mesas: sandstone, bedded, outcrop, rubble, pavement; chott: saltcrust, saltmargin, hardpan; flats: gravel, hardpan, pavement, lag; ranges: outcrop, rubble, bedded; canyons: sandstone, bedded, softrock, rubble, gravel, sand | the sets of `textures/tatooine` on the bucket (`M/notes/r2-assets.md`) |
| the ground’s colour | `planet.json` `orbit.albedo`, written by `albedo.py` from `surfaces.json` | linear albedo of each ground kind, taken from the surfaces lane’s graded sets | step 9; never a palette of the planet lane’s own |
| the wind | `recipes/<planet>/wind.json` → `M/planet/wind.json`; `planet.json` `map.wind` | the region’s sand-moving wind from 250°, toward 70°, 8 m/s, gusts 14; the dry belt’s edge at 32° | the land lane’s region as built; the belt narrowed from 36° so the planet’s winds agree (step 2) |
| the dunes | `recipes/<planet>/dunes.json` | seven kinds and ripples, Werner’s model | step 8 |
| the sky | `planet.json` `orbit.light.from` → `recipes/<planet>/sky.json` | Tatoo I 5,860 K and Tatoo II 5,770 K, AERONET desert dust, 300 DU ozone | the sky lane’s recipe and code, so orbit and ground are lit by the same air |
| the causes’ sizes | `planet.json` `map`, `refine`, `near`, `publish` | seed 1977, old sea 38% of the planet, and the rest | [the planet](planet.md#the-causes-in-order) |
| the hand-made land, if any | the land lane’s region and place windows | `M/land/region/v002` (x −42 to +14 km, z −23 to +57 km, 4 m, and 13 places at 1 m) | the land lane’s; it is truth wherever it reaches |

## The steps, in order

| # | step | tool | what comes out | state, 18 Dec |
| --- | --- | --- | --- | --- |
| 1 | sources, places, the sphere | `places.py` | `M/planet/places.json`, `M/planet/canon.md` | done (places v4) |
| 2 | the global map, by causes | `make_map.py` | the map at 2048 a face, one `.npy` a field | done |
| 3 | the region set in, at the final size | `refine.py` | the map at 4096 a face (about 2 km) on the land’s datum | done |
| 4 | the ring round the region at 125 m | `near.py` | a 321 km window of face 0 | done, relief weak |
| 5 | the first publication | `publish.py` | `M/planet/map/v002/`, its pointer | done |
| 6 | the backdrop for the stage’s horizon | `backdrop.py`, `backdrop_usd.py` | `M/planet/map/backdrop/v001/` | done |
| 7 | area landforms | `landform.py` | the ground at any cell, by area | Not done yet (18 Dec) |
| 8 | dunes | `dunes.py` | `M/planet/map/dunes/v001/` and its fixtures | done (v001, with faults) |
| 9 | colour from the land’s sets | `albedo.py`, `render_orbit.py` | `orbit.albedo`; frames from orbit | done for orbit |
| 10 | the full stack on any tile | `tile.py`, `tile_usd.py` | a land tile folder with wear, physics, placement and USD | done, ground not yet position-stable |
| 11 | staged publication of the 250 m map | `publish.py` (extended) | schema, small joined sample, global bake, pointer | schema done; the rest Not done yet (18 Dec) |
| 12 | frames at 400 km, 10 km, 1 km and 100 m beside photographs | `render_orbit.py`, the stage | the owner’s frames | Not done yet (18 Dec) |
| 13 | desktop-to-site parity | fixtures, the site’s port | the same ground on both | partly done |

### 1. Sources, places and the sphere

- **Tool:** `python scripts/houdini/world/planet/places.py <recipe planet.json> M/planet/places.json`. A place is given by an anchor, by region metres, by a great-circle walk from an anchor or from an earlier place (`fromPlace`, bearing, distance), or by latitude and longitude. An area is a place with two radii and a bearing. A place may carry `window` (`km4`, `km1`), and the row then gives the square the land lane cuts there.
- **In:** the research note (`docs/research/2026-12-17-tatooine-the-planet.md`), the sources lane’s files (`M/sources/`), and `M/planet/canon.md`, the table of every fact with its source, rank and confidence, a distance table from the anchor town, and a table of claims read and set aside.
- **Out:** `M/planet/places.json` (v4, 18 December 07:55 UTC; the old one kept as `M/planet/old/places.2026-12-18-pre-v4.json`) and `M/planet/wind.json` v3.
- **Check:** `places.py` prints which areas each place falls inside, against what the sources say. The towns on the measured map agree with the texts to within about 15% (Lars to Ben’s hut: 131 km on the map, 136 km in text).
- **Time:** research and measuring by hand, not timed.
- **By hand:**
  - Wookieepedia refuses automated reads, so its pages were read through the Wayback Machine (`web.archive.org/web/2026id_/…`).
  - The one map with distances (DK, *Complete Locations*, 2005) was measured on its 1900 × 1765 px file: 71 px = 8 km at its scale bar, and bearings atan2(dx, −dy).
  - The places were applied by a patch script, `M/planet/work/places_v4.py`, to the recipe’s `places` only. Another session was editing `planet.json` at the same time, so only that part was staged.
- **Failed, fixed:**
  - Jabba’s palace stood 440 km from Mos Eisley. That was an old “ours” copied into `wind.json`, never sourced. A 16.7 km figure came from a deleted tweet quoted second-hand. Both were set aside; the palace is now 59 km at 326° from the measured map.
  - On 17 December the palace and the pit stood outside the land lane’s region, so placement had no ground to stand them on (NEWS, 17 Dec 18:12). They now lie inside region v002.
- **The sphere:** one radius, one anchor, one datum for the planet, the region and every tile. The chart is true to under 1 cm within 12 km of the anchor (`places.py`), and to 1 part in 50,000 across the heartland (`M/FINISH.md`). A tile more than 200 km from the anchor (`tile.py`’s `FAR_M`) is built in a chart about its own centre.

### 2. The global map, by causes

- **Tool:** `python make_map.py <recipe> <out dir> --n 2048`; `preview.py` for a flat look.
- **In:** `body`, `map` (with `shapes`: `sandM` for an erg the sources place, `sandMaxM` for rock they name, `salt` for a named pan).
- **Out:** one `.npy` a field, shape (6, N, N), on the site’s own cube (`src/astra/planet/cubeface.js`), and `meta.json` with a manifest: the recipe’s sha256, every tool’s, the inputs’, the library versions and each output’s hash. The same manifest means the same map.
- **Check:** the province shares in `meta.json`. On v002: reg 44.9%, sand sea 22.5%, old sea floor 16.3%, bedded rock 10.1%, mountains 2.5%, salt pan 1.8%, escarpment and badlands 1.8%. The places fall in the areas the sources give them (step 1).
- **Time** (desktop, 16 cores, numba, no graphics card): 512 a face in 20 s; 1024 in 2 minutes once the wide smoothing ran on a coarser grid (11 minutes before); 2048 in 16 to 18 minutes at first, 449.5 s in the run that made v002 (`M/planet/work/job-h.log`).
- **Failed, fixed:** every river drained to one point; salt pans covered a quarter of the planet; the sand lay in latitude stripes; a pale ridge one cell wide followed the cube’s seams; a note key (`edgeWhy`) broke the wind’s call. The dry belt’s edge at 36° put the region in the trades, blowing its sand the opposite way to the region as built, so it went to 32°. The causes and fixes are in [the planet](planet.md#what-failed-and-why).
- **Still failed on v002, fixed in code on `claude/tatooine-planet-seams` (18 Dec, not yet remade):** the erg ended in straight lines along cube edges. Every edge where a polar face meets an equatorial face stepped the sand (n2048h: 1.6 to 23.9 m, a face's own interior 0.1 to 3.7 m), and publish made the erg wherever sand passes 20 m, so the dunes stopped at the edge; at f3/f5 sand piled 61 to 72 m deep within 24 km of the edge, still 0.7 m 300 km out. The hop-by-hop transport pulled each cell's sand from its neighbours through their slot back to it (`reverse_slots`): across an edge a neighbour listed twice was counted twice and one that did not list its sender lost its sand, so the zonal winds, which run along those edges, piled sand on them (a uniform wind over a uniform supply: 7.7 times the interior on the equatorial edge row, 0.7 on the polar rows behind it). Pushing each cell's carry by its own weights (`causes.sand_step`) conserved the sand, but the hop routing itself still split the inflow unevenly at the edges, where the slots point at a turned neighbour (inflow 0.79 to 1.24 of the mean along the edges, 0.97 to 1.03 inside a face; uniform wind, seam/interior P99 10.3 times after 200 hops, 49 after 1000). The transport is now semi-Lagrangian (`causes.sl_stencil`, `sand_step_sl`): each cell gathers its carry from the point one hop upwind on the sphere, read bilinearly from the faces bordered by one row of halo cells, each read where the neighbour face's cells really are (`ghost_halo`: the point one cell past the edge in the face's own equiangular coordinates, read bilinearly on the face it falls on), and the carried total is renormalised each hop, so a uniform wind over a uniform supply is exactly uniform across every edge (1.000). `smooth_km` upsampled its coarse grid face by face with the edge clamped, which stepped the smoothed supply at every edge (1.9 times at 300 km, 6.8 at 1500 km); `upsample_cube` reads the neighbours across the edge (0.83 to 0.96). On a 256 map the sand's step across the six polar/equatorial edges against a face's own interior (median of seam cells over median interior step) went from 3.1, 1.2, 5.2, 4.2, 0.4, 4.7 to 2.0, 4.2, 1.3, 2.5, 0.7, 1.5 (f1/f2, f2/f5, f3/f5, f1/f3, f0/f4, f2/f4); f2/f5's 4.2 is a dune pile 400 m deep lying across the edge, continuous in its profile. The rotated-cube test (astra-orch 20:37; `M/planet/work/seam-falsify-1/`): the sand's inputs made once on the planet's cube, then carried on cubes turned against the planet (37° and 29° about two tilted axes; a 90° turn about +Y as the check, equal to 0.0 m). The f2/f5 band is an erg margin crossing the edge at 45°N 88°E, there on every cube; slope-matched (cross-edge pairs against a face's interior pairs at the same one-sided slopes), its step is 0.86 times the interior. Its deepest cell (110 m) is a sand trap on a two-cell hollow in the map's height, and one-cell hollows are no more common at the edges (37.6 against 40.9 per 10,000 cells). With smooth analytic inputs and a solid-body wind, the copied halo cell (`halo_index`, which sits off along the edge) left a jump at every edge of every cube: 2.8 to 3.2 times the interior at the same slope (4.9 to 6.8 at the corners). `ghost_halo` brings that to 1.3 to 1.8 (1.2 to 1.9 at the corners), and a uniform field still stays exactly uniform. On the 256 map, the slope-matched step at all edges went from 1.27 to 1.18 times the interior (median 0.133 to 0.106 m; f2/f5 0.262 to 0.134 m), with heights unchanged. The gather is not locally conservative: what a source cell gives out is 0.82 to 1.19 of its carry (P1 to P99), inside faces as at the edges. The per-hop renormalisation (0.9974 to 1.0002) spreads about 11% of the sand back evenly over 195 hops, which hides an 18% local error. A mass-form scatter hop is exactly conservative, but it lets a uniform field drift 11 to 13% in 100 hops of a solid-body wind, so the gather stays. `map.sand.spread` and `route_weights` are no longer used by the transport; `route_weights` counts a twice-listed neighbour once. `refine.up_bilinear` clamped the index and not the position, so texel 0 of every s- and t- edge was 0.25 F0 + 0.75 F1, bringing back the row the old seam hold had held; it clamps the position now. A further line (audit site e03, on an edge whose sand is continuous) came from the drift's bearing: where both seasons' mean winds fall under the 5 m/s threshold the bearing fell back to the mean wind's (263.6 to 241.3 degrees in one step); `dunes.rdp_dp_from_seasons(soft_ms=)` (`thresholdSoftMS` in `dunes.json`'s weights) eases the threshold so the bearing is continuous; off (0) until FX and Planet B take it. Tests `test_sand_transport.py`, `test_dunes.py`; the diagnosis in `M/planet/work/edge-seam-1/`.

### 3. The region set in, at the final size

- **Tool:** `python refine.py <recipe> <2048 map dir> <region dir> <out dir> --n 4096`.
- **In:** the 2048 map and the land lane’s region (height and masks with its `meta.json`).
- **Out:** the map at 4096 a face (median cell 2.007 km). The whole planet is moved so its datum is the region’s, so the region’s heights go in unchanged. On v002 the planet moved by +240 m.
- **Check:** the step between neighbours across the region’s edge against the steps inside the region ([the planet](planet.md#the-region-set-in)).
- **Time:** 78.6 s in the v002 run.
- **Failed, fixed:** the region’s kinds did not land, because an index left the array not contiguous and writes went into a copy. The region’s sand sea ended in a straight line; its sand is now carried out as its height is.
- **Still open:** v002 was refined with the old 24 km region. Region v002 (80 by 56 km) was made on its own afterwards, and its edge stands 246 m off map v002 at the median (95th percentile 623 m, most 681 m). Map v003 takes region v002 in as truth.

### 4. The ring round the region at 125 m

- **Tool:** `python near.py <recipe> <4096 map dir> <region dir> <out dir>`; numbers under `near`.
- **Out:** a window of face 0 at 65,536 a face, 2,560 samples (125.41 m), 321 km a side, with seed relief, stream-power incision, beds and Werner dunes, and the region set in ([the planet](planet.md#the-ground-near-the-region-nearpy)).
- **Check:** the step across the region’s edge is 3.1 m at the median, 8.6 m at the 95th percentile and 38 m at most, the same as elsewhere in the window.
- **Time:** 216 s in the v002 run (the dunes about 3 minutes of it).
- **Failed:** the relief is weak (speckle, faint beds, no clear mesas or canyons) and the Chott is a pixel-stepped ellipse. Its dunes were simulated from the window’s own sand, so they are not a function of position. Both are replaced: the relief by `landform.py` (step 7), the dunes by `dunes.py` (step 8).

### 5. The first publication (map v002)

- **Tool:** `python publish.py <recipe> <4096 map dir> <near dir> M/planet/map`.
- **Out:** `M/planet/map/v002/`: the planet and the ring as arrays, `tiles/<L>/<face>/<tj>_<ti>.h.bin` (uint16, h = −1000 + v × 0.1 m), `.m.png` and `.w.png`, `meta.json`, `heights.json`. Levels 0 to 4 cover every face, 5 to 8 only round the ring. Then `current.json` is replaced (`os.replace`) to name it. How the site reads the tiles: [port to web](port-to-web.md).
- **Check:** the site decoded the first height of `tiles/0/0/0_0.h.bin` as 1,200 m. site-planet exported 2,198 triples, and ten seeded checks against NumPy matched all eight bytes, with height within 0.04165 m (NEWS, 18 Dec 05:50).
- **Time:** 154.7 s for 2,198 tiles, 360 MB (orbit levels 6.7 MB). The whole v002 run (map, refine, ring, publish and six orbit frames) took 28.5 minutes after an 8.7 minute wait in the queue, with 40.7 GB at most (`M/planet/work/job-h.sh`; `M/notes/planet-checks/production/README.md`).
- **Failed, fixed:** v001 (17 Dec 18:20 UTC) was superseded the same evening: its heartland lay in an erg and its datum was not the land’s.
- **Still open:** read on its own face, v002 steps at cube-face edges: up to 506.9 m at level 0 and 194.9 m at level 4. The site’s draft reads across faces and stays within 0.0017 m on all 46,080 edge probes (`M/notes/planet-checks/continuity/README.md`). v003 must publish tiles that agree at face edges, or the rule for reading across them.

### 6. The backdrop for the stage’s horizon

- **Tool:** `python backdrop.py <recipe> M/planet/map/vNNN M/land/region/vNNN <work dir>` (venv), then `backdrop_usd.py <work dir> M/planet/map` in a Python with `pxr`. Houdini’s own python313 runs it with no licence, through a wrapper that sets `PATH` and `PYTHONPATH` to Houdini’s.
- **Out:** `M/planet/map/backdrop/v001/backdrop.usdc` (18 Dec 04:10 UTC), with `current.json` and the pointer `M/planet/map/backdrop.usd`. `/World/Planet/backdrop/inner` covers ±111 km at 125 m (2.87 million points) with the region as a hole; `/outer` covers ±640 km at 1 km (1.59 million points). It is flat in the land’s chart, for the stage to bend with the land. The ground is the land’s eleven masks as primvars, bound to `/World/Looks/land_mouth`.
- **Check:** a frame of the stage’s horizon and far cameras (`M/planet/work/bdtest/a/{horizon,far}/frame.jpg`, 960 × 540). The land runs to 112 to 119 km, where it stopped at 16.9 km before, with no crack at the region’s edge. The region’s heights and the inner grid agree to 0.00003 m at 2,176 vertices.
- **Time:** not recorded.
- **By hand:** the test stage bound region v002 to `land_mouth` in a layer of its own (`bdtest/a/bind.usda`). The surfaces lane’s binding then covered only v001’s nine tiles.
- **Not the backdrop’s:** an orange band over the far land is the sky dome below level for a raised eye (the horizon dips 1.6° from 2,055 m). An orange square in the foreground was the mouth tile, left out of the test stage.
- **Still open:** at the 111 km ring the two grids’ heights match, but the `fresh` mask differs by up to 0.400, because it was derived on each grid separately.

### 7. Area landforms

**Not done yet (18 Dec).** The engine runs and its levels are position-stable (committed bd8440bef3, cube edges and P0b blocks after it); the areas are not yet judged to the bar.

- **Tool:** `python landform.py window --lat --lon --size-km --cell --out [--tile-folder]`, `landform.py facetile --face --ti --tj --out [--halo 64 --npz]` (one tile of the 250 m planet; with `--npz`, a P0b block's native arrays and their SHA-256 in `block.npz` and `block.json`) and `landform.py sheet --out`.
- **In:** the 2 km map, the area map and `planet.json` `areas`. Every area falls in one of three families. Bedded rock (jundland, mesas, canyons) uses the land lane’s method: a column of hard and soft beds, and every point standing where a wall can climb from the floor of least run. The ranges use the same carving with steep bands under a raised envelope. Soft ground (erg, chott, flats) covers sand, pans, fans and wadis. Then thermal talus, and the land lane’s eleven masks.
- **The areas and their references** (each with its numbers in the recipe):

  | area | the real places it is held to |
  | --- | --- |
  | erg | the Grand Erg Oriental (draa 1 to 3 km apart, 50 to 150 m high); the Algodones (crests 0.1 to 0.5 km apart); Werner (1995) |
  | jundland | Sidi Bouhlel canyon, Tunisia (50 to 120 m deep); the Death Valley badlands at Zabriskie Point; the heartland’s own canyons at 4 m |
  | mesas | Monument Valley; Matmata and Tataouine; Ong Jemel by the Mos Espa set |
  | chott | the Chott el Djerid (flat to centimetres over kilometres); salt-crust polygons at Badwater |
  | flats | the reg and hamada south of the Chott el Djerid; fans at 2.8° (the land lane) |
  | ranges | the Panamint Range: relief 1 to 3 km, slopes 25 to 35°, V valleys |
  | canyons | Beggar’s Canyon as filmed at Sidi Bouhlel; the Colorado Plateau’s canyons and slots |

- **Check:** the sheet’s `stats.json` per area (relief, slope histogram, drainage density, ground shares) against boxes cut from region v002 at 4 m (`areas.reference`). The region has no range, so the ranges are held to the Panamint’s numbers alone. Then frames (step 12).
- **Time** (first draft, `M/planet/work/landform-sheet-1/`): a 120 km window at 250 m in 1.5 to 28 s; a 4 km window at 4 m in 4 to 36 s.
- **Failed, fixed:** the first draft (7640cc727c) read its coarse context per window. Two windows that overlap then disagree, and the site cannot reproduce either (site-planet, BLOCKED, 18 Dec 06:40). The fix is in `landform.py`’s own docstring, “COARSE CONTEXT”:
  - everything that drains is made on tiles fixed to the cube’s grid, each with an apron;
  - L1 is about 250 m (32,768 a face, tiles of 256 cells with 64-cell aprons) on the 2 km map, and L2 about 31 m on L1;
  - a point is read by blending the tiles round it under linear tents, so its value depends on where it is, never on who asks;
  - a window adds only local work, on a grid 48 cells wider, cut back;
  - a point near a cube edge is read on every face whose chart, run past its edge, puts it within the blend band, so a level blends across a cube edge as across any tile edge. Read on its own face only, L1 stepped 103 m and 142 m at 45° W in mesas country; blended, 26 m and 21 m, inside the 67 to 126 m steps away from the edge (`test_levels_blend_across_a_cube_edge`); the 2 km map under the levels is read the same way (`sample_map`, `grid_field`, over two map cells), because map v002's faces disagree at their borders by up to 186 m: read on its own face, a P0b pair across the f0/f5 edge stepped 3.9 / 14.9 m (P50 / P95) between neighbours against 2.5 / 9.8 m inside; blended, 3.35 / 12.4 m, the edge's largest step (23.9 m) under the inside's (28.5 m), and at two flatter places on the same edge the edge steps sit inside the faces' (`M/planet/work/p0b-blocks-v003/readback.json`);
  - a face tile picks every number from the level’s nominal cell (250.8 m), never from its own spacing, which varies over the face. mgr-planet’s seam case (face 5, tiles 57/15 and 57/16, core 256, halo 64), each block made in its own process with every tile made again, agrees byte for byte in every field at all 49,152 common nodes, over 463 m of relief (`M/planet/work/p0b-blocks-v001/readback.json`; at af4f9ffd4b it was 58.8 m P95, 239 m at most). A block takes about 6 s cold.
- **The ground from the sky** (`planet.json` `areas.ground.surface`): two fields, each a function of position with octaves down to two cells, so a far view is the mean of a near one. *Age*: old surfaces carry dark varnished pavement; young washes, wadis, deposits and fans are paler gravel and fresh sand. *Streaks*: sand sheets drawn out along the map’s sand-moving wind, where there is sand to move. A streak’s noise is read squeezed along the wind of the four nearest vertices of a lattice fixed to the cube (256 a face), blended between them and across cube edges. Before this, the flats (most of the planet: 18 of 24 random L1 tiles) were one uniform brown at 250 m (`M/planet/work/flats-look-{1,3}/look.jpg`).
- **Drainage on flats:** `drain` fills depressions by priority flood with each cell’s step jittered by a hash of its row and column. With a constant step, water on a filled hollow or a planar plain ran in parallel grid lines, and wadis were cut along them as bars.
- **The canon's rock places are rock** (18 Dec): the Jundland Wastes' and Xelric Draw's ellipses take their area whatever map v002's province there, salt pans aside. Before, they took it only on bedded rock, so the Jundland's heart (old sea floor on v002) came out as plain flats and Xelric Draw (sand sea) as dunes (`M/planet/work/rock-look-{1,2}/look.jpg`). The region's kinds now fade into the map's over 6 km, not 15, so the Jundland keeps its rock next to the region. Their rock is still wrong to look at: rounded blobs and buttes with stepped outlines, and no draw in Xelric Draw.
- **Rock country's channels and outlines** (18 Dec; before and after in `M/planet/work/rock-look-3/look.jpg`): five faults made the blobs, pits, octagons, raised lines and seams.
  - *Channels broke into pits.* A channel had to be dry (`lake < lakeM`) on a routing surface full of hollows, so a fifth of its cells were ends (L1 883 of 4,358; L2 552 of 3,080). The levels now route by least cost (a priority flood, each cell draining to the one the flood came from, as r.watershed does), drop the lake rule and carry an L2 channel on downstream while it is in rock: 31 ends of 8,637 at L1, none at L2.
  - *Octagons and staircases at 4 m.* The bite and the gullies were gated by `off`, the run above the chosen source's foot, which jumps where two sources with different floors meet. They are now gated by `offm`, the least run above any channel's floor (a second jump flood with a flat column): continuous, and never more than `off`, so floors stay whole. The gullies are taken out of the run and read through the column, so they cut the rim's beds, not the floor.
  - *Raised channels and closed basins in mesa country.* An L2 floor read from L1's interpolated run stood up to 28 m over the L1 ground. An L2 floor is now cut from L1's unfilled ground and never stands above it (none above by 0.5 m).
  - *Round outlines.* Every rim was an offset of a channel's line: sausage canyons, round heads, mesas as blobs. A wall's distance is now measured partly along and across two joint sets at right angles, turning over about 40 km (`rock.joints`), so rims run straight and turn square corners, as in the Needles.
  - *Tile seams.* L2's own drained area stops at its tile's apron, so two tiles gave one channel retreats 126 m apart and stood a butte on one side of their blend band. L2's depth, width and retreat now grow by L1's area beside its lines and by at most L1's head area elsewhere. Seams over the L2 blend band, |d| P95 / max: Jundland (33.44 N 6.99 E) east 88.6 / 150 m before, 2.9 / 29 m after, north 108.9 / 161 m before, 5.7 / 55 m after; mesas (9.92 N 43.92 W) north 0.1 / 16 m before, 0.2 / 31 m after.
  - The 250 m face tile over the Jundland (face 0, 73/111) takes 19.4 s, as before. The mesa place named at 9.6 N 44.0 W is 99% flats; the nearest mesas are at 9.92 N 43.92 W. Still wrong: narrow side canyons beaded by the bite's 48 m band, rims dashed by the gullies, and seams of up to 55 m left where routing parts between tiles.
- **Area borders off the map's grid** (18 Dec): `onehot_at` reads the province, the flow and the named areas at places pushed by noise (`areas.fromProvince.warp`: 16 km down to 3 km, push median 1.2 km, P95 2.4 km), a function of position only. Map v002's province is 2 km cells in 2 x 2 blocks read nearest, so read in place its borders ran straight along the map's grid for tens of kilometres: the erg's 45-degree shore over the Jundland face tile, and a 12.75 km north-south jundland|mesa border on face 2 that lay on a tile edge (face i 26112), which the v003 bake's verify flagged as a seam (51 of 256 rows changed area across it, 2% a column nearby). The tiles agreed exactly there (`areas_at` on two tile windows: max difference 0); the land was wrong. With the warp the border wanders across that column: its longest run of rows changing area there fell from 51 to 8. Before and after: `M/planet/work/province-warp-1/`. Test: `test_area_borders_do_not_follow_the_map_grid`. The named areas' ellipses are measured at places pushed further and longer (`areas.fromProvince.placeEdge`: 48 km down to 12 km, pushes of about 7 to 2 km): the Jundland Wastes' 70 x 28 km ellipse drew its rock against the flats as a near-straight 60 km line over face tile 0/73/111. It is a bent edge now, but smooth: the area weights' 3 km blur wipes out wiggles shorter than about 15 km (scaling the ellipse distance by noise only moved the line). A ragged front at finer scales has to come from the rock walls' own retreat, not the area map.
- **The rock's edge by the ground** (18 Dec, `claude/tatooine-planet-seams`, off until judged: `areas.front.heightK` 0): the audit (`M/planet/work/audit-1/`) found the rock meeting the erg in smooth arcs tens of kilometres long, the named areas' ellipses (the Jundland Wastes) as `place_warp` bends them, since the areas' 3 km blur wipes out any shorter wiggle. `landform.ground_front` moves the family's edge where the rock's blurred weight is between about 0.3 and 0.7: rock standing over the soft ground beside it (h_rock − h_soft over `heightScaleM`) goes rock and rock under it goes soft, so sand floods the floors between the spurs and the edge follows the ground.
- **The region's fields from disk** (18 Dec, `claude/tatooine-planet-seams`): `region_context`, `region_areas` and `region_ground` take about 10 s a process to make (agy-orch's Package A measured 10.4 s cold, 30 ms reloaded). With `LANDFORM_REGION_CACHE=<folder>` each is written once as `.npz` and read back as the same bytes. The file's name hashes the field's key, the whole recipe, the code that makes it (landform, backdrop, dunefield, dunes, draa, cube, noise, places, causes), the map's `meta.json`, and the manifests of the region's folder, `r4096h` (winds and sand) and the published dunes, so a stale file is never read (Package A keyed only on two recipe blocks and the map's path). Off when unset. Test `test_region_fields_from_the_disk_cache_are_the_same_bytes_and_keyed_on_the_recipe`.
- **Memory** (CHAIN §7, lane cap 2 GiB): one P0b block peaks at 591 MB (487 MB with a 2-tile cache, `LANDFORM_TILE_CACHE="L1,L2"`); import alone is 54 MB. Tests run under `M/planet/work/tools/capped.py 600`, in groups of one process each; the 1 m Lars test needs about 1.5 GB, and `test_tile.py` (ground windows of 1.66 million samples) more than 1.6 GB, so both run only with `TAT_HEAVY_TESTS=1`.
- **Plan:** fit each area’s 4 m level to region v002’s statistics, judge each area’s sheet beside its references, commit the levels, then make backdrop v002 from them.

### 8. Dunes

- **Tool:** `python dunes.py build --out DIR`, `dunes.py sheet`, `dunes.py publish --fields DIR --root M/planet/map/dunes`; numbers in `dunes.json`; `test_dunes.py`.
- **What:** Werner’s slab model (1995), run once per kind on a periodic torus. There are four small kinds (barchan, transverse, linear and star, at 2 to 2.5 m cells), three draa (transverse, linear and star, at 25 to 30 m) and ripples at 1 cm. The fields are read back anywhere by `dunes_at(x, z, cell_m, toward_deg, weights, supply)`. The read is hex-tiled, turned to the local wind about each triangle’s corner and box-mip prefiltered. Kinds are mixed by Fryberger’s RDP/DP from the two seasonal winds.
- **Out:** `M/planet/map/dunes/v001/` (written 18 Dec 07:28 UTC, 36 MB): each kind’s heights and masks, `meta.json` with every formula of the read, and `fixtures.json`. That file holds 235 exact read-back points: 58 inside a period, 16 across the wrap, 18 on hex vertices and edges, 12 neighbour pairs with differing wind and 128 in two overlapping windows, whose 15 shared positions agree exactly.
- **Check:** `test_dunes.py`, 8 pass, fixtures included. Measured: lee faces 31 to 34° at the 99th percentile, stoss about 10°, the barchan field 81% bare, draa 1.9 to 2.1 km apart. Read back, the slope stays under 33.2° at the 99th percentile in views of 100 m, 1 km and 10 km (`M/planet/work/dunes-sheet-3/`).
- **Time** per kind: barchans 17 s; the other six 12 to 16 minutes each (732 to 974 s).
- **Failed, fixed:**
  - Werner run per window from the window’s own sand (`near.py`, `landform.py`’s first draft) gives seams between tiles, and the site cannot run it while the camera descends (site-planet’s ask, 18 Dec 05:11). Hence the torus per kind, read by position.
  - The slab model leaves the stoss near 22° (Momiji and others, 2000), so a stoss ramp lays it at 10°.
- **Faults left** (for dunes v002): 100 m views soft, faint creases along the wind on the stoss, half-sunk ghost dunes at hex seams in sparse barchan fields, star arms short. No photograph beside them yet.
- **Draa from orbit** (`draa.py`, `test_draa.py`, recipe `dunes.json` `draa`, 18 Dec): the tori’s draa, hex-tiled at 9 to 10 km, read as speckle from 400 km (`M/planet/work/dunes-sheet-3/mixed-400km.png`), where the Namib’s linear draa run 100 km and more. The draa are now phasor noise on the sphere (Tricard and others, 2019): kernels on a 3D lattice about the sphere, each window longer along the stripes (7 km linear, 6 km crescentic) than across (2.4 and 3 km), the phase’s stripes across the local drift (crescentic), along it (linear) or three crossing at 60° (star). Ridges run on for tens of km and fork where two meet; wavelength 2 to 2.5 km by supply ± 15 % at 60 km; heights by kind (linear 120 m, crescentic 110 m, star 250 m × the profile) × the kinds’ draa weights, so where the sand is shallow there are none. Read coarser than 0.35 to 0.6 of a wavelength they fade to their mean height and corridor share. A pure function of direction, no chart. `dunes_at(..., draa=)` reads them in place of the tori’s and the small dunes ride on them as before; `dunefield.field_at` passes them when `draa.method` is `phasor`. Sheets: `M/planet/work/draa-sheet-2/` (the draa alone), `M/planet/work/dunefield-sheet-2/` (the whole field at 400 km, 10 km, 1 km and 100 m). Tests: `test_draa.py` 9 pass (position only, spacing, slopes under 32° at P99, linear ridges correlated along the drift, the far mean), `test_dunefield.py` and `test_dunes.py` 21 pass.
- **The whole planet** (`dunefield.py`, `test_dunefield.py`, recipe `dunes.json` `dunefield`): the dunes anywhere, as a pure function of the unit direction. Within `landKm` (2,000 km) of the region’s centre they are dunes v001’s on the heartland chart, sample for sample. Elsewhere each cube face has its own azimuthal equidistant chart. On a face chart each hex corner’s offset is taken to ground metres by the chart’s inverse Jacobian (closed form) before it is turned to the true bearing, so the dunes are neither stretched nor turned wrong: at an erg 8,857 km away (39.72 N 145.88 E, chart stretch 1.14) the crests are 149 m apart against the Dune Sea’s 148, and the slip faces face 83.5° against a drift of 86.1°. Charts cross over `bandKm` (6 km) by `dunes_at`’s own soft maximum, so a seam reads as dunes crossing. The map’s inputs cross between faces over one 4096 texel each side of a cube edge, so the bearing never steps there. `erg_relief_at` keeps `landform.erg_relief`’s contract (`'draa'` at L1, `'dunes'` the rest). Reads take 2 to 4 s a million samples, inputs included; the sheet is `M/planet/work/dunefield-sheet-1/`. Faults: the heartland keeps v001’s unconverted bearing, up to 16° off true north at 2,000 km. Map r4096h’s two seasonal winds agree almost everywhere off the heartland (RDP/DP 0.969 at the median), so 99% of far ergs are transverse. Its sand piles 300 to 1,100 m deep in single texels along some cube edges, as at 37.4 N 49.9 E. `landform.py` reads it (recipe `areas.erg.dunefield`): an L1 tile holds the draa at the level's nominal 250.8 m, a window adds the dunes at its own cell less that draa, and the sand is added over the map's ground, never below it. A living sand sea buries its wadis (`areas.flats.numbers.wadi.buriedBy`: none where the erg's weight and the sand's cover are both high); before, the level's wash lines ran across the dunes. Looks: `M/planet/work/erg-dunefield-{1,2}/look.jpg` (the Dune Sea at 20 km and 2 km, a draa field at 4 km). An erg block now peaks at about 800 MB (two kinds of tori loaded, 56 MB each, and the inputs).

### 9. Colour from the land’s texture sets

- **Tool:** `python albedo.py <planet.json> [--surfaces <surfaces.json>] [--write]`, then `python render_orbit.py <recipe> <map dir> <out.png> --shot <name> [--stage albedo|sun|air] [--aux] [--cache <dir>]`.
- **In:** the surfaces lane’s measured palette and rock column (`surfaces.json` `rockColumn.palette` and `.beds`: the linear means its graded texture sets are brought to) and the varnish colour; the sky lane’s `sky.json` and code (`scripts/houdini/world/sky/atmosphere.py`, `camera.py`).
- **Out:** `orbit.albedo`, a linear colour per ground kind by one written rule each, with `orbit.albedo.fromLand` recording the source and the values before. Then frames from orbit through the land’s own camera.
- **Check:** measure the land’s pixels (picked by `--aux`) against the heartland’s frames: linear red over blue, saturation and hue. On the canon shot R/B is 2.52, saturation 0.60 and hue 59; on the disc, 2.44, 0.59 and 57. The heartland’s frames measure 2.0 to 2.9, 0.50 to 0.66 and 58 to 64.
- **Time:** a 480 px frame in 2 to 7 s, where it took 5 minutes before. The albedo map takes a minute and a half at 4,096 a face, and `--cache` keeps it between frames that change only the light. In the v002 run a 960 × 540 frame took 118 to 139 s and the 3840 × 2160 canon 127 s.
- **Failed, fixed, in order:**
  - On 17 December the frames were tuned beside the Blue Marble’s Sahara. The owner: “Look at pictures of tatooine not earth lol.”
  - A palette fitted to the films’ colours came out pink and mauve. The owner, 18 December: Tatooine is warm tan, ochre and pale sand, and orbit must take its colour from the same sets as the land.
  - With the sets in, it was still pink. `--stage` found the cause in the air, not the albedo. The albedo alone measures hue 71, with the suns 60, with the whole air 29 to 48. The molecules’ haze and the ozone’s Chappuis band make the salmon, the same as the Apollo 17 photograph of the Sahara. The fix: the land’s own sky, spectral, with forward-scattered skylight; exposure metered as the land’s; and `orbit.camera.hazeOff` 0.7, which takes that share of the molecules’ haze off the ground as NASA’s true-colour imagery does. The limb keeps its haze.
- **Left:** the sand a touch more orange and darker than the heartland’s; the Chott still map v002’s hard oval (v003 lays it by the basin’s contour).

### 10. The full stack on any tile

- **Tool:** `python tile.py make --lat --lon [--size-km 4] [--cell 4] --out DIR`, `tile.py check DIR`, `tile.py preview DIR`, `tile.py demo`; `tile_usd.py build DIR` and `verify DIR`; `test_tile.py`.
- **The stack, each layer from the lane that owns it:**
  - **ground:** `landform.py` (step 7), written in the land lane’s tile folder form (row 0 north, one `.npy` a field, `meta.json`);
  - **wear:** the wear lane’s `landwear.wear_tile`, with the local sand-moving wind as `toward`;
  - **physics:** the physics lane’s `tile_physics.physics_layer`, giving a ground class per cell and the class’s friction, sinkage and dust;
  - **placement:** the placement lane’s `tile_layer.layer`, its anchors on a 1 km lattice fixed to the chart, then its own `tile_usd.py`;
  - **usd:** this folder’s `tile_usd.py` writes `ground.usdc` (one mesh, the masks, wear and ground class as vertex primvars) and `tile.usd`, which binds the land to `/World/Looks/land_mouth` from the surfaces lane’s binding layer;
  - **check** and **preview.**
- **Seams:** the ground, wear and physics are made in windows of 1,000 cells every 500 cells of the chart, each widened by a halo and cut back, and blended under tents. Two tiles of one chart then agree at every shared sample (`test_tile.py` compares whole overlaps). Windows are cached, so a block of tiles costs about four windows a tile.
- **Check:** `tile.py check` refuses a missing layer, a NaN, land unbound or bound to an untextured look, and rock without instances. `tile_usd.py verify` checks every primvar, the extents and every instancer.
- **Done** (`M/planet/work/tile-demo/`, `demo.json`, `sheet.png`): one 4 km tile at 4 m in each of the seven areas, nine windows each, and all seven pass the check. Seconds per tile:

  | layer | ground | wear | physics | placement | USD |
  | --- | --- | --- | --- | --- | --- |
  | fastest to slowest of the seven | 148 to 423 | 75 to 306 | 11 to 47 | 2 to 52 | 2 to 10 |

  The canyons tile carries 2.1 million stones and 1.35 million plants. The flats tile carries none: the check passes because it asks for instances only where there is rock. That is a gap.
- **By hand:** the lanes are imported from their own worktrees (`TAT_WEAR_DIR`, `TAT_PHYSICS_DIR`, `TAT_PLACEMENT_DIR` override the defaults), and the surfaces binding is `M/surfaces/binding_mouth-v3.usd`.
- **Since bd8440bef3:** `tile.py` calls `landform.make_window`, which now reads the position-stable levels, so its ground agrees with a site that reads v003 by position. Its tent blend of windows stays, for the local work (talus, masks, wear) near a window’s edge. Not yet re-measured in `tile-demo`.

### 11. Staged publication: map v003

Four stages, each before the next. A consumer can build against the first before the last exists.

1. **The schema: done** (draft, 18 Dec 08:12 UTC): `M/planet/map/v003-schema.md`.
   - It uses the same sphere, datum and cube as v002. Levels 0 to 7 cover every face (level 7 is 32,768 a face, about 251 m); 8 to 10 only where a hand-made source is finer.
   - Each 256 × 256 tile has `h.bin` (height) and seven RGBA PNGs: `m` (rock, sand, salt, gravel), `n` (talus, pavement, silt, deposit), `v` (varnish, fresh, ledge, flow), `w` (the two seasonal winds `dunes_at` reads), `a` (linear albedo and the area id), `e` (wear and the physics class) and `x` (sand depth, stones, boulders, plants).
   - A coarser level is the 2 × 2 box mean of the finer one (albedo in linear light); an area id takes the most common of the four.
   - Region v002 and the place windows are truth where they reach, blended over 3 km.
   - Open: mgr-ground asks that the physics codes be stored as id + 1, with 0 for missing, and never interpolated or averaged (NEWS, 18 Dec 07:32).
2. **A small joined sample: done** (18 Dec): `M/planet/map/v003-sample/` (`meta.json`, `coverage.json`, `tiles/`), made by `python publish_v003.py sample --stage generate|region|publish`, then `publish_v003.py check`. Each stage runs as one process under the lane’s 700 MB cap (`M/planet/work/tools/capped.py`).
   - **What it holds:** level 7 is a 4 × 4 block on face 0 (ti 74 to 77, tj 110 to 113; Mos Eisley is in 75, 112) with region v002 set in, plus a pair across the face 4 / face 0 edge at 45° W, 9.6° N, in mesas country. Level 6 is the block’s 2 × 2. There is no level 5: the block is aligned to 2, not 4, so that the region lies whole inside it. That makes 22 tiles and 9.3 MB. The previews are `M/planet/work/v003-sample/preview.png`, `preview-region.png` and `preview-edge.png`.
   - **How the channels are made:** each level-7 tile is one `landform.face_tile` with a halo of 2. Wind and sand depth are the 2 km fields, read bilinearly. Albedo mixes the recipe’s `orbit.albedo` kinds by the ground fractions. The physics class is tat-physics’ own `physics_layer`. Wear and the placement densities follow rules written in the module’s docstring. Region v002 gives its 4 m mean over each cell, blended over 3 km.
   - **Times:** 1.9 to 10.3 s a tile to generate (67 s for all 18) and 0.2 s a tile to publish. The region box means take 13 s. The highest peak is 668 MB, while generating.
   - **Check passes:** all 176 files hash, decode and coarsen by the rules. The 24 joins within the face and the one across the face edge each differ no more than adjacent samples inside the tiles do. The sand’s albedo has R/B of at least 1.82 and its hue runs 27 to 39°.
   - **Albedo per area,** as R/B and saturation: erg 2.15 and 0.53, flats 2.09 and 0.52, jundland 2.01 and 0.50, mesas 1.97 and 0.49, canyons 1.94 and 0.48, chott 1.81 and 0.45. The heartland grade is 2.3 and 0.54, so the land’s sets run a little less red.
   - **Missing:**
     - **Failed, fixed:** region v002 did not sit on map v002. At the region’s edge it stood a median 176 m and up to 693 m off the generated land, and the 3 km blend left steps between adjacent samples of P95 44 m and ramps of up to 37°. Now the levels stand on the map moved to the region (`landform.region_context`, recipe `areas.levels.regionContext`): on a 500 m grid in the region’s chart, the region’s 2 km means less the map’s heights inside it, each edge cell’s difference carried out and faded over 30 km as backdrop does. Remade (`M/planet/map/v003-sample`, the first in `v003-sample-r1`): off the generated land at the edge a median 25.6 m (P95 87 m, max 189 m), and after the 3 km blend, steps of 4.3 m median and 31 m P95, the generated land’s own (3.9 and 36 m). Its kinds then still ended in straight lines at its edge (its dark plateau against the erg to its north). Now the region’s own ground goes on round it (recipe `areas.fromRegion`): its eleven masks at 2 km, read as the areas (rock, ledge and talus jundland, salt the chott, sand the erg only where it stands in dunes, its height spreading 2 to 6 m over 500 m, else the flats as a sand sheet: region v002’s sand spreads 0.1 to 0.7 m), carried out and faded into the map’s areas over 15 km, and its ground shares into finish’s over 8 km. Remade again (`M/planet/map/v003-sample`; the previous in `v003-sample-r2`): off the generated land at the edge a median 3.2 m (P95 18 m), after the set-in 1.0 m (P95 6.5 m). The plateau’s colour now fades out over about 8 km. It is still square, because the region’s plateau fills its own rectangle to the edge; that is the land lane’s region, not the join. Then (18 Dec, mgr-land 16:24) every carried field still faded by plain distance from the 56 × 80 km rectangle, so the heights’ ramp, the kinds and the ground each ended in a line parallel to its sides, and the ground’s 8 km fade stood on a grid widened only by the kinds’ 6 km, so it stopped at 7.5 km with weight 0.011 left (a step). Now each fade reads distance × exp(spread × fbm / P95) (`landform.front_scale`, recipe `front` under `fromRegion` and `regionContext`: wavelength 14 km, spread 0.9 for the kinds and ground; 40 km, 0.7 for the heights), exact at the edge, so its front lies between 0.4 and 2.5 times the blend out; every grid holds its whole stretched fade; kinds fade over 10 km, heights 30 km. The ground (8 km) is not mixed by the fade itself, which ran the region’s dark varnished plateau out over the erg as a brown stain 10 to 30 km wide: the fade plus fbm (6 km, six octaves) goes through a narrow smoothstep (`landform.ground_edge`, recipe `fromRegion.groundEdge`), so the plateau ends at a ragged edge, as a hamada meets an erg (`M/planet/work/join-1/after3-200/preview.png`). Rock walls are offsets of each drainage segment, not discs on its samples, and a mesa’s foot is read from the plain smoothed over 150 m, so its rim is no longer dashed. Before and after, 140 km at 200 m round the region: `M/planet/work/join-1/{before,after2}-200/relief.png`; test `test_region_fades_end_inside_their_grid_and_not_in_a_ruled_line`. Still FAIL at 1f8bcac82cbe (astra-orch, 18 Dec 16:44): the erg met the region's east side in a front parallel to it, full-height dunes 2 to 4 km out and cut at the region's 3 km set-in line. The sand blows east there (drift toward 95 to 110°, RDP/DP 0.9): that side is the erg's upwind margin, downwind of bare ground. Now the sand decides how far the region's kinds and ground run (`landform.drift_scale`, recipe `fromRegion.wind`): each cell of the region grid looks along its own drift (the dunes' Fryberger winds) for the region upwind (shadow) and downwind (bank); lee = RDP/DP × (shadow − bank) sets the fade's distance scale e^(−0.9 lee), so the fade runs 2.5 times farther downwind and banks close upwind, broken where lee > 0 by noise stretched 30 by 7 km along the mean drift, five octaves (streamers and bare lanes; at 20 by 2.5 km, three octaves, astra-orch 17:21 saw a comb), clipped to a factor of 3; the shadow's sides lie along the wind, not on the rectangle's diagonals, as an outward normal put them. Across the fade the map's erg is thinned to sand sheet by a further (1 − f) (`fromRegion.ergThin`), so the dunes build with the fetch and none stands at the set-in line. East of the region the dunes now grow over 15 to 25 km from a sand sheet and the plateau's edge is ragged (`M/planet/work/join-1/east-compare-3v5.png`, `full-3v5.png`); west and south unchanged; test `test_drift_scale_runs_the_fade_on_downwind_and_cuts_it_short_upwind`.
     - Wear is a 250 m derivation: the wear lane’s code gives streak and drift 0 at 250 m.
     - Sand depth is the 2 km map’s.
     - No place window is set in.
     - The first sample's heights came from a `landform.py` with uncommitted changes; the remade one's from c90830d2b9. `meta.json` records its SHA-256.
3. **The global bake. Not done yet (18 Dec).** The plan: `landform.py facetile` for every level-7 tile of the six faces, 6 × 128² = 98,304 tiles, resumable, with checksums and a ledger of retries. mgr-planet’s estimate: 24 GiB for one float32 field over the planet and 288 GiB for twelve before compression, against 622 GiB free on C:. mgr-planet’s Houdini erosion pilot (`M/notes/planet-checks/production/pilot-v001-review.md`) ran HeightField Erode for 15 iterations on two cases of 448² cells at 250 m: a face 0/5 seam and a remote sand-to-rock edge. The erosion took 24.2 s on the seam case and 195.5 s on the sand-to-rock case, and the whole job 4.1 minutes, with 1.7 GB at most. It has one shared domain per case, no tiled closure and no full catchment.
   - **The driver: built, proved on 30 tiles (18 Dec).** `bake_v003.py` makes each level-7 tile exactly as `publish_v003.py` makes a sample tile. Region v002 is set in by position from one patch, made once (`prep-region`: the box's six tiles generated and the region's means, 75 s, peak 926 MB). `run` cuts its tiles into batches along rows. Each batch is one worker process under `capped.py`, so each next tile finds six of its nine L1 tiles already built. Every tile is written as temporaries and renamed into place. Then a line in `M/planet/map/v003-bake/ledger.jsonl` records each file's SHA-256, the seconds, the peak and the pin: the SHA-256 of `landform.py` and of the recipe. A tile that fails is retried alone, at most twice, under the same cap. A level-6 tile is made when its four children are done, and so on up. The bake runs from `snapshot`, a commit's code extracted with `git archive`: the first proof run's rerun refused to start, because `landform.py` had changed in the worktree between the two runs.
     - **The proof** (commit 634d772017, 2 workers at 1000 MB each): 8 tiles round the heartland (face 0, ti 74 to 77, tj 112 and 113), killed after 5. The rerun skipped those 5, made the other 3 in 26 s, and left the 40 files already written byte for byte unchanged. Tiles 0/112_75 (in the region) and 0/112_77, made again alone in new processes, are byte-equal to the ones made inside their batches. Then a pair across the face 4 / face 0 edge (4/83_127 and 0/83_0) and two tiles on face 2 (40_60 and 40_61).
     - **Times and memory:** `plan --sample 6` added a row of three tiles on each face, so 30 tiles are timed. A tile takes 14 to 22 s when it starts a batch (its nine L1 tiles are built), 18.3 s on average. It takes 2.0 to 4.6 s after that, 3.1 s on average. A worker starts in 0.4 s and a level-6 tile takes 0.15 s. Workers peaked at 507 to 815 MB.
     - **The estimate for the whole planet** (`plan`, batches of 32): 98 worker-hours and 256 CPU-hours, since each worker runs four numba threads. With 3 workers that is 34 hours (1.4 days); with 2 it is 50 hours. The disk needed is 63 GB (499 kB a level-7 tile) and the ledger is 199 MB. 3 workers at 1000 MB need 3 GB, more than the 2 GiB a lane may hold now.
     - **Verify** (`verify.json`): all 256 files of the 32 tiles hash and decode, and the two level-6 tiles are their children coarsened by the rules. `publish_v003`'s join test was run on 23 joins within a face and one across the face 4 / face 0 edge. Heights join like adjacent samples inside a tile: P95 37.4 m against 36.5 m round the heartland, 98.5 m against 101.5 m across the face edge. Each flagged join was checked by making a tile again with a halo of 8. The halo equals the neighbours' published cores within half a codec step, with the same area id on every sample, so the tiles join exactly. What the test flags is the land's own:
       - Ledge at 0/112_74 and 0/113_74 is region v002's edge. The tiles equal the set-in patch there, and the patch, one array with no tile line, has the same step (mean 0.055). `verify` lists it as `setInEdge`.
       - On face 2 (tiles 64_100 to 64_102), the area id changes across the two joins on 10.4% of samples, against 0.4 to 3.3% at one to eleven samples away. This is not a tile line. At this pin, area borders follow map v002's 2 km grid everywhere: across map lines inside the tiles the area changes 1.8 to 4.5 times as often as across other columns. Over the 30 tiles, area is the only channel that does this (1.78 times). Every tile edge is also a map line. The warp in *Area borders off the map's grid* above fixes it: at 8b5a5f1f6f, map lines are 0.95 to 1.30 times other columns, and the 64_101|64_102 join changes on 4.7% of rows.
       - Sand and gravel on faces 3 and 5 are flagged at about twice the inside P95. They are the land's. At 3/33_87|33_88 a cluster of wind streaks thins out near the edge: among the pair's 511 column boundaries the join ranks 0.93, and columns inside 33_87 step twice as much. At 5/35_31|35_32 the ground is rough on both sides: columns 251 to 258 are within 7% of the join. At 3/33_86|33_87 the steps fall smoothly through the join. Reading every blended L1 field from either tile alone, or doubling the L1 apron, changes none of them.
       - **A local join test** (`M/planet/work/task-d/joincheck.py`, astra-orch 22:14) compares each join, channel by channel, with the 64 column boundaries within 32 cells of it, not with the whole tile. A join fails only when its mean step exceeds 1.5 times their P95 and also that P95 plus one codec step. On the 30 reference tiles it fails two joins: the face-2 area above, and silt at 0/112_75|112_76. The silt is a chott margin running along the edge; it is in landform's own ground, and unchanged when every L1 field is read from either tile. The record, with every flagged join classified: `M/planet/work/v003-ref30/CONTROL.md`.
       - **The join test's second half, and its controls** (astra-orch 22:39). For a continuous channel the test also takes the median signed step across each boundary; the join's distance from the local median must pass the same rule. A one-tile offset moves every row's step by the offset, which rough ground hides from the mean step: a 5 m height offset in erg passed the first test and fails this one. Failures injected into copies of four passing joins (two erg, two flats) are caught as follows: height offsets from 0.25 m on flats and 2 to 5 m in erg; sand shares from 0.005; area relabelled on 5 % of a join's rows. Smooth ramps over a tile never fail (0 of 8). On the real joins the second half adds no flag. Region v002's set-in edges, measured as lines by the same test, pass on every channel. The revised land at `8b5a5f1f6f` (30 tiles): verify keeps 5 findings, and the face-2 area finding is gone with province_warp. The join test keeps only the silt chott margin. Against the 634d772017 reference, 130 of 240 files are equal, so that land needs its own reference.
       - **Cube edges and corners** (astra-orch 23:37, 19 Dec). The revised land was made on 78 tiles chosen for the cube: two pairs at the middle of each of the 12 edges, the three tiles at each of the 8 corners, and the face 4 / face 0 edge from tj 78 to 88. A drain stopped the run at 65 tiles. The resume recorded the hashes of those 65 first, found them unchanged afterwards, and made the other 13. Each of the 51 pairs across a cube edge is read along both faces' own axes (`M/planet/work/task-d/edgecheck.py`) and judged by the same local test. Height passes on all 51 (its largest offset is 6.6 m, against 8.7 m among the boundaries nearby), and so does wind. Sand depth fails on 9 of the 12 edges and at 2 of the 8 corners. Albedo, which is mixed from the sand's depth, fails with it on 5 pairs, and area fails on 2 pairs, where the map's province disagrees across the edge. The sand's fault is in the 2 km map. The tiles read `r4096h/sand.npy` on one face only, and that field disagrees across every cube edge: by up to 2 km of depth on the face 1 / face 2 edge, against at most 98 m between adjacent lines inside a face (`task-d/sandedge.py`). Until the sand field is continuous across faces, the bake does not meet its edge condition. The record: `M/planet/work/v003-ref30/EDGES-78.md`.
4. **The pointer. Not done yet (18 Dec).** `current.json` moves to v003 only when `coverage.json` counts every level 0 to 7 tile on every face and no tile holds a NaN or an unset sample. mgr-planet audits the coverage and the seams on its own.

### 12. Frames at four heights, beside photographs

**Not done yet (18 Dec).**

- **Done so far:**
  - frames of map v002 from orbit (`M/renders/2026-12-17-planet-orbit/` and `-orbit-b/`);
  - the colour pass (`M/planet/work/colour-2/final-sheet.png`, beside heartland frames);
  - the dunes sheet at 100 m, 1 km, 10 km and 400 km (`M/planet/work/dunes-sheet-3/`), with no photograph beside it.
- **The plan:**
  - Make each area, and the ergs above all, at 400 km, 10 km, 1 km and 100 m: `render_orbit.py` for the first two, and the stage with `tile.usd` and the sky, through the queue, for the last two.
  - Set each frame beside photographs of its references. For the ergs those are the Namib, the Rub’ al Khali, the Grand Erg Oriental and the Algodones (`M/FINISH.md`).
  - Measure each pair: red over blue, saturation and hue on the land; crest spacing by FFT; the slope histogram.
  - Ten random spots and every area at ground level, scored like the heartland. The owner judges.

### 13. Desktop-to-site parity

- **Done:**
  - v002’s tiles on the site match the producer’s bytes (step 5);
  - the site’s draft reads heights across cube faces to within 0.0017 m on 46,080 edge probes (`M/notes/planet-checks/continuity/README.md`);
  - the dunes come with 235 fixtures for the site’s port of `dunes_at` (step 8).
- **Not done yet (18 Dec):**
  - The homestead join (P2a): two overlapping 1 m windows in one transition, compared in full (heights and masks) at the same positions with stated tolerances. It is on mgr-land’s grid (NEWS, 18 Dec 06:55): 4 m over east −1,000 to 7,000 m and north −7,600 to 400 m, a 1 m cut, a 64 m transition.
  - One ground frame per area on the site against Houdini’s.
  - Ten random spots (`M/notes/parity.md`).

## Desktop-to-site parity: the rules

What Tatooine learnt, so the next planet keeps it from the first day:

- **Every value is a pure function of position.**
  - Anything that drains is made on tiles fixed to the cube’s grid, with aprons, and read under tents.
  - The dunes are read from published tori by chart position.
  - Placement takes its seed from the tile’s corner and its anchors from a lattice fixed to the chart.
  - What breaks it: a coarse context per window, a simulation seeded from a window’s own data, a lattice anchored to the window.
- **The same tiles.** The site streams the published tiles through web-port’s export and reads them in a worker. It never makes its own copy of the map.
- **The same formulas, written for a shader.** `dunes_at`’s hex read is written one point at a time, as a shader would run it. Mip levels are box means uploaded explicitly, because a GPU’s own may not be.
- **Fixtures published with every artefact:** inputs, outputs and the raw reads at points inside, across wraps, on seams and in overlaps.
- **Stated tolerances.** mgr-planet’s checks use these: a height within one encoded step (0.1 m) plus 0.001 m; a mask within one code; wind within 0.25 m/s; categorical ids (area, province, physics class) nearest only, never interpolated.
- **Face edges** are where a level may step. Publish what a reader needs to cross them, and test the twelve edges and eight corners.

## Reuse boundaries

### Planet-agnostic: take as they are

- the sphere and the cube: `geo.py`, `cube.py`, `noise.py`, `manifest.py`;
- the causes and the map: `causes.py`, `make_map.py`, `refine.py`, `near.py`, `publish.py`, `preview.py`, `variants.py`;
- places: `places.py`;
- the horizon: `backdrop.py`, `backdrop_usd.py`;
- the engines: `landform.py`’s families and levels, and `dunes.py`’s `werner` and `dunes_at`;
- the stack: `tile.py`’s order and blend, and `tile_usd.py`;
- the frames: `render_orbit.py`, and the rule of `albedo.py`: the colour from the land’s own sets.

### Tatooine’s recipe: copy the shape, not the numbers

`scripts/houdini/world/recipes/tatooine/planet.json` (body, region, anchors, places, map, refine, near, publish, orbit and areas), `dunes.json`, `wind.json` and `sky.json`, with `M/planet/canon.md` and `M/planet/places.json`. A planet whose ground is not bedded rock, ranges or soft ground (Hoth’s ice, Kamino’s sea) needs a new family in `landform.py`, not a new area alone ([what worlds share](shared-between-worlds.md)).

### Other lanes’: call them, never copy them

| what | its owner | the interface |
| --- | --- | --- |
| the hand-made region and place windows, the tile folder form, the bedded-rock method | the land lane | `M/land/region/vNNN/` (tiles row 0 north), `scripts/houdini/tatooine/` |
| the land material and its binding | the surfaces lane | `/World/Looks/land_mouth`; `M/surfaces/binding_mouth-v3.usd`; `surfaces.json` |
| wear | the wear lane | `landwear.wear_tile(height, masks, x0, z0, cell, toward)` on `claude/tatooine-weathering` (NEWS, 18 Dec 04:29) |
| physics | the physics lane | `tile_physics.physics_layer(heights, cell_m, masks)` on `claude/tatooine-physics` (NEWS, 18 Dec 04:05); classes from `M/physics/sinkage.json` |
| placement | the placement lane | `tile_layer.layer(H, masks, x0, z0, cell, anchors)` and its `tile_usd.py` on `claude/tatooine-placement-2` (NEWS, 18 Dec 05:10) |
| the suns, the air, the camera | the sky lane | `scripts/houdini/world/sky/atmosphere.py`, `camera.py`, `recipes/<planet>/sky.json` |
| bending the land onto the sphere | the stage | the stage’s `sphere.py`; give it flat land in the chart, never pre-bent |
| the site’s stream and port | web-port, site-planet | `M/web/manifest.json`, `M/notes/site-contract.md`, draft #3461 |

### Still tied to Tatooine in code

Fix these before the next planet ([make another world](make-another-world.md#2-make-the-tools-serve-a-second-world), step 2):

- `landform.py` and `dunes.py` default to `recipes/tatooine/`.
- `landform.py`, `tile.py` and `tile_usd.py` write the master folder in (`MASTER`).
- `tile.py` names the other lanes’ worktrees, the heartland’s anchor (33.6, 8.0) and the demo’s spots.
- `albedo.py` names the surfaces lane’s worktree, and its rule per kind names Tatooine’s palette entries.

## Measured times, all in one place

On the desktop (16 cores, numba, no graphics card for these), 17 and 18 December:

| step | size | time |
| --- | --- | --- |
| the map by causes | 2048 a face | 449.5 s (16 to 18 minutes in earlier runs) |
| the region set in | 4096 a face | 78.6 s |
| the 125 m ring | 2,560² | 216 s |
| publication | 2,198 tiles, 360 MB | 154.7 s |
| the whole v002 run | map to frames | 28.5 minutes, 40.7 GB at most, 8.7 minutes’ wait in the queue |
| a frame from orbit | 480 px / 960 × 540 / 3840 × 2160 | 2 to 7 s / 118 to 139 s / 127 s |
| a landform window (first draft) | 120 km at 250 m / 4 km at 4 m | 1.5 to 28 s / 4 to 36 s |
| a dune torus | per kind | 17 s to 974 s |
| a 4 km tile at 4 m, full stack | per area | about 4 to 13 minutes (the sum of the layers above) |
| Houdini erosion pilot (mgr-planet) | 2 cases of 448² at 250 m | 24.2 s and 195.5 s of erosion; 4.1 minutes in all |

## What is not done yet (18 Dec)

In the order they are wanted:

1. Area landforms to the bar, with the position-stable levels committed (step 7).
2. The homestead join’s two overlapping 1 m windows with tolerances (step 13).
3. Map v003: the small joined sample, then the global bake, then the pointer (step 11).
4. Backdrop v002 from the landform levels.
5. Frames at four heights beside photographs, ten random spots and every area at ground level (step 12).
6. Dunes v002: the faults in step 8.

When one is done, its step here takes the result, the time and the proof, and loses its mark.
