# Real planets as targets: what real ground measures, by kind of world

The owner, 2026-12-16, of Astra's generated worlds: hyper-realistic, “with tectonic plates and volcanoes”, “nothing cartoony or flat”, and research agents “to help understand how to make this better for the world and dynamic generation”. The question here: **what does real ground measure**, for each kind of world Astra makes (wet, dry, lava, airless rock, ice), in numbers a lane can hold `terrainHeight` or a bake to, and how is each number checked. The physical rules behind the forms (constants for the bake) are in [the companion note](2026-12-16-the-physics-behind-real-landforms.md).

It builds on, and does not repeat, [terrain with a cause](2026-12-16-terrain-with-cause.md) (methods) and [where the ground's detail stops](../superpowers/evidence/astra-landforms/2026-12-16-where-detail-stops.md) (Astra as flown, measured the same way as the tables below, so the two can be read side by side).

**Marks.** **[M]** measured for this note from public elevation data (method below; the scripts and their output are in [`2026-12-16-real-planets-as-targets/`](2026-12-16-real-planets-as-targets/)). **[L]** from the literature, cited. A figure marked ≈ is from the literature as remembered and is to be checked against its paper before a test is pinned to it.

## How the numbers were measured, and how a lane checks its world

The same three measures as the landforms evidence, so a world and the Earth are read by one method.

1. **Hypsometry.** Directions uniform on the sphere (seed 4242), height read at each; percentiles, the share of land above a height, the modes of a 250 m histogram. For a world: 30,000 directions through `terrainHeight(dir, kind, seed, radiusKm, …)` times its metres, or the bake's 16-bit height on its face grid weighted by texel area.
2. **Roughness by scale.** For a point and a lag L, the height difference to a point L away in a random direction; the table gives the root mean square (metres). Land only on Earth (both ends above sea level). A world: the same pairs through `terrainHeight`; a bake: the same on its grid, only at lags of two texels and more.
3. **Slope at a baseline.** Two orthogonal differences over the baseline B, slope `atan(hypot(dx, dy) / B)`; percentiles and the share under 5° and over 30°. The baseline is named in every row: a slope at 30 m and one at 1 km are different numbers (the proposal's 1 km against 120 m disagreement on #3001 was exactly this).

**Data.** Earth: the Terrarium tiles on AWS Open Data (Mapzen/Tilezen's merge of SRTM, GMTED, ETOPO1 and national models; public domain sources with attribution), read at zoom 6 (≈2.4 km a pixel) for the globe and zoom 12 (≈30 m) for regions. SRTM is a surface model: in forest it reads the canopy, and its noise of a few metres inflates slopes on flat ground at 30 m. Terrarium is poor south of 60° S (Antarctica reads 22% land), so Earth's land figures are for 60° S to 60° N unless said. Mars: MOLA MEGDR at 16 pixels a degree (3.7 km), PDS Geosciences. The Moon: LOLA LDEM at 16 pixels a degree (1.9 km), PDS Geosciences. All three are public domain (NASA, USGS, NOAA).

**What a 2 km grid can and cannot say.** Global rows start at 4 km; the regional Earth rows run 30 m to 4.4 km. Below 30 m the targets are the landforms evidence's literature rows and the ground layers' scans.

## 1. Hypsometry: how much of a world stands how high [M]

| | land share | mean | p10 | p25 | p50 | p75 | p90 | p99 | modes (250 m bins) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Earth, land, 60° S–60° N | 27% of the band | 699 m | 63 | 163 | 404 | 813 | 1,443 | 4,659 | +125 m |
| Earth, ocean floor | 73% | −3,634 m | −5,372 | −4,861 | −4,071 | −2,918 | −426 | −11 | −4,375 m |
| Mars (areoid datum) | none | −555 m | −4,280 | −3,258 | −155 | 1,557 | 2,569 | 6,658 | −3,875 (north), +1,375 (south) |
| Moon (1,737.4 km sphere) | none | −248 m | −2,672 | −1,808 | −648 | 1,076 | 3,006 | 6,164 | −1,875 and −1,125 (near side); flat from −400 to +2,100 (far side) |

Share of Earth's land above a height, 60° S–60° N [M]: **72% above 200 m, 42% above 500 m, 21.6% above 1 km, 6.5% above 2 km, 3.5% above 3 km, 2.3% above 4 km.** Counting Antarctica and Greenland's ice surfaces, the literature's figure is about 28% above 1 km and 5% above 3 km (≈; Cogley 1985, Harrison 1983); the proposal on #3001 quoted those. The ice-free figures are the ones to hold an ice-free wet world to.

What the targets say for each kind:

- **Wet, Earth-like.** Two modes, one just above sea level and one on the abyssal plain about 4.4 km down, with the continental slope between them thinly held (a quarter of the ocean floor is shallower than 2.9 km, a tenth shallower than 430 m). **Land is low**: its median is 400 m, and high ground is a few belts and plateaus (Tibet and the Andes hold most of what is above 4 km). Astra's wet world, measured on #3001: median 969 m, 47% of land above 1 km, 25% above 2 km. That is **about 2.2 times Earth's share above 1 km and 4 times above 2 km**: the “high plateau” of the proposal's cause 2. Target: land p50 300 to 500 m, above 1 km 18 to 28%, above 3 km 3 to 5%, the ocean's mode 4 to 5 km down.
- **Dry (Mars as the dry world).** Bimodal from a crustal dichotomy, not from water: northern lowlands at −4 km, southern highlands at +1.4 km, a 5 km step between them [M]; total relief about 29 km, Olympus Mons +21.1 km in this grid to Hellas −8.1 km [M; ≈21.9 and −8.2 km in Smith et al. 1999 at full resolution]. A dry Astra world whose hypsometry has one narrow mode reads as one plain.
- **Airless rock (the Moon).** The widest spread of the three (standard deviation 2.3 km on a body a quarter of Earth's radius; Earth's land is 0.7 km): near side low and narrow (maria fill basins to one level: modes at −1.9 and −1.4 km), far side broad and high. Range −8.9 to +10.4 km in this grid [M]; 19.9 km in LOLA at full resolution [L: Smith et al. 2010]. Astra's rock world tops out at 2.9 km: **a third of the Moon's relief** on a body of the Moon's size.
- **Ice.** See section 6: real icy moons are the flattest bodies in the solar system, and Astra's ice worlds at 2.9 km of range are not wrong to be low; they are wrong to be smooth.

## 2. Roughness by scale, globally [M]

Root mean square height difference at lag L, metres (pairs over the whole sphere; Earth land only, both ends above sea level).

| L | 4 km | 8 km | 16 km | 32 km | 65 km | 130 km | 260 km | 520 km | 1,040 km |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Earth, land | 117 | 171 | 229 | 297 | 389 | 506 | 640 | 837 | 1,073 |
| Earth, whole (land and sea floor) | 128 | 217 | 341 | 463 | 622 | 844 | 1,139 | 1,548 | 2,027 |
| Mars | 151 | 232 | 347 | 487 | 665 | 899 | 1,236 | 1,678 | 2,296 |
| Moon | 350 | 576 | 871 | 1,195 | 1,462 | 1,631 | 1,844 | 2,183 | 2,749 |

Astra as flown, same measure (landforms evidence): ocean-world land **319 m at 4 km, 992 m at 16 km, 1,100 m at 65 km**; ice 130, 267, 433; rock 262, 587, 870; desert 105, 281, 646.

- **Astra's wet land is 2.7 to 4.3 times rougher than Earth's land at 4 to 16 km**, and it reaches at 16 km what Earth's land reaches only at 1,000 km. Earth puts its relief into a few belts and keeps the rest low and smooth; noise spreads it everywhere. The bake's plates are the cure; the test is this row.
- **Astra's desert is close to Mars** from 4 to 65 km (105/281/646 against 151/347/665), which is right for a dry world.
- **Astra's rock world has 75% of the Moon's roughness at 4 km, falling to 60% at 65 km** (262/587/870 against 350/871/1,462): its craters must be bigger and deeper, and basins hundreds of kilometres across are missing.
- **The slope of these rows (the Hurst exponent, H in `Δh ∝ L^H`):** Earth's land is H ≈ 0.4 from 4 to 1,000 km, Mars H ≈ 0.49, the Moon H ≈ 0.65 to 16 km then ≈ 0.3 beyond (its craters saturate the scales below the basins). Below 4 km Earth's land is H ≈ 0.75 (section 3). A world whose roughness grows in proportion to L (H = 1) over a range of lags is a tilted plane over that range: that is what Astra measured from 1 m to 256 m.

## 3. Earth by region, from 30 m to 4 km: roughness and slopes [M]

400 random land points between 60° S and 60° N (the “Earth” row), and 30 to 80 points inside each named box; one 256-pixel zoom-12 tile a point, both axes. Lags are in metres at the tile's latitude (the column heads are the global median).

**Root mean square height difference, metres**

| set | ≈34 m | 68 m | 137 m | 273 m | 547 m | 1.1 km | 2.2 km | 4.4 km |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Earth land, all (400) | 4.6 | 8.9 | 16.6 | 29.2 | 48.9 | 77.6 | 116 | 162 |
| Himalaya and southern Tibet (60) | 8.9 | 17.3 | 32.9 | 60.0 | 103 | 163 | 237 | 322 |
| Alps (50; lags ×0.78) | 7.5 | 14.9 | 29.0 | 54.9 | 99.2 | 168 | 262 | 367 |
| Central Andes and Altiplano (50) | 8.1 | 15.8 | 29.6 | 52.5 | 87.8 | 139 | 213 | 297 |
| Cascades, volcanic arc (40; ×0.8) | 6.0 | 11.6 | 21.9 | 39.3 | 66.8 | 107 | 158 | 216 |
| Hawaii, the Big Island (30) | 4.3 | 7.9 | 14.6 | 27.2 | 51.7 | 99.8 | 193 | 369 |
| Iceland (40; lags ×0.47) | 9.0 | 13.0 | 18.7 | 28.2 | 44.2 | 71.1 | 113 | 173 |
| Appalachians, an old belt (50) | 3.8 | 7.3 | 12.6 | 19.8 | 28.2 | 37.1 | 47.5 | 58.9 |
| Sahara and Arabia (80) | 3.5 | 6.6 | 11.6 | 19.3 | 31.5 | 49.1 | 72.7 | 103 |
| Namib and Kalahari (40) | 2.4 | 4.5 | 7.6 | 11.9 | 17.8 | 24.8 | 35.0 | 51.5 |
| Australian interior (40) | 1.2 | 2.0 | 2.9 | 3.9 | 5.3 | 7.2 | 10.1 | 14.1 |

Astra as flown, same measure: ocean-world land 6.4 m at 64 m, 26 m at 256 m, 113 m at 1 km; ice 3.3, 13, 42; desert 2.4, 9.9, 36; rock 7.0, 26, 89.

**Slope, degrees (p10 / p50 / p90 / p99; share under 5°; share over 30°)**

| set | at ≈30 m | at ≈90 m | at ≈1 km |
| --- | --- | --- | --- |
| Earth land, all | 0.0 / 3.3 / 17.7 / 38.1; 67%; 3.1% | 0.6 / 2.4 / 16.7 / 37.0; 71%; 2.7% | 0.2 / 0.9 / 9.5 / 28.8; 82%; 0.8% |
| Himalaya and southern Tibet | 0.3 / 6.6 / 33.9 / 49.4; 44%; 15% | 0.6 / 6.1 / 33.1 / 47.5; 47%; 14% | 0.1 / 4.4 / 22.9 / 36.3; 52%; 3.4% |
| Alps | 1.1 / 11.5 / 33.8 / 50.0; 30%; 15% | 1.1 / 11.3 / 33.3 / 48.9; 30%; 14% | 0.7 / 8.5 / 26.9 / 40.1; 38%; 6.4% |
| Central Andes and Altiplano | 1.6 / 8.0 / 28.4 / 44.2; 39%; 8.5% | 1.0 / 7.5 / 27.4 / 42.5; 41%; 7.6% | 0.2 / 4.3 / 17.2 / 31.1; 54%; 1.3% |
| Cascades | 0.6 / 7.8 / 29.5 / 41.5; 40%; 9.3% | 0.6 / 7.7 / 28.2 / 39.5; 40%; 7.8% | 0.6 / 5.6 / 18.1 / 28.0; 47%; 0.5% |
| Hawaii, the Big Island | 1.4 / 4.9 / 12.6 / 24.1; 51%; 0.3% | 1.4 / 4.8 / 11.7 / 23.6; 52%; 0.3% | 1.5 / 4.4 / 9.8 / 21.8; 56%; 0.1% |
| Iceland (baselines ×0.47) | 0.5 / 3.9 / 22.6 / 45.7; 57%; 5.2% | 0.5 / 3.9 / 23.4 / 56.8; 57%; 5.8% | 0.6 / 3.5 / 19.5 / 34.9; 60%; 2.3% |
| Appalachians | 0.2 / 2.5 / 17.8 / 31.9; 65%; 1.6% | 0.2 / 2.2 / 15.7 / 29.5; 68%; 0.9% | 0.1 / 0.9 / 5.5 / 14.0; 89%; 0.0% |
| Sahara and Arabia | 1.6 / 3.3 / 10.4 / 30.4; 72%; 1.1% | 0.6 / 2.2 / 8.4 / 29.2; 81%; 0.9% | 0.1 / 0.5 / 3.3 / 20.4; 94%; 0.2% |
| Namib and Kalahari | 0.0 / 2.3 / 6.9 / 21.7; 83%; 0.2% | 0.5 / 1.7 / 5.8 / 19.9; 88%; 0.1% | 0.1 / 0.5 / 2.6 / 8.4; 96%; 0.0% |
| Australian interior | 0.0 / 1.7 / 3.8 / 7.1; 95%; 0.0% | 0.5 / 1.2 / 2.9 / 5.7; 98%; 0.0% | 0.1 / 0.3 / 0.9 / 1.9; 100%; 0.0% |

Astra as flown, slope at 10 m (p50 / p90 / p99): ocean land 1.0 / 8.0 / 22.6; desert 1.1 / 3.1 / 6.2; ice 1.6 / 4.6 / 9.0; rock 3.4 / 10.6 / 18.5.

What the two tables say:

- **Real ground is flat most of the time and very steep some of the time.** Two thirds of the Earth's land is under 5° at 30 m, yet its p99 is 38° and 3% is over 30°. In active ranges the tail is heavier (15% over 30°, p99 near 50°) while the median is still only 7 to 12°. **The tail is what reads as mountains.** Astra's ocean land has a p99 of 22.6° at 10 m, where Earth has 38° at 30 m (a longer baseline, so a lower number, and still steeper): Astra has no cliffs, no valley sides, no scarps. A test: at 30 m, `p99 ≥ 35°` and `share > 30° ≥ 2%` on wet land; `p99 ≥ 45°` and `share > 30° ≥ 8%` inside a young belt.
- **Valley sides stop at the threshold.** In the Himalaya, the Alps and the Andes the p90 at 30 to 90 m is 27 to 34° and barely moves between baselines: hillslopes in fast-rising ranges sit at a threshold of 30 to 35°, however fast the uplift (Burbank et al. 1996; Montgomery and Brandon 2002) [L]. A bake's talus limit belongs there, not at 45°.
- **An old belt is low and smooth at 1 km but still steep at 30 m.** The Appalachians: only 9.5 m of difference at 1 km against the Alps' 168 m, and still a 32° p99 at 30 m. Age lowers relief; it does not round the valley sides.
- **Shields are gentle everywhere.** Hawaii's slopes barely change from 30 m to 1 km (p50 4.4 to 4.9°, p99 22 to 24°) and its roughness grows fastest with L of any set (H ≈ 1 from 1 to 4 km): a shield is a broad smooth cone of 3 to 10°, cut by a few pit craters and gulches. A lava world's volcanoes made of noise fail this.
- **Deserts are smoothest of all except where something stands up.** The Australian interior is 95% under 5° at 30 m; the Sahara and Arabia have a p99 of 30° from escarpments, inselbergs and dune slip faces. A dry world needs a tail of a few percent over 20° from definite forms (mesas, scarps, dunes), not a raised floor of noise.
- **The breaks.** Earth land's roughness grows as L^0.75 to about 4 km and as L^0.4 above (section 2). A world should show both: rough at the scale of valleys, and smoother than noise at the scale of continents.

## 4. Mountain belts [M swaths, L otherwise]

Swaths 100 km wide, mean height across the belt, from the zoom-6 grid (2.4 km: single peaks read 1 to 2 km low, means are sound).

| belt | kind | peak (swath) | belt mean, highest | width with mean over 1 km / 2 km / 3 km / 4 km |
| --- | --- | --- | --- | --- |
| Himalaya and Tibet, along 85° E | continent–continent, young | 6,953 m (8,849 m real) | 5,664 m | 1,353 / 1,039 / 996 / 956 km |
| Central Andes and Altiplano, along 20° S | ocean–continent, young | 5,630 m | 4,400 m | 685 / 523 / 455 / 285 km |
| Rockies, Front Range, along 40° N | intraplate, old uplift | 3,841 m | 3,384 m | 851 / 540 / 34 / 0 km |
| Alps, along 10° E | continent–continent, young | 3,399 m (4,808 m real) | 2,520 m | 177 / 70 / 0 / 0 km |
| Zagros, across | continent–continent, young fold belt | 2,603 m | 1,664 m | 140 / 0 km |
| Southern Alps, New Zealand, across | oblique, fast | 2,514 m (3,724 m real) | 1,474 m | 62 / 0 km |
| Appalachians, across | old (Palaeozoic) | 1,527 m | 948 m | under 1 km |

What a belt is, as a lane can test it:

- **Width scales with convergence and age.** A collision of continents makes a plateau 500 to 1,000 km wide behind its front (Tibet, the Altiplano); a young narrow belt (Alps, Southern Alps, Zagros) is 60 to 200 km. Length: Himalaya 2,400 km, Andes 7,000 km, Alps 1,200 km, Appalachians about 2,400 km [L].
- **Peaks stand 1.5 to 3 km above the belt's mean.** The swath mean of the Himalaya is 5.7 km and its peaks 8 to 8.8 km; the Alps 2.5 km and 4.8 km. A belt is a raised block cut by valleys, not a ridge of noise.
- **Valley outlets are evenly spaced.** Along a linear range, major transverse valleys leave the front at a spacing S about half the half-width W of the range: W/S = 2.1 on average (1.9 to 2.2) across 11 ranges (Hovius 1996) [L]. Test on a bake: outlets of the drained-area field along a belt's front.
- **Plates' boundaries for placement.** Volcanic arcs stand 100 to 300 km from the trench, over the point where the slab is about 110 km deep (65 to 130 km; England, Engdahl and Thatcher 2004) [L ≈]; arc volcanoes 50 to 70 km apart, as the bake's DESIGN has it (de Bremaecker 1977 ≈) [L].

## 5. Rivers and drainage, for a wet world and a dry one [L]

| law | value | how a lane checks it |
| --- | --- | --- |
| Hack's law, main stream length against basin area | `L ≈ 1.4 A^0.6` (miles) = `1.27 A^0.6` km with A in km² (Hack 1957); exponent 0.5 to 0.6 across scales (Rigon et al. 1996) | on the bake's D8 flow (receiver of each texel), the longest flow path upstream of each outlet against its drained area; fit the exponent over basins of 10² to 10⁶ km² |
| Horton's ratios (Strahler order) | bifurcation R_b 3 to 5 (≈4); length R_L 1.5 to 3.5 (≈2); area R_A 3 to 6 (≈4.7) (Horton 1945; Strahler 1957; Tarboton 1996) | order the bake's channel network above a threshold area; ratios between orders 2 to 5 |
| drainage density | humid temperate 1 to 5 km of channel a km²; arid badlands up to 20 to 400; permeable ground under 1 (Gregory 1976; Tucker and Bras 1998 ≈) | in a bake at 1 to 5 km texels every texel is a channel; the density test belongs below, to the runtime `streams` or Dendry layer, at metre scale |
| channel heads | at drained areas of 10³ to 10⁵ m² (0.001 to 0.1 km²), smaller on steeper ground: `A S² ≈ const` (Montgomery and Dietrich 1988, 1992) | a stream starts where `A · S²` passes a threshold; hillslope length is about `1 / (2 D_d)`, 100 to 500 m |
| slope against area, the stream-power fingerprint | `S = k_s A^−θ`, θ 0.4 to 0.6, reference 0.45; steepness `k_sn` 20 to 100 in quiet land, 200 to 600 in the Himalaya and Taiwan (m^0.9) (Kirby and Whipple 2012; Wobus et al. 2006) | log S against log A over channel texels of the bake: a straight line of slope −0.45 ± 0.1 is the pass |
| valley spacing on hillslopes | ridge–valley wavelength 100 m to 1 km, set by hillslope diffusion against stream incision (Perron, Kirchner and Dietrich 2009) | the spectrum of height in a 10 km window has a peak at this wavelength; noise has none |
| river long profile | concave up, steepest at the head (θ above) | profile of every trunk from source to sea |
| meander wavelength | 10 to 14 channel widths; sinuosity 1.5 to 2 on alluvial plains (Leopold and Wolman 1960) | where `streams` draws rivers on plains |
| delta and fan | fans 1° to 10° falling outward, deltas with a topset under 0.1° | the bake's deposition term (Yuan et al. 2019) |

Mars's valley networks are a dry world's measure: drainage densities of 0.001 to 0.3 km⁻¹ (Hynek, Beach and Hoke 2010 ≈), two to three orders below Earth's, and dendritic all the same.

## 6. Other kinds, with what real data says [L, M where noted]

**Coasts.** The coastline's fractal dimension by the divider method: South Africa's 1.02, Australia's 1.13, Britain's west coast 1.25, Norway's fjords 1.52 (Richardson 1961; Mandelbrot 1967). A wet world's coasts should fall between 1.1 and 1.3, rising to 1.4 to 1.5 where ice cut fjords. Test: walk the 0 m contour of `terrainHeight` with dividers of 1, 2, 4 … 64 km and fit `log N` against `log step`. The shelf: break at 130 to 140 m, 65 to 80 km wide on average (0 to 1,500 km), the continental slope 3 to 6°, the rise under 1°, abyssal plains under 0.05° (Kennett 1982 ≈). Mid-ocean ridges 2.5 km deep at the axis, deepening as `2,500 + 350 √t` m with t in million years to about 70 Myr (Parsons and Sclater 1977); trenches 6 to 11 km.

**Volcanoes, by type** (dimensions to hold a lava world and a wet world's arcs to):

| type | height above base | base | flank slope | Earth / elsewhere |
| --- | --- | --- | --- | --- |
| shield, oceanic hotspot | up to 9 km from the sea floor (Mauna Loa 4,169 m above sea) | 100 to 200 km | 3 to 6°, summit to 12°; measured Hawaii p50 4.4 to 4.9° [M] | Mauna Loa, Kīlauea |
| shield, giant (low gravity, no plate motion) | 21.9 km | 600 km, a 6 km scarp at its foot | about 5° | Olympus Mons (Mars) |
| stratovolcano (arcs) | 1.5 to 3 km | 15 to 50 km | 10° at the foot to 30 to 35° near the summit (concave) | Fuji 3,776 m on a 40 to 50 km base; Cascades [M: p90 28 to 30° at 30 to 90 m] |
| cinder cone | 0.05 to 0.3 km | 0.25 to 2.5 km (mean 0.8 km) | 26 to 30°; `H/W ≈ 0.18`, crater width `≈ 0.40 W` (Wood 1980) | Parícutin, the San Francisco field |
| caldera | depth 0.3 to 1.5 km | 2 to 50 km (Yellowstone 70 × 45 km) | walls 30 to 60° | Crater Lake 8 × 10 km, 0.6 km deep |
| flood basalt | plains of 10⁵ to 10⁶ km², flows 10 to 50 m thick, stacked as steps (traps) | | under 0.1° on the flow, steps between | Deccan, Columbia River, Siberian traps |
| Io's paterae and mountains | paterae 2 to 200 km, steep-walled; mountains 1 to 17.5 km, tilted crustal blocks, not volcanoes (mean 6.3 km, 157 km long; Schenk et al. 2001) | | | Io, the lava world in the solar system |
| Venus's small shields and coronae | shields 1 to 20 km across in fields of hundreds; coronae 100 to 1,000 km rings | | | Venus: 80% of its surface within ±1 km of the mean radius |

**Airless rock: craters** (the landforms lane has Pike's laws; these are the targets to test them):

| measure | Moon | Mercury | Mars |
| --- | --- | --- | --- |
| simple crater depth | `d = 0.196 D^1.01` (Pike 1977) | ≈0.2 D | ≈0.2 D, shallower when infilled (Garvin et al. 2003) |
| simple to complex transition | 15 to 20 km | ≈10 km (5 to 15) | ≈7 km (5 to 10) |
| complex depth | `d = 1.044 D^0.301` km | ≈`0.35 D^0.5` | ≈`0.36 D^0.49` |
| rim height, simple | `0.036 D^1.01` | | |
| central peak onset; peak ring | ≈26 km; ≈200 km | ≈10 to 20 km; ≈80 to 120 km | |
| size–frequency | cumulative `N(>D) ∝ D^−2` from 1 to 100 km on old highlands, steeper (≈ −3) below 1 km on young maria (Neukum et al. 2001); old highlands at 5 to 10% of geometric saturation, `N_sat ≈ 1.54 D^−2` (Gault 1970; Hartmann) | similar, fewer under 10 km (resurfacing) | as the Moon's on the southern highlands; the north is young |
| slopes, LOLA at 25 m | highlands median ≈7 to 10°, maria ≈2 to 4°, crater walls to 30 to 35° (Rosenburg et al. 2011 ≈) | | MOLA at 0.6 km: northern plains under 0.5°, the smoothest ground measured on any planet (Kreslavsky and Head 2000) |
| global spread | [M] σ 2.3 km; roughness 350 m at 4 km, 871 m at 16 km | relief ≈10 km (MLA, north only) | [M] σ 2.9 km |

Test for a rock world: count craters by diameter in `formsAt` (or the bake) over a face, fit the cumulative slope from 2 to 50 km (target −1.8 to −2.2 on old ground), and pair depth against diameter for 100 craters (inside 20% of Pike's line).

**Ice.** Real icy bodies are flat at large scale and rough at small scale:

- **Europa:** relief rarely over 200 to 300 m outside a few domes, pits and impact basins (Schenk 2002; Nimmo and Schenk 2006 ≈); ridges 100 to 300 m high, double ridges 1 to 2 km across with a central trough, running hundreds of kilometres; bands 10 to 30 km wide; chaos of rafts 1 to 10 km in a hummocky matrix; very few craters (the largest, Tyre and Callanish, are multi-ring and flat).
- **Enceladus:** the south polar sulci are four troughs about 130 km long and 35 km apart, about 500 m deep and 2 km wide, flanked by ridges about 100 m high (Porco et al. 2006); cratered plains to the north, with craters relaxed to shallow bowls.
- **Ganymede:** bright grooved terrain, parallel ridges and troughs at 3 to 10 km wavelength and a few hundred metres of relief; dark cratered terrain between. Craters' simple to complex transition at ≈2 to 3 km on Ganymede and Callisto, ≈5 km on Europa ≈ (Schenk 2002), with central pits, not peaks, above ≈35 km.
- **Earth's ice sheets** (REMA, ArcticDEM): a parabolic dome, `h ≈ √(2 τ₀ x / ρ g)` with τ₀ ≈ 100 kPa, about 4.7 km at 1,000 km from the margin (Nye's plastic profile; Vialov's for flow) ≈; interior slopes 0.1° and under, 1 to 3° at the margin; Dome A 4,093 m; crevasse fields where flow speeds up, 0.5 to 20 m wide; sastrugi 0.1 to 1.5 m along the wind; fjords up to 1.3 km deep; U-valleys `y ∝ |x|^b`, b 1.5 to 2.5.
- **Mars's polar caps:** the north's layered deposits up to 3 km thick with spiral troughs a few hundred metres deep, 10 to 20 km apart.

So for an ice world the test is not more height: hold the range to 1 to 3 km, **and** demand at 30 m a p90 of at least 10° and a share over 20° of at least 3% from ridges, scarps and crevasses. Astra's ice measured 4.6° p90 at 10 m.

**Dry.** Dunes: barchans 1 to 30 m (rarely 50), linear dunes 50 to 150 m high and 1 to 3 km apart (Namib, Rub' al Khali), star dunes 150 to 480 m (Badain Jaran); slip faces 30 to 34°, stoss slopes 5 to 15°; ripples 0.05 to 0.2 m apart (Lancaster 1995; Bagnold 1941). Canyons: the Grand Canyon 1.8 km deep and 6 to 29 km wide; mesas with caprock benches. Fans: 1 to 10°, concave. Measured here [M]: Sahara and Arabia's p99 at 30 m is 30°; the Namib's 22°; the Australian interior's 7°.

## 7. What each lane should take

| lane | take |
| --- | --- |
| **baked geology** (`…3xgp`) | Section 1's hypsometry targets for a wet world (land p50 300 to 500 m, 18 to 28% over 1 km, 3 to 5% over 3 km, two modes) as the bake's first test; section 2's roughness row (Earth land 117 / 229 / 389 m at 4 / 16 / 65 km) instead of Astra's 319 / 992 / 1,100; section 4's belt widths and peak-over-mean; section 5's S–A slope (θ 0.45 ± 0.1), Hack's exponent (0.5 to 0.6), Horton's R_b (3 to 5) and Hovius's spacing (W/S ≈ 2) as the tests of the stream-power solve. The constants are in the companion note |
| **every switch on** (`…1SW4`) | measure at 30 m, 90 m and 1 km with section 3's method, so numbers stop disagreeing by baseline; hold `plates` on a wet world to section 1 (it moves high ground into belts, as Earth does) |
| **ground layers** (`…47tU`) | the slope tail is the material map: about 3% of wet land over 30° (rock, scree under it), 15% inside young belts; shields almost never over 25° (lava, not cliff); dry ground over 95% under 5° save its forms |
| **the new engine** (`…26Cx`) | the dive must keep section 2 and 3's roughness at every band it hands over (no smoothing to a sphere above 0.48 R): measure the drawn height at orbit, 10 km and 1 km against the same rows |

## Sources

Data: Mapzen/Tilezen Terrarium tiles (AWS Open Data; SRTM, GMTED2010, ETOPO1 and others, attribution as the joerd sources list); MGS MOLA MEGDR `megt90n000eb` (Smith et al., PDS Geosciences); LRO LOLA `ldem_16` (Smith et al., PDS Geosciences). Literature, by first author and year: Bagnold 1941; Burbank 1996 (Nature 379); Cogley 1985; de Bremaecker 1977; England 2004 (GJI 156); Garvin 2003; Gault 1970; Gregory 1976; Hack 1957 (USGS PP 294-B); Harrison 1983; Horton 1945; Hovius 1996 (Basin Research 8); Hynek 2010 (JGR 115); Kennett 1982; Kirby and Whipple 2012 (JSG 44); Kreslavsky and Head 2000 (JGR 105); Lancaster 1995; Leopold and Wolman 1960; Mandelbrot 1967 (Science 156); Montgomery and Brandon 2002 (EPSL 201); Montgomery and Dietrich 1988, 1992; Neukum 2001 (Space Sci. Rev. 96); Nimmo and Schenk 2006; Parsons and Sclater 1977 (JGR 82); Perron 2009 (Nature 460); Pike 1977; Porco 2006 (Science 311); Richardson 1961; Rigon 1996; Rosenburg 2011 (JGR 116); Schenk 2001 (JGR 106), 2002 (Nature 417); Smith 1999 (Science 284), 2010 (GRL 37); Strahler 1957; Tarboton 1996; Tucker and Bras 1998; Wobus 2006 (GSA SP 398); Wood 1980 (JVGR 7).
