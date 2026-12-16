# Cities and the planet-wide city: research for a photoreal city generator on Astra

Research only, 2026-12-16. Nothing here was changed in the repository. Marks: **[P]** primary source opened or quoted through a search of it; **[S]** second-hand (encyclopedia, press, forum, a summary of a talk); **[I]** my inference, with the reasoning shown. Where a page could not be opened it says so. The reference pictures are in `/tmp/claude-0/s/053654783838/scratchpad/research/city-references/` with `sources.json`.

## The answer in one paragraph

A generated city reads as real when its order comes from causes, not from noise: streets that follow terrain, water and history (a grid here, an organic knot there, arterials that cross both); blocks and lots whose sizes match the street type; heights and floor area that fall off from centres in a roughly negative-exponential way with a few towers above an even mid-rise field; floors of real height (about 3 m residential, about 4 m office, a taller ground floor), so window rows give scale; and at every distance, the right *layer* doing the work: clutter and wear at the street, roofs with plant rooms and shadowed canyons from a tower, the grain of blocks and infrastructure under haze at 2 km, land-use patches, rivers and parks at 60 km, and from orbit a grey-pink texture by day and a light field by night whose brightness follows road lines and density, in sodium orange and LED white. A planet-wide city needs more than a big city: it has no countryside to contrast with, so its variety must come from the planet itself (terrain, climate, latitude, sea), from the physics it must obey (rejecting waste heat at a planetary scale, moving air, water, food, power and people, light reaching the lower levels), and from a hierarchy of centres and corridors over thousands of kilometres. Those necessities are the forms: radiator and cooling structures, air shafts and canyons, stacked transit levels, a few kilometre-scale megastructures over an endless mid-rise, and a night side that reads as a continuous light field with structure, not a uniform glow.

## 1. Real-city numbers a generator can use

### Street grids and blocks

| city / type | block (centre-line pitch or block face) | street width | notes | source |
| --- | --- | --- | --- | --- |
| Manhattan, 1811 grid | ~200 ft (61 m) N–S blocks; E–W block length varies, 920 ft (280 m) between 4th and 6th Avenues | cross streets 60 ft (18.3 m); some crosstown wider; Madison Ave 75 ft (23 m) | ~20 blocks a mile N–S (≈80 m pitch, consistent with 61 m + 18 m) | [P] Museum of the City of New York, *The Greatest Grid*: https://thegreatestgrid.mcny.org/greatest-grid/making-the-plan/12, https://thegreatestgrid.mcny.org/greatest-grid/sidewalks/331, https://thegreatestgrid.mcny.org/greatest-grid/square-parks-and-new-avenues/237; [S] https://streeteasy.com/blog/how-many-nyc-blocks-are-in-one-mile |
| Chicago | 330 × 660 ft (100 × 200 m); 8 blocks a mile N–S, 16 E–W | streets 66 ft (20 m, one surveyor's chain); alleys 16–20 ft (5–6 m) bisecting each block | alley network is a second, service grid | [P] Encyclopedia of Chicago https://encyclopedia.chicagohistory.org/pages/410050.html; [S] Wikipedia "City block" |
| Barcelona, Eixample (Cerdà) | 113.3 m square blocks with 45° chamfered corners | 20 m standard, major roads to 50 m | chamfer length not verified (a 15 m figure appears only on a garbled mirror) | [S] https://www.wikipedia.org/wiki/Eixample, https://www.ub.edu/visitavirtual/visitavirtualEH/index.php/en/get-to-know-the-university-of-barcelona/the-city-in-the-nineteenth-century/the-eixample-and-the-historic-building/399-the-cerda-plan |
| Tokyo | block sizes follow a gamma-like distribution set by block density and mean road width; very many lanes 2.7–4 m wide | lanes ≥2.7 and <4 m in one Japanese classification | larger blocks carry taller buildings | [S] Usui & Asami 2018, IJGIS https://doi.org/10.1080/13658816.2017.1384550 (abstract only); Cybergeo https://journals.openedition.org/cybergeo/23825; Taima, Asami & Hino 2019 https://ideas.repec.org/a/sae/envirb/v46y2019i1p103-121.html |
| Any modern US downtown | — | travel lane 10 ft (3.05 m) recommended | | [P] NACTO Urban Street Design Guide, lane width https://nacto.org/publication/urban-street-design-guide/street-design-elements/lane-width/ |
| Street-network order (100 cities) | — | — | Orientation entropy from a perfect grid (ln 4 = 1.386) to uniform (ln 36 = 3.584 with 36 bins); US/Canadian cities far more grid-like and less circuitous than elsewhere; north-south-east-west dominant worldwide | [P] Boeing 2019, *Applied Network Science* https://link.springer.com/article/10.1007/s41109-019-0189-1 (preprint https://arxiv.org/abs/1808.00600) |

Not found with a citable number, and so left out rather than guessed: Hong Kong, Chongqing, Dubai, São Paulo, Mumbai and Shanghai block pitch and street widths. The lane should measure them from OpenStreetMap with OSMnx (Boeing's tool) rather than rely on a table: that gives per-city distributions of segment length, intersection density and orientation entropy, which is what a generator needs anyway. **[I]**

### Density, floor area and height

| measure | value | source |
| --- | --- | --- |
| Density from the centre | negative exponential, D(x) = D₀·e^(−g·x), fits many of 48 cities well; the gradient g flattens with income, city population and falling transport cost; heavily regulated cities are flatter or inverted; constrained (coastal, regulated) cities flatter | [S] Bertaud & Malpezzi, summarised in https://arxiv.org/pdf/2111.02112; book: Bertaud, *Order without Design* (MIT Press 2018) https://marroninstitute.nyu.edu/initiatives/order-without-design |
| NYC commercial FAR | C5-3 and C6-6 basic maximum 15 (16 with Midtown plaza bonus); C5-2.5 and C6-4.5 12 (13). Before 1982 most of Midtown could reach 18, and 21.6 in places | [P] NYC Zoning Resolution https://zr.planning.nyc.gov/; [P] NYC DCP Midtown zoning history https://www.nyc.gov/assets/planning/download/pdf/about/city-planning-history/midtown_zoning.pdf |
| Tokyo Marunouchi/Ōtemachi FAR | base 1300%; special districts approved to ~1470–1600% (Marunouchi 2-1 at 1530%, ~157 m tall) | [P] Cabinet Office list https://www.chisou.go.jp/tiiki/toshisaisei/04toushi/02.html; TMG https://www.toshiseibi.metro.tokyo.lg.jp/pdf_e/015.pdf |
| Hong Kong plot ratio | domestic maximum 8, 9, 10 by site class A, B, C in the main urban areas; Mong Kok R(A) 7.5 domestic / 9 composite, height 80 mPD; Kowloon commercial 12 after the 1993 review | [P] HKPSG ch. 2 https://www.pland.gov.hk/file/tech_doc/hkpsg/full/pdf/ch2_en.pdf; [P] OZP S/K1 https://tpb.gov.hk/en/plan_making/S_K1_29/s_k1_29_e.pdf; [P] LegCo paper https://www.legco.gov.hk/yr99-00/english/bc/bc08/papers/a1499e02.pdf |
| Extreme self-built density | Kowloon Walled City: ~33,000 (1987 survey) to ~50,000 people on 2.6–2.7 ha; 13–14 storey cap from Kai Tak's flight path | [S] https://www.wikipedia.org/wiki/Kowloon_Walled_City |

### Floor heights

| use | floor-to-floor | source |
| --- | --- | --- |
| residential tower | 2.7–3.3 m (9–11 ft) | [P] City of Vancouver development playbook https://vancouver.ca/home-property-development/development-playbook-residential-tower.aspx |
| office | 13–15 ft (4.0–4.6 m) as a rule of thumb (ducts, sprinklers) | [S] https://www.arhfoundation.org/floor-to-floor-height-architecture-guide |
| commercial cap, Singapore | at most 5 m including mezzanine | [P] URA https://www.ura.gov.sg/guidelines/development-control/development-control-handbooks/non-residential/commercial/building-height/ |
| tall-building threshold | 14+ storeys or over 50 m; storey count is a poor proxy because floor height varies by use | [P] CTBUH criteria https://www.skyscrapercenter.com/criteria |

Generator rule **[I]**: pick floor height by use (2.9–3.2 m residential, 3.8–4.2 m office, 4.5–6 m ground/retail floor, a mechanical floor every 15–30 floors of 1.5–2×), so window rows tell scale; a facade that uses one height everywhere reads as a model.

### Canyon geometry (derived) **[I]**

A Manhattan cross street (18 m) lined with 15–20 storey loft buildings (about 60–80 m) is an H/W of about 3–4: the sky is a slot, the street floor sees sun only near noon on N–S avenues and almost never on E–W streets in winter. The reference pictures `street--37th…`, `street--west-36th…` show it. That ratio, not absolute height, is what a lower level of a stacked city feels like, and it sets how much sky light (and screen-space ambient occlusion) reaches the street.

## 2. What is visible at each viewing distance

Built from the reference set (look at it) and from the camera geometry: an ISS frame spans about 36 mm / focal length × 410 km, so 400–500 mm lenses show 30–37 km and 200 mm about 75 km; that is what a normal lens sees from roughly 40–60 km up. **[I]**

| view | by day | at dusk and night | what carries the picture | pictures |
| --- | --- | --- | --- | --- |
| street | facades in shade lit by bounce; a bright sky slot; haze greys the far end of a straight street at ~1 km; clutter (cars, signs, lights, trees, fire escapes, scaffolding) at every 1–5 m; ground floors taller and different from floors above | emissive signs and shopfronts are the main light; mixed colour temperatures; wet or shiny asphalt doubles the lights | materials, wear, clutter density, bounce light, contact shadows | `street--*` (9) |
| rooftop / tower (100–400 m) | roofs with plant rooms, tanks, setbacks and crowns; canyons in deep shadow; height variety in a field; haze layers stepping back, horizon erased at 20–40 km | at blue hour a random share of windows lit, warm against blue facades; streets as lines of light below; floodlit crowns | roof detail, window patterns, aerial perspective | `rooftop--*` (9) |
| 2 km aerial | block grain and the step from tower core to mid-rise and low-rise; infrastructure as large flat forms (interchanges, rail yards, stadiums, ports, bridges); shadows longer than the gaps between towers; water as hard edges | grid of street lights, expressways as bright ribbons, dark parks and water | massing, shadows, the road and rail network, haze | `aerial-2km--*` (9) |
| ~60 km (30–75 km frames) | the city as texture: the street grid reads only where it is regular; parks, rivers, airports and rail yards as patches; terrain cuts the built area (ravines, ridges); haze and marine layer lie over it | arterials and expressways drawn in light, brighter toward the core | land-use patches, terrain mask, haze | `km60--*` (8) |
| orbit, day | a megacity is a small grey-pink or grey-blue patch with low contrast, coloured by roof and soil, following coasts and rivers; sediment plumes in water | — | albedo map, coastline, cloud | `orbit-day--*` (6) |
| orbit, night | lights follow roads, rivers and coasts; a bright core with radiating rail and road threads; sodium orange in older districts, white-blue LED in newer or converted ones; glow spreads under cloud and haze; airglow at the limb | light field at ~500 m resolution is enough (NASA Black Marble is 15 arc-seconds, ~500 m) | an emission map with road structure and a colour per district | `orbit-night--*` (10) |

Sources for the night facts: [P] NASA Black Marble product, 15 arc-second (~500 m) daily nighttime lights https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/science-domain/nighttime-lights/ and Román et al. 2018 https://ntrs.nasa.gov/citations/20180003019; [P] NASA and ESA on Milan's change from sodium orange to white LED, the centre "noticeably brighter and bluer" https://science.nasa.gov/earth/light-pollution-milan/, https://www.esa.int/ESA_Multimedia/Images/2022/10/Milan_at_night_A_decade_of_changes_in_street_lighting (the year of conversion is given as 2015 by ESA and 2012 elsewhere; not resolved).

## 3. The ecumenopolis: principles and the forms they imply

**The idea.** Doxiadis named the ecumenopolis, the world city, as the highest of his fifteen ekistic units; a table of his ideal units for 2100 gives it 50 billion people (I did not open his 1968 essay "Ecumenopolis: Tomorrow's City"; the figure is [S] https://en.wikipedia.org/wiki/Ecumenopolis and https://en.wikipedia.org/wiki/Ekistics). My reading, not checked against his text: the ecumenopolis as linked urban regions along corridors rather than a uniform crust **[I, unverified]**, which is the useful reading for a generator: corridors, nodes and still-legible geography.

**Compaction.** Soleri's arcology (architecture + ecology, *Arcology: The City in the Image of Man*, MIT Press 1969) compacts the city in three dimensions to cut transport and land; Arcosanti, planned for 5,000, was the one built [S] https://en.wikipedia.org/wiki/Arcology, https://en.wikipedia.org/wiki/Paolo_Soleri.

**Megastructure and growth.** The Metabolists (1960 manifesto): Tange's 1960 Plan for Tokyo, a linear city across the bay on an infrastructural spine; Kikutake's Marine City, floating self-contained structures with capsules renewed on a cycle [S] https://archeyes.com/marine-city-megastructure-kiyonori-kikutake/, https://www.design.upenn.edu/post/excerpt-kenzo-tange-and-metabolist-movement, https://en.wikipedia.com/wiki/Megastructure_(planning_concept). For a generator: permanent spines (transit, utilities) and replaceable infill of a different age and grain.

**Physical necessities and the forms they imply.** Each line is a cause a generated ecumenopolis should show; the numbers are sourced, the forms are **[I]**.

| necessity | the number | the form it gives |
| --- | --- | --- |
| waste heat | Earth absorbs ~240 W/m² of sunlight on average [P] https://earthobservatory.nasa.gov/features/EnergyBalance; central Tokyo's anthropogenic heat peaks at 1,590 W/m² in winter with daytime fluxes over 400 W/m² [P/S] Ichinose et al. 1999, *Atmospheric Environment* 33, summary https://cger.nies.go.jp/publications/report/d019/heat-e.html | a planet built to Tokyo-core intensity everywhere would emit more than the sunlight it absorbs: it must move heat to the sea, the high air or space. Forms: cooling towers and plume fields, sea-water intake and outfall works on every coast, radiator ridges or fins on the tallest structures, polar or high-altitude heat-dump districts; the poles and seas stay as the heat sinks the city needs |
| air | canyons at H/W 3–4 already trap air and heat | ventilation shafts and wind corridors through the deep levels, kept-open boulevards aligned with prevailing wind, intake towers |
| light to the lower levels | sky view shrinks with H/W | light wells, mirrored shafts, permanent artificial lighting below a certain depth: the lower city is lit by its own lamps by day; upper levels are glass and terraces |
| water and food | — | reservoirs, desalination on coasts, vertical farms and greenhouse decks (bright by night with grow-light colour), retained oceans as food and heat sinks |
| transit and freight | — | a hierarchy: continental trunk lines (elevated or tunnelled), regional rings, local streets on several levels; spaceports and freight yards as huge flat clear areas |
| power | — | power plants or receiving stations as distinct, sparse, large structures; substations every few km |
| waste | — | processing districts near transit and sea, plumes, dull industrial roofs |
| geology and water | — | the city still follows terrain: ridges carry towers, valleys carry transit, coasts carry ports; old rivers become canyons or covered channels |

**How fictional city planets were designed (understanding only).** Lucas used the Empire State and Chrysler buildings as reference points for Coruscant [S, CNN] https://edition-prod-cf.sitemirror.cnn.com/style/article/star-wars-architecture-one-square-meter/index.html; later work layered New York with Singapore and Kuala Lumpur skylines [S] https://domusweb.it/en/architecture/2021/04/21/the-architecture-of-star-wars.html, https://www.archdaily.com/981089/. Star Citizen's ArcCorp was a closed level grown into a planet with "designer-assisted procedural generation", only a few hub areas landable, and a grid-based algorithm over groups of city blocks [S] https://www.neowin.net/news/star-citizens-new-planet-sized-cities-unveiled-at-citizencon/, https://www.pcgamer.com/star-citizen-teases-huge-very-blade-runner-esque-cities. No primary interview or art-of book was opened. The lesson both carry: real cities as the basis, scaled and layered, with a small authored set of landmark districts and procedural fill. Every building the site makes stays original.

## 4. Generation methods compared

| method | produces | inputs | browser at generation time, or bake | weakness | source |
| --- | --- | --- | --- | --- | --- |
| Parish & Müller 2001, extended L-system | highway and street graph, blocks, lots, buildings via a stochastic L-system | population density, land/water/elevation maps, a pattern rule (grid, radial, branching) | streets for a district in a worker: yes [I] | hard to control; output can look samey; self-intersections handled by local constraint snapping | [P] SIGGRAPH 2001 https://history.siggraph.org/?p=116923; DOI 10.1145/383259.383292; [S] Purdue course https://www.cs.purdue.edu/cgvlab/urban/sg_2011_course/umc_SG11_02_urban_layouts.pdf |
| Chen et al. 2008, tensor fields | street graph by tracing a designed tensor field (grid, radial, boundary-following, noise, rotation fields) | water and park maps, the field's basis elements | yes, for a tile: tracing is cheap [I] | needs the field designed; topology repair at seeds | [P] project page https://www.sci.utah.edu/~chengu/street_sig08/street_project.htm ("a city of reasonable complexity... within five minutes" of user work); paper https://web.engr.oregonstate.edu/~zhange/images/street_sig08.pdf |
| Lot subdivision, OBB and straight skeleton (Vanegas, Kelly et al. 2012) | parcels inside blocks: OBB gives regular parcels, straight skeleton gives realistic street-facing lots | block polygons, target parcel size and style | OBB: yes; skeleton: yes but heavier [I] | skeleton is fragile on degenerate polygons | [P] CGF 31(2) https://diglib.eg.org/handle/10.1111/v31i2pp681-690; [S] comparison https://www.cirrelt.ca/DocumentsTravail/CIRRELT-2015-26.pdf; Kelly thesis https://theses.gla.ac.uk/4975 |
| Wonka et al. 2003, Instant Architecture (split + control grammars) | facades and buildings | a grammar and attributes | yes, as a rule interpreter | authoring the grammar is the work | [P] https://www.cg.tuwien.ac.at/research/vr/instantarchitecture/instant_architecture.pdf |
| Müller et al. 2006, CGA shape (CityEngine) | massing → facades → floors → tiles → modules by split, repeat, component split, with occlusion and snapping | lot footprint, rules, attributes | yes, a CGA-like interpreter in JS is practical [I]; CityEngine itself is a desktop tool | rules are per style; repetition unless rules vary | [P] SIGGRAPH 2006 https://history.siggraph.org/?p=113547, DOI 10.1145/1141911.1141931 (PDF link found was dead, 404) |
| Inverse procedural modelling of facades | grammars recovered from photographs | rectified facade images | bake (offline) | research quality; a tool, not a runtime | [S] https://history.siggraph.org/?p=103601 |
| Wave function collapse / model synthesis | tile-consistent assemblies from a hand-made kit | tileset with adjacency | yes, for small areas | contradictions and backtracking; reads as a kit if the set is small; no large-scale order | [P] https://github.com/mxgmn/WaveFunctionCollapse; [S] Stålberg on Townscaper https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making |
| Urban simulation (Vanegas et al. 2009, UrbanSim coupling) | land use, density and roads in equilibrium | design variables | bake (seconds for 200 km² on a desktop then) | too heavy and too slow per frame; good for authoring the density field | [P] https://www.cs.purdue.edu/cgvlab/papers/aliaga/urban-sigasia-2009.pdf |
| Surveys | — | — | — | — | Kelly & McCabe ~2006/7 [S] https://citygen.pages.dev/2006/11/Procedural-City-Generation-Survey; Smelik et al. 2014 [P] https://www.cs.purdue.edu/homes/bbenes/papers/Smelik14CGF.pdf |

Recent learned methods were not surveyed in depth: none found that runs in a browser at generation time, so they are left out. **[I]**

### Recommended pipeline for this site **[I]**

Fits Astra's pattern: a switch in `src/astra/elevate.js`, the same function on CPU and GPU, Low the same picture with fewer samples, judged by the photoreal judge.

1. **Urban field on the sphere.** A per-planet density field from Astra's own ground: elevation, slope, coast, rivers (`drainage`), climate; nodes (centres) placed by a hierarchy (a few world capitals, many regional, very many local), density falling as D₀·e^(−g·x) from each, g varying by "age" of district. For an ecumenopolis, density never reaches zero on land; seas, poles and the steepest ground stay unbuilt as heat sinks. Deterministic from the seed.
2. **Corridors.** Continental trunk routes and regional rings on the cube-sphere grid between nodes, cost from slope and water (the drainage table's grid is the model). These are the megastructure spines and the brightest night lines.
3. **Streets per tile.** Within a ~1–2 km tile, trace streets on a tensor field blended from grid (rotated to the tile's main corridor), radial (around a node) and boundary-following (coasts, rivers, contours); block pitch drawn from real distributions (60–120 m grids, 100×200 m Chicago-like, 113 m Eixample-like, small irregular Tokyo-like). Runs in the terrain worker.
4. **Blocks and lots.** Close faces of the street graph to blocks; OBB split into lots of a target frontage by use; open-space share for parks, yards, rail and plants.
5. **Massing.** Height per lot from FAR × density field, with towers only above a threshold and a long tail; floor heights by use; podium plus tower, setbacks, roof plant; in an ecumenopolis, levels: a deck every N metres in the dense cores with bridges, light wells and shafts.
6. **Facades by grammar, built from a kit.** A small CGA-like interpreter splits each mass into floors and bays and places modules from a modelled kit (GLB, made offline: `scripts/gen3d/` or by hand), varying material, window share, weathering by cause. Each style a rule set; a world's art style changes the rule set, never the light.
7. **Levels of detail on one ground.** Far: the city as a material in Astra's ground and orbit shaders (albedo, roughness, night emission from the density and street fields, Black-Marble-like). Middle: blocks as a height field over the ground (parallax or raymarched extrusion) with window emission. Near: instanced kit modules, interiors mapped, clutter. Same field at every distance, so no pop and no seam.
8. **Judge it.** Add city worlds and these references to `scripts/astra-judge/` and measure every view against `city-references/` before turning the switch on.

## 5. Rendering techniques, ranked by gain per cost for this site

| rank | technique | gain | cost | cheap form for Low (same picture) | source |
| --- | --- | --- | --- | --- | --- |
| 1 | The city as ground material at distance (albedo + night emission from fields) | carries orbit, 60 km and 2 km views alone | one texture or analytic field in shaders already running | fewer octaves of the street field | Black Marble resolution as the bar [P] above; [I] |
| 2 | Emissive windows with per-instance and per-window hashed variation (lit share by time, colour by use, a few blinds/curtains) | night at every distance | a hash in the facade shader | same hash, no extra cost | [S] patent on procedural window lighting https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10380790; [I] |
| 3 | Aerial perspective between towers from Astra's air tables | depth and scale; already built | none new | already scales by level | `docs/stack/astra.md` |
| 4 | Instanced modular kit and merged static batches per tile | draws a real street | memory for the kit; draw calls per tile | shorter instance radius, impostors sooner | Matrix Awakens: City Sample Buildings has over 2,000 modules [S] https://digitalproduction.com/2022/04/12/mit-diesem-download-paket-in-die-matrix-abtauchen.md |
| 5 | Interior mapping (van Dongen) for windows | rooms behind glass from street and air | a ray-box per window pixel plus an atlas | fewer room variants, no furniture layer | [S] van Dongen on his method https://joostdevblog.blogspot.com/2018/09/interior-mapping-real-rooms-without.html; Spider-Man's windows [S] https://automaton-media.com/en/news/20231201-23558/ |
| 6 | Octahedral impostors for far buildings and landmarks | keeps silhouettes at 1–10 km | an atlas per type | fewer frames per atlas | Brucks, https://shaderbits.com/blog/octahedral-impostors (not opened; [S] through implementations https://discourse.threejs.org/t/octahedral-impostors-for-three-js/80318) |
| 7 | Baked sky visibility / ambient occlusion per block and lot (from the height field) | canyons darken correctly | a small texture per tile | lower resolution | [I] |
| 8 | Traffic as instanced light streaks on the street graph | life at night from 100 m to 60 km | one instanced quad set per tile | fewer streaks, same density look | [I] |
| 9 | Weathering by cause (rain streaks under sills, soot at the base, staining under ledges, roof grime) as facade decals or shader masks from geometry | removes the "new model" look | masks from the grammar | same masks, lower res | `docs/health/GRAPHICS.md` rule "Nothing is clean" |
| 10 | Glass reflecting the scene's own sky (Astra's sky probe) and neighbours (a box-projected per-tile probe) | towers read as glass, not grey | probes | one probe per tile | GRAPHICS.md "Surfaces reflect their surroundings" |
| 11 | Night lighting without many real lights: light cards and decals under street lamps, emissive + bloom under the GRAPHICS.md limits, a few real lights near the camera only | lit streets | cheap | same cards | [I]; Cyberpunk 2077 says pre-baked solutions were not an option for its open world with day–night and weather [S] https://www.nvidia.cn/on-demand/session/gtcspring21-e32781 |
| 12 | Far shadow cascade or baked height-field shadows for canyons | sun and shade in canyons | a cascade | fewer cascades, height-field shadows | Cyberpunk shadow optimisation for a dense vertical city [P] https://history.siggraph.org/wp-content/uploads/2022/06/2021-Talks-Dybisz_Shadows-Optimizations-in-Cyberpunk-2077.pdf |

Breaking repetition: rotate and mirror modules, vary materials by a per-building hash, vary floor counts and setbacks, and let weathering follow position (height, orientation, exposure) so two equal modules never look the same. **[I]**

## 6. How shipped games did it

- **Marvel's Spider-Man (Insomniac, 2018).** "Procedurally Crafting Manhattan" (David Santiago, GDC 2019) and Elan Ruskin's technical postmortem: procedural tools for marking up Manhattan, streaming and fitting the city on a Blu-ray, pre-baked lightmaps' perils; Houdini built the ground, buildings, traffic, props [S] https://gamedeveloper.com/programming/video-procedurally-creating-manhattan-for-i-marvel-s-spider-man-i-, https://gdcvault.com/play/1026496, https://www.sidefx.com/community/gdc-2019-presentations. Talks not watched; no numbers taken. Windows: fake interiors widely attributed to interior mapping [S].
- **The Matrix Awakens / City Sample (Epic, 2021–22).** The city was generated by Houdini procedural systems; about 4 × 4 km (Japanese doc page) [P] https://dev.epicgames.com/documentation/unreal-engine/city-sample-project-unreal-engine-demonstration; HLOD, one-file-per-actor, data layers, level instancing [S] https://80.lv/articles/breakdown-creating-the-matrix-awakens-in-houdini-unreal-engine-5; Epic's own behind-the-scenes page returned 403.
- **Cyberpunk 2077 (CD Projekt Red).** Night City largely hand-built; twice The Witcher 3's texel density [S] https://80.lv/articles/interview-how-cyberpunk-2077-s-night-city-was-built-almost-entirely-by-hand/; shadow work for its verticality [P] SIGGRAPH 2021 talk above; GDC talks behind login.
- **GTA V.** Frame and LOD study (Adrian Courrèges): strong LOD, streaming as the player moves [S] https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/ (not opened in full).
- **Mirror's Edge Catalyst (DICE).** City streamed in hierarchical zones: 17 ground, 83 building, 391 prop zones [S, slides] https://de.slideshare.net/DICEStudio/lighting-the-city-of-glass; SIGGRAPH 2015 "Building the City of Glass" [P, PDF not read] https://history.siggraph.org/wp-content/uploads/2022/10/2015-Talks-Johansson_Building-the-City-of-Glass-in-Mirrors-EdgeTM.pdf.
- **Microsoft Flight Simulator (2020).** Blackshark.ai reconstructed about 1.5 billion buildings from 2D imagery with storey counts from analysis, facades styled per area; OSM vector data also feeds it; photogrammetry for some cities; visible errors acknowledged [S] https://techcrunch.com/2020/08/17/meet-the-startup-that-helped-microsoft-build-the-world-of-flight-simulator, https://www.gamedeveloper.com/game-platforms/head-in-the-cloud-i-flight-simulator-i-s-cutting-edge-tech-today-and-tomorrow.
- **Star Citizen, ArcCorp.** See section 3. No primary technical source found.
- **Cities: Skylines, Watch Dogs.** Not researched in the time; nothing claimed.

## 7. The reference set

Folder: `/tmp/claude-0/s/053654783838/scratchpad/research/city-references/`, 51 pictures, each at most 1024 px on the long side, and `sources.json` (file, view, title, author, page URL, licence as the page states it, what a generator should take). Each licence was checked on its own page.

| view | count | from | licence as stated |
| --- | --- | --- | --- |
| street canyon | 9 | 7 Wikimedia Commons (Manhattan, 2007–2023), 2 Library of Congress (Highsmith) | Commons: "CC0"; LoC: "No known restrictions on publication", Highsmith Archive, public domain by her stipulation |
| rooftop / tower | 9 | LoC Highsmith (New York, Philadelphia, Chicago; day, sunset, blue hour, night) | as above |
| 2 km aerial | 9 | LoC Highsmith (Cincinnati, Seattle, Portland, Boston, Pittsburgh, Chicago) | as above |
| ~60 km (30–75 km frames) | 8 | NASA astronaut photographs (4 via Commons, 4 via NASA's Gateway to Astronaut Photography) | Commons: "Public domain"; EOL terms: "NASA material is not protected by copyright unless noted" |
| orbit, day | 6 | NASA astronaut photographs (Istanbul, Mumbai, Dubai ×3, Shanghai) | as above |
| orbit, night | 10 | NASA astronaut photographs (New York, Monterrey, Salt Lake City, Nile, Honshu, Korea, Chicago, Tokyo, Cairo, Shanghai) | as above |

Limits of the set: street and rooftop pictures are North American only (the Commons search API and Openverse were throttled for this network after a few calls, and LoC's older IIIF images returned 503), so Asian street-level density (Hong Kong, Tokyo, Chongqing, Mumbai) is seen only from orbit. Two street pictures contain third-party advertising: take light and density only. The ISS pictures stand in for 60 km by field of view, not by altitude. No dusk-at-orbit picture.

## 8. Comparison with this site

- Astra draws the ground per pixel with switches; placed buildings stand on it through `hosted.js`'s `placedRound` (each place moved to the nearest gentle dry ground at the same offset). A city is not a set of places: it needs its own field and its own switch, and its far form must live inside Astra's ground and orbit shaders, like `cover` and `drainage`. **[I]**
- The decision of 2026-12-15 already names "a city to the horizon" as a lane that named worlds wait on.
- The judge's reference set pattern (`docs/superpowers/evidence/astra-judge/README.md`, NASA photographs at 768 px with sources.json) fits this set directly; the judge's four views (orbit, 60 km, 2 km, on foot) match the views here, plus rooftop.
- `docs/health/GRAPHICS.md` rules that bite hardest for a city: no visible repeat, nothing clean, light from the scene (no light without a source), bloom only on light sources, detail that survives distance, Low the same picture.

## 9. What could not be verified

- Exact Barcelona chamfer length; standard Manhattan avenue width; per-city block and street numbers for Hong Kong, Chongqing, Dubai, São Paulo, Mumbai, Shanghai (use OSMnx).
- Doxiadis's own text (the 50 billion figure is from secondary tables); Soleri from secondary sources.
- The GDC talks themselves (Spider-Man, Night City, Matrix) were not watched; Epic's behind-the-scenes page was refused (403); Müller 2006 PDF link was dead (404); Parish & Müller PDF refused (403); Brucks's impostor article not opened.
- Coruscant and ArcCorp design sources are press or fan coverage, not interviews or art-of books.
- The office floor height range is from a rule-of-thumb guide, not a code.
