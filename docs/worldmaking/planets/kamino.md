# Kamino

Part of [making a world](../README.md). A plan, written on 17 December 2026 while Tatooine was being made, so that a manager session can start Kamino the next day from this page and the pages it links. Nothing has been built for Kamino yet.

Every recipe here carries one of three marks:

- **proven**: a picture or a measurement shows it works, and the line says which;
- **in test**: being tried now, on Tatooine;
- **planned**: not tried.

A Tatooine tool that has run and been measured is not therefore proven for Kamino. On 17 December nothing on Tatooine passed as photoreal yet. The canyon’s light and size were right; its ground and cliffs looked like wax until the night before. Two causes were found: a plain stand-in colour lay over the land and hid the real materials, and the land’s first walls were noise rounded by erosion into “curtains” and “melted wax” ([land](../land.md), “What failed”). Real materials and scanned rock were going in. A number no source gives is marked **ours**.

Words of the trade used below: a **spectrum** is how the sea’s energy is shared among wave lengths; **Hs**, the significant wave height, is four times the standard deviation of the sea surface’s height (about the mean of the highest third of the waves); **Tp** is the period of the waves that carry most energy, **Lp** their length; **fetch** is the distance over which the wind has blown on the water; **whitecap cover** is the share of the sea that is white with breaking foam; the **splash zone** is the band of a structure that the waves wet and leave.

## What makes Kamino, and what nobody may forget

Kamino is a world of one surface: the sea, under a storm that does not end. Almost nothing is rock. **The sea takes the place of the land**, so every rule that Tatooine’s land and surfaces follow (form at every size, a cause for every shape, no repeat the eye finds) applies to moving water. On it stand the only built things, the cities on stilts, smooth and pale, and inside them white rounded halls.

What nobody may forget:

1. **Everything is wet, always.** Every outdoor surface carries a water film, runs, drips and puddles. A dry-looking deck is wrong at once.
2. **The rain goes sideways.** At deck height the wind is about 24 m/s, a strong gale, so drops fly at 70 to 75 degrees from the vertical (the calculation is in section 5). Vertical rain reads as a studio.
3. **There is no sun to model the form.** The light is a grey dome. Form must come from the geometry itself, from the dome’s brightness falling toward the horizon, and from reflections in wet surfaces. This is where white domes turn to wax.
4. **The far distance is grey.** In rain the eye sees one to six kilometres; the horizon of this large planet is beyond that from any height that matters. There is no horizon line, no far mountains, nothing to read scale by except the sea’s pattern.
5. **The size of the waves is a measurement.** The sea’s look follows from one wind speed. Pick it by measuring the waves the film shows, against the pillars, never by eye.
6. **White is the hardest colour.** A white wall shows every fault of light and surface. The halls are the second hardest test on this planet, after the sea.

How it differs from every other world: Tatooine is dry, lit by two suns, and made of rock; Hoth is ice under a low sun; Coruscant is a city to the horizon. Kamino is the only world with no ground to stand on except what was built, the only one whose main surface moves in every frame, and the only one lit entirely by an overcast sky. Its colours are few: slate sea, grey cloud, white city, the clones’ white armour, the Kaminoans’ pale skin. Detail and depth must come from water, wetness and wear, not from hue.

## 1. What the sources show

The order of trust: the film as seen, then the series, then the Databank and reference books, then Legends, then real filming places, then our own choice. Film stills are never put on a page; the manager measures from the film on the PC and writes the numbers down.

Where Kamino appears: *Attack of the Clones* (2002), the first appearance and the main source: Obi-Wan’s landing in rain, the white halls, the cloning rooms, clones training and marching, Jango Fett’s flat, the fight on the landing platform in the storm, Slave I leaving. *The Clone Wars* (series): the Separatist attack on the city from the sea, Kaminoans and clones riding aiwhas. *The Bad Batch* (season 1, “Return to Kamino” and “Kamino Lost”): Tipoca City struck and sunk. *Star Wars Battlefront II* (2017): the Kamino map, whose pieces the owner has on this PC (section 7).

### The planet

| what | value | source |
| --- | --- | --- |
| diameter | 19,270 km (radius 9,635 km) | [the archivum’s Kamino](https://starwars.archivum.wiki/article/Kamino), from Wookieepedia |
| day | 27 standard hours | the same |
| year | 463 standard days | the same |
| moons | 3 | the same |
| surface water | 100% | the same |
| atmosphere | breathable | the same |
| climate | “endless oceans and storms”, “ever-present rain” | [Databank: Kamino](https://www.starwars.com/databank/kamino) |
| cities | “massive stilt-mounted cities”; Tipoca City is the capital | Databank; archivum |
| history | once had land; rising seas put the cities on stilts | archivum (“History, Early civilization”) |
| gravity | not given by any source found | **ours**: 1 g (9.81 m/s²), so every Earth sea measurement holds unchanged |
| star | not given | **ours**: a Sun-like star, 5,800 K; it is nearly always behind cloud, so little depends on it |

**The horizon**, calculated: d = √(2 R h), with R = 9,635 km.

| eye height | horizon |
| --- | --- |
| 1.7 m (a person at the waterline) | √(2 × 9,635,000 × 1.7) = 5.7 km |
| 30 m | 24 km |
| 296 m (a deck of Tipoca City, below) | 75.5 km |

So from the decks the horizon would be 75 km off, while rain lets the eye see 1 to 6 km (section 5). The horizon is never seen in a storm; in a lull, from a deck, it is a soft grey line.

### Places seen, and their sizes

| place or thing | size | source, and how sure |
| --- | --- | --- |
| Tipoca City, as a whole | not given | to be measured from the film’s wide shots, with the landing pad and Slave I as rulers |
| height of the decks over the sea | 296.42 m in the game’s Kamino map (`Shared_Art`’s water surface, as `src/components/galaxy/surface/sites/sites.test.js` records it) | the game, not the film. Check against the film before it is used: the order of trust puts the film first |
| the landing platform (Obi-Wan lands, later fights Jango) | round pad, holding one Delta-7 (8 m) and Slave I (21.5 m long) with room to fight | measure in the film with the two ships as rulers |
| the game’s tower with landing pad (`o_kam_towerlandingpad_01`) | 25.7 x 31.5 x 11.9 m | measured today from the file |
| the game’s tower structures (`o_kam_towerstructure_01` to `_04`) | 52 to 103 m tall | measured today from the files |
| the game’s sub-dome (`o_kam_subdome_01`) | 187.6 m across, 33.7 m high | measured today |
| the game’s large dome segments (`o_kam_domesegment_l_01`) | pieces of a ring 700 to 897 m from their pivot, 96 m high | measured today; where they stand in the level is still to be read from its layout |
| the game’s rim dome segments (`o_kam_rimdome_s_01`) | a ring 300 to 328 m from the pivot | measured today |
| the game’s dome pillar (`o_kam_domepillar_01`) | 86 m tall | measured today |
| the halls | white, rounded, no corners; oval doors | the film; sizes to be measured with a 1.83 m clone or a 2.29 m Kaminoan as the ruler |
| the cloning and growing rooms, barracks, training rooms, the mess | seen in the film | to be measured |
| Jango Fett’s flat | seen in the film | to be measured |
| the sea under the city | storm swell, whitecaps, spray | section 3 gives how its numbers are found |
| the sunk city (series) | Tipoca City under water | a later step, not the first place |

### Sky, light and colour

- The sky is low, unbroken cloud; the light grey and without shadows, darker under heavy rain. **To check against the film**: whether any scene shows a gap in the cloud. The archivum notes a clear sky once, as the Bad Batch leave.
- Night scenes are lit by the city’s own lamps and by lightning.
- Colours: slate sea, white and pale grey city, warm and cool artificial light on the platforms. The exact hues are to be sampled from the film into `sources/` with the same camera response as every frame (`camera.py`, [weather and light](../weather-and-light.md)), never by eye.

## 2. Real places that look like it

**North Sea oil and gas platforms** are the real thing: steel decks on legs, standing in a sea that is grey for most of the year. The JONSWAP spectrum (section 3) was itself measured in the North Sea, off the German island of Sylt, in 1968 and 1969 (Hasselmann et al., 1973). Other models: weather ships and buoys in winter gales, offshore wind turbines, ships in heavy weather.

### Photographs whose licence allows use as reference

Opened and checked on 17 December 2026 through Wikimedia Commons. Tatooine’s rule holds: only a picture at least 3,840 pixels across can judge sharpness at 100%; smaller ones show form and causes only.

| photograph | what it shows | size | licence |
| --- | --- | --- | --- |
| [Ekofisk 2/4 K and B](https://commons.wikimedia.org/wiki/File:Ekofisk_2-4_K_(DEX_KF_000635).jpg) (Knudsens Fotosenter / DEXTRA Photo) | two North Sea platforms, legs, decks, bridges | 4000 x 3194 | CC BY 4.0 |
| [Ekofisk 2/4 B and K](https://commons.wikimedia.org/wiki/File:Ekofisk_2-4_B_oljeplatform_(DEX_KF_000632).jpg) (the same) | the same from another side | 3199 x 4000 | CC BY 4.0 |
| [Tor platform](https://commons.wikimedia.org/wiki/File:Tor_oljeplatform_(DEX_KF_000634).jpg) (the same) | a platform alone at sea | 4000 x 2683 | CC BY 4.0 |
| [Eldfisk platform](https://commons.wikimedia.org/wiki/File:Eldfisk_oljeplatform_(DEX_KF_000624).jpg) (the same) | a boat beside a platform: scale | 4000 x 2650 | CC BY 4.0 |
| [Beaufort scale 1 to 12](https://commons.wikimedia.org/wiki/File:Beaufort_scale_12.jpg) (US National Weather Service; the set of twelve in the Commons category “Beaufort Scale”) | the sea at each wind force: whitecap cover, foam streaks, spray | 400 px | public domain |
| [North Pacific storm waves](https://commons.wikimedia.org/wiki/File:Wea00816.jpg) (NOAA) | a storm sea from a ship | 1824 x 1196 | public domain |
| [Strong gale in the North Atlantic](https://commons.wikimedia.org/wiki/File:FMIB_38004_Strong_Gale_in_the_North_Atlantic.jpeg) (Vaughan Cornish, 1910) | a gale sea, long crests | 1085 x 877 | public domain |
| [A pillar of spray](https://commons.wikimedia.org/wiki/File:A_pillar_of_spray_(48694574976).jpg) and [Breaking the waves](https://commons.wikimedia.org/wiki/File:Breaking_the_waves_(48694231493).jpg) (Terry Ballard, Hurricane Dorian’s waves on Long Island) | water breaking on structure, spray thrown up | about 2250 px | CC BY 2.0 |
| [Thunderbolts and lightning](https://commons.wikimedia.org/wiki/File:Thunderbolts_and_lightning.jpg) (ESO, Gerhard Hüdepohl) | lightning under a cloud base, at night | 7360 x 4912 | CC BY 4.0 |
| [Lightning above South-east Asia, from the ISS](https://commons.wikimedia.org/wiki/File:Lightning_illuminates_the_clouds_above_Southeast_Asia_(iss073e0204578).jpg) (NASA) | lightning inside cloud from orbit, for the planet seen from space | 8256 x 5504 | public domain |

What is still missing: two photographs of a gale sea at least 3,840 pixels across, one from about 2 m over the water and one from a deck 50 to 300 m up. The NOAA Photo Library (public domain) is the first place to look.

### Real data

| data | what | terms |
| --- | --- | --- |
| [NDBC spectral wave data](https://www.ndbc.noaa.gov/data/historical/swden/) | measured wave spectra from buoys, one file a station a year (`<station>w<year>.txt.gz`, energy in m²/Hz by frequency); the live ones are `https://www.ndbc.noaa.gov/data/realtime2/<station>.data_spec` (checked today) | NOAA, a work of the United States government, with no copyright in the United States |
| Pierson and Moskowitz (1964), *J. Geophys. Res.* 69(24) | the spectrum of a fully grown sea, from North Atlantic weather-ship records | a paper; the formula is below |
| Hasselmann et al. (1973), the JONSWAP report, *Deutsche Hydrographische Zeitschrift*, supplement A 8(12) | the spectrum of a growing sea, measured in the North Sea | the same |
| Monahan and O’Muircheartaigh (1980), *J. Phys. Oceanogr.* 10 | whitecap cover against wind speed | the same |
| Marshall and Palmer (1948), *J. Meteorology* 5 | how many raindrops of each size, for a rain rate | the same |
| Atlas, Srivastava and Sekhon (1973), *Rev. Geophys.* 11 | how fast drops of each size fall | the same |
| Moon and Spencer (1942); the CIE standard overcast sky | how bright each part of an overcast sky is | the same |

No height map is needed: there is no land. No scan of the sea can exist: it is made from physics.

## 3. The sea, in place of the ground, step by step in Houdini

All **planned**. Nothing here has run on this PC. Houdini 22, Karma XPU, the same frame and units as Tatooine ([the frame every part shares](../README.md#the-frame-every-part-shares)), with one change: the datum, y = 0, is the mean sea level, and decks stand at their measured height above it.

### Step A. Pick the sea state, by measuring the film

1. In the film’s wide shots of the sea under the platform, measure the distance between crests, with a pillar or the pad as the ruler. That is Lp, the peak wavelength, give or take.
2. Work back to the wind and the height. For a fully grown sea (Pierson–Moskowitz):
   - the spectrum is S(ω) = α g² ω⁻⁵ exp[−β (ω₀/ω)⁴], with α = 0.0081, β = 0.74, ω₀ = g / U, and U the wind at 19.5 m;
   - its peak is at ωp = 0.877 g / U, so Tp = 2π U / (0.877 g) and, in deep water, Lp = g Tp² / 2π = 8.17 U² / g;
   - its height is Hs = 0.21 U² / g;
   - so **Hs = 0.0257 Lp**, about one thirty-ninth of the crest spacing, and U = √(Hs g / 0.21).
3. If the film’s waves are steeper than one thirty-ninth (a young sea in a storm that is still growing), use JONSWAP (below) and say so.
4. Write the chosen U, Hs, Tp and Lp in the sea recipe with the frame and timecode they were measured from.

Until it is measured, the table gives the choices (calculated, g = 9.81; the wind at 10 m is the wind at 19.5 m divided by 1.10, from a one-seventh power law, which is ours):

| Hs | wind at 19.5 m | wind at 10 m | Beaufort | Tp | Lp | whitecap cover |
| --- | --- | --- | --- | --- | --- | --- |
| 2 m | 9.7 m/s | 8.8 m/s | 5 | 7.1 s | 78 m | 0.6% |
| 4 m | 13.7 m/s | 12.4 m/s | 6 | 10.0 s | 156 m | 2.1% |
| 6 m | 16.7 m/s | 15.2 m/s | 7 | 12.2 s | 234 m | 4.1% |
| 8 m | 19.3 m/s | 17.6 m/s | 8 | 14.1 s | 311 m | 6.8% |
| 10 m | 21.6 m/s | 19.7 m/s | 8 | 15.8 s | 389 m | 9.9% |
| 12 m | 23.7 m/s | 21.5 m/s | 9 | 17.3 s | 467 m | 13.5% |

Whitecap cover is W = 3.84 × 10⁻⁶ U₁₀^3.41 (Monahan and O’Muircheartaigh 1980, their robust fit). Example at Hs 8 m: 3.84 × 10⁻⁶ × 17.6^3.41 = 3.84 × 10⁻⁶ × 17,600 = 0.068. The fit was made mostly on winds under 20 m/s; above that it is stretched.

The default, until the film is measured, is **ours: Hs 8 m, a gale (Beaufort 8)**. The WMO’s words for force 8 are what the frame must show: long high waves, crests breaking into spindrift, foam blown in well-marked streaks along the wind. Check it against the National Weather Service’s Beaufort 8 photograph.

**JONSWAP**, for a sea still growing: S_J(ω) = S_PM(ω; ωp) × γ^r, with r = exp[−(ω − ωp)² / (2 σ² ωp²)], γ = 3.3 (the measured mean; 1 gives Pierson–Moskowitz back), σ = 0.07 below the peak and 0.09 above. Its peak is narrower and higher, and its waves steeper and more alike.

On Kamino the sea has no shore, so the fetch is set by the storm, not by land. A storm a few hundred kilometres across on an endless sea grows a sea close to fully grown: Pierson–Moskowitz with γ between 1 and 2 is the honest default (ours), and γ = 3.3 is for a squall line that has just arrived.

**What happens if the wind is wrong:** everything moves together. Too low, and the sea is too smooth and too short beside the pillars, with almost no white; too high, and the swell is longer than the city is wide and half the sea is white. Hs, Tp, Lp and the white all follow from the one number, so a wrong wind cannot be fixed by tuning foam.

### Step B. The spectrum in Houdini

Houdini’s **Ocean Spectrum** SOP offers two spectra: Phillips and **TMA** (Houdini’s documentation, read today). TMA is JONSWAP with a factor for shallow water; in deep water it is JONSWAP. Its parameters: Speed (wind), Direction, Swell (more or less spread of direction), Fetch (km), Chop (how sharp the crests are), Depth, Grid Size (metres), Resolution Exponent (2^n cells a side), Min Wavelength, Loop Period. Several spectra may be merged before the **Ocean Evaluate** SOP (which moves a grid) or the **Ocean Sample Layers** VOP (which evaluates at render time, in a displacement shader).

1. **Depth** at 4,000 m (ours: deep water, so the depth factor does nothing).
2. **Fetch** from Step A’s choice: long (1,000 km) for a grown sea, short for a young one.
3. **Speed**: Houdini does not say at what height its wind is measured, so do not trust it. Evaluate the spectrum on a 2 km grid, take the standard deviation of the heights, and set Speed until 4 × that standard deviation equals the chosen Hs, within 5%. Write the Speed that does it in the recipe. This is the measurement that proves the sea, before any render.
4. **Three bands, so that nothing repeats and every size has its waves** (ours). A single tile repeats every Grid Size metres, and the eye finds it from any camera that sees more than a tile. So:

   | band | Grid Size | Resolution Exponent | cell | Min Wavelength | carries |
   | --- | --- | --- | --- | --- | --- |
   | swell | 997 m | 10 | 0.97 m | 97 m | the long waves |
   | sea | 97 m | 10 | 9.5 cm | 13.3 m | the waves a person sees |
   | chop | 13.3 m | 10 | 1.3 cm | 2.6 cm | ripples, wind chop |

   The sizes are not whole multiples of each other (997, 97 and 13.3), so their repeats never line up; each band’s Min Wavelength is the next band’s Grid Size, so no wave is counted twice. Below 2.6 cm the surface is rough from rain and capillary ripples: a normal map and the material’s roughness, made from rain rings (section 4).
5. **Sample size, from the cameras.** One pixel at the centre of a frame is p = d × 36 mm / (f × 3840), d the distance and f the focal length. For the `sea` camera (28 mm) at 5 m: 5 × 36 / (28 × 3840) = 1.7 mm. For `edge` (35 mm) looking down 300 m: 8 cm. For `far` (50 mm) at 3 km: 56 cm. The chop band’s 1.3 cm cell is too coarse for `sea`’s nearest water; there the rain-ring normal map carries the rest, exactly as Tatooine’s finest surface layer adds the last millimetres.
6. **Chop**: start at 0.8 (ours) and raise it until crests are as sharp as in the Beaufort photographs, but stop before the Jacobian (below) goes negative over more than the whitecap share: past that the surface folds through itself.
7. **Foam from the surface’s own folding.** Where the horizontal displacement squeezes the surface, its Jacobian J falls; real crests break there. Take a threshold on J so that the share of the sea under it equals the whitecap cover W from Step A (6.8% at Hs 8 m). Ocean Evaluate can write this as a `cusp` attribute (to check in Houdini 22). Foam lives on after the crest passes: accumulate it over the frames with a decay of a few seconds (ours, to tune against the photographs), and stretch it along the wind into streaks.
8. **Render-time evaluation** for every camera that sees more than a few hundred metres of sea: a flat grid with the three bands evaluated in the displacement shader (Ocean Sample Layers). Karma needs the displacement bound set to the largest displacement, crest plus horizontal chop: about Hs × 1.5 (ours), 12 m at Hs 8 m. Too small a bound cuts the crests off. Whether Karma XPU runs the ocean VOPs is the first thing to test.

### Step C. Water on the structures (where the sea meets the pillars)

The spectrum cannot break on a pillar. Near the camera that sees it (`pillar`), a FLIP simulation does:

1. Houdini’s ocean tools convert the spectrum into a FLIP tank: the spectrum drives the tank’s boundary, so the waves that arrive are the same waves as everywhere else.
2. A box round one pillar (ours: 200 x 200 m, 40 m deep), particle separation 0.1 to 0.2 m (ours), 10 to 15 seconds after a warm-up.
3. The pillar as a collision; the **Whitewater** solver then makes foam, bubbles and spray from the FLIP’s curvature and speed; spray taken off crests by the wind is added as particles with the wind’s speed.
4. **Run-up**: the highest wave in a storm of a thousand waves is about Hmax = Hs × √(ln 1000 / 2) = 1.86 Hs (Rayleigh distribution), 15 m at Hs 8 m. Its crest stands about 0.6 Hmax above the mean (ours, for steep waves), and water thrown up a column can climb about as high again (ours, to check against the Hurricane Dorian photographs). So the splash zone on the pillars runs from the trough to 10 to 20 m above the sea. Above that, at 296 m, the decks see rain and wind, never the sea.

Not measured: how long such a simulation takes and how much memory it needs. Tatooine’s nearest example: a render of 575,000 moving sand grains at a 1/30 s shutter took 22 GB of the card ([weather and light](../weather-and-light.md), “What failed”). A FLIP job goes through the PC’s queue keeper (`C:\houdini-space\QUEUE.md`, and the queue comment on issue 3001), never round it.

### Step D. The masks the sea gives everyone

As the land gives `rock`, `sand` and the rest on Tatooine, the sea gives float32 maps on its grid and attributes on every structure: `foam` (0 to 1, with its age), `crest` (Jacobian under threshold), `spray` (density in the air near the surface), `wind` (x, z, m/s, from the storm), and on every structure `splash` (0 to 1 by height in the splash zone), `wet` (always 1 outdoors, with `runoff` where sheets of water run), `shelter` (from wind-driven rain, from the rain’s slant). Planned, all.

### What Tatooine’s tools do here

| Tatooine tool | on Kamino | mark |
| --- | --- | --- |
| land: `layout.py`, `walls.py`, `walls3d.py`, erosion, `light_data.py` | not used: there is no land | — |
| land’s `measure.py` (relief against lidar) | its idea is kept: the sea is measured against buoy spectra. New code: take the evaluated surface, compute its spectrum and Hs, plot it on the NDBC spectrum of a storm of the same Hs | planned |
| sky: `atmosphere.py`, `make_sky.py`, `sky_usd.py` (the clear-air sky, checked against measured Earth skies) | the molecules and the sun unchanged; dust replaced by sea salt; a cloud deck added, which is new code | the clear sky is proven by its test (measured direct, diffuse and zenith within range); the cloud is planned |
| sky: `aerial.py` (the air between camera and land) | the same closed form, with the rain’s extinction added (section 5) | planned |
| sky: `streamers.py` (blown sand as grains with drag, merged far from the camera) | its method becomes `rain.py`: drops instead of grains, the same merging by k = (r / r₀)² far from the camera | the sand version is in test; rain is planned |
| sky: `camera.py` (one camera response: white balance, incident meter, tone) | unchanged | proven on Tatooine’s chart: mean ΔE 3.6, greys within 0.3 L* |
| surfaces: `library.py` (MaterialX, hex tiling, true displacement), `rig.py`, `develop.py` | unchanged; Kamino’s recipes | in test |
| placement: point instancers, contact maps | used for props, railings, crowds; contact becomes puddles and runoff at feet and bases | in test |
| stage: `render.py`, `cameras.py`, `five.py` | unchanged, except that cameras stand on decks: the eye’s height over a deck from the city’s height file, not the land’s | in test |
| weathering: the rain causes `rain_flow`, `rain_lip`, `drip`, `wet` exist already ([what worlds share](../shared-between-worlds.md)) | Kamino’s recipe turns rain from rare to constant; salt and growth are new causes | planned |
| planet: `make_map.py`, `variants.py` | not usable yet: “water now is not read” ([making planets different](../making-planets-different.md)). Kamino from orbit is a sea under cloud: storm belts and cloud are new | planned |

## 4. Materials

Rules carried from Tatooine’s surfaces, all in test there: one MaterialX Standard Surface each, true displacement in metres, colour from measured reflectance with no light in it, blending by height on the inputs and never two finished materials, a tile wraps and is laid in hexagons.

**Water.** IOR 1.34 for sea water, so at a square angle it reflects ((1.34 − 1) / (1.34 + 1))² = 2.1%, rising to all of it at grazing: the sea under a grey sky is a grey mirror at a distance and darker under the camera. Pure water absorbs red far more than blue: about 0.35 per metre at 650 nm against under 0.01 at 450 nm (Pope and Fry 1997, to check before use). Specular roughness near 0, since the waves are geometry down to 2.6 cm and the rain rings below. **Foam**: white with albedo about 0.5 to 0.6 when fresh and dense, thinning and greying as it ages (ours, to check against Whitlock et al. 1982, and Koepke 1984, who measured 22% for the effective reflectance of real whitecaps); blended by the `foam` mask on the inputs.

**The wet layer, on everything outdoors.** A water film is a clear coat: `coat` 1, `coat_IOR` 1.33, `coat_roughness` 0.02 to 0.08 (ours), over the dry material. Porous materials (concrete, fabric) also darken, since water fills their pores; dense ones (paint, metal, plastic) do not darken, they only gain the film. Water stands in the lows: puddles by height on the deck’s own displacement, never painted as patches.

### Real scans and their use

All CC0 unless said. Poly Haven’s sizes are their true widths, from its catalogue (`C:\Users\tilak\tatooine-master\notes\ph-tex.json`).

| scan | link | width, resolution | for |
| --- | --- | --- | --- |
| anti_slip_concrete | [Poly Haven](https://polyhaven.com/a/anti_slip_concrete) | 2.5 m, 8K | the landing pad’s deck, under paint |
| metal_plate_02 | [Poly Haven](https://polyhaven.com/a/metal_plate_02) | 2 m, 8K | service decks, flat plate |
| metal_plate | [Poly Haven](https://polyhaven.com/a/metal_plate) | 0.5 m, 8K | treads of stairs and catwalks |
| rusty_metal_grid | [Poly Haven](https://polyhaven.com/a/rusty_metal_grid) | 1.8 m, 16K | gratings in the splash zone |
| blue_metal_plate | [Poly Haven](https://polyhaven.com/a/blue_metal_plate) | 2.5 m, 16K | painted plate: its fine relief, recoloured |
| painted_metal_shutter | [Poly Haven](https://polyhaven.com/a/painted_metal_shutter) | 2 m, 8K | painted metal at arm’s length |
| weathered_pvc_tank | [Poly Haven](https://polyhaven.com/a/weathered_pvc_tank) | 1 m, 8K | textured plastic: the city’s shells at arm’s length |
| concrete_panels | [Poly Haven](https://polyhaven.com/a/concrete_panels) | 8 m, 8K | the pillars, if they are concrete as North Sea gravity platforms’ legs are (ours) |
| concrete_moss | [Poly Haven](https://polyhaven.com/a/concrete_moss) | 3 m, 8K | growth in the splash zone, its pattern only |
| dashed_anti_skid_tiles | [Poly Haven](https://polyhaven.com/a/dashed_anti_skid_tiles) | 1.8 m, 8K | rubber walkways in hangars |
| Plastic010, Plastic013A, Plastic013B | [ambientCG](https://ambientcg.com/view?id=Plastic013B) | up to 8K, check each | smooth and scratched white plastic: the halls |
| PaintedMetal012, PaintedMetal014 | [ambientCG](https://ambientcg.com/view?id=PaintedMetal012) | up to 8K, check each | white and grey paint with rust: fixings and the waterline |
| Tiles036 | [ambientCG](https://ambientcg.com/view?id=Tiles036) | up to 8K, check each | glossy white tile: the halls’ floors, if the film shows joints |
| HDRIs quarry_cloudy, abandoned_slipway, teufelsberg_roof, castel_st_angelo_roof | [Poly Haven](https://polyhaven.com/a/quarry_cloudy) | 16K and up | overcast, wet, by the sea: to light the test rig under a real storm sky and check that wet materials read right. Never the frame’s sky |

ambientCG’s licence is CC0 ([its page](https://docs.ambientcg.com/license/), read today); Poly Haven’s is CC0.

### What has to be made

| what | how | mark |
| --- | --- | --- |
| the sea, the foam, the spray | Houdini, section 3 | planned |
| rain rings on water and on puddles | a periodic tile of expanding rings, their number from the rain rate (section 5) | planned |
| the city’s white shell | no scan fits: a painted composite with orange peel (0.5 to 2 mm), panel seams with real depth, fixings, scratches. Made like Tatooine’s surface tiles, at 2,000 texels a metre | planned |
| the halls’ white | the same shell, cleaner, with coves where wall meets floor | planned |
| Kaminoan skin | pale, smooth, translucent: subsurface scattering, with pores and a dry-to-moist change. The game’s map is 2,048 at most | planned |

## 5. Light, sky, air and weather

All planned, as numbers for Karma. The weather owner’s recipe holds them, each with its source.

**The overcast dome.** The CIE standard overcast sky (Moon and Spencer 1942): L(θ) = Lz (1 + 2 cos θ) / 3, θ from the zenith, so the horizon is a third as bright as the zenith. The light on level ground is E = (7/9) π Lz, so Lz = 9E / (7π).

| setting | E on level ground (ours, inside published ranges for overcast and storm days) | zenith Lz | EV100 = log2(E × 100 / 250) |
| --- | --- | --- | --- |
| `storm` | 5,000 lx | 2,046 cd/m² | 11.0 |
| `lull` | 10,000 lx | 4,093 cd/m² | 12.0 |
| `dark` | 2,000 lx | 819 cd/m² | 9.6 |
| `night` | the city’s lamps and lightning only | — | metered on the lamps |

As a DomeLight in Karma: a lat-long EXR of this distribution in cd/m² with Tatooine’s exposure of −13 on every light (Karma clamps indirect light at a colour limit of 10 in absolute units, which once made Tatooine’s frames 200 times too dark). A cloud deck with real thickness is better than the formula, since it is darker where it is thick: the sky tool’s cloud, when it exists. The formula is the stand-in and the check.

**The air.** Sea salt in place of dust (an aerosol of large particles, nearly white), and the rain. Rain’s extinction, from Marshall–Palmer drop sizes, N(D) = N₀ e^(−ΛD), N₀ = 8,000 per m³ per mm, Λ = 4.1 R^(−0.21) per mm, R the rain rate in mm/h; each drop removes twice its cross-section (geometric optics):

σ = π N₀ / Λ³ × 10⁻⁶ per metre, and the visual range is 3.912 / σ (Koschmieder, as Tatooine’s air uses).

| rain | Λ | σ | visual range | drops a cubic metre (N₀ / Λ) | median drop |
| --- | --- | --- | --- | --- | --- |
| 2.5 mm/h, light | 3.38 | 0.00065 /m | 6.0 km | 2,400 | 1.1 mm |
| 10 mm/h, heavy | 2.53 | 0.00156 /m | 2.5 km | 3,200 | 1.5 mm |
| 25 mm/h, very heavy | 2.09 | 0.00277 /m | 1.4 km | 3,800 | 1.8 mm |
| 50 mm/h, a downpour | 1.80 | 0.00429 /m | 0.9 km | 4,400 | 2.0 mm |

Example, 10 mm/h: Λ = 4.1 × 10^(−0.21) = 2.53; σ = 3.1416 × 8,000 / 2.53³ × 10⁻⁶ = 0.00156 per metre; 3.912 / 0.00156 = 2,500 m. Spray near the sea and cloud at deck height cut it further. **Ours**: `storm` at 10 mm/h.

**The falling rain** (`rain.py`, planned). Drops fall at v = 9.65 − 10.3 e^(−0.6 D) m/s, D in mm (Atlas et al. 1973): 4.0 m/s at 1 mm, 6.6 m/s at 2 mm, 8.7 m/s at 4 mm. Sideways they go nearly with the wind. The wind at the deck, from the wind at 10 m by the log law over the sea: u(z) = u₁₀ ln(z / z₀) / ln(10 / z₀), with z₀ from Charnock, z₀ = 0.011 u*² / g and u* ≈ 0.042 u₁₀ (a drag coefficient of 0.0018; both ours, from the usual published values). At u₁₀ = 17.6 m/s: z₀ = 0.6 mm, and at 296 m u = 17.6 × ln(296 / 0.00063) / ln(10 / 0.00063) = 17.6 × 13.06 / 9.67 = 23.8 m/s (the log law is stretched that high). So a 2 mm drop falls at atan(23.8 / 6.6) = 74 degrees from the vertical at deck height, and about 70 degrees near the sea. Rendered as drops with their velocity and Karma’s motion blur under a 1/250 s stills shutter (Tatooine’s lesson: a long shutter over many moving points took 22 GB of the card). A 2 mm drop falling 6.6 m/s draws a streak 2.6 cm long in 1/250 s; at 3 m from a 28 mm lens one pixel is 1 mm, so the streak is 26 pixels long and two wide. Beyond 4 m, k drops are drawn as one, as Tatooine’s sand.

**Cloud.** Low and unbroken: **ours**, a base at 300 to 600 m, so that cloud and mist sweep over the decks at 296 m, as the film suggests; to measure in the film.

**Lightning.** A flash is several strokes over about half a second; the channel is a few centimetres across with a glow round it, blue-white. For a still, one stroke: a thin emissive curve from cloud base to sea, built by a branching random walk, and a brief area light inside the cloud above it. **Ours**, to check against the ESO photograph.

**The camera**: Tatooine’s one response (`camera.py`) unchanged: Daylight white balance, incident meter, the same tone. In `night`, a flash is not metered: the exposure stays on the lamps, and the flash may clip.

### What the website needs

All planned. The site already has a Kamino sea: `src/components/galaxy/surface/ocean.js` draws it as a sum of six hand-picked Gerstner waves, “tall steep swells, whitecaps, slate”. It is not a source. The port wants:

- the same spectrum and the same seeds as Houdini, evaluated by FFT on the graphics card in three cascades of 256 x 256 (ours), so the website’s sea has Houdini’s waves; foam from the same Jacobian threshold;
- the rain as streaks near the camera, and its extinction σ in the same closed-form air as Tatooine’s `aerial.js`, so far things fade as in the Houdini frame;
- wet materials as a lower roughness and a water layer, puddles from a baked mask;
- the overcast dome as a texture, and lightning as a brief light;
- frame time and download size measured at Ultra and Low, on the same cameras, as every port is ([port to web](../port-to-web.md)).

## 6. What wears here

For the weathering tool. Every trace has a cause, and Kamino’s causes are few and constant: rain, wind-driven rain, salt spray, standing water, growth, and use. The rain causes already exist in the tool; the rest are new causes. All planned.

| trace | where and why | how, in numbers |
| --- | --- | --- |
| **rain streaks** | below every lip, sill, fixing and seam: water collects at an edge and runs down in lines, carrying dirt | `rain_lip` and `drip` with rain set constant. Streak spacing from the drip points along each edge; length to the next ledge or the ground; strongest on the faces in the lee of the prevailing wind (ours), cleanest on faces washed by wind-driven rain |
| **wind-driven rain washing** | windward faces are cleaned, lee faces and undersides keep their grime | by the rain’s slant (section 5): a face is washed in proportion to the cosine between its normal and the rain’s direction |
| **standing water** | in every low of a deck | puddles by height on the deck’s own displacement, rain rings on them |
| **salt** | where spray dries out of the rain’s reach: under overhangs, in the lee, in the upper splash zone | a white crust where `shelter` is high and `splash` or `spray` is above zero |
| **growth** | the splash zone of the pillars: a band of dark green-black algae and weed from the trough to the highest run-up, brightest and thickest at the mean waterline | a band by height (section 3, Step C: 10 to 20 m at Hs 8 m), broken by the waves’ reach |
| **rust and its bleeding** | at fixings, cut edges and scratches in paint, in the splash zone first | brown streaks down from each fixing, along the same rain flow |
| **paint chalking and fading** | weak here: the sun is seldom out | ours: much less than on Tatooine |
| **use** | landing pads: scorch rings from ships’ engines, scuffs from landing gear, tyre-like marks where loads are wheeled, oil; doorways: worn paint; hangars: everything | from the paths and pads of the city’s plan, as Tatooine’s traces come from Mos Eisley’s streets |
| **the halls** | kept clean by Kaminoans: almost no wear. Only a faint film at floor coves and scuffs at doors | ours; to check against the film |

The look to aim for is **maintained, wet and clean**, not derelict. Wear sits at the waterline and in service areas. A white city as grimy as Mos Eisley would be as wrong as one with no wear at all.

## 7. Built things, machines, people and animals

The owner’s rule (comment 7801826634, rule 8): his own files come first, and nothing new is generated after a creature, person, building, vessel or prop from a film, a series or a game. For Kamino almost everything exists in the 2017 game’s files on this PC: they are brought to our bar (true size, 4K maps or more by baking the game’s fine tiling, real relief, our wear), as Tatooine’s farmer is ([the decision](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7802094675)). Measured today from the files’ own bounds.

| thing | true size, with source | what exists | measured as stored | to do |
| --- | --- | --- | --- | --- |
| Kaminoan, male (Lama Su) | 2.29 m ([Databank](https://www.starwars.com/databank/lama-su)) | `characters/npc/creatures/kaminoan/kaminoan_01` in the owner’s extraction (`C:\Users\tilak\Downloads\BF2_Extract\web\models\`), 12,793 triangles, 49 joints; colour map 2,048 (`D:\BF2_Assets\masters`) | 2.30 m tall | keep its size; maps to 8K for the face; skin as in section 4 |
| Kaminoan, female (Taun We) | 2.13 m ([Databank](https://www.starwars.com/databank/taun-we)) | the same body | 2.30 m | a female variant: no crest, the head ornament (archivum’s Kaminoan) |
| clone trooper | 1.83 m ([Databank](https://www.starwars.com/databank/clone-troopers)) | `characters/npc/humans/rebel_clonetrooper`: Kamino armour and phase II, helmet and no helmet, 41,600 to 43,400 triangles, 48 joints | 1.84 m | within 1%; maps to 4K; many variants of wear for the crowds |
| Jango Fett | 1.83 m ([Databank](https://www.starwars.com/databank/jango-fett)) | to look for in the extraction’s heroes | — | the models lane |
| aiwha | wingspan 11 m, 1,200 kg ([archivum](https://starwars.archivum.wiki/article/aiwha)) | `characters/npc/creatures/aiwha/aiwha_01`, 3,432 triangles, 26 joints, colour 1,024 | 12.9 m wingspan, 6.1 m long | scale by 11 / 12.9 = 0.85; far too light for 100%: rebuild the body on its skeleton |
| Slave I | 21.5 m long ([archivum](https://starwars.archivum.wiki/article/slave_i), from Wookieepedia) | `gameplay/vehicles/air/slave1`; on the site’s storage, `slave1_landmark` from the Bespin level | 23.6 m along its long axis as landed | measure with and without its guns before scaling; the ships lanes own it |
| Jedi starfighter (Delta-7) | 8 m long ([Databank](https://www.starwars.com/databank/jedi-starfighter)) | not found in the game’s files; `yodasstarfighter` is in parts and still to be identified | — | the ships lanes |
| LAAT gunship | to look up | `gameplay/vehicles/air/laat`; `vehicle_air_laat` on the site’s storage | 19.5 m wide as a backdrop | the ships lanes |
| Trident assault ship (the attack from the sea) | to look up | `objects/props/landmarks/kamino/tridentclassassaultship_01` | 38.0 m long | for the battle, later |
| Tipoca City’s architecture | section 1 | 2,828 files of `levels/kamino`, 2,348 of `sb_kamino` and 2,730 of its Venator hangar on the site’s storage (`models/galaxy/bf2017/levels/…`; 160, 387 and 123 MB); the masters in `objects/architecture/kamino` (archive, barracks, cargo dock, cloning facility, corridors, domes, entrance, hangar bay, platforms, reception chamber, walkway) and `objects/props/objectsets/kamino` (antennae, medical arms, projectors, chairs, doors, the flight pod, holograms, spare clone armour) | the 463 texture masters named for Kamino: most at 2,048 or less, a few at 3,000 to 4,096 | the city lane: lay out the first platform from the game’s own level, then each piece to our bar |
| the game’s Kamino sky and light | — | `textures/galaxy/bf2017/light/kamino/` on the site’s storage: `stormy.panorama`, `stormy.clouds`, `stormy.gradient`, a colour table for outside and one for inside | — | a reference for colour only. Our sky is solved |
| the game’s sea | — | `t_water_kamino_01` colour and normal, 512 | — | not used: 512 cannot pass |

What must be made new, because the game lacks it or loses at 100%: the sea itself, the rain, the pillars’ splash zone, the aiwha’s body, Kaminoan skin at 8K, crowds of clones with variety, and every material at 4K or more.

**Clones by the thousand.** Instanced, as Tatooine’s 1.2 million stones are, with variety from the start: three or four bodies, wear variants, each with its own clip offset, so that no two neighbours march in step unless the scene asks for ranks. A 1.83 m clone beside a 2.29 m Kaminoan is the size check in every frame with people, in place of Tatooine’s grey person.

## 8. The cameras

Seven, fixed before anything is made, as on Tatooine. Lens lengths for a full-frame sensor. The first place is one platform tower of Tipoca City (section 9).

| shot | camera | what it tests |
| --- | --- | --- |
| `deck` | 1.7 m over the landing pad, 28 mm, across the pad to the city in rain | wet metal, puddles and rings, rain streaks, the domes’ size and haze with distance: everything at once |
| `edge` | 1.7 m at the pad’s rim, 35 mm, looking down 296 m to the sea | the spectrum from above: wave lengths, whitecap cover, foam streaks along the wind, no repeat |
| `pillar` | 20 m over the sea, 50 m from a pillar, 35 mm | water breaking on a structure, run-up, spray, the splash zone’s growth and rust |
| `sea` | 2 m over the water (an aiwha’s back), 28 mm | crests, spindrift, the water at grazing light, the lost horizon |
| `far` | 600 m up, 3 km from the city, 50 mm | the city on its stilts at true size, cloud base, rain’s haze, the sea’s pattern at large size |
| `hall` | 1.7 m in a white corridor, 24 mm | white without corners: no wax, light through windows from the storm, a faint wear |
| `people` | 1.7 m, 50 mm: a Kaminoan walking a hall beside clones, ranks beyond | sizes against each other, skin, armour, crowds without repeats |

Lights: `storm`, `lull`, `night` (with one lightning stroke). `sea`, `pillar` and `people` are also clips of 8 seconds, judged after the stills: the sea must move right, and a frozen sea hides a wrong period.

## 9. The order of work

### The first place to make perfect

**The landing platform**: one platform tower of Tipoca City, its pad, its pillar from deck to sea, the sea for 2 km round, and the door from the pad into the first hall. It holds every hard thing at once (sea, rain, wet, white, people) in the smallest area, and it is the film’s own place. Region coordinates: the tower’s foot at (0, 0) on the sea level.

### Sessions, and their first day

Each is a session of its own on the PC, named “Kamino ·”, with one manager. Its shared folder (ours): `C:\Users\tilak\kamino-master\`, laid out as Tatooine’s; recipes in the recipe folder under `kamino/`. Each first-day brief below is ready to paste.

**`kam-scene`** (stage, cameras, renders, the guide)
> You hold Kamino’s stage and cameras. Read `docs/worldmaking/planets/kamino.md` and Tatooine’s [assembly](../assembly.md). Today: make `stage/kamino.usda` with one sublayer a part and stand-ins for all; set the seven cameras of section 8 on the tower; put a 1.83 m clone and a 2.29 m Kaminoan in every judged frame on a layer that hides. Render the seven at 960 x 540 in `storm` with stand-ins and post one sheet. Keep the guide’s Kamino pages current. Done when every part can publish into the stage and see itself in place.

**`kam-sea`** (the sea, in place of the land)
> You hold Kamino’s sea. Read section 3 of the Kamino page. Today: measure the crest spacing in the film’s sea shots against a pillar and write U, Hs, Tp and Lp with frame numbers; build the three TMA bands; set Speed by measuring Hs on the evaluated grid; plot its spectrum on an NDBC storm spectrum of the same Hs. Then foam from the Jacobian, set to the whitecap share. Publish `sea/sea.usd` and the masks. No FLIP until the open sea passes at `edge` and `far`. Write `docs/worldmaking/sea.md` as you go.

**`kam-sky`** (the overcast, cloud, rain, lightning; the weather owner of Tatooine, or a session briefed from its page)
> You hold Kamino’s light and weather. Read section 5 and [weather and light](../weather-and-light.md). Today: the CIE overcast dome as `sky/sky.usd` with variants `storm`, `lull`, `night`; the air with salt and the rain’s extinction in `aerial.py`; then `rain.py` from `streamers.py`, drops with Atlas’s speeds and the wind’s slant. Check the dome against the Poly Haven overcast HDRIs on the grey ball. Cloud as a volume comes second.

**`kam-city`** (Tipoca City’s structures)
> You hold the city. Read section 7 and the game’s files named there. Today: find the landing platform and its tower in the game’s Kamino level, lay them out at the game’s positions with the sea 296.42 m under the decks, and measure every piece against the film’s rulers (Slave I 21.5 m, the Delta-7 8 m). Write the sizes to the city’s `sizes.json` with sources. Then the pillar and the pad first, to our bar.

**`kam-surfaces`** (materials)
> You hold what Kamino is made of. Read section 4 and [surfaces](../surfaces.md). Today: fetch the scans of section 4; make the wet layer as a coat on Tatooine’s rig with the overcast HDRIs, dry and wet side by side; then the white shell (orange peel, seams, fixings) at 2,000 texels a metre. Judge on the rig beside the Ekofisk photographs before anything goes on the city.

**Orders, not sessions:** the models lane gets the Kaminoan (male and female), the clone variants and the aiwha, with section 7’s sizes, posted on issue 3001 as `MODEL · <name>` lines; the weathering owner gets section 6 as Kamino’s recipe.

### What runs beside what

From the first hour: scene, sea, sky, city and surfaces all start together, each with stand-ins for the others. The models lane’s orders go out on the first day. The FLIP at the pillar waits until the open sea passes at `edge` and `far`. People wait for the deck and the hall to hold up empty. The planet seen from orbit (a sea under storm belts) waits until the first place passes.

### What it should cost in time

From Tatooine’s measured times on the same PC (RTX 5090, 16 cores, Houdini 22, Karma XPU):

| job | Tatooine’s measured time | Kamino’s, estimated (ours) |
| --- | --- | --- |
| solving a sky | 100 s a setting | under a minute for the overcast dome; cloud volumes not known |
| a frame at 960 x 540 | 20 to 50 s, about 20 s of it loading | the same, more with rain points and the sea’s render-time displacement |
| a surface tile | ripples about 10 min, pavement 6, the cap 3 | a white shell tile, about 5 min |
| a rig frame at 960 x 540 | about 75 s | the same |
| 3840 x 2160 judged frame | not yet measured (estimated 5 to 15 min) | longer: white halls need many bounces and no denoiser |
| FLIP at the pillar | none on Tatooine | hours, through the queue: to be measured first at coarse resolution |

Tatooine’s first day, with about ten sessions, got the light and the size right but not yet the materials. Kamino’s first place has fewer kinds of thing but harder ones. Estimated (ours): the open sea and the overcast passing at `edge` and `far` on day 2; `deck` and `hall` on day 3 or 4; `pillar` and `people` after that.

## 10. What will go wrong here

| failure | how it shows | the cause, and the cure |
| --- | --- | --- |
| **wax domes** | smooth white with soft gradients, no edge catching light | no fine relief and one roughness everywhere under a shadowless sky. Real relief: orange peel, seams, fixings, scratches, the water film and its runs |
| **a repeating sea** | from `far` and `edge`, the same patch again in a grid | one tile; use three bands of sizes that are not multiples of each other (section 3) |
| **a soft, round sea** | waves like hills of jelly, no sharp crests | too little chop and too coarse a band; raise chop until crests are sharp, add the 1.3 cm band and the rain rings |
| **waves at the wrong size** | the sea looks like a pond or a model tank beside the pillars | the wind was picked by eye. Measure Lp in the film, set Hs = 0.0257 Lp, measure Hs on the grid |
| **painted foam** | foam in blobs that do not follow crests or wind | foam from noise. Take it from the Jacobian, set its share to W, age and streak it along the wind |
| **a blue sea** | bright blue water | a clear-sky habit. Under overcast the sea is the sky reflected, plus a little dark green-grey from below; sample against the gale photographs |
| **vertical rain** | rain falls straight down like a shower | the wind left out of the drops. At deck height the slant is about 74 degrees |
| **rain as fog** | an even haze, no streaks near the camera | only the extinction was done. Drops within a few metres as streaks, haze beyond |
| **glitter or a full card** | rain as sparkling dots, or 20 GB renders | Tatooine’s two lessons with sand: merge far drops by k = (r / r₀)², and use a 1/250 s shutter |
| **dry wet** | decks look damp but not wet; puddles as flat patches | no coat layer, or puddles not by height. The film on everything, water standing in lows, rings in the water |
| **cut crests** | waves with flat tops or holes | the displacement bound under the sea’s real reach: set it to about 1.5 Hs |
| **noisy white halls** | grain that will not go in the halls | white rooms need many bounces. More samples, never the denoiser on judged frames; larger windows as light portals |
| **lightning blows the frame** | the meter jumps with the flash | meter on the lamps and let the flash clip, as a camera would |
| **clones in step** | ranks of identical figures moving as one | one body, one clip. Variants, offsets, wear |
| **the game’s 2K maps** | blur at 100% on armour, skin and walls | as on Tatooine: bake the game’s fine tiling into 4K and 8K, and the 8K face from new pores |
| **trembling points** | jitter in rain and spray far from the origin | points far from their own origin; keep each tower’s points near its own origin and move it with a double-precision translate, as Tatooine does |
| **the horizon line** | a sharp line where sea meets sky | the air or the rain left out at distance; with σ at 10 mm/h nothing past 2.5 km keeps its contrast |

## Sources

Sources on Kamino, opened on 17 December 2026: [the archivum’s Kamino](https://starwars.archivum.wiki/article/Kamino), [Kaminoan](https://starwars.archivum.wiki/article/kaminoan), [aiwha](https://starwars.archivum.wiki/article/aiwha) and [Slave I](https://starwars.archivum.wiki/article/slave_i) (all from Wookieepedia, CC BY-SA 3.0; the archivum’s Tipoca City page was empty); the Databank’s [Kamino](https://www.starwars.com/databank/kamino), [Lama Su](https://www.starwars.com/databank/lama-su), [Taun We](https://www.starwars.com/databank/taun-we), [clone troopers](https://www.starwars.com/databank/clone-troopers), [Jango Fett](https://www.starwars.com/databank/jango-fett) and [Jedi starfighter](https://www.starwars.com/databank/jedi-starfighter).

Physics: Pierson and Moskowitz 1964; Hasselmann et al. 1973; Bouws et al. 1985 (TMA); Monahan and O’Muircheartaigh 1980; Marshall and Palmer 1948; Atlas, Srivastava and Sekhon 1973; Moon and Spencer 1942 and the CIE overcast sky; Koschmieder 1924; Charnock 1955; Pope and Fry 1997, Whitlock et al. 1982 and Koepke 1984 (not opened for this page: check before use). Houdini: the [Ocean Spectrum SOP](https://www.sidefx.com/docs/houdini/nodes/sop/oceanspectrum.html) page, read today.

Our own files, measured today: the game’s bodies and pieces in `C:\Users\tilak\Downloads\BF2_Extract\web\models\` and its texture masters in `D:\BF2_Assets\masters\` (the owner’s extraction, used as he allows, [its page](../../assets/battlefront-2017.md)); the site’s storage list, `C:\Users\tilak\tatooine-master\notes\bucket-keys.tsv`; Poly Haven’s catalogue in `notes\ph-tex.json` beside it.
