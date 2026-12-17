# Coruscant

Part of [making a world](../README.md). A plan, written on 17 December 2026 while Tatooine was being made, so that a manager session can start Coruscant the next day from this page and the pages it links. Nothing on this page has been built for Coruscant yet.

Every recipe here carries one of three marks:

- **proven**: a picture or a measurement shows it works, and the page says which;
- **in test**: being tried now, on Tatooine;
- **planned**: not tried.

A Tatooine tool that has run and been measured is not therefore proven for Coruscant. On 17 December nothing on Tatooine passed as photoreal yet: the canyon’s light and size were right, and its ground and cliffs looked like wax until a stand-in colour that hid the real materials was found and taken out ([assembly](../assembly.md), “What failed”).

## What makes Coruscant, and what nobody may forget

Coruscant is a planet with no land to be seen. One city covers it from pole to pole, built level upon level for thousands of years. On Tatooine the land carries the picture and a few buildings stand on it; here the city *is* the land. So the work that Tatooine spends on rock, sand and erosion is spent here on streets, blocks, towers, windows, light and grime, and on the air between towers.

What makes its look, in the order a visitor notices it:

1. **Height and depth at once.** Towers rise far above the walkways, and between them the city falls away into levels that never see the sun. There is no ground at the foot of the frame, only more city going down into haze.
2. **Haze that tells distance.** A tower a few kilometres off is paler and bluer than one nearby, and the deep canyons are filled with lit murk. Height is announced by the air.
3. **Traffic in lanes.** Ribbons of vehicles run on fixed lines between the towers, at several heights.
4. **Light from inside.** By night the planet is lit by millions of windows, signs and lamps, with each district its own colour; by day the windows are dark glass that mirrors the sky and the towers.
5. **Clean above, old below.** The top is simple, tapering and clean; the depths are patched, retrofitted, stained and wet.

What nobody may forget:

- **Every window has a room behind it**, from 1 m to orbit. A painted window pattern is the first thing that gives a city away.
- **Nothing repeats where the eye can find it**, though the city is built from kits. A kit is a set of modular pieces (wall bays, corners, roofs) put together by rules.
- **True size**, and one 1.8 m person in every judged frame. The site’s own Coruscant models stand at three different sizes today (below); none of them is a source.
- **The deep city is lit by lamps at noon**: below about five street widths there is effectively no sky ([the city research](../../research/2026-12-16-real-cities-as-form-and-the-planet-wide-idea.md), 2.3).
- **The planet from orbit is not one even glow**, by day or by night.

How it differs from every other world: Tatooine, Hoth and Kamino are worlds of rock, ice or sea, lit mostly by the sun and the sky, and most of each picture is natural surface at every size. Coruscant is the one world where most of the light in many frames comes from lamps, where the near field is made of hard, flat, man-made surfaces whose flaws are the whole of their realism, and where the scale runs from a 3 cm door handle to towers of kilometres in one frame. Its hardest problems are therefore repeat, light emitted by the city itself, and rendering cost, not geology.

## 1. What the sources show

Sources in the order of trust the lane uses: the films as seen, the series, the Databank and reference books, Legends, real filming places, our own choice (marked **ours**). The fandom wiki refuses scripts and the archivum copy of its Coruscant article was still empty on 17 December, so the facts below were read on [Jedipedia’s Coruscant](https://jedipedia.net/wiki/Coruscant) (which keeps canon and Legends apart), [the Databank](https://www.starwars.com/databank/coruscant) and [Wikipedia’s Coruscant](https://en.wikipedia.org/wiki/Coruscant). A manager’s first task is still to write the research note, `docs/research/<date>-coruscant-the-planet.md`, every fact with its link and its tier, as Tatooine’s was (`docs/research/2026-12-17-tatooine-the-planet.md`).

### The planet

| what | value | tier and source |
| --- | --- | --- |
| diameter | 12,240 km (radius 6,120 km) | canon, Jedipedia (its note 3); the site’s prepared row uses the same (`src/lib/land/flight/named/coruscant.js`) |
| day | 24 standard hours | canon, Jedipedia |
| year | 365 standard days (368 in Legends) | canon, Jedipedia |
| moons | four; Legends names Centax-1, -2, -3 and Hesperidium | canon for the count, Legends for the names |
| population | one trillion (two trillion in the Legends sourcebook *Coruscant and the Core Worlds*, 2003) | canon, Jedipedia; Wikipedia for the sourcebook |
| climate | artificial and temperate | canon (Databank; Jedipedia) |
| air | breathable, an oxygen mix | canon, Jedipedia |
| gravity | not stated anywhere read | **ours**: 1 g |
| levels | 5,127, the richest at the top | Wikipedia, citing a fan article of 2021: treat as Legends at best |
| water | no seas; the polar caps hold 29 % of the planet’s water and are melted and piped to the districts | Legends, uncited on Jedipedia |
| what it looks like from space | its name comes from the city’s glitter seen from space | Wikipedia (design history) |

### Places seen, and their sizes

The films and series show the Federal District (the Senate, the Jedi Temple, 500 Republica, Padmé’s apartment), the Uscru entertainment district and its club, CoCo Town and Dex’s Diner, the skylanes of the chase in *Attack of the Clones*, the battle over the city in *Revenge of the Sith*, Mon Mothma’s and Dedra Meero’s Coruscant in *Andor*, and the Works in the books ([Wikipedia](https://en.wikipedia.org/wiki/Coruscant), “Appearances”). The map that puts these at true distances on the sphere was made for the site on 16 December and is **ours** where the sources say nothing: `docs/superpowers/specs/2026-12-16-coruscant-mapped.md` on the branch `claude/atlas-worlds-1-coruscant-city` (pull request 2988). Its frame: the Senate’s dome at the origin, at 30° N 60° W, x metres east and z metres south.

| place or thing | size | tier and source | at (x, z) from the Senate, m |
| --- | --- | --- | --- |
| the Senate building | about 2 km across, mushroom-shaped | Jedipedia, uncited; the owner’s model on the branch of #2988 is drawn 2,100 m across | 0, 0 |
| its rotunda’s pods | 1,024, each for twelve or more | Jedipedia, uncited | inside |
| statues on the Senate plaza | 30 m tall | a reference book, *Alle Welten und Schauplätze* as Jedipedia cites it (its note 1) | 0, −1,600 (ours) |
| the Jedi Temple | a ziggurat with five spires, the central one far taller; it rules the skyline for several kilometres | canon (Databank: “crown of five spires”); Jedipedia for the form; no height in any source read | 0, −6,000 (ours) |
| the Temple’s height | about 1 km | the universe research note gathered for #2988; not checked here: **to measure** against the film | |
| Monument Plaza and Umate, the last bare peak of the old mountains | a rock through the plaza floor | Legends, Jedipedia’s Legends infobox | 0, −5,000 (ours) |
| 500 Republica | a residential tower among the tallest | canon (film); its storeys and docks in the #2988 note are Legends, unchecked | −3,200, −800 (ours) |
| the Works | flat, burnt-out industry next to the Senate district | Legends (*Labyrinth of Evil*) | 15,000, 2,500 (ours) |
| an underworld portal, down to Level 1313 | a shaft 400 m across | **ours** (#2988) | 4,500, 3,500 |
| towers in general | up to about 6,000 m over the walkways | the #2988 research, unchecked: **to measure** | everywhere |

The site’s Coruscant today, for comparison only: on the flight (`#/fly/coruscant`) the Senate stands 460 m across and the Temple 420 m, 1.5 km apart; on the galaxy’s ground site (`src/components/galaxy/surface/sites/coruscant.js`) the Temple’s collision box is 100 m and the Senate’s radius 56 m; on the branch of #2988 they are 2,100 m and 1 km. Three sizes for one building is the failure the scale rule exists to stop ([`docs/health/SCALE.md`](../../health/SCALE.md)). None of them is a source.

### Sky, light and colour, as the films show them

- **One sun**, and a sky of Earth’s colours: blue by day, gold and orange at dusk, deep blue-black at night with the city’s glow under it. The sun’s kind is not stated in any source read. **ours**: a G star like the Sun, 5,778 K, 0.27° in radius, about 128 klux above the air (Earth’s values).
- **Haze in layers**: the towers fade with distance, and the canyons below the walkways fill with lit murk, so that “a single building can vanish into the haze long before it meets a street” (the site’s atlas record, quoted in the #2988 note).
- **Colours**: the top city pale grey, cream and white, with the Temple warm stone; glass taking the sky; the lower levels darker, with sodium orange, blue-green and white lamps and coloured signs. From orbit, a metallic grey-tan by day (the site’s row uses `0x8a8178`) and a web of light by night.
- **Design**: the prequel city was designed from Ralph McQuarrie’s paintings for an unbuilt imperial capital, as a retro-futuristic city, with traffic in lines after *Metropolis* and the lower levels after *Blade Runner*; *Andor*’s Coruscant is grounded in New York’s stone Art Deco and was filmed at London’s Barbican Centre and Canary Wharf ([Wikipedia](https://en.wikipedia.org/wiki/Coruscant), “Design”).

### Three calculations that change the plan

**How deep is the city?** If each of the 5,127 levels were a storey of 3.1 to 3.9 m (the CTBUH storey heights, [the research](../../research/2026-12-16-real-cities-as-form-and-the-planet-wide-idea.md), 1.3), the walkways would stand 5,127 × 3.5 m ≈ 18 km above the bedrock. With an Earth-like air of scale height 8 km resting on the bedrock, the pressure at the top would be e^(−18/8) ≈ 0.11 bar, and nobody could breathe there; with the air resting on the top, the bottom would sit under e^(18/8) ≈ 9.5 bar. Neither fits a city the films show people walking in at both ends. So a level is a number, not a measured storey. **Decision (ours, taken for #2988 and kept here)**: the city is drawn as the top 2 to 3 km of structure, with the walkways of Level 5127 as its working “ground”; Level 1313 is one deck at the foot of a portal, about 1 km under the walkways (ours). One kilometre deeper adds about 13 % to the air’s pressure (e^(1/8) = 1.13) and about 6.5 K at an ordinary lapse rate: the depths are slightly warmer and denser, and that is all.

**How crowded is it?** The planet’s surface is 4πR² = 4π × (6.12 × 10⁶ m)² = 4.71 × 10¹⁴ m², or 4.71 × 10⁸ km². A trillion people over that is 10¹² / 4.71 × 10⁸ ≈ 2,100 people a square kilometre, the density of a suburb (two trillion: 4,200). At 100 m² of floor a person they need 10¹⁴ m² of floor, a fifth of one storey over the whole planet. **So the depth of the city is not needed for room**: it is age. The generator may fill most of the depth with structure, services, voids and abandoned levels, and that is truer than packing it with homes.

**Where does the heat go?** At 10 kW a person, a trillion people make 10 PW, or 10¹⁶ / 4.71 × 10¹⁴ ≈ 21 W/m² over the planet, about 9 % of the 240 W/m² of sunlight an Earth-like planet absorbs. Without feedbacks that alone raises the surface about 21 / (4σT³) ≈ 4 K at 288 K. The heat has to be thrown away on purpose ([the research](../../research/2026-12-16-real-cities-as-form-and-the-planet-wide-idea.md), 2.3). That is the cause for cooling towers, radiator fins, vents with plumes and heat-rejection fields, which therefore belong in the recipe as rules with numbers, never as decoration.

## 2. Real places that look like it

No real city looks like Coruscant whole, but every part of it has a real place. The research on cities (16 December) holds the numbers; the photographs are in `docs/superpowers/evidence/city-references/` (50 pictures, 43 NASA public domain and 7 CC0, by view: `street`, `rooftop`, `2km`, `60km`, `orbit-day`, `orbit-night`, each described in its `sources.json`).

| part of Coruscant | real place | what to take from it |
| --- | --- | --- |
| deep street canyons | Mong Kok, Hong Kong (Nathan Road H/W 2.55); Midtown Manhattan cross streets (H/W 5 to 10) | the sliver of sky, light bounced off façades, wet asphalt doubling lamps, signs |
| layered ground, streets entering towers at height | Chongqing | many “grounds”, bridges and rail through buildings |
| the densest built form, the undercity | Kowloon Walled City (1.26 million a km², demolished 1993) | accretion, conduits, a forest of add-ons, interior streets |
| towers to the horizon | Shanghai Lujiazui, Hong Kong, Dubai Marina | glass taking the sky, setbacks, tower crowns |
| a sea of mid-rise to the horizon | São Paulo, Tokyo | the texture view from 2 km: grain without landmarks |
| *Andor*’s Coruscant | the Barbican Centre and Canary Wharf, London (its filming places) | bush-hammered concrete, deep window reveals, walkways in the air |
| the planet at night | Black Marble (NASA) | arteries as lines, centres 30 to 100 times a village, water and parks black, lamp colour by district |

**Photographs to judge against.** The judge (`scripts/houdini/world/stage/judge.py`) holds a frame beside photographs of the same kind of place. For Coruscant the city-references groups become its sets, one per camera (section 8). They lack daylight canyons in Asia, rooftop views by day and any 2 km view of an Asian megacity (their README, “What each group still lacks”). More are fetched with the stage’s `commons.py`, restricted to public domain, CC0 and CC BY, each with its credit; six are kept back unopened for the blind test, as on Tatooine ([the last test](../the-last-test.md)). Film stills are never kept or published.

**Real data, all opened on 17 December 2026:**

| data | what it holds | terms, as stated | what it is for |
| --- | --- | --- | --- |
| [3DBAG](https://docs.3dbag.nl/en/copyright/) | LoD1 and LoD2 models of all 10 million buildings of the Netherlands (CityJSON, OBJ, GeoPackage and others) | CC BY 4.0, credit “© 3DBAG by tudelft3d and 3DGI”, say what was changed | Rotterdam’s high-rise: heights, footprints and roof shapes as a sample to fit the height distribution |
| [Project PLATEAU](https://www.mlit.go.jp/plateau/site-policy/) | 3D city models of Japanese cities, Tokyo first | Public Data License 1.0, stated to be compatible with CC BY 4.0; cite the page, say what was processed | Tokyo’s lots, block sizes and heights: the organic, low-order fabric |
| [NYC 3-D Building Model](https://catalog.data.gov/dataset/3-d-building-model) | every building of New York, CityGML and multipatch, last updated 2 March 2023 | published under the city’s Open Data Law; no licence is named on its record | measurement only, never shipped: Midtown’s canyon ratios, tower heights against lot sizes |
| [TUM’s New York in CityGML LoD2](https://www.asg.ed.tum.de/en/gis/news/article/improved-virtual-3d-city-model-of-new-york-city-in-citygml-lod2-available-as-open-data) | New York’s buildings and over 500,000 street-space objects, from 30 city datasets | “can be downloaded freely”; no licence named | streets, kerbs and pavements by class and width |
| [ECOSTRESS spectral library](https://speclib.jpl.nasa.gov/) | over 3,400 spectra of natural and man-made materials | free; cite Meerdink et al. 2019, “courtesy of the Jet Propulsion Laboratory” | the reflectance of concrete, asphalt, roofing and metal, for colours with no light in them |
| [CIE data tables](https://cie.co.at/data-tables) | standard illuminants, typical fluorescent, LED and high-pressure discharge lamps | taken from the CIE’s publications; no licence stated on the page, so used only for calculation | the colour of each lamp kind, as Tatooine’s suns came from Planck’s law |

The USGS spectral library (version 7) that Tatooine’s colours came from is said to hold man-made materials too, but its pages refused us on 17 December; check it before relying on it.

**What to measure from the data** (planned): for each sample city, the distribution of building heights by district (fit a log-normal and the slope of its tail), block and lot sizes, street widths by class, and the ratio H/W of each street. Write each fit into the recipe with its source, as Tatooine’s `numbers.md` does for rock. The published numbers to start from, all in the research note: blocks 60 to 280 m; streets of about 4, 15, 22, 30 to 40 and 60 to 100 m taking a quarter to a third of the land; heights log-normal by district with a tail falling as h^−3 to h^−4; storeys 3.1 m (homes) and 3.9 m (offices); urban albedo 0.12 to 0.16.

## 3. The city in place of the ground, step by step in Houdini

Everything below is **planned**. Where it copies a Tatooine tool, the table at the end of this section says whether that tool runs unchanged, with other numbers, or has to be written.

### The frame

The same as Tatooine’s ([the README](../README.md#the-frame-every-part-shares)): metres, x east, z north from the first place’s centre, Y up in Houdini and USD, one 1.8 m person in every judged frame. Two things are new:

- **Precision.** A 32-bit float holds about seven significant digits, so at 6,120 km from the planet’s centre its step is about 0.5 m: a window would shake. Every model is placed in local metres within its sector, and sectors are placed in double precision, as the town’s `make_houses.py` already places its houses (“double-precision translates”). The website has the same problem and solves it the same way (Astra’s tangent patch, `terrainPatch`).
- **Levels.** A height is metres above the walkways of Level 5127 (y = 0). The depths are negative.

### The recipe

`scripts/houdini/world/recipes/coruscant/`, a file a part, as Tatooine’s: `planet.json`, `city.json` (what `land.json` is to Tatooine), `kit.json` (what `surfaces.json` is), `sky.json`, `stage.json`, `weathering.json`, `placement.json`. Code holds no world’s numbers.

### Step A. The planet’s city map, by causes

On Tatooine the planet is made by what happened to it: old seas, rivers, beds, winds, sand ([the planet](../planet.md)). Coruscant’s map is made the same way, from causes, in the same tools, with a new file of causes, `causes_city.py`:

1. **The old world under it** (Tatooine’s steps 1 to 3 with other numbers: a wetter past, mountain belts): it decides where the oldest centres grew (valleys and coasts), where Umate’s range lies, and where the polar caps are.
2. **Centres.** The Federal District, then hubs spread over the sphere with a minimum spacing (a Poisson disc), each with an age.
3. **Density**, ρ(r) = Σ ρ₀ e^(−r/r₀) over the hubs (Clark’s law, r₀ 2 to 8 km in Earth’s cities; on a planet-wide city r₀ is a recipe number and is **ours**).
4. **Arteries**: trench corridors along great circles between neighbouring hubs (a minimum spanning tree with a few extra links), the bands and hubs of Doxiadis’s ecumenopolis rather than even cover.
5. **Zoning** by cause: the caps and their melt stations above 86°; industry downwind of hubs and on the Factory District’s antipode (#2988’s map); heat-rejection fields where the arteries cross open structure; districts by age (old cores fine-grained and dark, new districts coarse and bright).
6. **Heights**: for each district a log-normal of roof heights and its tail, from the real-city fits, scaled up by a recipe factor (**ours**).
7. **Light by night**: emitted radiance from density, arteries and district, with the lamp kind by age (sodium old, white new), never one even glow.
8. **Albedo by day**: 0.12 to 0.16 on the mean, with the grain of each district.

**Sample size.** A cube face spans πR/2 = π × 6,120 km / 2 = 9,613 km, so the 4,096-sample map that Tatooine uses has samples of 9,613 / 4,096 ≈ 2.35 km, and the 2,048 map 4.7 km. A district is tens of kilometres, so 4,096 holds districts and arteries but not blocks: below 2.35 km the city is drawn by the rules of Step B, not by the map. On Tatooine the 2,048 map took 16 to 18 minutes, most of it the sand’s hops; the city’s causes have no transport step and should be faster (to measure).

**Commands**, with the planet lane’s tools ([the planet](../planet.md)): `places.py` and `make_map.py` and `refine.py` and `render_orbit.py` and `variants.py`, each run on `recipes/coruscant/planet.json`. `render_orbit.py` needs a night term (Step A.7) and the city’s albedo; the rest is the same code.

### Step B. The first place: the plan

For Tatooine a place is a land tile with masks. For Coruscant it is a plan: `city/plan.json`, written by `scripts/houdini/world/city/plan.py` (new), the way Mos Eisley’s `town/plan.json` is written by `scripts/houdini/world/town/plan.py` on the branch `claude/tatooine-town`. That tool already does the most important thing right: each house is drawn from a seed and its own place, never from a row number, so the same street always gets the same houses and a district can be made again without moving the first one. Coruscant’s plan keeps that rule at every level.

The order, from big to small, each a function of its place and the seed alone, so that any tile can be made without the whole city (the reason growth models such as L-systems are not used: [the city research](../../research/2026-12-16-cities-and-the-planet-wide-city.md)):

1. **District** from the planet map, with its density, age and height distribution.
2. **Streets on the walkway deck**: a grid at the district’s own angle, or an organic net in old cores, with arterials 0.8 to 1.6 km apart and a five-class hierarchy of widths (4, 15, 22, 30 to 40, 60 to 100 m).
3. **Blocks** 60 to 280 m, **lots** 6 to 30 m wide and 20 to 35 m deep, merged by 4 to 20 for a tower.
4. **Heights** drawn per lot from the district’s log-normal. A worked example, **ours**: on a 150 m pitch (a 120 m block and a 30 m street, the lot pitch the site’s flight already uses) a 2,048 m square holds about (2,048 / 150)² ≈ 186 tower sites. With a median of 300 m and σ = 0.6, the share over 1 km is P(z > ln(1000/300)/0.6 = 2.0) ≈ 2.3 %, so about four towers of a kilometre or more in the first place; one site in 2,000 would pass 2.2 km (300 m × e^(0.6 × 3.29)). Change the median and σ in the recipe, not the code.
5. **Massing**: each tower a stack of masses with setbacks (a street wall up to 1 to 2.5 times the street’s width, then a sky plane, then the tower), tapering and buttressed above 1 km, with a mechanical floor every 20 storeys.
6. **Decks and levels below**: the walkway deck is not continuous. Plazas, platforms and streets hang between the towers, and between them canyons fall into the depths. Each deck has its level and its age.
7. **Skylanes**: lines of traffic at fixed heights along the arteries and across the canyons, with their direction and their flow.
8. **Portals**, vents, cooling towers and landing pads, each placed by its cause (a vent every few hundred metres where the canyon is deep: wind skims over a canyon deeper than about two thirds of its width).

What the canyon’s light will be follows from the plan: a 300 m tower on a 30 m street gives H/W = 10, and the sky seen from the middle of its floor is cos(atan(2H/W)) = cos(atan 20) ≈ 0.05 of the open sky. The first place therefore needs both a wide plaza in sunlight and narrow canyons lit by lamps, or it tests only one of the two lights the planet has.

### Step C. The massing and the kit, in Houdini

Planned, in Houdini 22 with Solaris (Houdini’s USD context) and Karma XPU, as everything on Tatooine:

1. **Plan to masses** (`city/massing.py`, hython): a Python SOP reads `plan.json`, makes each mass with PolyExtrude from its footprint, and writes per-face attributes: `kind` (bay, corner, base, crown), `storey`, `facing`, `age`, `depth` (metres under the deck). Out: `city/massing.usdc`, the grey city, which is what the first frames are rendered from, exactly as the Mos Eisley lane first rendered its town grey (`town/work/grey.usd`).
2. **Masses to bays** (a split grammar: each façade split into floors, each floor into bays of 1.2 to 3 m, each bay chosen by rule): an Attribute Wrangle writes one point per bay with its transform, its piece and its seed. Nothing is built per bay; the bays are points.
3. **Bays to pieces**: a Copy to Points onto packed primitives, exported as USD point instancers (the Instancer LOP), so that a million bays cost one piece each in memory. Karma instances them natively.
4. **Distance decides the piece** (planned numbers, ours): within 150 m of a camera the full piece (a deep reveal, mullions, a sill, a room box behind the glass with its own furniture), from 150 m to 2 km a light piece (glass, frame and a room drawn as a material), beyond 2 km the masses alone with a material that returns the bays’ mean (their average colour, roughness and light), so that a far tower keeps its light and never sparkles. Each band is chosen per camera by `stage.json`.
5. **Rooms behind windows**: near the camera, instanced room boxes (a few dozen dressed variants from Poly Haven’s CC0 furniture and lamps); beyond, the room drawn by the glass material. A hash of each window chooses its room, its lamp, its blind and whether it is lit.
6. **The near deck** in front of each low camera: a 40 m patch at 5 mm, built as the surfaces lane builds Tatooine’s ground patches (`ground.py`, `ground_usd.py`), with paving, kerbs, drains, joints and stains as real displacement.

The pieces are made once, as the models lane makes a model ([models](../models.md), “The door every model goes through”), at their true size, with maps baked from a high model and a convex proxy for collision.

### The masks the city gives everyone

As the land gives Tatooine’s parts `rock`, `sand` and `flow`, the city gives Coruscant’s (float32, 0 to 1 unless said): `district` (an index), `level` (a number), `depth` (m under the deck), `street` (its class), `plaza`, `roof`, `facade` (its kind), `age`, `svf` (the share of open sky), `wet`, `traffic` (vehicles an hour), `vent` (m to the nearest), `lamp` (the lamp kind, an index), `heat`.

### What Tatooine’s tools do here

| tool | on Coruscant | mark |
| --- | --- | --- |
| the stage: `assemble.py`, `cameras.py`, `render.py`, `five.py`, `frame.py`, `scale.py`, `person.py`, `judge.py`, `metrics.py`, `commons.py` | unchanged; a `coruscant.usda` with its own layer order (city above the deck, kit, weathering, sky) | the tools run on Tatooine; their frames have not passed |
| the camera and its development (`sky/camera.py`) | unchanged | proven on a colour chart: mean ΔE 3.6 at noon, greys within 0.3 L* ([weather and light](../weather-and-light.md)) |
| the sky solver (`atmosphere.py`, `make_sky.py`, `aerial.py`, `apply_aerial.py`) | other numbers: one sun, urban aerosol in place of dust | proven against measured Earth skies (the same page, its table); untried with urban aerosol |
| the depth haze in the canyons | new: a layer of murk that thickens with depth (section 5) | planned |
| the planet tools (`cube.py`, `geo.py`, `noise.py`, `places.py`, `make_map.py`, `refine.py`, `variants.py`) | other numbers, and `causes_city.py` in place of the desert’s causes | the tools run; Tatooine’s frames from orbit fail ([the planet](../planet.md)) |
| `render_orbit.py` | a night term and the city’s albedo added | planned |
| the town’s `plan.py`, `make_houses.py`, `grey.py` | the rules of a plan by seed and place are kept; the city’s generator is new | in test on Mos Eisley |
| the surfaces lane’s `library.py` (hex-tiled MaterialX materials, true displacement) and its ground patches | other numbers, for decks and plazas | in test on Tatooine |
| the models lane’s door: `polyhaven.py`, `finish.py`, `audit.py`, `turntable.py`, `sheet.py` | unchanged, for kit pieces and props | in test |
| the weathering tool | a Coruscant recipe (section 6) | in test on Tatooine |
| placement (`finish.py`, contact maps) | other numbers: street furniture, roof clutter, debris | in test |
| the land lane’s erosion, walls, beds and talus | not used, except for Umate’s peak and the polar ice | |
| new, to write | the city plan, the massing, the split grammar, the kit, rooms behind windows, emitted light, the depth haze, traffic | planned |

## 4. Materials

Scans first, as on Tatooine: a material that exists as a scan is taken from the scan, and only what nobody has scanned is made. All Poly Haven and ambientCG assets are CC0 (Poly Haven’s licence; [ambientCG’s licence](https://docs.ambientcg.com/license/): “All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License”). Each is fetched into its own folder with a `credit.json`, as the surfaces lane’s `fetch_scans.py` does. The width is the scan’s true width, from Poly Haven’s own list (`C:\Users\tilak\tatooine-master\notes\ph-tex.json`); the texels a metre are its largest map over that width.

| material | scan | width, largest map | for |
| --- | --- | --- | --- |
| precast concrete panels | [`concrete_panels`](https://polyhaven.com/a/concrete_panels) | 8 m, 8K (1,024 texels a metre) | the upper city’s façades |
| plain cast concrete | [`concrete_wall_008`](https://polyhaven.com/a/concrete_wall_008) | 2.7 m, 8K | canyon walls, deck undersides |
| dirty concrete | [`dirty_concrete`](https://polyhaven.com/a/dirty_concrete) | 3 m, 8K | the middle levels |
| board-formed concrete | [`concrete_layers`](https://polyhaven.com/a/concrete_layers) | 1.55 m, 16K | the megastructure’s great columns |
| broken concrete with rebar | [`rebar_reinforced_concrete`](https://polyhaven.com/a/rebar_reinforced_concrete) | 2 m, 8K | broken edges in the depths and the Works |
| worn deck floor | [`concrete_floor_worn_001`](https://polyhaven.com/a/concrete_floor_worn_001) | 3 m, 16K | walkways and platforms |
| damaged floor | [`concrete_floor_damaged_01`](https://polyhaven.com/a/concrete_floor_damaged_01) | 5 m, 16K | the undercity, the Works |
| road from the air | [`aerial_asphalt_01`](https://polyhaven.com/a/aerial_asphalt_01) | 30 m, 8K | deck roads seen from 120 m and more |
| worn asphalt | [`worn_asphalt`](https://polyhaven.com/a/worn_asphalt) | 2 m, 16K | streets of the lower levels, near |
| marble | [`marble_01`](https://polyhaven.com/a/marble_01), [`marble_tiles`](https://polyhaven.com/a/marble_tiles) | 1.5 m and 2 m, 8K | the Senate’s plaza and halls, rich interiors |
| terrazzo | [`terrazzo_tiles`](https://polyhaven.com/a/terrazzo_tiles) | 2 m, 16K | public halls, rooms behind windows |
| dressed stone blocks | [`large_sandstone_blocks`](https://polyhaven.com/a/large_sandstone_blocks) | 3 m, 8K | a start for the Temple’s warm stone, recoloured (the Temple’s stone is **ours** until the film is measured) |
| painted metal | [`metal_plate_02`](https://polyhaven.com/a/metal_plate_02), [`blue_metal_plate`](https://polyhaven.com/a/blue_metal_plate) | 2 m, 8K; 2.5 m, 16K | panels, doors, vehicles’ bays |
| rusted metal | [`rusty_metal_sheet`](https://polyhaven.com/a/rusty_metal_sheet), [`rust_coarse_01`](https://polyhaven.com/a/rust_coarse_01) | 2 m and 2.2 m, 16K | the depths |
| gratings | [`rusty_metal_grid`](https://polyhaven.com/a/rusty_metal_grid) | 1.8 m, 16K | walkways and vents below |
| corrugated sheet | [`corrugated_iron_02`](https://polyhaven.com/a/corrugated_iron_02) | 2.7 m, 16K | shacks and add-ons in the undercity |
| durasteel panelling | ambientCG [`MetalPlates006`](https://ambientcg.com/view?id=MetalPlates006) and the rest of its MetalPlates set | made from height fields | platforms, hulls of buildings, the Works |
| a skyscraper façade | ambientCG [`Facade021A`](https://ambientcg.com/view?id=Facade021A) to `Facade025C` | procedural, up to 8K | a reference for bay patterns at a distance; not for near frames |

**What has to be made**, because nobody scans it: glass (a thin-walled MaterialX `standard_surface` with transmission, an IOR of 1.52, a slight tint and the weathering lane’s dirt on its outer face; it must have a city to mirror, so it is judged only in frames with towers around it); lit signs and screens (emission with real luminance, section 5); the Coruscant-specific trims (the city’s curved crowns, light bands, landing-pad markings); and the rooms behind windows. Every made material takes its colour from measured reflectance (ECOSTRESS for concrete, asphalt and roofing), linear, with no light baked in, as Tatooine’s surfaces do.

**Props** from Poly Haven’s CC0 models, true to their measured size (from `ph-models.json`): ducts (`modular_airduct_rectangular_01`, 7.7 m; `modular_airduct_circular_01`, 4.2 m), pipes (`modular_pipes`, `modular_industrial_pipes_01`), cables (`modular_electric_cables`), utility boxes (`utility_box_01`, `utility_box_02`, `power_box_01`), lamps (`street_lamp_01`, 3.9 m; `flood_lights`; `security_light`; `mounted_fluorescent_lights`), barriers (`concrete_road_barrier`), bins, barrels and crates. Earth-specific things (fire hydrants, road signs) are left out. Each prop is restyled by the weathering lane and, where its shape says “Earth”, used only in the depths.

## 5. Light, sky, air and weather

All planned. The numbers are for Karma XPU and follow the weather lane’s conventions ([weather and light](../weather-and-light.md)): a DistantLight’s intensity is the illuminance over the disc’s solid angle, and every light carries an exposure of −13 so that Karma’s colour limit does not clip absolute units.

**The sun.** **ours**: 5,778 K, a radius of 0.2665° (0.004651 rad), so a solid angle of π × 0.004651² = 6.80 × 10⁻⁵ sr, and about 128 klux above the air. The solver (`make_sky.py`) computes what reaches the ground in each setting: `morning` (18° up), `noon` (60°), `sunset` (4°) and `night` (the sun 18° below the horizon).

**The air.** Rayleigh scattering of a 1-bar air with a scale height of 8 km, as on Tatooine; ozone 300 DU; and in place of desert dust, urban aerosol: fine, more absorbing particles. Its numbers are to be taken from AERONET’s urban-industrial sites in Dubovik et al. 2002, the paper the weather lane already used for dust, and written into `sky.json` with their source. The visual range follows Koschmieder, V = 3.912 / σ, with σ the extinction: cities measure 0.1 to 1 km⁻¹, a visual range of 39 to 4 km ([the research](../../research/2026-12-16-real-cities-as-form-and-the-planet-wide-idea.md), 1.5c). **ours** for the upper city: σ = 0.2 km⁻¹ (20 km) on a `clear` day, 0.4 km⁻¹ `typical`, 1 km⁻¹ `smog`. What that means in a frame: a tower 5 km away keeps e^(−0.2 × 5) = 37 % of its contrast, one 20 km away 2 %, so on a clear day the Senate’s dome reads from the first place and the city beyond 20 km is a pale wall.

**The depth haze** is what makes Coruscant and has no counterpart on Tatooine. For a tower’s foot to vanish within about 500 m of looking down, the murk below must reach σ = 3.912 / 0.5 ≈ 8 km⁻¹, forty times the upper air’s 0.2. An extinction growing exponentially downward, σ(z) = σ₀ e^(−z/L) with z negative below the deck, reaches forty times σ₀ at a depth of L ln 40 ≈ 3.7 L, so for that to happen 500 m down the scale length is L ≈ 135 m (**ours**, to be set against the film by eye). The weather lane’s `apply_aerial.py` adds air from a table made for one camera height, which cannot hold a layer that changes this fast with height. Two ways, in this order: (1) the optical depth of an exponential layer along a straight ray has a closed form, τ = σ₀ L (e^(−z₁/L) − e^(−z₂/L)) / sin θ for a ray climbing at θ from z₁ to z₂, so it can be added per pixel to the existing development; (2) if the light inside the haze must come from the lamps (it must, below the sunlight), a true volume in Karma, a height-only density field, takes a place on the card and is measured first for memory. In-scattered light in the depths is lamp colour, not sky colour.

**Light from the city itself.** Each lamp kind is a spectrum from the CIE tables (high-pressure sodium, LED, fluorescent, metal halide), turned into linear Rec.709 through the CIE 1931 observer as the suns are. **ours**, until measured: lit windows 30 to 60 % of a residential façade in the evening and 5 to 20 % of an office’s at night, counted from the `rooftop` night photographs before they go into the recipe. Window lamps are area lights inside the room boxes near the camera and emission beyond. Street lamps every 25 to 35 m on the deck, as on real kerbs. The sky’s light from below at night (the city’s glow on the haze) comes from the same emitted light, not from a painted dome.

**Weather.** `clear`, `typical`, `smog`, and rain on the decks (wet asphalt doubling every lamp: roughness down and a film of water on what faces up). Weather is controlled in Legends; rain is **ours**, for the frames of the lower levels.

**From orbit**, day: the albedo map of Step A with Rayleigh, aerosol and thin cloud (Legends: a controlled climate; **ours**: 10 to 20 % cloud). Night: the emitted light, with arteries as lines, hubs brightest and the caps dark. Satellites measure small towns at about 5 nW cm⁻² sr⁻¹ and airports near 150, with city cores saturating: a range of 30 to 100 from village to core ([the research](../../research/2026-12-16-real-cities-as-form-and-the-planet-wide-idea.md), 1.5f). The ratio between Coruscant’s dim districts and its hubs is held to that range; its absolute level is set by eye beside Black Marble.

**What the website needs** (step 14 of [the README](../README.md)): the city as a function of direction on the sphere, written in JavaScript as the rules and in GLSL as the part the far view needs, with the far view returning the filtered mean of the near one ([the city research](../../research/2026-12-16-cities-and-the-planet-wide-city.md), and its design, `docs/superpowers/specs/2026-12-16-cities-on-astra-design.md`); the kit as instanced models with KTX2 maps; rooms behind glass by interior mapping (a ray against a box, one hash a window); traffic as streaks moved in a shader, white coming and red going; the depth haze and the upper haze as the same closed forms as Houdini’s; the night side’s light from the planet map baked to the cube faces. The Houdini frames from the same cameras are the site’s target, at Ultra and at Low.

## 6. What wears here

The weathering tool is one tool for every world, with a recipe a climate. Its brief (on the PC only, `C:\Users\tilak\tatooine-master\notes\start-tat-weathering.md`) asks for Coruscant’s “soot, grime and rain streaks”, each proven on one wall of 4 by 4 m. Every wear has a cause, and the city’s masks give it:

| wear | cause | where, from which mask | size |
| --- | --- | --- | --- |
| soot streaks | rain washing dirt off sills and parapets | under every sill and top edge (`facade`, found by looking up the wall) | the width of the sill, running one to several storeys down |
| splash-back | rain and traffic | the lowest 0.5 to 1 m of walls on any deck | ([the research](../../research/2026-12-16-real-cities-as-form-and-the-planet-wide-idea.md), 1.5a) |
| rust bleed | water over steel fixings | under bolts, rails and brackets (`age`) | a few centimetres wide, metres long |
| efflorescence | water through concrete | joints and cracks of old decks (`age`, `wet`) | white crust along joints |
| exhaust soot and heat tint | vents and cooling towers | around `vent`, worse with `heat` | rings of metres round a vent |
| scorch and blast rings | ships landing and leaving | landing pads | a ring a little wider than the ship |
| grime by depth | less washing, more traffic and age the deeper you go | `depth`, `age`, `svf` | clean at the crowns, worse by the level down |
| wet and drips | condensation in the depths | undersides and edges where `svf` is near 0 | |
| foot wear | people | `traffic` on walkways and stairs: polished lanes, worn nosings, chewing-gum dark spots | |
| retrofits | age | old façades get conduits, ducts, screens and patches added over them | the accretion that tells age, after *Blade Runner* |

The top city is not clean because nothing wears there but because it is new: the recipe keeps its wear light and fresh, and the lower it goes the older and more layered it gets. Never smooth a whole piece to look worn.

## 7. Built things, machines, people and animals

What exists was checked on 17 December in the site’s storage list (`C:\Users\tilak\tatooine-master\notes\bucket-keys.tsv`), `public/models/` and the game’s files on the PC (`D:\BF2_Assets\texlib.jsonl`). The owner’s copy of Battlefront II (2017) has **no Coruscant level**: of Coruscant it holds two airspeeders, the Coruscant Guard’s markings for the clone trooper, and the people, droids and clones of other levels.

| thing | true size | source of the size | what exists | to make |
| --- | --- | --- | --- | --- |
| a person | 1.8 m | the site’s rule | the stage’s scale figure | |
| a clone trooper | about 1.83 m (a trooper, as the Mos Eisley plan takes one) | film as seen | the game’s clone with Coruscant Guard markings (`l_preq_t_coruscantguards_markings`); cast notes in `docs/superpowers/evidence/bf2017-phase2/cast.md` | brought to the bar: 4K maps or more, our wear |
| droids | protocol, astromech and mouse droids | not checked here: to settle in `sizes.json` | the game’s protocol, astromech and mouse droids; `mousedroid.glb`, `droid.glb` | brought to the bar |
| citizens of many species | 1.2 to 2.2 m | ours, from the sources for each species | the game’s city villagers (`civcity1..3`), Twi’lek and Aqualish heads without bodies | bodies, by the models lane (Tripo first, Meshy where it fails: the Tatooine manager’s ruling of 17 December) |
| airspeeders and taxis | to measure from the film | | the game’s `bd_coruscantspeeder_01` and `_02` (544 and 2,396 triangles, maps on the PC); `airspeeder.glb` | the hero speeders at 4K and more; traffic at three distances |
| a Venator over the city | 1,137 m | the site’s scale table | `public/models/galaxy/venator.glb` | |
| the Millennium Falcon on a pad | 34.75 m | Databank | the site’s ship | |
| the Senate building | about 2 km across | Jedipedia, uncited | `senate.glb`, `senate.ultra.glb` (160,000 triangles, 8K: a generated model); `senatepod.glb` (CC BY 4.0, Zorg_Sinister) | made again at its true size, with its plaza and statues (30 m) |
| the Jedi Temple | about 1 km tall (unchecked) | to measure | `jeditemple.glb` (35,653 triangles, 2K maps, a generated model) | made again: its stone, its spires’ detail, its precinct |
| towers | 100 m to several km | the plan | three generated buildings of #2988 (a stepped tower, a megablock, a needle; 12.1 MB); `corutower.glb`; on the bucket the CC BY packs `sketchfab/coruscant-city` (Jonteboi), `scifi-skyscraper`, `scifi-tower`, unused | the kit (section 3): towers are made by rule, never as one model each |
| street furniture, clutter | as measured | Poly Haven’s dimensions | the CC0 props of section 4; the CC0 Quaternius Downtown City and Modular Sci-Fi megakits on the bucket (`docs/assets/city-packs.md`) | the kits are stylised: for layout and the far field at most, as the city packs page says of Kenney’s |
| animals | | | none named in the films’ city frames read here | not before the research note names them |

The generated towers of #2988 were judged on software frames only, with no lit windows, no shadow between towers and three shapes repeating (its own words): they are a stand-in for the first grey frames, not a part of the city. A whole-city model from a market is never the city: the city is the plan and the kit.

## 8. The cameras

Seven shots, fixed on the first day and never moved, with a 1.8 m person in each and the lens for a 36 mm sensor, as on Tatooine. Texels a metre are worked out as Tatooine’s were: the ground a pixel covers is the distance × 36 mm / (focal length × 3,840); at 20 m with 35 mm that is 5.4 mm, so 187 texels a metre, the same as Tatooine’s `wall`.

| shot | camera | what it tests | its photographs |
| --- | --- | --- | --- |
| `street` | 1.7 m on a deck street between towers, 28 mm, looking along it | everything at once: materials, wear, lamps against a sliver of sky, people | `street` |
| `plaza` | 1.7 m on a wide plaza in the sun, 35 mm, the Senate’s dome at 5 km | sunlit stone and glass, the haze over 5 km, true size of a landmark | `2km`, `street` |
| `facade` | 20 m from a tower face, on a skybridge, 35 mm, pitched up 15° | windows with rooms behind, panel joints, soot under sills, the sky in the glass | `rooftop` |
| `canyon` | the edge of a landing platform 300 m above the deck, 35 mm, looking down a canyon | depth, the haze below, traffic lanes, tower shadows, repeat | `2km`, `rooftop` |
| `deep` | 1.7 m on Level 1313 at the foot of the portal, 28 mm | lamp light alone, wet floors, grime, signs, the haze lit from inside | `street` at night |
| `night` | 120 m over a district at night, 50 mm | millions of windows without sparkle, lamp colours by district, traffic streaks | `rooftop`, `orbit-night` for the pattern |
| `orbit` | the whole disc, half lit, terminator in frame | day by texture and line, night by a web of light, the caps | `orbit-day`, `orbit-night` |

`street`, `plaza`, `facade` and `canyon` are judged in `morning`, `noon` and `sunset`; `deep` and `night` at night only; `orbit` in one light with the terminator.

## 9. The order of work

### The first place to make perfect

A 2,048 m square of an ordinary upper-city sector beside the Federal District, at the place #2988’s map calls Sah’c Town, centred 3,500 m west and 3,500 m south of the Senate. It holds a plaza, deck streets and canyons, one or two towers of a kilometre, a landing platform, a vent stack; the Senate’s dome stands on its horizon about 5 km away, and one portal down to the depths is cut at its edge for `deep`. An ordinary sector is chosen before a landmark because the planet is almost all ordinary sector: when it passes, the kit and the rules that make it are most of the planet. The landmarks follow as one-offs.

### Sessions

The structure is Tatooine’s ([the README](../README.md#who-holds-what)): one manager who plans, orders and looks at one sheet a round, and builders who each own one part, its folder, its tools and its page. Large files live in a shared folder on the desktop, `C:\Users\tilak\coruscant-master\` (**ours**, as `tatooine-master`), with a `NEWS.md` that every builder reads before a render or a push. Models, rigs and people come from the characters and models lane, ordered with their sizes; wear comes from the weathering lane.

Ready briefs for the first day:

**`cor-scene`** (the stage, cameras, renders, the judge, this page)
1. Read `docs/worldmaking/README.md`, `assembly.md` and this page.
2. Copy Tatooine’s stage tools’ use, not the tools: `recipes/coruscant/stage.json`, the seven cameras of section 8, the layer order city, kit, weathering, sky.
3. Make the judge’s sets from the city-references groups; fetch more with `commons.py` (public domain, CC0, CC BY only); keep six back.
4. Render the grey city from `city/massing.usdc` as soon as `cor-city` publishes it; until then, plain boxes at the plan’s heights, called stand-ins.
5. First result: seven grey frames at 960 x 540 with the person, beside their photographs, by the end of the day.

**`cor-city`** (the city’s form: what the land lane is on Tatooine)
1. Read section 3, the town’s `plan.py` on `claude/tatooine-town`, and the city research.
2. Write `city/plan.py`: district, streets, blocks, lots, heights, decks, skylanes, portals, each from the seed and its place.
3. Fit the height and block numbers to 3DBAG, PLATEAU and the New York model first; write each into `city.json` with its source.
4. Publish `city/plan.json`, `city/massing.usdc` and the masks of section 3.
5. First result: the first place’s massing, grey, in the seven cameras.

**`cor-kit`** (what the city is made of: the surfaces and built things lanes in one)
1. Read section 4, [surfaces](../surfaces.md) and [models](../models.md).
2. Fetch the scans of section 4 with their credits; measure each one’s albedo against ECOSTRESS.
3. Make the bay grammar and ten bay pieces at three distances, with glass and a room box behind each window.
4. Judge each on the surfaces rig beside a photograph, a low and a high sun.
5. First result: one 20 m by 20 m façade at 3840 x 2160 from 20 m and from 1.7 m.

**`cor-weather`** (sun, air, depth haze, lamps, night)
1. Read section 5 and [weather and light](../weather-and-light.md).
2. Write `sky.json`: one sun, urban aerosol from Dubovik et al. 2002, three weather states.
3. Solve the settings with `make_sky.py`; check the noon sky against `test_atmosphere.py`’s measured ranges first.
4. Write the depth haze as the closed form of section 5, in the development, and measure it on the `canyon` camera.
5. First result: the air boards at 1, 5, 20 and 60 km, and the lamps’ colours from the CIE tables.

**`cor-placement`** (what stands on the decks and in the air)
1. Read [placement](../placement.md) and section 7.
2. Street furniture every 25 to 35 m, roof clutter at 1 to 5 items a 100 m² of roof, vents by cause.
3. Traffic on the skylanes as instances with velocity, for a stills shutter of 1/250 s.
4. Order people, droids and speeders from the models lane, each with its size.
5. First result: the `street` and `canyon` frames dressed, with stand-ins called stand-ins.

**`cor-planet`** (the research, the true sizes, the planet)
1. Write `docs/research/<date>-coruscant-the-planet.md`: every fact of section 1 with its link and its tier, the films first.
2. Write `planet/sizes.json`: every building, vehicle and creature, with its source; settle the Temple’s height and the towers’ heights from the film.
3. Write `causes_city.py` and `planet.json`; run `make_map.py` at 512, then 2,048.
4. Add the night term to `render_orbit.py`.
5. First result: the map’s sheet of variants and one frame of the disc by day and by night, beside Black Marble.

### What runs beside what

`cor-planet`, `cor-weather`, `cor-kit` and `cor-scene` need nothing from each other on the first day: the kit takes its storey heights and bay widths from the recipe, not from the plan. `cor-city`’s plan is needed by `cor-scene` for grey frames and by `cor-placement` for where things stand, so `cor-placement` starts on day two, or on day one with its orders and its traffic tool. The weathering lane starts its Coruscant recipe on one 4 by 4 m wall as soon as `cor-kit` has one façade.

### What it should cost in time

From Tatooine’s measured times, on the RTX 5090 and 16 cores, shared by every lane:

| job | Tatooine’s time | for Coruscant |
| --- | --- | --- |
| a 960 x 540 frame at 64 samples | 21 to 33 s, about 20 s of it loading | more loading: millions of instances; measure on the first grey frame |
| a 3840 x 2160 judged frame at 512 samples | estimated 5 to 15 minutes, not yet measured | the same estimate, and the card’s memory to be watched (blown sand at a long shutter once took 22 GB) |
| the planet map at 2,048 a face | 16 to 18 minutes | less: no transport of sand |
| a sky setting | 100 s | the same |
| an aerial table | 25 s | the same, plus the depth haze |
| fetching an 8K scan | 100 to 175 MB each; thirteen in about 20 minutes | the same |
| a stone from a scan in Blender | about 5 minutes | a kit piece: to measure |
| placing 1.2 million stones | under 5 minutes | a million bays as points: to measure |

On Tatooine, six builders worked through 16 and 17 December and by 10:20 UTC on the 17th nothing passed: the tools ran, and the look was found wrong at the joins between parts. Plan Coruscant’s first place for at least as long, and spend the first day on grey frames that prove size, cameras and light before any material.

## 10. What will go wrong here

| fault | how it shows | what to do |
| --- | --- | --- |
| windows as a pattern | a façade reads as wallpaper; at a distance the grid crawls or shimmers (moiré) | rooms behind glass; beyond 2 km the bays’ mean, never the grid |
| repeat | the same tower, bay or light pattern found twice in one frame | every choice by a hash of the place; at least three variants a piece where the eye can count them |
| wrong size | a 420 m Senate; doors and storeys off; the person too small beside a bay | `sizes.json` first; every frame with the person; bounds checked on publish |
| a sky that is a lie in the canyons | sunlit floors 300 m down | the sky view factor; lamps alone below five street widths |
| one even glow | night frames and the night side flat, one colour | lamp kinds by district, hubs and arteries, the range of 30 to 100 |
| glass that mirrors nothing | glass reads as grey plastic | judge glass only among towers; the sky dome in reflections |
| no air between towers | everything as sharp at 5 km as at 50 m | the upper haze, measured with the air boards |
| fog that hides, not haze that tells | a flat white band | haze by distance and by depth, never a constant fog |
| clean CG | every edge sharp and clean, the same grey everywhere | wear by cause; the depths old and patched |
| precision | windows shaking or z-fighting far from the origin | local metres, double-precision placement |
| memory and time | a frame that never comes, or the card full | instancing; distance bands; measure each new piece in a grey frame first; the queue’s rules (`C:\houdini-space\QUEUE.md`) |
| a plain layer over real materials | the materials never in a frame (Tatooine’s worst fault of 17 December) | nothing plain above a real material; a missing part is skipped, not stood in for over another |
| a model from a market as the city | one tower repeated, wrong licence (CC BY-SA kits were rejected for the site), toy style | the city is the plan and the kit |
| the live site as a source | sizes copied from the flight or the ground site | never: they are at three different scales |

## Sources

Opened on 17 December 2026: [Jedipedia, Coruscant](https://jedipedia.net/wiki/Coruscant); [Jedipedia, the Senate building](https://jedipedia.net/wiki/Senatsgebäude); [Jedipedia, the Jedi Temple](https://jedipedia.net/wiki/Jedi-Tempel); [the Databank, Coruscant](https://www.starwars.com/databank/coruscant); [Wikipedia, Coruscant](https://en.wikipedia.org/wiki/Coruscant); [3DBAG’s terms](https://docs.3dbag.nl/en/copyright/); [PLATEAU’s terms](https://www.mlit.go.jp/plateau/site-policy/); [the New York 3-D Building Model](https://catalog.data.gov/dataset/3-d-building-model); [TUM’s New York LoD2](https://www.asg.ed.tum.de/en/gis/news/article/improved-virtual-3d-city-model-of-new-york-city-in-citygml-lod2-available-as-open-data); [the ECOSTRESS spectral library](https://speclib.jpl.nasa.gov/); [the CIE’s data tables](https://cie.co.at/data-tables); [ambientCG’s licence](https://docs.ambientcg.com/license/) and [`Facade021A`](https://ambientcg.com/view?id=Facade021A). The repository’s own: the city research of 16 December (`docs/research/2026-12-16-*city*`), the city references, `docs/assets/city-packs.md`, the Coruscant map of #2988, and the Tatooine pages of this guide.
