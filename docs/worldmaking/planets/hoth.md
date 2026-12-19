# Hoth

Part of [making a world](../README.md). The plan for the second world, written on 17 December 2026 while Tatooine is still being made, so that a manager session can start Hoth from this page alone. What the two worlds share, and how each stays itself, is on [what worlds share](../shared-between-worlds.md); how Tatooine's numbers were worked out is on [numbers and decisions](../numbers-and-decisions.md).

**Every recipe here carries one of three marks.** **Proven**: a picture or a measurement shows it works, and the page says which. **In test**: being tried on Tatooine now. **Planned**: not tried. Nothing on Hoth has been made yet, so every Hoth recipe is planned; where it leans on a Tatooine tool, the tool's own mark is given. A number is followed by its source; a number of our own choosing is marked *ours*; a number worked out here shows its formula with the values put in.

The owner, 17 December: "Nothing should look like wax and stuff", and "outline innndeth for other planets like kamino Hoth and coruscant (different kind of planets that aren't desert etc)".

## What makes Hoth look like Hoth

Tatooine's look is carried by opaque things: rock and sand, coloured and shaped by water long gone and by wind. Hoth's look is carried by **light inside a white material** and by **wind**. Snow and ice let light in, scatter it and let it out again; everything is nearly one colour; and what shape there is, from the sharp ridges in the snow to the drift behind a walker's foot, was cut by one wind blowing from one side.

**What nobody may forget.**

1. **Snow is not white paint.** Fresh snow reflects 0.96 to 0.99 of visible light (Warren 2019, below), so it lives near the top of what a camera holds. Its texture is in small shadows, in glints off single grains, and in the blue of its shade. Lose any of the three and it reads as icing.
2. **The shade on snow is blue because the sky is blue**, not because of the snow. The blue that comes *out of* snow only shows where light has travelled several centimetres inside it: in holes, footprints deeper than a few centimetres, the walls of a trench, a crevasse. Light that is blue everywhere is wrong in both directions.
3. **One wind made everything.** Sastrugi (the sharp ridges that wind cuts into hard snow), drifts, scoured hollows round rocks, rime on the windward side of a walker, and blowing snow must all agree with one wind map. A drift on the wrong side is seen at once.
4. **Wax is the failure here more than anywhere.** Snow rendered with light scattering too far inside it, or smoothed, is the definition of wax. The setting that causes it is given in section 4, with the number that prevents it.
5. **Nothing gives scale except what we put there.** There are no trees and no buildings on the plain. People, tauntauns, tracks, the trench and the walkers carry the size, and a wrong-sized walker makes the whole world wrong.
6. **Exposure.** A camera that meters off the snow turns it grey. Tatooine's camera already uses an incident meter (it measures the light falling, not the light reflected), so snow lands 2.3 to 2.4 stops over middle grey (0.9 / 0.18 = 5, log2 5 = 2.3, for snow that is not fresh; 0.97 / 0.18 gives 2.4 for fresh). That is inside the tone curve's shoulder, where the snow's texture is squeezed: test it on the first day (section 5).

**How it differs from the other worlds.** Tatooine is opaque rock and sand under a clear, dusty sky. Kamino is water: rain, sea and a wet clean city. Coruscant is built from top to bottom. Hoth is the one where the ground itself is translucent, where cloud and blowing snow are part of the light, where land is shaped by ice flow and wind instead of rivers, and where almost nothing has colour except people, machines and dark rock.

## 1. What the sources show

Trust, in order: the film as seen (*The Empire Strikes Back*, 1980), the series, the Databank and reference books, Legends, the real filming places, our own choice. The archivum wiki (`starwars.archivum.wiki`) carries the fandom wiki's pages; it credits Wookieepedia under CC BY-SA 3.0, so facts may be taken from it but its text and pictures are not copied.

### The planet

| what | value | source | mark |
| --- | --- | --- | --- |
| diameter | 7,200 km (radius 3,600 km) | archivum wiki, Hoth | reference |
| day | 23 standard hours | archivum wiki | reference |
| year | 549 local days | archivum wiki | reference |
| gravity | 1.1 standard in fan databases; no canon value found | see the decision below | **decide** |
| star | one, named Hoth; Hoth is its sixth planet | archivum wiki; Databank ("sixth planet") | reference |
| moons | three (archivum); "numerous" (Databank) | both | the Databank counts first: several moons, number ours |
| air | breathable; people go unmasked in the film | archivum wiki; the film | film |
| night | down to −60 °C | archivum wiki | reference |
| daytime | cold enough to need full cold-weather gear, warm enough for tauntauns to work; nights kill them | Databank, tauntaun | Databank |
| surface | frozen plains, glaciers, mountains; a third ocean (archivum gives 33% surface water, frozen) | archivum wiki; Databank ("glaciers", "plains") | reference |
| named places | Echo Base, the north ridge, Clabburn Range, Icefall Plains, Moorsh Moraine, Wampa Mountain, Outpost Beta, Shyloah's Crest | the film (the north ridge, Echo Base); archivum wiki (the rest) | film, then reference |

**The decision on gravity.** At 7,200 km across, 1.1 g needs a mean density of ρ = 3g / (4πGR) = 3 × 10.79 / (4π × 6.674e-11 × 3.6e6) = 10,700 kg/m³, more than iron (7,900). No real rock planet is that dense. The film shows people walking, running and falling as they do on Earth. **Take 1.0 g (the film as seen) and keep the 7,200 km**, and write both into `planet/sizes.json` with this reason. Gravity enters four formulas below (the ice cap's height, crevasse depth, the air's scale height, how far blown snow flies); each gives its value at 1.1 g too, so the choice can be changed in one key.

**The horizon** on a sphere of radius R from eye height h is d = √(2Rh). With R = 3,600 km: from 1.7 m, √(2 × 3.6e6 × 1.7) = 3.5 km (Tatooine: 4.2 km); from 20 m, 12 km; from 120 m, 29 km; from 2,000 m, 120 km. A 22.5 m walker is wholly above the horizon for a person standing up to √(2R·1.7) + √(2R·22.5) = 3.5 + 12.7 = 16.2 km away. Beyond that its legs sink first: the walkers coming over the curve of a small world is a true and cheap effect. **Calculated.**

### What the film shows

- **The probe lands.** A pod streaks down and strikes a snow plain; a probe droid rises from the crater. Open plain, low light.
- **Luke on patrol** on a tauntaun across snow slopes and ridges in sunlight, then the wampa. Its lair is an ice cave: walls of glassy ice, icicles, bones, Luke hung upside down from the ceiling.
- **Echo Base inside.** Caverns cut into ice and rock: a large hangar with snowspeeders, the transports and the *Millennium Falcon*; corridors with insulated panels, cables, steam; the command centre; the medical bay with its bacta tank; tauntaun stables. The walls are ice, cut smooth by tools in places and rough in others.
- **The search at dusk.** The storm rises; Han rides out; the blizzard and the night. Luke collapses in blowing snow. Han cuts open his tauntaun and builds a shelter.
- **The rescue next morning.** Snowspeeders over open snow under a clear sky.
- **The battle.** Walkers march from the north ridge across a wide snow plain; Rebel troops in trenches cut in the snow with dish turrets and heavy blasters; the ion cannon fires at a Star Destroyer; snowspeeders trip a walker with a tow cable; walkers fire on the shield generator and destroy it; the transports escape; the *Falcon* leaves the hangar. The light is flat and bright, the sky pale, the horizon soft.

### Climate, sky, light and colour

- **Light.** Three kinds are seen: a low sun under a clear sky (patrol, rescue), a bright even overcast (the battle) and a dark storm (the search). No source gives the star's kind; the film shows a white sun (*ours*: about 5,800 K, section 5).
- **Colour.** Snow white to pale blue-grey in shade; ice from white (bubbly) to deep blue (dense, in caves and crevasses); rock dark grey to black where it pierces the snow; people in grey and white cold gear; walkers in grey; orange and red only in the Rebel pilots' suits and a few lights.
- **Wind.** Constant and strong enough to lift snow on the plain in several shots; a blizzard at night.

### Places and things, with their size

| place or thing | size | source | mark |
| --- | --- | --- | --- |
| AT-AT walker | 22.5 m tall | Databank | Databank. The game's model measures 21.93 × 26.30 × 9.83 m (2.5% short) |
| snowspeeder (modified T-47) | 5.3 m long | Databank | Databank. The game's measures 5.54 m long, cannons included: check |
| tauntaun | 2 m at the shoulder | Databank | Databank. The game's measures 2.67 m to the top of the head, 3.38 m long |
| wampa | 2.5 m (Databank); 2.5 to 3 m, 150 kg (archivum) | both | take 2.5 m |
| *Millennium Falcon* | 34.75 m long | Databank | Databank |
| person | 1.8 m | the guide's ruler | ours |
| ion cannon | no source gives it | the game's measures 43 × 44 × 43 m | measure against the film's framing |
| shield generator | no source gives it | the game has only a ruin (283 × 31 × 188 m with its debris) | from the film's framing |
| Echo Base hangar | no source gives it | the game's kit names carry sizes in centimetres (`hangarlargewall_01_3072x2048`: 30.72 × 20.48 m) | measure one piece to confirm the unit |
| trench | no source | the game's trench kit (`arcticbase_snowtrench_01_straight_512`: 5.12 m a piece) | from the film: a person stands in it with head and shoulders above the rim |
| GR-75 transport, AT-ST, probe droid | not checked yet | first job of the sources session | open |

## 2. Real places that look like it

| place | what it gives | real data |
| --- | --- | --- |
| **Finse and Hardangerjøkulen, Norway**: the filming place. The glacier lies about 5 km south of Finse station; 73 km², from 1,050 to 1,863 m above the sea, at most 380 m thick ([Wikipedia](https://en.wikipedia.org/wiki/Hardangerj%C3%B8kulen)) | the plain, the ice cap's edge, the outlet glaciers, the dark rock round it | Kartverket's national height data, CC BY 4.0, credited "©Kartverket" ([terms](https://www.kartverket.no/en/api-and-data/terms-of-use); check each product's own record); ArcticDEM (below): Finse lies at 60.6° N, at the southern edge of its cover, so check the tile index first |
| **Svalbard** | polar desert, glaciers with crevasse fields, nunataks (rock peaks standing through the ice), moraines | Svalbard DTM 5, a 5 m grid, CC BY 4.0, Norwegian Polar Institute ([record](https://data.norge.no/en/datasets/4d62e5e6-f44a-4cb7-ad19-204398f528ad/svalbard-dtm-5); the record says it is no longer kept there; the institute's own page is linked from it) |
| **Greenland and the Canadian Arctic** | ice-cap edges, crevasse fields | ArcticDEM strips and mosaics at 2 m, 50 km tiles ([PGC](https://www.pgc.umn.edu/data/arcticdem/)); free, with PGC's acknowledgement and the citation Porter et al. 2023, doi:10.7910/DVN/3VDC4W ([policy](https://www.pgc.umn.edu/guides/pgc-coordinator-guide/acknowledgement-policy/)) |
| **Antarctica** | sastrugi fields, blue-ice areas, nunataks | REMA at 2 m; same terms, citation Howat et al. 2019, *The Cryosphere* 13, 665 |
| **Athabasca Glacier, Canada; Breiðamerkurjökull, Iceland** | crevasses close up | the photographs below |

### Photographs to work from

Each is on Wikimedia Commons, checked on 17 December; the licence and pixel size are the file page's. Only CC0, public domain and CC BY are named. Most photographs of Hardangerjøkulen there are CC BY-SA: look at them in the browser, do not download them.

| file | size | licence | for |
| --- | --- | --- | --- |
| [Hardangerjøkulen, luftfoto](https://commons.wikimedia.org/wiki/File:Hardangerj%C3%B8kulen,_luftfoto.jpg) | 2,500 × 1,661 | CC0 | the ice cap's shape from the air (form only: under 3,840 wide) |
| [Jøkulen](https://commons.wikimedia.org/wiki/File:J%C3%B8kulen.jpg) | 3,072 × 2,304 | public domain | the glacier from the ground |
| [Sastrugi](https://commons.wikimedia.org/wiki/File:Sastrugi.jpg) | 5,312 × 3,541 | CC BY 4.0, Havardtl | sastrugi, the `snow` shot |
| [Sastrugi at Dawn](https://commons.wikimedia.org/wiki/File:Sastrugi_at_Dawn.jpg) | 5,472 × 3,648 | CC BY 4.0, John Hardin | sastrugi under a low sun |
| [Anta0183](https://commons.wikimedia.org/wiki/File:Anta0183_(19778502135).jpg) | 4,904 × 3,016 | public domain, NOAA | a sastrugi field |
| [Ripples in the Snow](https://commons.wikimedia.org/wiki/File:Ripples_in_the_Snow_(12353750794).jpg) | 7,360 × 4,350 | CC BY 2.0, Korona Lacasse | small wind forms |
| [Crevasse, Athabasca Glacier 4824](https://commons.wikimedia.org/wiki/File:Crevasse_Athabasca_Glacier_4824.jpg) and [4833](https://commons.wikimedia.org/wiki/File:Crevasse_Athabasca_Glacier_4833.jpg) | 6,000 × 4,000 | CC BY 4.0, ImagePerson | crevasse walls, the blue inside |
| [Crevasse at Breiðamerkurjökull 2588](https://commons.wikimedia.org/wiki/File:Crevasse_at_Brei%C3%B0amerkurj%C3%B6kull,_Iceland,_20240719_1410_2588.jpg) (and 2641, 2647, 2650 of the same series) | about 4,000 × 6,000 | CC BY 4.0, Jakub Hałun | crevasses close up, dirty ice |
| [Columbia Glacier, serac close-up 1462](https://commons.wikimedia.org/wiki/File:Columbia_Glacier,_Serac_Close-Up,_March_29,_1984_(GLACIERS_1462).jpg) | 3,000 × 3,000 | public domain, Austin Post (USGS) | seracs (the towers of ice where crevasses cross) |

Each photograph goes into `refs/` with its row in `credits.json`, as Tatooine's do. Six of them are kept back for the blind test ([the last test](../the-last-test.md)) and shown to nobody who works on Hoth. **Missing:** a photograph of a glacier ice cave and of rime, both CC BY or freer, at 3,840 wide or more: the sources session's first search.

### Measured numbers for snow and ice

| what | number | source |
| --- | --- | --- |
| albedo of clean snow, visible | 0.99 at 400 nm falling to 0.96 at 700 nm | Warren 2019, *Phil. Trans. R. Soc. A* 377: 20180161, doi:10.1098/rsta.2018.0161 |
| absorption length of pure ice | about 2 m at 700 nm, about 200 m at 400 nm | the same: "Ice is a weak filter for red light". Table: Warren and Brandt 2008 |
| snow grain radius | typically about 100 µm | the same |
| density: snow on an ice sheet; firn; glacier ice | 300–400; 550–830; from about 830 (where the air is shut into bubbles) to 917 kg/m³ | the same |
| soot in snow | 0.2 ppb in Antarctica, 2 ppb on Greenland, about 20 ppb in the rest of the Arctic | the same |
| crevasse depth, temperate glacier | 23.5 to 28 m (Kaskawulsh) | *Journal of Glaciology*, "Primary transverse crevasses" |
| crevasse spacing | 30 to 96 m, 2.7 to 3.3 times the depth in warm ice; 57 to 66 m in cold ice | the same |
| sastrugi | about 1 to 2 m long, long axis along the wind that made them; 5 to 20 m apart at Summit, Greenland | *The Cryosphere* 10, 743 (2016); the Summit study it found |
| sastrugi height | not found with a source: **first number for the sources session to find** | Filhol and Sturm 2015, "Snow bedforms: a review", *J. Geophys. Res. Earth Surface*, is the place to start |

## 3. The ground, step by step in Houdini

Tatooine's land is made by water: stream power cuts the canyons, beds break along joints into walls ([land](../land.md)). Hoth's is made by ice and wind: a rock bed, an ice cap flowing over it, crevasses where the ice is pulled apart, snow laid and stripped by the wind. The order:

1. **The bed** (rock under the ice) at 25 m over the 24 km region.
2. **The ice** on the bed: thickness and flow, at 25 m.
3. **Where the ice breaks**: crevasses and seracs from the flow's strain.
4. **The faces near a camera** in three dimensions: ice cliffs, crevasse walls, seracs, the ice caves of Echo Base.
5. **The snow** on top: depth, drifts, sastrugi, bare blue ice where the wind strips it.
6. **The masks** and **the light maps**.

### What Tatooine's tools do here

| Tatooine's tool (its mark there) | on Hoth |
| --- | --- |
| `layout.py`, stream power at 24 m (in test) | **other numbers, one new law**: the rock bed was shaped by ice before it was buried. Swap the river's incision law for glacial erosion, rate = K·u_b (u_b the ice's sliding speed; Hallet 1979, exponent near 1), so valleys come out U-shaped and cirques form at their heads |
| `walls.py`, beds broken along joints (in test) | **unchanged idea, other numbers**: dark rock outcrops and nunataks (gneiss and schist round Finse) break the same way, with no solution pans. Its block logic also makes seracs (step 3). Lift the block logic out into a library first, so both can call it |
| `walls3d.py`, `wallmesh.py`, a density volume meshed in Houdini (in test) | **unchanged**, used far more: ice cliffs, crevasse walls, seracs, cave walls, overhanging cornices. Hoth needs more volume than Tatooine; budget for it |
| `erode.py`, Houdini's Heightfield Erode (in test) | **not used on ice or snow**: water erosion makes Tatooine's curtains, and on snow it makes melted wax. Used only on bare rock |
| `finish.py`, `usd_tile.py`, `light_data.py` (in test) | **unchanged**, with Hoth's masks |
| `ripples.py`, Nishimori and Ouchi's sand model (in test) | **other numbers** for snow ripples (grains about 0.2 mm, density 917 not 2,650), plus **new code** for sastrugi: a hardening term (snow left in place sinters, bonds and resists the wind) |
| `ground.py`, the 40 m patch at 5 mm, surfaces met by height (in test) | **unchanged**; snow fills the lows between rocks exactly as sand does |
| `rock_top.py` (in test) | other numbers, pans switched off |
| `pavement.py` (in test) | other numbers, for moraine: frost-shattered angular stones in silt and grit |
| — | **new**: `ice.py` (the ice cap's flow), `crevasses.py`, `snowcover.py` (drifts and stripping), the sastrugi term, the cave carver |

### Step 1. The bed

Make the region's rock surface as Tatooine's layout does, with the glacial law. Its bedrock relief decides where the ice will break: a step of 50 m in the bed under 300 m of ice is an icefall. *Ours*: build two or three steps under the outlet glacier near the first place, where the first cameras can see the icefall. **Planned.**

### Step 2. The ice: how thick, how fast

**The quick check** (Nye's perfectly plastic ice cap). The ice surface stands h = √(2τ₀x / (ρg)) over a flat bed at distance x from the edge, with τ₀ the stress at which ice yields, about 100 kPa. For a cap 5 km from edge to middle: √(2 × 1e5 × 5,000 / (917 × 9.81)) = 333 m. Hardangerjøkulen, about that size, is at most 380 m thick ([Wikipedia](https://en.wikipedia.org/wiki/Hardangerj%C3%B8kulen)), so the formula is of the right size. At 1.1 g, 318 m. **Calculated; checked against one published number only.**

**The real tool, `ice.py`** (new, numpy and numba in the terrain venv), the shallow-ice approximation: ice flows down its surface slope as a diffusion of thickness H,

∂H/∂t = ∇·(D∇s) + b, with D = 2A(ρg)ⁿ Hⁿ⁺² |∇s|ⁿ⁻¹ / (n + 2),

where s is the surface height, b the yearly snow gained or lost (the mass balance), n = 3 (Glen's flow law) and A the softness of ice: 2.4e-24 Pa⁻³ s⁻¹ at 0 °C, about 3.5e-25 at −10 °C (Cuffey and Paterson 2010, *The Physics of Glaciers*). Settings and their reasons:

- **Cell**: 25 m over the 24 km region (961² cells), as Tatooine's drainage net is 24 m. Ice smooths everything under about ten times its thickness, so nothing finer is needed in this step.
- **Time step**: explicit, stable while dt < Δx² / (4 D_max). With H = 300 m, slope 0.03: D = 2 × 2.4e-24 × (917 × 9.81)³ × 300⁵ × 0.03² / 5 = 1.5e-3 m²/s, so dt < 25² / (4 × 1.5e-3) s, about 1.2 days. Run to steady state (no change in H over a few hundred years); expect about 10⁵ steps, some 20 minutes on four threads. **Estimate.**
- **Mass balance**: *ours*: gain above an equilibrium line, loss below it, gain lifted on the lee of ridges where the wind drops snow. Put the line so the outlet glaciers end on the plain near the first place.
- **Out**: `ice/<tile>/thickness.npy`, `surface.npy`, `velocity.npy` (x and z, metres a year), `strain.npy` (the three surface strain rates).

**A check of the speed.** The stress at the bed is τ_b = ρgH|∇s| = 917 × 9.81 × 300 × 0.03 = 81 kPa, and the surface moves u_s = 2A τ_bⁿ H / (n + 1) = 2 × 2.4e-24 × (8.1e4)³ × 300 / 4 = 1.9e-7 m/s, 6 m a year: a slow, small ice cap, as Hardangerjøkulen is. **Calculated.**

### Step 3. Where the ice breaks

A crevasse opens where the ice is pulled harder than it can bear. From Glen's law the stress at a surface strain rate ε̇ is τ = (ε̇ / A)^(1/n); at the 100 kPa that breaks ice, ε̇ = Aτ³ = 2.4e-24 × 1e15 = 2.4e-9 per second, about 0.08 a year. So in warm ice, **crevasses where the surface stretches faster than about 8% a year**: over the bed's steps, at the sides of an outlet, where the flow spreads. Vaughan (1993, *Journal of Glaciology*) found ice cracking at stresses between about 90 and 320 kPa: draw the threshold per place from that range (*ours*), so the field's edge is ragged.

- **Direction**: each crevasse runs across the direction of greatest stretching (the principal strain), so transverse in the middle of a glacier, at 45° near its sides (chevrons), radial where it spreads.
- **Depth** (Nye): d = 2τ / (ρg) = 2 × 1e5 / (917 × 9.81) = 22 m; 20 m at 1.1 g. Kaskawulsh's measured 23.5 to 28 m agree.
- **Spacing**: 2.7 to 3.3 times the depth in warm ice (the same paper), so 60 to 73 m, drawn from a lognormal spread as Tatooine's joints are (*ours*). Width: tens of centimetres to a few metres at the top, closing downward as a wedge. Above the equilibrium line most are bridged by snow, with a sag over each.
- **Seracs**: where two sets cross, the ice is cut into blocks; Tatooine's `walls.py` block logic does exactly this ("bed thickness" = crevasse depth, "joint sets" = the two crevasse sets; a block stands whole or has fallen). Blocks lean downhill and their tops round under sun and wind; fallen ones lie in the crevasse below.
- **Code**: `crevasses.py` (new) writes the crevasse lines and the serac blocks; the volume of step 4 cuts them. **Planned.**

### Step 4. The faces near a camera

As on Tatooine, a height field cannot hold an upright or overhanging face, so near each camera the ice is a density volume built across the face, then meshed. The setting that matters is the same: 0.2 m voxels across the face (`walls3d.py`; a 120 m box at 0.2 m is 314 million voxels), Houdini's Convert Volume at 0.5, PolyReduce to half, normals with a 35° cusp. Never smooth the signed distance more than a voxel: a smoothed ice wall is the wax again.

- **Crevasse walls**: smooth and glassy near the top where wind polishes them, layered lower down (the year bands of the firn, a few centimetres to a metre each, as partings are on Tatooine), icicles under the lip, a snow bridge as a thin overhanging slab.
- **Ice cliffs** at the outlet's front and round the base: vertical faces cut by vertical cracks, blocks fallen at the foot, dirty bands from the bed.
- **The ice caves of Echo Base**: tunnels and halls carved out of the volume by signed distances. Two finishes, both seen in the film: cut by tools (flat planes, regular scallops of a cutter; the game has such a piece, `hangarsnowcave_01_lasercutwall_01`) and natural (melted and refrozen, rounded hollows a few tens of centimetres across, icicles). Natural scallops are sized by the air that melted them; *ours*: 0.2 to 0.6 m.
- **Out**: `ice/<shot>/faces.usd`, with each face's data on its points: `depthIntoIce` (metres, for the blue), `layer`, `fresh` (newly broken), `polish`.

### Step 5. The snow

1. **How deep, from where the wind takes and drops it** (`snowcover.py`, new). The near-ground wind from the land's `wind` mask (the same mask Tatooine's land makes). Snow is lifted where the wind speeds up (ridges, the windward side of anything standing) and dropped where it slows (lee slopes, hollows, the lee of rocks and walkers). Dry snow starts to move at a wind of 4 to 11 m/s at 10 m, 7.7 m/s on average (Li and Pomeroy 1997, *J. Appl. Meteor.*: check the paper before using). The lee drift behind a snow fence half open to the wind grows to about 35 times the fence's height when full (Tabler's snow-fence guide: check); behind a solid thing it is shorter, *ours*: 10 to 15 heights.
2. **Bare ice** where the wind strips the snow: the blue-ice areas, where wind also sublimates ice at about 5 cm a year (Warren 2019).
3. **Sastrugi** on hard, old snow: the ripple model with hardening (above). Long axis along the wind, a steep front facing into it, often undercut with an overhanging prow, as the CC BY photographs show. Near cameras they are geometry, at 5 mm, inside the 40 m ground patch.
4. **Soft fresh snow** in the lee and in hollows: smoother, its relief only the small ripples and the grains.
5. **Densities** go with each kind, for footprints and for the weathering tool: fresh 50 to 200 kg/m³, wind-packed 300 to 400, firn 550 to 830 (Warren 2019; Cuffey and Paterson 2010).

### Step 6. The masks every part reads

Float32, 0 to 1 unless said, in `land/<tile>/` beside Tatooine's kind: `ice` (bare glacier ice), `blueice` (old dense ice), `firn`, `snow` (depth in metres), `fresh`, `packed`, `sastrugi`, `crevasse` (0 to 1, with `crevasseDepth` in metres), `serac`, `bridge` (a snow bridge), `rock`, `moraine`, `drift`, `scour`, `shelter`, `wind` (x and z, m/s), `iceThickness` (m), `velocity` (m a year), `bed` (rock index). `light_data.py` then makes sky visibility and horizon angles from the same heights the game draws.

### The sample sizes, in order

| what | sample | why |
| --- | --- | --- |
| bed and ice | 25 m over 24 km | ice smooths what is under ten thicknesses |
| crevasse lines | 1 m | a crevasse's width is a metre or so |
| the land's tile | 1 m everywhere, 0.1 m near the cameras | as Tatooine (PLAN.md) |
| faces near cameras | 0.2 m voxels | as Tatooine's walls |
| ground patches | 5 mm, 40 m square | as Tatooine's `ground.py` |
| snow tiles | 0.5 mm, 4 m | as Tatooine's surfaces: one pixel of the `snow` shot is 0.23 mm at its nearest |

## 4. Materials

**Scanned** (checked on the sources' own lists on 17 December; Poly Haven and ambientCG are both CC0).

| scan | size as scanned | what it is | for on Hoth | mark |
| --- | --- | --- | --- | --- |
| [Poly Haven `snow_02`](https://polyhaven.com/a/snow_02) | 2 × 2 m | smooth powdery snowfield | grain-scale relief only (under 1 mm, as Tatooine kept only the sand scans' fine relief) | planned |
| [Poly Haven `snow_01`](https://polyhaven.com/a/snow_01) | 2 × 2 m | rough snow with footprints | trampled snow round the base and the trench | planned |
| Poly Haven `snow_03`, `snow_04` (4 m), `snow_05` (3 m) | | trampled, muddy snow | the base's mouth, where machines and people churn it | planned |
| [Poly Haven `snow_field_aerial`](https://polyhaven.com/a/snow_field_aerial) | 80 × 80 m | a snowfield from the air, with mud | the colour's variation over tens of metres seen from `over` | planned |
| [ambientCG `Snow005`, `Snow006`, `Snow011` to `Snow015`](https://ambientcg.com/list?q=snow) | 8K | photogrammetry (the rest of ambientCG's snow is procedural: do not use those as real) | `Snow005` fresh, `Snow006` icy steps, `Snow013` footprints and frost, `Snow014` frozen | planned |
| [Poly Haven `dark_rock`](https://polyhaven.com/a/dark_rock), `dark_rock_02`, `rock_face_04` | 2.4, 2.0, 2.0 m | dark, fractured, layered rock | outcrops and nunataks: gneiss and schist as round Finse | planned |
| Poly Haven `aerial_rocks_01`, `_04` | 80 m | rock with moss from the air | the ridges from `over` | planned |
| the cliff kit already on the PC (`walls/scans/`: `coastal_cliff_01`, `_02`, `_04`, `mountainside`, `rock_face_01`, `_02`, `cliff_side`) | 1.8 to 92 m | Tatooine's cliff scans | the same raw scans, recoloured dark, with snow on their ledges ([what worlds share](../shared-between-worlds.md)) | in test on Tatooine |
| Poly Haven `boulder_01` (1.27 × 1.83 × 1.0 m, with lichen), `rock_moss_set_01`, `_02` | as scanned | boulders, a scatter | erratics (boulders the ice left) on the plain; lichen fits Legends, where tauntauns eat it | planned |

**Ice is not scanned anywhere free**: ambientCG's four ice materials are procedural lake ice. Ice is made from physics.

**What has to be made**, and how:

- **Snow**: MaterialX Standard Surface (or OpenPBR). Base colour from the measured albedo, linear: about (0.96, 0.98, 0.99) for red, green and blue (Warren 2019's 700, 550 and 400 nm values, set to Rec.709 by the CIE observer as the sky tool does: to do properly from Warren and Brandt's table). Specular IOR 1.31 (ice). Roughness from the grains: about 0.6 for fresh snow, 0.3 for wind-polished crust. **Subsurface: weight 1, colour = the albedo, radius = the light's transport length**, worked out next. **Planned.**
- **How far light goes in snow.** Snow is ice grains in air. The grains scatter light every σ⁻¹ metres, with σ = 3ρ_s / (2ρ_i r) = 3 × 350 / (2 × 917 × 100e-6) = 5,725 per metre; each scatter mostly goes forward (asymmetry g ≈ 0.89), so light's direction is lost after ℓ* = 1 / (σ(1 − g)) = 1 / (5,725 × 0.11) = **1.6 mm**. That is the subsurface radius. Red is absorbed in ice over about 2 m and blue over 200 m (Warren 2019), so in snow (38% ice by volume at 350 kg/m³) red light fades over 1 / √(3σ_a(σ_a + σ(1 − g))) = 5 cm, green over about 17 cm and blue over about 53 cm (the green value is from a straight line between the two ends: use the real table). **This is where the blue in a footprint comes from, and why a 1 cm dent shows none of it.** The renderer gets it right by itself if the radius is the real 1.6 mm and the colour is the real albedo. Widen the radius to centimetres to "get more blue" and the snow turns to wax. **Calculated; to test on the rig first.**
- **Glints.** At 0.3 m from the ground a pixel is 0.23 mm and a grain 0.2 to 2 mm, so single grains are geometry and catch the sun. They come from the 0.5 mm height and from a fine normal layer of facets, not from noise. No denoiser touches them ([what photoreal is](../what-photoreal-is.md), 9).
- **Glacier ice**: dense, bubbly, translucent. Bubbles are the scatterers: white ice is full of them, old blue ice has few, and its albedo in the visible falls toward about 0.6 (read from Warren 2019's figure 7, after Dadic et al. 2013: read the figure properly before use). As a material: subsurface with a long radius (tens of centimetres to metres) and an absorption giving red 2 m and blue 200 m. In the volume step the faces carry `depthIntoIce` so the cave lights can be checked against it.
- **Rock**: Tatooine's recolour of the scans (`recolour.py`), to dark grey. Reflectance of the rock is a measurement still to find: the USGS spectral library (splib07, public domain) has gneiss and schist.
- **Frost and rime**: from the weathering tool (section 6).
- **Cloth, metal, the base's panels**: from the models lane, worn by the weathering tool with Hoth's recipe.

## 5. Light, sky, air and weather

Tatooine's sky tool works as it is: it solves the sky in 19 wavelengths over a spherical planet and was held to measured Earth skies (direct sun 98 klux against 90 to 110 measured; zenith 4.9 kcd/m² against 2 to 8): **proven** on Tatooine ([weather and light](../weather-and-light.md)). Hoth needs another recipe, `scripts/houdini/world/recipes/hoth/sky.json`, and one new thing, cloud.

### The numbers for Karma

| input | value | how |
| --- | --- | --- |
| star | 5,800 K, *ours* | no source gives Hoth's star; the film shows a white sun |
| sunlight above the air | about 108 klux, *ours* | a planet's temperature goes as [S(1 − A)]^¼. Earth absorbs with an albedo near 0.3; a snowball near 0.6. To be 48 K colder (240 K instead of 288 K, *ours*) the light needed is S_H/S_E = (0.7 / 0.4) × (240 / 288)⁴ = 0.84 of Earth's 128 klux. So most of Hoth's cold is its whiteness, and its sun is barely dimmer than ours |
| sun's angular radius | 0.245°, *ours* | 0.267° (our sun from Earth) × √0.84 |
| softness of shadows | anything 20 m above the snow casts an edge 20 × tan(0.49°) = 0.17 m wide | the distance to the shadow times the sun's diameter, 0.49° |
| air at the ground | 1 bar, dry, breathable | the film; the archivum wiki |
| air's scale height | H = R_air T / g = 287.05 × 243 / 9.81 = 7.1 km (6.5 km at 1.1 g); T = 243 K (−30 °C), *ours* | thinner over its height than Tatooine's 8 km |
| dust and haze | aerosol optical depth 0.05 at 550 nm on a clear day, *ours* | clean polar air; background polar values reported by Tomasi et al. 2007 (*J. Geophys. Res.*): check before use. Tatooine's clear day is 0.12 |
| ice crystals in the air | a weather state, `diamond`: optical depth 0.1 to 0.3, almost no change with wavelength (crystals far larger than light's wavelength), strong forward scattering | *ours*, to set against a photograph |
| ground albedo spectrum | snow's: 0.99 at 400 nm to 0.96 at 700 nm | Warren 2019. Over snow, light bounces between ground and sky many times: the higher orders of the solve, which are already traced, matter more here than on Tatooine |
| camera | Tatooine's, unchanged: Daylight white balance at 5,500 K, an incident meter, the tone that keeps values under 0.75 and rolls off about 3.5 stops over grey | **proven** on a chart: mean ΔE 3.6, greys within 0.3 L* |

**The settings** (*ours*, from the film): `patrol` (sun 12° up, clear), `battle` (bright overcast, sun about 25° up behind it), `dusk` (sun 2° below the horizon, the storm rising), `night` (the storm, −60 °C, only the base's lamps and the speeders' lights).

**Overcast is new.** The sky tool cannot make cloud ([weather and light](../weather-and-light.md), Left). Two ways, tried in this order:

1. *Quick*: a dome by the standard overcast sky, L(γ) = L_z (1 + 2 sin γ) / 3 (Moon and Spencer 1942; the CIE overcast sky), γ the height above the horizon, so the zenith is three times as bright as the horizon. Over snow the light is then multiplied by the bounces between snow and cloud base: E / E₀ = 1 / (1 − a_snow a_cloud) = 1 / (1 − 0.9 × 0.6) = 2.2 (*ours*: 0.6 for the cloud base seen from below). This is the whiteout: shade and sun fill until a ridge's two sides differ by nothing, and the horizon is lost. **Calculated.**
2. *Real*: a cloud layer as a volume in Karma, with the snow below, so the bounces are traced. Shared with Kamino's storm and the forest's mist ([what worlds share](../shared-between-worlds.md), the largest single saving).

**Blowing snow** (from `streamers.py`, **in test** for sand on Tatooine):

- Same physics (a grain leaves the bed, flies with gravity and drag through the wind's log profile), with ice grains: density 917 kg/m³, radius 0.05 to 0.2 mm.
- **New**: snow grains are light enough that much of them goes up into suspension. Drifting snow stays below eye height, 1.8 m, and does not cut what a standing person sees; blowing snow rises above it and does (the WMO's two words). A suspended layer above the hopping grains is new code.
- **Visibility** by Koschmieder: V = 3.912 / σ. A blizzard by Environment Canada's rule has visibility under 400 m, so σ = 3.912 / 400 = 0.0098 per metre; a whiteout of 50 m needs 0.078.
- **Out**: grains as USD points with velocities near the camera (as on Tatooine) and a volume beyond, at 1/250 s for stills. On Tatooine a 1/30 s shutter over 575k points took 22 GB of the card: keep the stills shutter.

**What to test on the first day, before anything is made**: Tatooine's rig with a flat patch of the scanned snow under each light, the 18% grey ball, the chrome ball and the chart. Measure (a) where sunlit snow lands on the tone curve (it should be about 0.9, inside the shoulder) and whether its texture survives the roll-off; (b) the colour of open shade on snow against a photograph; (c) a 1 mm, 1 cm and 10 cm hole in the snow under the `patrol` sun, for the blue. If (a) fails, propose the change to the weather lane, which owns the camera; never fix it in one world alone.

### What the website needs

- The sky as the same tables (`src/tatooine/air/aerial.js` is the closed form the sky tool shares with the site): Hoth's domes and aerial tables per setting.
- **Snow in the browser**: three.js has no cheap random walk inside a material. Bake the blue of depth instead: a map of how deep each texel's light could go (from the ground's height and the faces' `depthIntoIce`), and tint by it; a wrap term for the soft terminator; a glint layer (a normal per grain that sparkles only where it faces between sun and eye), at Ultra only.
- **Blowing snow** as GPU particles near the camera and a height fog beyond.
- **What the site has now**: the game's Hoth level drawn on the site ([its evidence](../../superpowers/evidence/bf2017-levels/hoth/README.md): 1.69 M triangles and 153 draw calls on Ultra), the game's sky probes for Hoth as HDR cube maps ([skies](../../superpowers/evidence/bf2017-hoth/skies.md)), and the game's ice sounds in `public/audio/galaxy/bf2017/` (`ambience-ice-cracks-*`, `ambience-ice-pings-*`, `ambience-alien-wampa-*`). The master world replaces the level's ground; the sounds stay.

## 6. What wears here

For the weathering tool (`scripts/houdini/world/weathering/`, on `claude/tatooine-weathering`): its causes are worked out on the surface (sun, wind, blast, rain, settling dust, touch) and its effects are written per material. Hoth needs a recipe, `recipes/hoth/weathering.json`, and two new effect files, `snow.py` and `ice.py`. Every entry *ours* until a source is found, except where named.

| wear | cause in the tool | what it does | numbers |
| --- | --- | --- | --- |
| **rime** | wind | ice grown from supercooled fog on whatever faces the wind: feathers that point *into* the wind, on edges and thin things first (antennas, rails, the walkers' guns) | millimetres to tens of centimetres long; only on the windward side |
| **hoar frost** | sun (none at night), shelter | feathery crystals on still, clear nights on cold metal and snow | 1 to 10 mm |
| **snow plastered** | wind, settle | wet or wind-driven snow stuck to windward faces, even steep ones; on ledges and the tops of things | steep faces hold it to about 60° (*ours*); level tops hold it all |
| **drifts and scour** | wind, shelter | a drift in the lee of everything, a hollow scoured on the windward side and round each rock's foot | drift lengths in section 3 |
| **ice in seams** | settle, sun | melt by day and refreeze: ice in seams, under ledges, round warm things | icicles under any edge the sun or the base's heat reaches |
| **melt round heat** | touch (new: heat) | round the generators, vents, the ion cannon, the hangar mouth: wet dark snow, a refrozen glaze, then bare ground | radius from each source's heat, *ours* |
| **snow blast** | blast | blown snow wears rock as blown sand does, lower down: polished, fluted rock on the windward side | below about 1 m (*ours*: snow is softer and lighter than sand) |
| **frost shattering** | — (the land) | angular rock broken by ice in its cracks; fresh pale faces on dark rock | the scree of section 3 |
| **traces** | the ground-traces tool | footprints and tauntaun tracks with raised rims; in wind-packed snow old prints stand *above* the surface after the wind strips the soft snow round them; walker footprints a metre deep; speeder wakes | print depth from the snow's density: fresh snow takes a boot to 20 cm, packed snow 2 cm (*ours*) |
| **battle** | — (placement) | scorched, melted craters with dark rims; soot on snow (soot is the strongest darkener of snow there is, Warren 2019); wreck debris; smoke stains on the base's mouth | crater sizes from the weapons' sources |
| **machines** | touch, settle, blast | grime from lubricant at joints, snow caked on feet and lower legs, carbon scoring, paint chipped at edges; little rust in the cold | as Tatooine's metal, with frost in the seams ([what worlds share](../shared-between-worlds.md)) |

Prove each on one wall of 4 × 4 m, as the weathering lane's brief asks (`notes/start-tat-weathering.md` in the shared folder, which already names "frost, rime and wind-packed snow for Hoth").

## 7. Built things, machines, people and animals

**What exists.** The owner's extraction of the 2017 game (`C:\Users\tilak\Downloads\BF2_Extract\web\models\`, read only; maps 2,048 at most, in `D:\BF2_Assets\`) has a full Hoth level, 547 different meshes in the site's storage under `models/galaxy/bf2017/levels/hoth/game/hoth_01/` (with its `level.json`, `lights.json`, `scatter.json`, height maps and probes), and the bodies and clips below. Brought to our bar as Tatooine's are: true size from the sources, maps baked to 4K or 8K from the game's fine tiling layers, real relief, our wear ([the decision](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7802094675)). Where a body must be made new, Tripo first, Meshy only where Tripo fails ([decided](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7802716557)). Triangles and sizes below were measured from the files on 17 December.

| thing | true size | what exists | what must be done |
| --- | --- | --- | --- |
| AT-AT | 22.5 m tall (Databank) | `gameplay/vehicles/ground/at-at/vehicle_ground_at-at_sp_mesh.glb`: 108,400 triangles, 21.93 m tall; a wreck (`atat_wreck_01`); 32 clips on `atat_ske`; `clips-atat.glb` on the storage | scale to 22.5 m (or prove the Databank wrong against the film), 8K maps, snow and frost on feet and legs, the walk with weight: each foot sinks and throws snow |
| snowspeeder | 5.3 m (Databank) | `airspeeder_static_donotuse_mesh.glb`: 32,944 triangles, 5.54 m; a cockpit; moving parts (flaps, guns, hatch) as separate pieces | check the 4.5%; carbon scoring; a wake in the snow |
| tauntaun | 2 m at the shoulder (Databank) | `characters/npc/creatures/tauntaun/tauntaun_01/`: 55,195 triangles, saddled and bare, 26 clips; `crew/tauntaun.glb` on the storage | fur at our bar (a groom, not cards), breath in the cold, the game's skeleton kept |
| wampa | 2.5 m (Databank) | nothing in the game | make new (Tripo first), groomed white fur, its lair |
| Rebels in cold gear; snowtroopers | 1.8 m | `characters/rebel/rebel_soldiersnow/`; `crew/snowtrooper.glb` (18.3 MB); `hothtrooper` in the crew folder | the shared 248-joint skeleton; frost on fabric, breath |
| Luke and Han in Hoth gear | 1.8 m | `characters/hero/luke/luke_hoth_01/`; `crew/hanhoth.ultra.glb` (20.3 MB) | as the models lane's rule for named characters: the game's own file, nothing generated after a film's character |
| ion cannon | no source | `objects/props/landmarks/hoth/bd_ioncannon_01/`: 18,597 triangles, 43 m | size from the film's framing; snow on its dome |
| shield generator | no source | only a ruin, `bd_shieldgenerator_01` | make the whole one from the film |
| Echo Base inside | the game's kit names | the hangar, corridor, wall and cave kits (`hangarsnowcave_01_*`, `corridor_01_*`, `hangarlarge*`, `arcticice_icecave_*`, icicles, bones for the wampa's lair), medical bay pieces (`fx_7medicassistant_01`, `droidbmedical_01`), stables (`o_hot_stablegate_01`, haybales) | the ice walls are ours (section 3, step 4); the kit dresses them |
| trench and its guns | from the film | `arcticbase_snowtrench_01_*`, `cabletrench_0*_hoth_01`, DF.9 (`df9_01_static`), E-web, Atgar tower (`atgar14fdptower_*`) | cut into our snow, not laid on it; packed-snow walls |
| GR-75 transports, *Falcon* | 34.75 m for the *Falcon* (Databank); the GR-75 to check | `transportgr75_01_*`, `millenniumfalcon_01_landmark` | the ships' lanes own ships: order from them |
| probe droid | to check | not found in the level | make new |
| rocks of the game | — | `arcticbase_rock_*`, `rockwall_*` (2,048 maps) | use Poly Haven's scans instead: the game's rock loses at 100% |

A size with no source does not pass ([scale](../../health/SCALE.md)). Every row goes into `planet/sizes.json` before its thing is made.

## 8. Cameras that prove it

Seven, fixed before anything is made, the same from the first day to the last. Lens lengths for a 36 mm sensor.

| shot | camera | what it tests |
| --- | --- | --- |
| `snow` | 0.3 m over sastrugi, 50 mm, the `patrol` sun low from the side | the snow's form at every size, glints, the blue in hollows, no wax |
| `trench` | 1.7 m in the trench, 28 mm, looking north over its rim to the plain and the ridge | packed-snow walls, people, guns, scale against a walker far off |
| `crevasse` | 1.7 m at a crevasse's lip, 35 mm, looking down and along it | ice layers, the blue with depth, a snow bridge, the edge |
| `hangar` | 1.7 m inside the hangar at its mouth, 24 mm, looking out | cut ice walls, the base's lamps against daylight, speeders, people at work |
| `walker` | 1.7 m on the plain, 85 mm, toward a walker 500 m off in drifting snow | true size, the air, blowing snow, feet in snow, tracks |
| `over` | 300 m over the base's ridge and the plain, 28 mm | the shape of the ice cap and the ridges, crevasse fields, no repeats |
| `storm` | 1.7 m at `dusk` and `night`, 35 mm, a rider in the blizzard | blowing snow, low light, lamps, breath |

A 1.8 m person, 18% grey, stands in every judged frame. The `snow` shot needs, at its nearest, the same 4,340 texels a metre as Tatooine's `ground` ([numbers and decisions](../numbers-and-decisions.md)).

## 9. The order of work

**The first place to make perfect** (*ours*): a 2,048 m square holding Echo Base's mouth in a dark rock ridge under the ice cap's edge, the plain north of it with the trench line 1 to 2 km out, and one outlet glacier with a crevasse field and an icefall on its side. It holds every kind of ground Hoth has, as the canyon mouth holds Tatooine's. Walkers come from the north ridge, as in the film.

**The sessions.** One manager and six builders, as Tatooine is run (its plan, `PLAN.md` in the shared folder, under "The sessions": one part a builder, one owner for each shared thing, large files outside git); the models lane and the weathering lane take orders. Hoth's shared folder is its own, `C:\Users\tilak\hoth-master\` (*ours*), laid out as Tatooine's. Each brief below is the builder's first day.

**`hoth-sources`** (the research, the true sizes, the planet)
- Read this page, `docs/research/2026-10-09-planet-geographies.md` (Hoth), and the archivum and Databank pages named above.
- Write `sources/` for every place and thing in sections 1 and 7, film first; settle the gravity (section 1) and the star.
- Fill `planet/sizes.json`: GR-75, AT-ST, probe droid, the shield generator, the ion cannon, the hangar.
- Find sastrugi heights, a CC BY ice-cave photograph and a rime photograph; download the CC0 and CC BY photographs of section 2 into `refs/` with credits, six kept back.
- Download the height data: Kartverket round Finse, ArcticDEM tiles of Hardangerjøkulen and one Svalbard glacier.
- Push the recipe `recipes/hoth/planet.json` with its own seed ([making planets different](../making-planets-different.md): one seed is one geography).

**`hoth-ice`** (the land)
- Write `ice.py` (section 3, step 2) and run it on a synthetic bed first: a 10 km cap must come out about 330 m thick in the middle (the plastic check).
- Then the bed by the glacial law over the 24 km region at 25 m, and the ice on it.
- `crevasses.py` from the strain; compare the crevasse field's spacing and depth with the numbers of section 2.
- Measure against ArcticDEM at 2 m the way Tatooine's land is measured against lidar (relief over 1, 8, 64 m; slopes; the spectrum's slope).
- Publish the masks of step 6 and a clay frame of `over`.

**`hoth-snow`** (surfaces)
- First the rig test of section 5 (tone, shade colour, holes): one afternoon, no new code.
- Fetch the snow and dark-rock scans of section 4; make the snow material with the 1.6 mm radius and the measured albedo; render the rig at 10° and 60° beside two sastrugi photographs.
- Add the hardening term to `ripples.py` and grow a 4 m tile of sastrugi.
- Write down every number with its source in `recipes/hoth/surfaces.json`.

**`hoth-sky`** (weather and light)
- `recipes/hoth/sky.json` from section 5; run `test_atmosphere.py` and `make_sky.py` for `patrol` and `dusk`.
- The overcast dome by the standard overcast sky, with the snow–cloud bounce; one frame of the grey ball and chart under it.
- Snow grains in `streamers.py` and the suspended layer; the visibility check by Koschmieder.

**`hoth-placement`**
- Erratics and scree on the rock and the moraine from the scans; drifts and scour round each from the wind mask.
- The trench line cut into the snow along the film's line; the base's mouth; tracks from the hangar to the trench and the stables.

**`hoth-scene`** (the stage, the cameras, the renders, the guide)
- `stage/hoth.usda` with sublayers only, the seven cameras and the 1.8 m person, the render command; stand-ins until each part exists.
- Keep this page and `the-last-test.md`'s Hoth rows.

**What runs beside what.** `hoth-sources` and `hoth-scene` start together and decide nothing for the others except sizes and cameras. `hoth-ice` and `hoth-snow` start the same hour: the snow tiles need no land, and the land needs no snow until step 5. `hoth-sky` needs only the recipe. `hoth-placement` starts once the first masks exist. The models lane starts at once on the AT-AT, the tauntaun and the wampa.

**What it should cost in time**, from Tatooine's measured runs on the same PC (RTX 5090, 16 cores, Houdini 22). Hours are estimates, marked so.

| step | Tatooine's measured time | Hoth's estimate |
| --- | --- | --- |
| the sky's solve | 100 s a setting; the self-test 30 s | the same, once the recipe exists; the overcast dome, half a day to write (estimate) |
| fetching scans | thirteen 8K stones in about 20 minutes | about the same for ten snow and rock scans |
| a surface tile | ripples about 10 minutes, pavement about 6 | sastrugi about 15 minutes once the term works (estimate) |
| the land's walls | 75 to 125 s for 600 m at 0.5 m; a 120 m volume at 0.2 m, 25 s; its mesh, about 2 minutes | `ice.py` about 20 minutes to steady state (estimate); volumes as Tatooine's |
| a test frame | 960 × 540: 21 to 49 s; a rig frame about 75 s | slower with random-walk subsurface: plan on twice (estimate) |
| a 3840 × 2160 judged frame | 5 to 15 minutes (estimated, not yet measured) | more, for the subsurface and the snow in the air |
| the planet's variants | about 10 minutes for nine | the same |

Tatooine's first night, with six builders and five workflows, gave research, tools, the first frames and the cause of the wax, and no frame that passes. Hoth starts with the stage, the camera, the sky solver, the placement and the scan tools already made, so its first day should go to what is new: ice, snow and cloud.

## 10. What will go wrong here, and how it shows

| fault | how it shows | the cause, and what to do |
| --- | --- | --- |
| **wax** | soft, milky snow with no edges, light glowing through ridges | a subsurface radius in centimetres, or a smoothed height: keep 1.6 mm and the measured albedo; never smooth a signed distance |
| **icing sugar** | snow flat white, no form | sunlit snow lost in the tone's shoulder, or the camera metering off the snow: the rig test of section 5 |
| **grey snow** | a dull grey field | albedo set too low, or exposure from the snow: albedo 0.96 to 0.99, the incident meter |
| **blue everywhere** | the whole frame cyan | a cold grade, a blue base colour, or a radius too wide: the blue belongs to the sky's shade and to deep holes only. No grade |
| **the judge fails clean snow** | a fresh plain fails the 15% flat rule | Tatooine's rule was set from desert photographs. Measure the share of flat ground in Hoth's own photographs first and set Hoth's own threshold |
| **sastrugi in a grid** | ridges equally spaced and equally sized, a pattern from `over` | one size everywhere: draw from the measured spread (5 to 20 m apart), and let the wind map turn them |
| **drifts that disagree** | a drift on the windward side, rime on the lee | two winds: every part reads the one `wind` mask |
| **straight crevasses** | cracks like ruled lines, one width | not from strain: they must follow the principal strain, chevron at the sides, wedge-shaped, bridged above the equilibrium line |
| **glass ice** | clear, empty ice like a window | no bubbles: glacier ice is white with bubbles near the surface and blue only where dense and deep |
| **curtains of ice** | the walls of crevasses and cliffs ribbed down their height | a height field drawing an upright face: faces near cameras are volumes |
| **fireflies and noise** | bright specks in the snow, grain that will not clear | the random walk in snow at few samples. More samples, not a denoiser (it smears the glints); test the cost on the rig |
| **floating things** | a walker or a rock sitting on the snow | nothing is set into the snow: every foot and rock sinks by the snow's density and has its drift and its scour |
| **a whiteout with no depth** | an overcast frame with no sense of distance | real, and the film shows it, but only in `battle`; keep the trench, people and walkers in frame to carry the size |
| **a game piece at 100%** | low triangles, 2,048 maps, painted lighting | the level's rock and backdrops: replace with scans; keep the game's kit only for built things, baked to our bar |
| **the wrong size** | a walker that looks small on the plain | the Databank's 22.5 m against the game's 21.93 m, and the horizon's 3.5 km: check both before placing |
| **a planet that cannot be** | none in a frame; a question later | 1.1 g at 7,200 km: the decision of section 1, written down |

## Sources

- *The Empire Strikes Back* (1980), as seen.
- starwars.com Databank: [Hoth](https://www.starwars.com/databank/hoth), [tauntaun](https://www.starwars.com/databank/tauntaun), [wampa](https://www.starwars.com/databank/wampa), [snowspeeder](https://www.starwars.com/databank/snowspeeder), [AT-AT walker](https://www.starwars.com/databank/at-at-walker), [Millennium Falcon](https://www.starwars.com/databank/millennium-falcon), [Echo Base](https://www.starwars.com/databank/echo-base), [Imperial probe droid](https://www.starwars.com/databank/imperial-probe-droid).
- archivum wiki (Wookieepedia's text, CC BY-SA 3.0): [Hoth](https://starwars.archivum.wiki/article/hoth), [wampa](https://starwars.archivum.wiki/article/wampa), [T-47 airspeeder](https://starwars.archivum.wiki/article/t-47_airspeeder), [v-150 Planet Defender](https://starwars.archivum.wiki/article/v-150_planet_defender) (no size given).
- Warren, S. G. 2019, Optical properties of ice and snow, *Phil. Trans. R. Soc. A* 377: 20180161; Warren and Brandt 2008, *J. Geophys. Res.* 113, D14220 (the table of ice's absorption).
- Cuffey, K. M. and Paterson, W. S. B. 2010, *The Physics of Glaciers*, 4th edition (Glen's law, A, n, densities).
- Nye 1951 and 1955 on the plastic ice cap and crevasse depth; Vaughan 1993, *J. Glaciol.* 39, on stresses that crack ice; "Primary transverse crevasses", *J. Glaciol.* (Kaskawulsh); Hallet 1979, *J. Glaciol.* 23, on glacial erosion.
- Filhol, S. and Sturm, M. 2015, Snow bedforms: a review, new data and a formation model, *J. Geophys. Res. Earth Surf.* 120.
- Moon, P. and Spencer, D. E. 1942 (the overcast sky); Koschmieder 1924 (visibility).
- Kartverket, ArcticDEM, REMA, the Norwegian Polar Institute: licences and citations in section 2.
- Poly Haven and ambientCG: CC0, each scan's page named in section 4.
- The 2017 Battlefront, the owner's extraction, used with his permission on this non-commercial site ([its page](../../assets/battlefront-2017.md)).
