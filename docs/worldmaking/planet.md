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
| `render_orbit.py` | The planet from orbit at 3840 x 2160, for judging beside a photograph. |
| `variants.py` | One recipe with its knobs turned: each variant's map and frame, and one sheet ([making planets different](making-planets-different.md)). |

```
python scripts/houdini/world/planet/places.py   scripts/houdini/world/recipes/tatooine/planet.json C:/Users/tilak/tatooine-master/planet/places.json
python scripts/houdini/world/planet/make_map.py scripts/houdini/world/recipes/tatooine/planet.json <out dir> --n 2048
python scripts/houdini/world/planet/refine.py   scripts/houdini/world/recipes/tatooine/planet.json <2048 map dir> <region dir> <out dir> --n 4096
python scripts/houdini/world/planet/render_orbit.py scripts/houdini/world/recipes/tatooine/planet.json <map dir> <out.png> --shot disc
```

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
- The places and sizes take the sources lane's corrections (`C:/Users/tilak/tatooine-master/sources/corrections.md`, pull request 3420): Mos Espa 8 km north-east of Mos Eisley, Jabba's palace 10 km north of it, the Pit of Carkoon 12 km beyond, and the Dune Sea's south edge just north of the Grand Arena, 10.5 km from the region's centre. The planet's map does not yet follow that edge.
- `wind.json`: the region's prevailing sand-moving wind and the named places' (from `recipes/tatooine/wind.json`). The region's wind is the land lane's as built; the planet's dry belt was narrowed to 32° so that its own winds agree (the map is not yet run again with it).
- `map/` (once judged): one `.npy` a field, shape (6, N, N), as `meta.json` says.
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
- a frame from orbit at 960 x 540: 5 to 15 s.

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
