# Real cities as form, and the planet-wide city as an idea

The detail behind [cities and the planet-wide city](2026-12-16-cities-and-the-planet-wide-city.md), read on 2026-12-16 for the Cities on Astra lane by a wide-reading pass and checked by the lane. The question: what does a real megacity consist of, in numbers a generator can use, what does it look like from the street, a roof, 2 km, 60 km and orbit by day and by night, and what would a city that covers a planet have to show, and why. A source follows each claim; "computed" marks arithmetic done here from cited inputs. The fictional cities in 2.4 are described for their principles only: nothing of theirs is copied (`docs/health/RULES.md`, "new buildings, props and signs original").

## Part 1. Real cities as form

### 1.1 Street networks

**Planned grids.**

| grid | block (between street centrelines unless noted) | street widths | source |
| --- | --- | --- | --- |
| Manhattan, 1811 Commissioners' Plan | 200 ft (61 m) N–S, every block. E–W length varies from 610 to 920 ft (186–280 m), longest in the middle of the island | avenues 100 ft (30.5 m); standard cross streets 60 ft (18.3 m), kerb to kerb plus sidewalks; selected major cross streets 100 ft | https://en.wikipedia.org/wiki/Commissioners%27_Plan_of_1811 , https://thegreatestgrid.mcny.org/greatest-grid/making-the-plan/12 |
| Barcelona Eixample (Cerdà, 1859) | 113.3 m square blocks; corners cut at 45°, usually given as a 15–20 m chamfer, about 1.24 ha a block | basic streets 20 m; major streets 30 m and 60 m | https://en.wikipedia.org/wiki/The_Cerd%C3%A0_Plan |
| Portland, Oregon | 200 ft (61 m) square blocks, 400 to a square mile | 60 ft (18 m) rights-of-way; streets take about 41 % of land (Strong Towns) | https://urbanland.uli.org/planning-design/northwestern-small-blocks-history-rationale-behind-urban-model/ , https://archive.strongtowns.org/journal/2013/11/27/optimizing-the-street-grid.html |
| Chicago | 8 blocks to the mile on the main arterials (about 200 m), half-mile arterial grid | φ = 0.90, the most ordered of 100 world cities | https://arxiv.org/abs/1808.00600 |

Manhattan's grid is rotated 29° from true north (Boeing, Fig. 3, https://arxiv.org/abs/1808.00600). Eixample's chamfers raise each intersection from 400 m² to about 950 m² of open pavement, so the district reads from the air as a field of octagons (https://ordrespontane.substack.com/p/lexemple-de-leixample).

**Orientation entropy (Boeing 2019, 100 cities, OpenStreetMap).** Street bearings go into 36 bins of 10°. Maximum entropy is ln 36 = 3.584 nats (all directions equal). A perfect four-way grid is 1.386 nats. The order indicator φ runs 0 (uniform) to 1 (one perfect grid). Figures below come from Table 1 of https://arxiv.org/pdf/1808.00600 .

| city | φ | entropy Ho (nats) | median segment (m) | mean node degree | share of 4-way nodes |
| --- | --- | --- | --- | --- | --- |
| Chicago | 0.899 | 2.083 | 105.3 | 3.34 | 0.51 |
| Portland | 0.679 | 2.632 | 82.1 | 3.03 | 0.33 |
| Manhattan | 0.669 | 2.650 | 82.2 | 3.51 | 0.57 |
| Beijing | 0.335 | 3.177 | 177.5 | 2.99 | 0.24 |
| Shanghai | 0.121 | 3.447 | 233.0 | 3.02 | 0.32 |
| Barcelona | 0.108 | 3.462 | 78.1 | 3.14 | 0.30 |
| Mumbai | 0.075 | 3.499 | 68.9 | 2.71 | 0.14 |
| Tokyo | 0.050 | 3.528 | 49.6 | 2.95 | 0.19 |
| Dubai | 0.031 | 3.550 | 79.7 | 2.93 | 0.07 |
| Paris | 0.016 | 3.566 | 71.5 | 3.11 | 0.24 |
| Hong Kong | 0.012 | 3.571 | 61.0 | 2.93 | 0.17 |
| Moscow | 0.007 | 3.576 | 130.5 | 3.00 | 0.17 |
| Rome | 0.005 | 3.578 | 73.7 | 2.82 | 0.15 |
| São Paulo | 0.002 | 3.581 | 76.0 | 2.94 | 0.18 |
| Venice | 0.017 | 3.564 | 23.2 | 2.47 | 0.07 |

Findings to reproduce: all 16 lowest-entropy cities are in the US and Canada. European cities have the highest entropy and the most dead ends. Circuity (network length over straight-line length) is 1.1–1.6 % in Buenos Aires, Detroit and Chicago, and 13–15 % in Caracas, Hong Kong and Sarajevo, because of terrain. Moscow, Beijing and Shanghai have the longest segments (superblocks, 130–233 m median). Venice, at 23 m, has the shortest. Barcelona's φ is low because the Eixample grid is rotated about 45° against the old city and the Diagonal cuts across both. One city therefore mixes several grid patches, each with its own angle, plus an organic core.

**Organic and radial forms.** Tokyo's median segment is 49.6 m, and many residential lanes are under 4 m wide, the legal "narrow road" limit (https://www.city.inagi.tokyo.jp/en/kankyo/douro/1002929/1010410.html). Paris is radial-concentric with Haussmann's boulevards cut through it. Its rule tied cornice height to street width: 20 m façades on streets over 20 m wide, under a 45° roof envelope, at most about six storeys (https://www.techno-science.net/fr/definitions/reglements-d-urbanisme-de-paris). Moscow's concentric rings (Boulevard, Garden, Third Ring, MKAD) give it the second-highest entropy of the 100 cities.

**Street width hierarchy (typical practice, metres, right-of-way including sidewalks).** These are composite values from US, European and East Asian practice, with lanes of 3.0–3.65 m (NACTO, https://nacto.org/publication/urban-street-design-guide/street-design-elements/lane-width/).

| class | ROW (m) | lanes | notes |
| --- | --- | --- | --- |
| alley, service lane, Tokyo roji | 2–6 | 0–1 | no sidewalk; utilities, bins, AC units |
| local street | 12–18 | 2 | Manhattan cross street 18.3 m |
| collector | 18–25 | 2–4 | Eixample 20 m |
| arterial, avenue, boulevard | 25–40 | 4–6 | Manhattan avenue 30.5 m; Eixample major 30 m |
| grand boulevard, multiway | 40–70 | 6–10 | Paris Champs-Élysées about 70 m; Eixample Diagonal 50–60 m |
| expressway | 30–100 corridor | 4–12 | often elevated in Tokyo and Shanghai; interchanges cover 10–30 ha |

**Share of land in streets.** Midtown Manhattan is 36 % and New York City as a whole 26.6 % (https://marroninstitute.nyu.edu/blog/transport-is-mostly-a-real-estate-problem). Portland is about 41 %. Older figures give Paris 11 %, Hong Kong 13 % and Tokyo 13 % (https://www.accessmagazine.org/fall-1997/the-access-almanac-the-pedigree-of-a-statistic). Expansion areas built 1990–2015 average 21 % worldwide (https://www.lincolninst.edu/sites/default/files/pubfiles/3630_2979_LPConf_2014_Ch03_Land_and_City_Monitoring_the_Share_of_Land_in_Streets_Public_Works_and_the_Quality_of_Global_Urban_Expansion_0.pdf). UN-Habitat recommends 30 % for streets plus 15 % for other open space (https://nextcity.org/urbanist-news/how-much-public-space-does-a-city-need-UN-Habitat-joan-clos-50-percent).

### 1.2 Blocks and lots

- **Manhattan.** The standard lot is 25 × 100 ft (7.6 × 30.5 m), so a 200 ft block holds two rows of lots back to back (https://gothamcenter.org/blog/notes-on-19th-century-lot-sizes). Towers assemble 4 to 20 of these lots. Midtown's basic maximum floor-area ratio is 15, and bonuses take it to 18 (https://zr.planning.nyc.gov/print/pdf/node/19875).
- **NY 1916 zoning ("wedding cake").** A street wall rises to a multiple of the street width (1×, 1¼×, 1½×, 2× or 2½×, by district), then sets back inside a sky exposure plane. Above 25 % of the lot area, a tower may rise without limit (https://en.wikipedia.org/wiki/1916_Zoning_Resolution , https://old.skyscraper.org/EXHIBITIONS/URBAN_FABRIC/nw10.php). On a 2× district and a 100 ft avenue, the setback begins at 61 m (computed). The 1961 code replaced this with the tower-in-plaza.
- **Hong Kong podium + tower.** Non-domestic floors up to 15 m high may cover 100 % of the site at plot ratio 5. Domestic floors cover 66.6–80 % of the site at plot ratio 3.3–4.0 up to 15 m, and site coverage falls with height (Building (Planning) Regulations, First Schedule, https://www.scribd.com/document/688795069/Development-controlBO). The result is a full-lot podium of 3–5 storeys with slab or cruciform towers of 30–60+ storeys on top. Hong Kong's highest district densities are 45,000–60,000 people/km² (Kwun Tong 59,600 in 2023, https://www.yearbook.gov.hk/2024/en/pdf/Facts.pdf).
- **Tokyo micro-lots.** Detached houses stand on lots of roughly 50–100 m², with about 50 cm gaps between them (Civil Code setback). Land-use rules (12 zones) and the "shadow regulation" ordinance cap height by how long buildings shade their neighbours (https://www.sangyo-rodo.metro.tokyo.lg.jp/documents/d/sangyo-rodo/Tokyo-Metropolitan-Government-Ordinance-on-Restrictions-on-Height-of-Medium-to-high-rise-Buildings-Due-to-Shadow-pdf). Building height averages 16.2 m across the 23 wards, weighted by floor space, with an effective 4.1 m per floor (https://ideas.repec.org/a/sae/envirb/v50y2023i2p487-499.html).
- **Indicative FAR and site coverage by district type** (composite of the codes above):

| district | FAR | site coverage | storeys |
| --- | --- | --- | --- |
| detached suburb | 0.2–0.6 | 20–40 % | 1–2 |
| Tokyo low-rise residential | 0.8–2 | 50–60 % | 2–3 |
| European perimeter block (Paris, Eixample) | 3–5 | 60–75 % | 5–8 |
| Hong Kong residential estate | 5–10 | 30–40 % above podium | 30–60 |
| CBD (Midtown, Central) | 12–18+ | 60–100 % podium, 25–40 % tower | 30–100 |
| industrial, logistics | 0.3–1 | 40–60 % | 1–3 at 8–15 m clear height |

### 1.3 Height and density

- **Clark's law.** Density follows ρ(r) = ρ₀·e^(−r/r₀). Clark's 19 cities had r₀ from 0.7 to 8 km, mean 3.2 km. Larger cities have flatter gradients (https://arxiv.org/pdf/2111.02112). Regulation and terrain break the law. Moscow's net density at 15 km is twice its centre's, because land was allocated without prices. Beijing's height caps invert its central curve (https://marroninstitute.nyu.edu/blog/urban-density-under-communism).
- **Heights.** Building heights follow heavy-tailed distributions, close to log-normal in Tokyo and New York, with a power-law-like tail. The density of very tall buildings falls roughly as h^−3 to h^−4 (https://arxiv.org/pdf/0804.2442 , https://arxiv.org/pdf/2510.03045). Mean height grows with city population P as P^0.34 across 4.8 million North American buildings (https://arxiv.org/pdf/1512.00946). Heights cluster by district, so a skyline is several modes, one per district, not one curve.
- **Floor-to-floor height (CTBUH calculator).** Office 3.9 m, residential or hotel 3.1 m, mixed 3.5 m. Height H ≈ 3.9·s + 11.7 + 3.9·(s/20) for an office tower of s storeys (lobby plus a mechanical floor every 20) (https://pdfcoffee.com/ctbuh-tall-building-height-calculator-pdf-free.html).
- **Buildings of 150 m or more, completed** (Wikipedia list from Skyscraper Center data, read 2026-12; https://en.wikipedia.org/wiki/List_of_cities_with_the_most_skyscrapers):

| city | 150 m+ | | city | 150 m+ |
| --- | --- | --- | --- | --- |
| Hong Kong | 572 | | Shanghai | 207 |
| Shenzhen | 494 | | Kuala Lumpur | 205 |
| New York | 328 | | Bangkok | 204 |
| Dubai | 298 | | Tokyo | 200 |
| Mumbai | 244 | | Chongqing | 158 |
| Guangzhou | 220 | | Chicago | 137 |
| Wuhan | 214 | | São Paulo | not in top 30 |

São Paulo has South America's largest high-rise field, but its towers are mostly 60–120 m.

- **Street-canyon aspect ratio H/W.** Measured values in Mong Kok, Hong Kong: Mong Kok Road 0.73, Temple Street 1.38, Shanghai Street 1.45, Nathan Road 2.55 (https://mdpi.com/2075-5309/12/11/1836). A canyon counts as "deep" above H/W = 2. For Manhattan (computed): a 60 ft (18.3 m) Midtown cross street lined by 100–200 m buildings gives H/W ≈ 5–10, and an avenue (30.5 m) gives 3–6. The sky view factor at the centre of a long symmetric canyon floor is SVF = cos(atan(2H/W)) (https://halshs.archives-ouvertes.fr/halshs-01831117v1/file/climate-06-00060.pdf). That gives SVF 0.71 at H/W = 0.5, 0.45 at 1, 0.24 at 2, 0.16 at 3, 0.10 at 5 and 0.05 at 10 (computed).
- **Densest built form.** Kowloon Walled City held about 33,000 people on 2.6 ha in 1987, about 1.26 million/km². It was some 300–350 buildings of up to 14 storeys, the height capped by the Kai Tak approach path, and it was demolished in 1993–94 (https://en.wikipedia.org/wiki/Kowloon_Walled_City). Dharavi is quoted at 277,000–418,000/km² over 2.1–2.4 km² (contested; https://en.wikipedia.org/wiki/Dharavi).

### 1.4 Land use and what reads from above

From above, a city reads as patches, each with its own texture.

- **CBD:** tall, close-packed and shadow-dominated; glass shows as specular streaks.
- **Residential towers:** repeated slabs set in a regular rhythm, with gaps of 15–40 m.
- **Low-rise sprawl:** fine-grained roofs at 8–15 m pitch, mixed with tree canopy.
- **Industrial:** large flat roofs, pale grey or white, often 50–300 m long, with yards and rail sidings.
- **Port:** straight quay edges, container stacks (multicoloured pixels, 2.4 m wide boxes), cranes and long shadows.
- **Airport:** a 3–4 km runway rectangle with grass infields and a terminal apron.
- **Parks:** dark green holes with sharp edges. Central Park is 341 ha, about 6 % of Manhattan.
- **Rivers and water:** the darkest surfaces by day (albedo about 0.06) and black at night.

Urban surface albedo is low: cities average 0.12–0.16, fresh asphalt is about 0.05–0.08 and worn asphalt 0.12 (https://arxiv.org/html/2509.25096v1 , https://en.wikipedia.org/wiki/Albedo). Shading inside canyons pushes the albedo seen from orbit lower still.

### 1.5 What a megacity looks like at six views

**(a) Street level.** The sky is a sliver: at H/W of 3–10, 5–16 % of the hemisphere is open sky. Direct sun reaches the floor only near solar noon, for minutes, along streets aligned with the sun ("Manhattanhenge"). Light at the floor is mostly bounced off façades and coloured by them. The far end of a long avenue fades into blue-grey haze. Signage is dense in Asian cities: Mong Kok and Shinjuku stack vertical signs from 3 to 10 storeys, projecting 1–3 m. Wet asphalt turns into a mirror (albedo about 0.05 dry; strong specular when wet) and doubles every light source. Street furniture repeats along the kerb: lamp posts every 25–35 m, hydrants, bollards, bins, traffic signals and Tokyo's overhead wire nests. Grime follows its causes. Soot streaks run down from window sills and parapets as rain washes them. Splashback darkens the bottom 0.5–1 m of walls. Tyre marks and oil gather at stop lines. Rust bleeds from steel fixings, efflorescence whitens concrete, and pigeon deposits sit on ledges. Paint wears through at gutters and kerbs.

**(b) From a tower or rooftop.** Roofs are cluttered: HVAC cooling towers and condensers, elevator overruns, satellite dishes, and in New York thousands of wooden water tanks (more than 5,600 registered; estimates run 10,000–15,000), each 3–3.7 m high and holding about 38 m³ (https://www.vitalcitynyc.org/nyc-wooden-water-tanks-architecture-history/). São Paulo has the world's largest urban helicopter fleet, about 400 aircraft and more than 260 helipads, with a landing every 45 s at peak (https://ainonline.com/aviation-news/business-aviation/2008-10-27/sao-paulo-worlds-helicopter-capital). Setbacks show as terraces. Glass curtain walls mirror the sky and each other, so a tower's colour depends on the sky's. Streets below appear as dark slots with moving points of colour.

**(c) About 2 km up (aerial oblique).** Massing and shadows dominate. Shadows are 1–3 times building height at 20–45° sun. The grid reads clearly where φ is high. Aerial perspective begins: urban extinction runs from 0.1 to 1 km⁻¹, so contrast falls by half every 0.7–7 km. Visual range (Koschmieder, 3.9/extinction) is 4–40 km in polluted cities, against more than 100 km in clean air (https://nap.nationalacademies.org/read/2097/chapter/4). Distant towers blend toward a warm-grey or blue-grey horizon. Individual windows are lost, but floor banding stays.

**(d) About 60 km up (high altitude or ISS oblique).** The city becomes a grey-tan texture with darker, finer grain in old cores and coarser, brighter industrial patches. Arterials and expressways show as 1–3 pixel lines. Rivers and parks stay legible. Single towers vanish except as shadow specks. Haze and Rayleigh blue lower contrast further. The edge between city and farmland or forest is the strongest edge in the view.

**(e) Orbit by day.** Cities are grey or tan smudges with low contrast. Their albedo of about 0.12–0.16 is close to that of cropland and only slightly brighter than forest, so a city reads by texture and by the lines radiating from it, not by brightness. Cues: rectilinear fabric, a radiating road "star", a hard coastline with ports, airports as bright rectangles, and new suburbs brighter than old cores where concrete is fresh and roofs are white.

**(f) Orbit at night.** Lights mark the densest people and the roads. Lamp colour sets the hue. Sodium is orange-yellow. Mercury vapour is blue-green, typical of Tokyo and older North American and São Paulo cores. White LED has spread since about 2010; Milan converted in 2015, while Hong Kong kept sodium (https://science.nasa.gov/earth/earth-observatory/cities-at-night-the-view-from-space , https://www.esa.int/ESA_Multimedia/Images/2019/02/Streelight_comparison_in_Milan , https://petapixel.com/2026/09/08/astronauts-before-and-after-photos-show-how-cities-switched-from-orange-to-white-light/). Roads glow as bright lines: El Paso's I-10 and the pilgrim road from Jeddah to Mecca across dark desert. Grids show in US cities, and radials plus rings in European ones, the "spiderweb". Centres are brightest. Radiance falls with distance from the centre along the arterials, and parks, rivers and bays stay black holes. In VIIRS radiance, small towns sit just above 5 nW·cm⁻²·sr⁻¹ and airports near 150. Most countries have little area above 100, and city cores saturate the high-gain channel (https://repository.library.noaa.gov/view/noaa/68425/noaa_68425_DS1.pdf). The dynamic range from village to core is therefore about 30–100×.

### 1.6 Eight cities in brief

- **Manhattan:** A 29°-rotated grid on a 21 km by 3.7 km island. Two height peaks, Midtown and Downtown, rise from a low 5-storey valley between them. Wedding-cake setbacks from 1916–1961 stand beside 1961+ plazas and 400 m+ pencil towers on 18–30 m lots. Central Park is a 4 km by 0.8 km dark rectangle.
- **Hong Kong:** The world's most 150 m+ buildings (572) packed into a narrow strip between steep green hills and the harbour. Podium-and-slab towers come in near-identical estate clusters. Most of the territory is undeveloped green country, so the city is a thin bright rim. Its network is among the most circuitous (13 %). The Central–Mid-Levels escalator is 800 m long and climbs 135 m, linked to elevated walkways over Central (https://en.wikipedia.org/wiki/Central%E2%80%93Mid-Levels_escalator).
- **Tokyo:** An almost uniform field of 2–5-storey fine grain, the world's shortest-segment large network (49.6 m), with clusters of 150–250 m towers at rail hubs (Shinjuku, Shibuya, Marunouchi, Shiodome). Elevated expressways run over rivers and canals. At night it glows blue-green or white.
- **Chongqing:** Built on peninsulas where the Yangtze and Jialing meet, on 100–300 m of relief. Ground level is multiple: streets connect to buildings at the 10th or 20th floor. The Liziba monorail station occupies floors 6–8 of a 19-storey building (https://en.wikipedia.org/wiki/Liziba_station). 158 towers of 150 m+ crowd the Yuzhong peninsula. River fog and haze are frequent.
- **Dubai:** A linear city along a 12-lane Sheikh Zayed Road with a single wall of towers about 15 km long. Burj Khalifa (828 m) stands beside low villa grids, artificial islands (the Palm) and bright sand. It has a high share of dead ends (7 % four-way nodes).
- **São Paulo:** Its street orientation is the most disordered of the 100 cities after Charlotte (φ 0.002). An endless sea of 15–30-storey residential towers spreads over hills with no single peak, beside favelas on slopes and rooftop helipads.
- **Mumbai:** A narrow peninsula of about 600 km² with very high density, 244 towers of 150 m+, mostly residential and recent. Old colonial grain lies in the south, mills and chawls mid-island, and dense informal settlement (Dharavi) beside towers. Mangrove and creek edges are dark.
- **Shanghai:** A coarse superblock network (median segment 233 m, the longest measured) with stacked elevated ring roads. Pudong's open tower field (Shanghai Tower 632 m) faces the Bund across the Huangpu. Old lilong lane housing gives way to estates of 20–30-storey slabs, parallel and facing south.

---

## Part 2. The planet-wide city as an idea

### 2.1 Doxiadis's Ecumenopolis

Doxiadis coined the word in 1962 (https://en.wikipedia.org/wiki/Ecumenopolis). The full treatment is *Ecumenopolis: The Inevitable City of the Future* (Doxiadis and Papaioannou, Athens Center of Ekistics, 1974; 469 pp., 153 figures; https://www.cambridge.org/core/journals/environmental-conservation/article/ecumenopolis-the-inevitable-city-of-the-future-by-ca-doxiadis-jg-papaioannou-athens-center-of-ekistics-24-stratiotikou-syndesmou-street-athens-136-greece-xxviii-469-pp-153-figs-incl-numerous-maps-235-156-25-cm-thick-paper-covers-no-price-indicated-1974/B87995A3E679DACB7258CCB42CD6F4CA)). His prediction was that urban areas and megalopolises would merge into one worldwide urban system. Population would stabilise at 15–50 billion between 2100 and 2200 and be more than 97 % urban, up from a third urban in 1960 (https://www.ekisticsjournal.org/index.php/journal/article/download/357/565/608). He imagined it powered by fusion.

**The 15 ekistic units** (https://en.wikipedia.org/wiki/Ekistics):

| unit | population | | unit | population |
| --- | --- | --- | --- | --- |
| anthropos | 1 | | small metropolis | 500,000 |
| room | 2 | | metropolis | 4 million |
| house | 5 | | small megalopolis | 25 million |
| housegroup | 40 | | megalopolis | 150 million |
| small neighbourhood | 250 | | small eperopolis | 750 million |
| neighbourhood | 1,500 | | eperopolis (continent) | 7.5 billion |
| small polis | 10,000 | | ecumenopolis | 50 billion |
| polis | 75,000 | | | |

The ratio between levels is about 6–7. **Form:** not uniform cover. Cities grow "uni-directionally" along transport axes, join into a "dynamegalopolis", and fuse into a global network (https://famagazine.it/index.php/famagazine/article/download/926/2300?inline=1). Doxiadis Associates mapped it as corridors of settlement, routes and airways (https://research-collection.ethz.ch/handle/20.500.11850/498342). The ecumenopolis is a web of bands along coasts, rivers and plains, with large areas left for nature and agriculture. His first predicted eperopolis lay between London, Paris, the Rhine-Ruhr and Amsterdam.

### 2.2 Megastructures, arcologies and layered ground

- **Soleri's arcology.** A dense single structure. Arcosanti was planned for 5,000 people on 25 acres, about 350 per acre or 860/ha, roughly ten times New York's density. About 50–150 people actually live there (https://en.wikipedia.org/wiki/Arcosanti). Soleri's larger arcologies were drawn for up to 500,000 people, some at twice the height of the Empire State Building (https://www.smithsonianmag.com/travel/the-anti-burb-2507856/).
- **Tange, Plan for Tokyo 1960.** An 18 km linear spine of looped expressways across Tokyo Bay for 5 million more people, with A-frame housing megastructures branching off it. It turned a radial city into a linear one (https://udcsa.gsd.harvard.edu/projects/64). Metabolism: permanent megastructure, replaceable capsules.
- **Archigram** (Plug-In City, Walking City, 1964): a permanent frame with cranes swapping pods, and services shown openly.
- **Yona Friedman, Ville Spatiale (1959).** A space frame on widely spaced piles, 15–20 m above the existing city. No level is more than 50 % filled, to let light and air down (https://www.moma.org/collection/works/104694 , https://hpa.unibo.it/article/download/8965/9002).
- **Fuller's Dome over Manhattan (1960, with Shoji Sadao).** A geodesic dome about 3 km wide over Midtown (https://en.wikipedia.org/wiki/Dome_over_Manhattan).
- **Kowloon Walled City:** 1.26 million/km², with roofs as the only open space and a continuous interior street network threading through the buildings (see 1.3).
- **Hong Kong** shows that multi-level pedestrian decks work: the Central Elevated Walkway, an 800 m escalator, and podium roofs used as public ground.
- **Chongqing:** the terrain makes many "grounds", with streets entering buildings at upper floors and monorails through buildings.
- **The Line (NEOM).** Designed as 170 km long, 200 m wide and 500 m tall, mirror-clad, for 1.5 million people (some claims say 9 million). The first phase was cut to 2.4 km in 2024 (https://www.middleeastbriefing.com/news/saudi-arabia-gives-status-update-on-neom-projects-downsizes-the-line-to-2-4km/).

### 2.3 Physical constraints of a true planet-covering city

**Waste heat.** Earth absorbs about 240 W/m² of sunlight, averaged over the globe (https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/). Over 5.1×10¹⁴ m² that is about 122 PW (computed). Humanity used about 19–21 TW in 2024 (592 EJ; https://energyinst.org/exploring-energy/resources/news-centre/media-releases/renewables-soar,-but-fossil-fuels-continue-to-rise-as-global-electricity-demand-hits-record-levels), a global mean of 0.04 W/m². Central Tokyo emits more than 400 W/m² by day, and up to 1,590 W/m² in winter peaks (https://keep.lib.asu.edu/system/files/2022-05/1-s2.0-s1352231015302156-main_0.pdf). Ecumenopolis cases (computed):

| population | power each | total | per m² of planet | vs sunlight absorbed |
| --- | --- | --- | --- | --- |
| 50 billion (Doxiadis) | 10 kW | 0.5 PW | 1 W/m² | 0.4 % |
| 1 trillion (Coruscant-like) | 10 kW | 10 PW | 20 W/m² | 8 % |
| 1 trillion | 100 kW | 100 PW | 200 W/m² | 80 % |

20 W/m² is more than five times the forcing from doubling CO₂ (about 3.7 W/m²). With no feedbacks, it raises surface temperature by about 20/(4σT³) ≈ 4 K (computed). The higher cases are unlivable unless heat is rejected deliberately. Causes a generator can show: radiator fins and cooling towers on roofs, hot exhaust vents that glow in thermal infrared or faintly red at night, steam plumes rising from hubs, and polar or high-altitude heat-rejection fields. Waste heat is a reason for bright vents and plumes, never a decoration.

**Ventilation.** At H/W above about 0.65, wind skims over a canyon instead of flushing it, which is skimming flow (Oke; https://en.wikipedia.org/wiki/Urban_canyon). Deep levels need forced air: vertical shafts, intake towers and exhaust stacks every few hundred metres, and void atria.

**Daylight at depth.** SVF falls to 0.10 at H/W = 5 and 0.05 at 10 (1.3). Below a depth of about 3–5 times the street width, direct daylight is effectively gone. Lower levels are lit artificially all the time, with light wells and mirrored shafts as the only exceptions. A layered city's brightness and colour temperature should therefore change with depth: sunlit tops, diffuse grey middle, and sodium, LED or neon depths.

**Water and food.** Covering the oceans is implausible. A planet city keeps seas, or reservoirs and polar ice as visible white and blue patches. Food at 50 billion or more people needs vertical farms (bright magenta-white LED grow-light floors at night) or imports. Trantor relied on 20 agricultural worlds.

**Traffic.** With flying vehicles, lanes stratify by altitude and direction. Streams of lights follow corridors along trenches and over arteries, as in The Fifth Element, *Attack of the Clones* and Star Citizen's ArcCorp.

**Structure.** Burj Khalifa (828 m) uses a buttressed Y-shaped core. Jeddah Tower aims at about 1,000 m. Engineers call 2 km "pretty reasonable" and see no hard limit, only cost, foundations, elevators and wind (https://www.constructionbriefing.com/news/what-are-the-limits-to-building-even-taller-skyscrapers/8025998.article). Megatowers taper, step at sky lobbies every 60–100 storeys, and broaden their bases into buttresses.

**Other implied features.** Spaceports: kilometre-scale pads or towers, with orbital elevators (Trantor's Star Bridge). Industrial zones on the dark side of hubs. Age layering: new levels on old ones, so the undercity is older, dirtier and more patched.

**What it implies visually.**
- **Orbit by day:** metallic grey-tan, not uniform. Districts tile at many scales. Bright radial hubs, dark trench-like arteries, white heat-rejection fields, oceans or reservoirs left, cloud.
- **Orbit at night:** the whole night side is lit, but in patterns. Hubs are brightest with radial spokes, a web of arteries, and dimmer zones in between. Colour varies by district (sodium-orange old, LED-white new). Never one uniform glow.
- **60 km:** district textures, the arteries as canyons that cast long shadows, hub spires piercing a haze layer.
- **2 km:** the spires above, the rooftops of the lower city, traffic layers, vents and plumes.
- **Platform:** depth falling away into lit haze, bridges and walkways, a sky sliver above, structure at all scales.

### 2.4 Fictional planet-cities: principles, not buildings

- **Trantor (Asimov, *Foundation*, 1942).** About 40 billion people. The land is entirely domed except the Imperial Palace grounds, and life goes on beneath metal. It depends on food from 20 agricultural worlds and builds downward into the crust (https://en.wikipedia.org/wiki/Galactic_Empire_(Isaac_Asimov) , https://csmonitor.com/1986/1230/uisaac-f.html). Principle: a sealed, interior world; the surface is a roof, not a façade.
- **Coruscant (Star Wars).** Ralph McQuarrie painted the unbuilt capital Had Abbadon for *Return of the Jedi*. Doug Chiang built the prequel city from McQuarrie's art as a "retro-futuristic metropolis". Traffic flows between towers in lines, after Lang's *Metropolis*. The lower levels of *Attack of the Clones* lean toward *Blade Runner* grime (https://en.wikipedia.org/wiki/Coruscant). The planet has 5,127 levels, with wealth at the top and poverty below, and builds upward by layering new mega-levels over old ones. Its name comes from the city's glitter seen from space. Principles: a clear vertical class gradient; spires rising above a haze or cloud deck, so that height is announced by atmosphere; skylanes as visible ribbons of traffic; clean, simple, often circular or tapering top-level forms against cluttered depths; at orbital scale, readable shapes and patterns rather than noise.
- **Blade Runner's Los Angeles (Syd Mead, 1982).** "Retrofitting": old buildings fitted with ducts, conduits, pipes, screens and new façades. Rain, smoke and perpetual night, with fire-belching industrial towers and giant pyramids rising out of a fine-grained sea (https://theasc.com/articles/blade-runner-set-design , https://www.chrismrogers.net/architecturebladerunner). Principle: age is shown by accretion of add-ons, layered in time.
- **The Fifth Element's New York (Jean-Claude Mézières, Dan Weil).** Buildings about 1.5 times the height of today's tallest, and "as deep as it is tall". The old street level is buried under smog, and air traffic runs on many levels (https://theasc.com/articles/fantastic-voyage-creating-the-futurescape-for-the-fifth-element). Principle: traffic lanes in altitude bands; the ground is lost; it is bright by day, not noir.
- **ArcCorp (Star Citizen).** An Earth-sized planet covered by factories, offices and commerce, with homes at the poles. A low no-fly ceiling sits over the city, landing zones such as Area18 are designated, and buildings rise above the ceiling to offer landing (https://starcitizen.tools/ArcCorp_(planet)). Principle: zoning at the planet's scale, by latitude; rules about flight shape the skyline.

---

## What the site should take from it

1. Build the street graph as patches. Each patch has its own type (grid, radial, organic, superblock) and its own grid angle. Target φ 0.6–0.9 for grids, 0.0–0.1 for organic, and use several angles per city.
2. Draw grid block sizes from real cases: 61 × 61 m (Portland), 61 × 186–280 m (Manhattan), 113 × 113 m with 15–20 m chamfers (Eixample), 200–400 m superblocks (China). Organic median segment length 25–75 m.
3. Use a five-level street hierarchy with right-of-way of about 4 m (lane), 15 m (local), 22 m (collector), 30–40 m (arterial) and 60–100 m (expressway corridor). Lanes are 3.0–3.65 m.
4. Streets plus open public space take 25–36 % of land in dense cores and about 15 % in informal areas.
5. Space arterials 0.8–1.6 km apart. Organic districts have 2.4–2.9 mean node degree; grids reach 3.3–3.5.
6. Subdivide blocks into lots 6–30 m wide and 20–35 m deep (Manhattan 7.6 × 30.5 m). Merge 4–20 lots for towers.
7. Set density by ρ₀·e^(−r/r₀) with r₀ of 2–8 km per centre, and sum several centres (polycentric). Allow inverted gradients where a district rule says so.
8. Draw heights from a log-normal per district, median 10–20 m in residential areas and 60–150 m in CBDs, with a power-law tail (exponent about 3–4) for the tallest few.
9. Storey heights: 3.1 m residential, 3.9 m office, 4.5–6 m ground floor. Add a mechanical floor every 20 storeys.
10. Use FAR and site coverage per district: suburb 0.3/30 %, perimeter block 4/70 %, Hong Kong estate 8/35 % above a 100 % podium of 15 m, CBD 15/60 %.
11. Apply setbacks: street wall up to 1–2.5 × the street width, then a 45–70° sky plane, and above 25 % of lot area an unrestricted tower.
12. Keep canyon H/W at 0.5–2.5 in normal cities and 3–10 in a megacity core. Above 2, assume no direct sun at the floor except at solar noon.
13. Light canyon floors by SVF = cos(atan(2H/W)): ambient light scales from 0.45 at H/W 1 to 0.05 at H/W 10. Below a depth of 5 × width, use only artificial light.
14. Place rooftop clutter at 1–5 items per 100 m² of roof: HVAC, tanks (3–4 m), elevator overruns, antennas. Add helipads on about 5–10 % of towers above 100 m.
15. Weather buildings by cause: soot streaks under sills and parapets, splash darkening on the lowest 0.5–1 m, rust bleeding from metal, more grime with depth and age.
16. Surface albedo: asphalt 0.05–0.12, concrete 0.25–0.35, white roofs 0.6–0.8, vegetation 0.15–0.25, water about 0.06. The mean city albedo seen from orbit should come out at 0.12–0.16.
17. Aerial perspective: use extinction of 0.1–1 km⁻¹ (visual range 4–40 km) with a warm-grey urban haze tint, and apply it at 2 km and 60 km views.
18. From orbit by day, show cities by texture and line, not by brightness: contrast with farmland under 20 %, with roads, ports and airports as the sharp cues.
19. At night, light streets with a colour mix per district: sodium orange (about 2,000 K), mercury blue-green (older cores), LED white (3,000–4,000 K, newer). Avoid a single colour.
20. Night radiance: cores 30–100 × brighter than villages, airports and ports bright, arterials as continuous lines, parks and water at zero.
21. Plan a planet-city by ekistic hierarchy, with a factor of about 6–7 between levels, ending at 50 billion. Make it a network of bands and hubs, not uniform cover.
22. Planet-scale waste heat sets the visible heat systems: at 1 trillion × 10 kW (20 W/m²), show cooling towers, vents and plumes on every hub and heat-rejection fields at the poles or on high plateaus.
23. Keep water visible: seas or reservoirs plus polar ice, at least 10–30 % of the planet's surface.
24. Megatowers: 500–2,000 m, tapering, with buttressed cores and sky-lobby setbacks every 60–100 storeys. Put spires above a haze deck at 1–2 km.
25. Multiple grounds: pedestrian decks every 50–200 m of height, bridges between towers, platforms that are at most 50 % filled (Friedman) so light reaches down.
26. Vertical class gradient: top clean, bright and simple; middle dense and lived-in; bottom old, patched and artificially lit. Age layering follows the same order.
27. Traffic stratified by altitude: lanes as visible streams of light following arteries and trenches. A no-fly ceiling over low districts shapes which buildings rise above it to land craft.
28. Retrofit: put add-ons such as ducts, screens, pipes and signs on older structures, with density scaling by building age.
29. Arteries at planet scale: trenches 0.5–5 km wide, dark by day and bright lines by night, linking radial hubs 50–500 km apart.
30. Zone by latitude and by hub: industry, spaceports and heat rejection apart from residential belts. Every visible feature should have a stated cause in this list.
