# The planet

Part of [making a world](README.md). Held by `tat-planet`, who writes it as the work is done.

How a whole planet is made at its real size, true to its research, by causes and not painted. Tatooine is the first; the second planet is made from a recipe of its own and these steps alone. Written as the work is done by the planet lane (`tat-planet`); what changed and why is dated in the log at the foot.

## What goes in

- **The research**: a dated note, `docs/research/<date>-<planet>-the-planet.md`. Every fact has a link and is marked film, canon, legends, real place or our own choice. For Tatooine: `docs/research/2026-12-17-tatooine-the-planet.md`.
- **The recipe**: `scripts/houdini/world/recipes/<planet>/planet.json`. It holds every number. The tools hold none, so a second planet is a second recipe. Its parts:
  - `body`: radius, gravity, day, year, tilt, water;
  - `suns` and `moons`;
  - `region`: where the land lane's region (24,576 m a side) sits, its centre's latitude and longitude;
  - `anchors` and `places`: every named place, given by region metres, or by a bearing and distance from an anchor, or as an area (two radii and a bearing);
  - `map`: the size of each cause (below);
  - `orbit`: the albedo from orbit, the air, and the shots.

## The tool

All are in `scripts/houdini/world/planet/`. They are plain Python with numpy and numba, so the same files run in Houdini's `hython` or in the lane's own Python (`C:\Users\tilak\houdini-terrain\venv\Scripts\python.exe`).

| file | what it does |
| --- | --- |
| `geo.py` | Sphere geometry: great-circle walks, the region's map (azimuthal equidistant about its centre, x east, z true north), ellipses on the ground. Tested by `test_geo.py`. |
| `places.py` | Recipe → `planet/places.json` in the shared folder: each place's latitude, longitude, region metres, and which areas it falls inside (the check against the sources). |
| `cube.py` | The six faces: the same faces, orientation and equi-angular map as Astra's engine (`src/astra/planet/cubeface.js`). Each sample's eight neighbours, across face edges too. The site's latitude and longitude (`src/lib/land/flight/sphere.js`). |
| `noise.py` | Gradient noise read at unit directions, so it has no seam where faces meet. |
| `causes.py` | The causes, on the whole planet at once (below). |
| `make_map.py` | The causes in order: recipe → one `.npy` a field and `meta.json`. |
| `preview.py` | A flat look at the map: provinces, hillshade, the places. For the form only. |
| `refine.py` | The map brought to its final size (4096 samples a face, about 2 km), with relief by province, and the land lane's region set in (below). |
| `near.py` | The ground round the region at 125 m: a window of cube face 0 at 65,536 samples a face, 321 km a side, made by causes, with the region set in (below). |
| `publish.py` | The map as the others read it: a new `planet/map/vNNN/` with the fields, the tiles for the engine and `heights.json`, then `current.json` swapped to it. |
| `render_orbit.py` | The planet from orbit, for judging beside a photograph. It develops through the lane's one camera (`scripts/houdini/world/sky/camera.py`) and writes a .jpg copy beside each frame. |
| `variants.py` | One recipe with its knobs turned: each variant's map and frame, and one sheet ([making planets different](making-planets-different.md)). |

```
python scripts/houdini/world/planet/places.py   scripts/houdini/world/recipes/tatooine/planet.json C:/Users/tilak/tatooine-master/planet/places.json
python scripts/houdini/world/planet/make_map.py scripts/houdini/world/recipes/tatooine/planet.json <out dir> --n 2048
python scripts/houdini/world/planet/refine.py   scripts/houdini/world/recipes/tatooine/planet.json <2048 map dir> <region dir> <out dir> --n 4096
python scripts/houdini/world/planet/near.py     scripts/houdini/world/recipes/tatooine/planet.json <4096 map dir> <region dir> <out dir>
python scripts/houdini/world/planet/publish.py  scripts/houdini/world/recipes/tatooine/planet.json <4096 map dir> <near dir> C:/Users/tilak/tatooine-master/planet/map
python scripts/houdini/world/planet/render_orbit.py scripts/houdini/world/recipes/tatooine/planet.json <map dir> <out.png> --shot disc
```

Every one runs through the desktop's queue (`C:\houdini-space\QUEUE.md`, `take_place.py ... solve --memory 64`). The orbit renderer at 4096 needs more than the default 40 GB.

## Places the sources fix, and the causes do the rest

The causes alone put an erg wherever an old sea floor met a falling wind. Around the region that was everywhere for 500 km, the Great Chott included. So the recipe's `shapes` can also hold what the sources say a place is:

- `sandM`: an erg the sources place there. Its floor of sand is held to at least that depth inside the stated edge; the winds add the rest and shape it. The Dune Sea has 60 m with a nearly crisp edge (`ragged` 0.06), so its south edge stays 10.6 km north of the region's centre, as the corrections ask.
- `sandMaxM`: ground the sources say is rock or flat (the Jundland, the Great Mesra Plateau). Sand is held to that depth inside the edge, and the wind's sand fades back in beyond it.
- `salt`: a salt flat the sources name (the Great Chott). Its floor is salt, whatever depth the causes gave its basin.

On 17 December the Dune Sea's ellipse was fitted by least squares to the corrections. Its edge passes just north of the Grand Arena. The palace stands just inside, at 0.96 of the radius. The pit, the krayt skeleton and the escape pod are inside. Beggar's Canyon, Mos Espa and the Needles are outside. The result is a centre 28.5 km east and 154 km north of the region, radii 420 by 138 km, the long axis on 118°. The Jundland became a band 200 by 64 km along the Dune Sea's south-west edge. It runs from the canyon mouth and Ben Kenobi's cave at its south-east end to Ben Kenobi's home at its north-west end. The Needles moved to 60 km from Mos Eisley on 300°, so they stand in the Jundland. The Great Mesra Plateau (canon name, our extent) is a new area. It reaches from the Dune Sea's edge 160 km south and holds Mos Eisley, Anchorhead and Bestine.

## One sphere, one datum

The planet, the region and every land tile are one sphere (`FINISH.md`, "The sphere"): radius 5,232.5 km, anchored at 33.6 N, 8.0 E. The land's tiles use the azimuthal equidistant chart about the anchor, x east and z true north, in metres of arc. Heights are radial, in metres over the sphere.

- `refine.py` moves the whole planet so that its datum is the region's. The region's heights go in unchanged, and so do those of any tile on the region's datum. On v002 the planet moved by +240 m. Before that, the region was lifted by the datum instead, and its heights were not the land lane's.
- `meta.json` (`sphere`) and the published `heights.json` record the radius, the anchor and the chart.
- The planet and the 125 m window are cube-sphere grids, not that chart. Both give radial heights over the same datum. At the region's centre the published tiles read 47 m at 32 km and 63 m at 125 m, the region's own height there.

## The ground near the region (`near.py`)

At 2 km the region is 12 samples across. The ring round it, which the horizon and a low flight see, needs more. `near.py` makes it at 125 m, as a window of cube face 0 at 65,536 samples a face, aligned to 256-sample tiles (2,560 samples, 321 km a side). Its numbers are under `near` in the recipe.

1. **Read the 2 km map there**: bilinear for amounts, nearest for kinds.
2. **A seed relief by province** (`seedM`, 4 to 120 m, 5 km down to 0.3 km). It is only a seed.
3. **Stream-power incision**, five passes draining to the window's edge (`incise`: K 0.04). It cut up to 53 m on v001. Closed basins are left as flats.
4. **Beds** of 40 m with cliffs a third of each, where the map says bedded rock.
5. **Dunes by Werner's slab model** (1995): 5 m slabs on a 250 m grid turned to the wind (toward 70°, `planet/wind.json`), started from the map's depth of sand. They use 600 events a cell, a shadow at 15°, repose at 33°, and hops of 6 cells. The model ran 2 × 10⁹ events in about 3 minutes. Crests came out about 1.25 km apart, up to 315 m of sand: the scale of the megadunes a low orbit sees in the Rub al Khali. Only the dunes' relief over their local mean is added, so the 2 km map is not moved.
6. **The region set in**, as `refine.py` does at 2 km. Inside the square the height is the region's (6 m, box-filtered). Outside, the edge's difference is carried out and faded over 3 km, and the new relief fades in over the same margin. The window's own edge fades its relief out over 12 km, so it meets the 2 km map beyond it.

Measured on v002: the step between neighbours across the region's edge is 3.1 m at the median, 8.6 m at the 95th percentile and 38 m at most. Elsewhere in the window the median is 3.1 m and the 95th percentile 25 m. The seam makes no step the ground does not make anyway.

## The published map

`C:\Users\tilak\tatooine-master\planet\map\` holds the versions, and `current.json` names the newest. v001 was published at 18:20 UTC on 17 December. It is superseded the same evening: its heartland lay in an erg, and its datum was not the land's. Use v002.

- `planet/height.npy` (6, 4096, 4096) float32, and `planet/masks.npy` (6, 4096, 4096, 8) uint8;
- `near/height.npy` (2560, 2560) and `near/masks.npy`: the window, with its place on face 0 (`i0`, `j0`) in `meta.json`;
- the masks: `rock`, `sand_cover`, `salt`, `gravel`, `dunes`, `wind_east`, `wind_north` (m/s = (v − 128) × 0.25), `province`;
- `tiles/<L>/<face>/<tj>_<ti>.h.bin`, `.m.png` and `.w.png` for the engine. How the site reads them, and their sizes: [port to web](port-to-web.md);
- `meta.json` (with the seam's numbers, the sphere, and both manifests) and `heights.json`.

## The causes, in order

Each step is something that happened to the planet. Its size is a number in `map`.

1. **The old crust.** Broad swells and basins (warped noise, about 4,000 km across, `crust`). Then the recipe's `shapes`: a basin or an upland where the research puts a region (the Dune Sea, the Western Dune Sea and the Great Chott are basins; the Jundland is an upland). Then old mountain belts along great circles (`belts`), and volcanic fields (`volcanic`): hot spots that left low shields of dark basalt, as Tibesti and Haruj in the Sahara. Then the relief of every scale from about 100 km down to two samples (`dissect`), falling by 0.62 an octave, as measured land does (a Hurst exponent near 0.7): a few hundred metres on uplands, ranges and high ground, tens on the low plains. All of it is divided by the gravity (`body.gravityG`): a crust holds relief as 1/g.
2. **The old sea.** Water filled the lowest `sea.pastShare` of the planet (38% for Tatooine: canon says it had oceans). Its floor took sediment and flattened (`floorKeep`, `sedimentKm`). Its shores cut benches at the high stand and at a later, lower one (`laterShare`).
3. **The wet past.** Rivers drained the land above the sea into it. They cut by stream power, dh = −K·A^m·S^n, for a few passes (`rivers`). Each pass fills the depressions first (a priority flood, with the old sea as the outlet), then routes water by steepest descent over the eight neighbours.
4. **The rock beds.** Where the crust is bedded rock (the uplands, and high ground away from the belts), it weathered into steps of `beds.thicknessM`, each with a cliff for `cliffShare` of its height, the beds tilted gently. These are the cuestas, mesas and escarpments of a plateau.
5. **The drying.** The seas went. What water was left gathered in the lowest closed basins: every depression is filled again (no sea now), and a basin deeper than `pans.basinDepthM` holds a flat salt pan in its lowest `panDepthM`.
6. **The winds.** A dry world's three cells by latitude. The Hadley cell reaches `wind.belts.edge`: 32° for Tatooine, a little wider than Earth's 30°. It was 36° (dry air sheds heat fast), but that put the region, at 33.6° N, in the trades, blowing its sand the opposite way to the region as built (from 250°); at 32° the region and Jabba's palace both lie in the westerlies and the two agree. Easterlies run inside it and westerlies beyond. There are two seasons, the belts shifted by `seasonShiftDeg` with the tilt, and stationary waves (`waveMS`) for the highs and lows that land holds in place. The land steers the wind: it turns along a rising slope rather than climbing it.
7. **The sand.** The old sea floors and the big river beds feed it (`sand.fromSeaFloor`, `fromRivers`). The wind carries it hop by hop to the downwind neighbours. Where it carries more than its capacity (speed³ over a threshold, less in basins: `trap`), the sand settles. Where it carries less, it lifts more. An erg forms where the capacity falls, as in Wilson's account of the Sahara's ergs. Its edge thins out as sand sheets over `sheetKm`. The dune kind comes from the two seasons' winds (Fryberger's RDP/DP): above 0.8 one wind, so barchans where sand is thin and transverse dunes where it is deep; from 0.3 to 0.8 linear dunes; under 0.3 star dunes.
8. **The provinces.** What the ground is, for every lane: reg, sand sea, bedded rock, mountains, salt pan, escarpment and badlands, old sea floor. The escarpments are the steepest `badlandsShare` of the bedded rock, not a slope in degrees: a slope means something different at every sample size.
9. **The final size** (`refine.py`, numbers in `refine`). The causes run at 2048 samples a face (about 4 km). The map is then brought to 4096: amounts bilinear, kinds to the nearest. Each province gets the relief a 2 km sample holds and a 4 km one did not (`detailM`): 60 m in the ranges, 30 m on bedded rock, half a metre on a salt pan.

## The region, set in

The land lane's region (`height.exr`, its masks and `meta.json`, 4097 samples at 6 m) sits with its centre at `region.centreLatDeg` and `centreLonDeg` (33.6 N, 8.0 E for Tatooine), x east and z true north, on the map `geo.py` uses.
- **Inside its square,** the planet's height is the region's, averaged over each sample's 2 km, lifted by one datum. Its provinces (`regionClassToProvince`), sand and salt are the region's.
- **The datum** is the planet's median height in a ring 4 to 20 km outside the square, less the region's median along its own edge. Neither has to move far. Tatooine's is +319 m.
- **Outside,** the difference at the edge is carried out and faded over `blendKm` (30 km), with a ragged edge (`blendRagged`). The region's sand goes out the same way: its dune edge goes on past the square as a lobe and ends in the plateau, not along a straight line.
- **Measured** on the 4096 map: the step between neighbouring samples across the square's edge is 0.3 to 76 m, 5.8 m at the median; the largest are on its east side, where the region rises to the canyon. Inside the region the steps reach 47 m at the 95th percentile and 90 m at most. The edge makes no step the region's own ground does not. A view of 150 km round it: `renders/2026-12-17-planet-disc-4096/seam-150km-c.png` in the shared folder.
- At 2 km the region is only about 12 samples across. Nearer the ground the engine draws the region from its own 6 m maps and the planet from this map with the landform library below it. That handover is step 4's seam.

## What comes out

In `C:\Users\tilak\tatooine-master\planet\`:

- `sizes.json`: every building, machine, creature and prop, in metres, with its source.
- `places.json`: every named place, with its latitude and longitude.
- `sizes.json`: made from `scripts/houdini/world/recipes/tatooine/sizes.json`, the table in git. A row with a model on the site has `site`: its file, what it is, its size and axis, and whether its scene draws it as made or fits it, for the scale check (`scripts/scale-check.mjs`). Where sources disagree: the film as seen, then the Databank, then Legends, then our own choice.
- The places and sizes take the sources lane's corrections (`C:/Users/tilak/tatooine-master/sources/corrections.md`, pull request 3420): Mos Espa 8 km north-east of Mos Eisley, Jabba's palace 10 km north of it, the Pit of Carkoon 12 km beyond, and the Dune Sea's south edge just north of the Grand Arena, 10.5 km from the region's centre. The planet's map follows them since v002 (above).
- `wind.json`: the region's prevailing sand-moving wind and the named places' (from `recipes/tatooine/wind.json`). The region's wind is the land lane's as built; the planet's dry belt was narrowed to 32° so that its own winds agree (the map is run with it since v002).
- `map/`: the published map (above). The working maps that `make_map.py` and `refine.py` write: one `.npy` a field, shape (6, N, N), as `meta.json` says.
  - Faces and (s, t) as `cubeface.js`; cell-centred; row 0 is t = −1.
  - The fields: `height`, `sand` (m), `salt`, `flow` (log₁₀ m²), `province`, `dune`, `rdp_dp`, `bed`, `slope`, `wind_east`, `wind_north` (the mean of the two seasons), `wind1_*` and `wind2_*` (each season's), `drift_east`, `drift_north` (the resultant drift: the way the sand goes), `old_sea`, `sea_depth` (m), `rock`, `ranges`, `basalt`, `relief` (m above the 150 km mean).
  - `meta.json` adds, for the 4096 map, the region's centre, its datum and the seam's numbers.
  - Every `meta.json` carries a manifest (`manifest.py`): the recipe's sha256, every tool's, the inputs' meta files', the versions of Python, numpy, numba and scipy, the machine, and each output's sha256 and size. The same manifest means the same map.

## How it is checked

- `test_geo.py`: walks out and back, the region's map both ways, north being north.
- `places.py` prints which areas each place falls inside, against what the sources say (Mos Eisley south-east of the Jundland, the homestead on the chott, Ben's hut in the Jundland with the Western Dune Sea round it).
- `render_orbit.py` frames beside the planet as the films show it from orbit (for Tatooine, The Phantom Menace's shot: [the research note](../research/2026-12-17-tatooine-the-planet.md), "How it looks from orbit"). The palette is fitted to the canon's colours, measured as five groups over the lit disc. Photographs of real deserts are the bar for texture at 100%, not for colour.

## How long it took

On the desktop (16 cores, numba; no graphics card), 17 December 2026:
- the map at 512 samples a face: 20 s;
- at 1024: 11 minutes at first, then 2 minutes once the wide smoothing ran on a coarser copy of the grid and was brought back up (`causes.smooth_km`);
- at 2048: 16 to 18 minutes, most of it the sand's hops;
- `refine.py` from 2048 to 4096 with the region: 1 to 2 minutes;
- a frame from orbit at 960 x 540: 5 to 15 s from the 2048 map, about 2 minutes from the 4096 map (most of it the albedo);
- `near.py`: about 4 minutes, 3 of them the dunes;
- `publish.py`: about 3 minutes for 2,198 tiles.

## What failed, and why

17 December 2026:
  - **Every river drained to one point.** On a closed planet the fill has one outlet; the old sea had to be the outlet in the wet past.
  - **Salt pans covered a quarter of the planet.** Every closed basin's whole floor became a pan. A pan is now the lowest few metres of a basin over 60 m deep.
  - **The sand lay in latitude stripes.** Zonal winds alone converge in bands. Stationary waves, and capacity falling in basins, gather it into ergs.
  - **The first frames from orbit were flat patches with drawn lines.** Each province had one colour and a hard edge, and wadis were bright threads. Now each surface has a share from its cause, with a ragged edge at several scales.
  - **Too dark and too saturated beside the Apollo 17 photograph of the Sahara.** The photograph's desert: red about 210 of 255, saturation 0.1 to 0.2. Ours: 131 and 0.32. The exposure was raised.
- **The first 3840 x 2160 frame of the whole disc fails beside the Blue Marble** (`renders/2026-12-17-planet-disc-noon/` in the shared folder).
  - A milky, even look. It is not the air: with the air off, the disc is brighter and less saturated (red 184 against 175, saturation 0.21 against 0.27). It is the ground's albedo. Its contrast is too low (the standard deviation of red over a 140-pixel patch is 6.6, about 12 in the photograph) and its palette too beige.
  - Cut-out edges round the old sea floor and the great erg.
  - Too little between 20 and 300 km.
  - Volcanic cones drawn as rings, too steep for 4 km samples.
- **The second 3840 x 2160 frame, from the 4096 map, fails too, and in some ways is worse** (`renders/2026-12-17-planet-disc-4096/` in the shared folder, beside the first and the Blue Marble at 100%). Over the same 960 x 540 crop:
  - the red channel's spread is 13.5, against 31 in the first frame and 72 in the photograph: the dissection made the land rougher, but the colour does not follow the relief;
  - the wind streaks read as smeared brushwork, not as streaks;
  - the salt pans are flat white cut-outs, and the volcanic cones still rings.
  The colour has to come from what the ground is at each scale (the landform library and the colour of real deserts), not from noise over the provinces.
- **Judged against the wrong planet.** The first two frames were held beside the Blue Marble's Sahara and tuned toward Earth. The owner, 17 December 2026: "Look at pictures of tatooine not earth lol. Didn't look like tatooine fix the planet look." Tatooine from orbit in the films is pale pinkish sand basins and dark mauve-brown highlands with crisp edges, about a fifth to a third of the disc, with white wisps in clusters. Now:
  - the uplands, the old high ground of bare varnished rock, are a share of their own. Their edge follows the relief's contours, so it is crisp and intricate as a plateau's rim (`orbit.albedo.uplandsShape`);
  - the palette is fitted to the canon's colours: hue about 15°, the light sand 183, 164, 149 and the dark 83, 65, 67 in display sRGB;
  - the camera has a fixed white point (`orbit.whiteBalanceK`, 6300 K), so the suns' warmth does not turn the planet orange, and red suns still read red;
  - the basins are mottled with older, redder sand along the wind (`mottleShape`);
  - the clouds are clustered puffs, about 3.5% of the disc. Thresholding plain noise had made thin curly threads, which read as hair;
  - the shot `canon` is lit from one side, as the film's is.
  - Still short at 100%: below about 5 km the basins are smooth, the cloud edges come from noise, and the limb's blue is thinner than the film's.
- **A pale line along the cube's seams, seen from orbit.** The face-edge cells held 4 to 14 times the sand of the cells beside them (237 m against 17 m at 2048; one edge cell in ten over 600 m). The routing is conserved and right for a steady wind, but under the real winds an edge cell's inflow spreads to 1.3 where the interior's stays under 1.1, and over a thousand hops that piles a ridge one cell wide. Until the transport is rewritten without seams, a seam cell's sand is held to its neighbours' median (about half of them are).
- **Volcanic cones read as stamped rings.** They are ours, not the sources', so they are left out (`volcanic.coneM` 0); the low basalt shields stay.
- **The region's provinces did not land at first.** The kinds were brought up to 4096 by an index that left the array not contiguous, so writing through a flattened view wrote into a copy. The sand and salt, made another way, landed. Now the kinds are made contiguous.
- **No escarpment anywhere, at any size.** The threshold was 4°, and the steepest 0.1% of 4 km samples is 1.4°. The map was also too flat below 80 km: its fine relief was 40 m spread over five octaves, so about 2.5 m at 5 km. The dissection step and the escarpment's share replace both.
- **The region's kinds stopped at a square.** Its sand sea ended in a straight line where the planet said bedded rock. Its sand is now carried out as its height is.
- **The map from v002, from orbit and low orbit, still fails** (`renders/2026-12-17-planet-orbit/` in the shared folder: `disc-960`, `terminator-960`, `low_dunesea-960`, `low_jundland-960`, `low_region-960`, `canon-3840`). The colour is through the lane's camera now, the canon's pinkish sand and mauve uplands. What gives it away:
  - thin bright threads across the dark uplands: the pale canyon floors drawn one sample wide;
  - a striped patch in the north-west uplands, and one bright straight streak;
  - in low orbit, the land is soft. The renderer reads only the 2 km map, so the 125 m window's dunes and valleys are not drawn. The Great Chott is a hard white ellipse, and the sand carries wavy bands from the streak field;
  - the terminator fades over too wide a band.
  Next: draw the 125 m window in the low shots, let the pan's edge follow the basin's own contour, and widen the canyon floors with the drained area.
- **The belts' note broke the map.** `wind.belts` took a note (`edgeWhy`), and `make_map.py` passed every key to the wind's function, which failed. The 2048 map of 17 December 10:55 never ran. Keys ending in `Why` are now skipped.- **A second pass on the frames** (`renders/2026-12-17-planet-orbit-b/` in the shared folder: `canon-960`, `low_region-960`, `canon-3840`) changed too little to see. The uplands are now told by the mean height over 5 samples. The salt's edge takes the ragged noise. The erg's streaks are 0.4 of what they were.
  - The bright threads stay. They are not the uplands' edge: they are the pale alluvium of the wadis laid over rock.
  - The Great Chott stays an oval, because its salt is a full 1 inside the shape. The pan has to follow its basin's own floor in `make_map.py`, not the ellipse.
  - Low orbit stays soft until the renderer reads the 125 m window.