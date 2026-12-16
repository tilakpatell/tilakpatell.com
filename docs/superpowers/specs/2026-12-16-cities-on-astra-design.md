# Cities on Astra: the design

The owner, 2026-12-16: “for like generating accurate photorealistic cities make a fable lane that helps that and so it can help coruscant and understand how to make a ecumenopolis and tell it to research the city's in depth and give info and images for it to reference”. The same day he made Coruscant the one pilot world (“make just coruscant first with the lane and perfect it with photo realism and once that's made perfectly … we can see how to generate the others”), gave the fleet its standard (`docs/health/GRAPHICS.md`: “modern AAA visual fidelity”), and said of a generated planet’s ground “it looks like a painted texture … for any generated planet we need it perfect”. Of Coruscant’s first sheet: “This looks horrible … wtf are thbese tours”, “IT cant be 2000s like it needs to be realistic”.

**Today.** Astra (`src/astra/`) draws no city. A named world’s city is three code-built shapes scattered on a square lot grid by the flight (`src/lib/land/flight/leafMesh.js`’s `lotsFor`; `src/components/expanse/flight/ground.js`), with one flat material, no streets, no lit window, no shadow from tower to tower, and nothing at all from 2 km up or from orbit. No generated world shows a light on its night side: `src/astra/shader.js` lights Earth alone, from NASA’s map. Atlas worlds I’s #2988 stands three generated buildings in for the three shapes; that makes each a building and leaves the city (its layout, its far view, its night, its air) unmade.

The research this rests on: [cities, and the planet-wide city](../../research/2026-12-16-cities-and-the-planet-wide-city.md) and its two detail notes; the photographs it is judged against: `docs/superpowers/evidence/city-references/`.

## 0. What the design is held to

- **Every building is original.** `docs/health/RULES.md`: “new buildings, props and signs original”. The generator copies no building of any film, game or real city; the owner’s own models already on the site (the Senate, the Temple, the platform, his tower) stay his and stay where a world’s row puts them. The research describes how fictional cities were designed, for principles only.
- **The bar is the guide.** `docs/health/GRAPHICS.md`, all of it; each slice’s pull request answers its seven questions, from the street, 2 km, 60 km and orbit, lit side and shade side, day and night, on Ultra and on Low.
- **Every level is the same picture.** Low draws the same city with shorter ranges, fewer steps and smaller maps; it drops no light, no window, no street.
- **Behind a switch until shown.** One new switch, `city`, in `src/astra/elevate.js`. With it off Astra is byte for byte what it was (`src/astra/tests/elevate-baseline.mjs`): every line this design adds to an existing Astra file is text chosen by `elevated('city')`.
- **Rules apart from drawing.** The city’s rules are pure JavaScript with tests; the shader’s twin is held to them by a test that runs both on the same points. Maths is proved in Lean (section 10).

## 1. One city function

A city is first a function, as Astra’s ground is: `terrainHeight` on the CPU and `trHeight` in the march are the same ground. The city is the same pair.

```
cityAt(world, direction) → { district, kind, street | lot, roof (m over the ground), tone, glow }
```

Everything random in it is an integer hash of an integer address, never of a float, so the answer at a place does not depend on what else was asked, in what order, or from how far. There is no pass over the whole planet, nothing fetched from the network, no seam and nothing to pop.

**Who reads it, and how.** The function costs about 150 hashes a point: a march that asked it at every step of every pixel would not run on any card. So the shader never hashes a lot. It reads the function three ways, by distance:

- **Far (a district under about two pixels: orbit and most of the 60 km view):** a GLSL twin of the district-level part only (the lattice, the land's value, hubs, trenches, a district's kind and its means), a few dozen hashes a pixel, asked once a pixel. A hashed number is its top 24 bits so a shader's float holds exactly what JavaScript holds.
- **Near (the districts within about 12 km of the visitor):** the rules themselves, run in a worker, write each district's **lot table**: a small data texture with a row a block and a slot a lot (its edges, its ground, its tiers). The street grid is plain arithmetic, so the shader finds a point's block with no hash, fetches that block's lots and meets their true boxes. Building edges are exact at any zoom (a table holds numbers, not a picture of roofs), a district's table is about 2.6 MB and takes a worker a fraction of a second, and a district not yet written is drawn as its mean, which is what it was a moment before from further off.
- **The kit, collision, a landing ship, the judge and the tests** call the JavaScript.

## 2. Inputs

A world that has a city carries a `city` profile on its row (a named world’s file under `src/lib/land/flight/named/`; later, a generated inhabited world’s from Astra’s catalogue). All of it data:

| field | values | what it sets |
| --- | --- | --- |
| `extent` | `'planet'`, or a list of centres `{ lat, lon, radiusKm }` | where the density field is above nothing; a planet-wide city has a floor of density everywhere dry |
| `seed` | integer | every hash |
| `age` | 0 to 1 | how many eras are layered, how much retrofit and grime, how much of the lamp mix is old sodium |
| `wealth` | 0 to 1 | height’s tail, glass against masonry, how clean the top is |
| `levels` | 1, or a deck pitch in metres (a vertical city) | whether streets are one ground or decks every 100 to 200 m over canyons |
| `style` | a kit’s name | which pieces and materials the grammar draws from (section 4) |
| `keep` | `{ water: true, relief: 0.15 }` | sea and steep ground stay unbuilt; the slope past which there are no lots |
| `rise` | a factor, 1 for a city of today | every height: a planet of city is several times a megacity |
| `floor` | 0 to 1, 0.32 by default | the land’s value between hubs on a planet-wide city |

Climate is not an input: it is the world’s own (`src/astra/climate.js`), read where weather and wear need it (section 7).

## 3. The layout

Five levels, each read at one distance, each about six times the one below in area as Doxiadis’s units are.

**The lattice.** A direction maps to one of six faces of a cube and an equal-angle coordinate on it; a face is divided into whole cells. Sizes on a world of Coruscant’s radius (6,120 km; a face is about 9,600 km across):

| level | cell | made by | holds |
| --- | --- | --- | --- |
| sector | about 154 km (64 a face) | hash | hubs (0 to 2), the land-value field’s peaks, a lamp era |
| district | about 4.8 km (32 a sector) | hash + value | a kind, a street pattern and its angle, a height law |
| superblock | 600 m (8 a district) | the pattern | collector streets |
| block | 60 to 280 m | the pattern | local streets, lots |
| lot | 8 to 60 m wide | a split of the block’s frontage | one building |

**Borders agree for free.** A corner’s address is its three whole coordinates on the cube’s surface, so every face that shares it names it the same way and computes the same point; an edge’s width and class come from a hash of its two corners. Hubs sit on sector corners moved by such a hash (up to 0.3 of a cell). A district is looked up at a direction moved by a smooth, bounded wander (value noise from the same hash, slope under 1 so it never folds), which makes the lattice’s borders gentle curves on the ground and hides the cube. Arterials run along district borders. Inside them a district lays its streets in its own flat frame in metres, so a block is a true rectangle whatever the lattice’s shear.

**Density and land value** are closed forms: a floor (the planet-wide city’s), plus e^(−r/r₀) round each hub, cut off smoothly at 0.4 of a sector so a point asks only its own sector’s four corners (r₀ 12 to 20 km on a world of Coruscant’s size); or e^(−r/r₀) round each named centre for a city that is not planet-wide. The world’s own masks (sea, slope over `keep.relief`) decide what stays unbuilt.

**District kinds**, chosen by value and hash, each with a cause: core (towers, offices), high residential (slabs on podiums), mid-rise (perimeter blocks), old town (fine grain, low), works (long pale roofs, stacks), port or pad field (where ships land; a hub has one), reservoir or sea (kept water), park (dark, where value is high and a hash says so), and on a planet-wide city heat field (radiator fins and cooling towers on high cold ground and toward the poles: at a trillion people the waste heat is 8 % of the sunlight, so it has to show).

**Street patterns in closed form.** Slices 1 to 3 use the patterns a pixel can evaluate without a search: a rotated grid with block sizes from the real cases (61 × 61, 61 × 186 to 280, 113 × 113 with cut corners), a superblock (200 to 400 m with inner lanes), and either cut by a diagonal avenue when a hash says so. Each district takes its own angle, so a city is several grids, as real ones are. Radial and organic streets (a tensor field traced on the CPU) need a table a district and are section 11’s.

**Streets** are 4, 15, 22, 30 to 40 and 60 to 100 m wide by class, and take a quarter to a third of a dense district. On a planet-wide city hubs at neighbouring sector corners are joined by a straight trench artery 0.5 to 2 km wide and 150 to 500 m deep: dark by day, a line of light by night, where the long-haul traffic flies. Each hub is a round basin the trenches open into, wider than any trench, most with a megatower at its middle.

**Lots.** A block is two rows of lots back to back; a row is its frontage split at hashed widths from the district’s law (7.6 m in an old town to 45 m in a core, 150 at a port). The split is exact: the widths sum to the frontage (proved, section 10). One block in twenty-five is left open (a park or a square) and one in fourteen is a single building; a whole district is a park one time in 66.

**Heights.** Log-normal a district (median 10 to 20 m residential, 60 to 150 m in a core), scaled by land value, with a power-law tail (exponent 3 to 4) for the few very tall; a storey is 3.1 m (homes) or 3.9 m (offices), the ground floor 4.5 to 6 m, a plant floor every 20. A megatower (500 m to 2 km, one or two a hub) tapers, steps back at a sky lobby every 60 to 100 storeys and spreads into buttresses.

**Massing** is a closed-form height over the lot: a podium to the street wall (1 to 2.5 street-widths high), then a shaft inside a sky plane of 45 to 70 degrees, set back again at each lobby, then a crown. This is the function the march reads and the grammar dresses.

**Levels.** With `levels` set, the visitor’s ground in a district is its top deck; streets below it are canyons to the next deck down, bridged where a hash says, with no deck more than half filled so light reaches down (Friedman’s rule). What is below the second deck is drawn as lit haze, not geometry.

## 4. The buildings: a kit and a grammar

**The grammar** is a split grammar run once a building, in a worker, into a list of instances: mass → faces → floors → bays → pieces, with the roof and the ground floor their own rules. Its output is `[piece, matrix, hash, …]` rows for `InstancedMesh` pools, exactly as the grove’s trees are placed (`src/astra/grove.js`), in a scene round the visitor.

**The kit** is small and original: a facade is mostly material on a true mass, with real depth where the eye needs it.

| family | pieces | source |
| --- | --- | --- |
| facade bays | curtain-wall glass with mullions, punched masonry, ribbon window, louvred plant floor, shopfront, deck edge | modelled here (boxes with real reveals and ledges are not stand-ins once they carry their maps); materials from CC0 scans (Poly Haven: concrete, metal panel, brick, asphalt), each with colour, normal, roughness, metalness, occlusion |
| edges | corner, cornice, setback terrace, parapet, sky-lobby band, buttress, crown | Meshy for the megatower’s buttress and crown; the rest modelled |
| roof | cooling tower, tank, lift overrun, condenser bank, antenna, pad, radiator fin array, stack with plume | Sketchfab CC0 scans where they reach the bar, Meshy where not |
| street and deck | lamp, barrier, bridge span, duct run, sign frame (blank or the site’s own words) | modelled; Meshy for the bridge |

Three eras a style (old: masonry and retrofit ducts; middle: concrete and ribbon glass; new: glass and metal), mixed by `age` and by height within a district, so the top is clean and the depths patched. Every model is fetched ahead of time, cut to its rings with `scripts/gen3d/web.mjs` (Meshy’s remesh first when far under the seam floor, as Atlas I found), committed and credited in `docs/assets/`; credits spent are written in the slice’s evidence. Budget for slice 1: 400 Meshy credits.

**The facade’s shader** carries what geometry cannot: the window grid from the grammar’s own spacing; rooms behind glass by interior mapping (a ray against a box; one hash a window picks the room, the lamp’s colour, the blind and whether it is lit); glass that mirrors Astra’s sky by Fresnel and its neighbours on Ultra; wear by cause (streaks under sills and parapets, splash on the lowest metre, soot by vents, bleaching on sun-facing sides, more of each with `age` and depth). No two instances are alike: a hash an instance moves tint, grime, blinds and lit rooms.

## 5. What is drawn at each distance

| view | what draws it | what it shows |
| --- | --- | --- |
| orbit | two terms in the surface’s shading (`ASTRA_ORBIT`): tone by day, light by night, from the density field and district kinds | by day texture and line at a city’s true albedo (0.12 to 0.16): hubs, bands, trench arteries, pale works and heat fields, kept water; by night arterials as lines, hubs 30 to 100 times the floor, parks and water black, lamp colour by sector |
| 60 km | the march over the far twin: each district its mean, megatowers and trenches as true relief (they are closed forms of a hub) | district grain, arterials one to three pixels wide, megatowers and their shadows, haze from Astra’s air |
| 2 km | the march through the near districts’ lot tables: the ray walks the street grid block by block and meets each lot’s tiers as boxes | true silhouettes and canyons, tower-to-tower shadow (a second walk toward the sun), floor banding, window light as its filtered mean, traffic as streaks along streets and lanes |
| under about 600 m | the kit, cross-faded with the march over the last fifth of its reach | pieces, rooms behind glass, roof plant, lamps, wet streets |

**One rule joins them: far is near, averaged.** When a feature falls under a pixel the function returns its mean, computed in closed form from the same laws (a block’s mean roof, a facade’s window share times its lit share, a district’s street share). A far tower therefore keeps its total light, never sparkles and never dims, and the 60 km view is the 2 km view filtered, not a second picture (proved for the window term, section 10).

**Precision.** A shader’s float cannot hold a metre on a 6,000 km sphere (it steps by about 0.4 m). Far, where a pixel is many metres, the lattice is addressed from the direction. Near, nothing is: the CPU, in doubles, gives each near district’s table the visitor’s place in that district’s own flat frame in metres (split high and low, as Astra’s `uTerrainLo` is), and the march adds the ray’s own metres to it, so a building’s edge is exact and does not swim as the visitor moves.

**The ground under a city is terraced.** A built district stands on Astra’s ground smoothed at the block’s scale, and a lot’s table carries its own ground height, so a ray meets a building at the height it stands. Where the city moves the ground a visitor can stand on (a trench, a basin), `city` counts as a switch that moves the ground.

## 6. Light

- **The sun** is Astra’s; its shadow on and between buildings is the march’s. Kit instances take the grove’s shadow path (a depth target round the visitor) until the ground lighting lane’s work (#2843) offers one for all standing things.
- **A canyon’s floor** gets the share of sky it can see, cos(atan(2H/W)): 0.45 at a canyon as deep as wide, a tenth at five, a twentieth at ten. Below about five street-widths lamps are on at noon. This is the city’s occlusion from orbit to the street, from the function, with no screen-space pass needed far off.
- **Night.** Windows: a lit share by local hour and district kind (homes late, offices early), colour 2,700 to 4,000 K by hash. Streets: lamps every 25 to 35 m, sodium in old sectors, white in new, their pools on the road. Traffic: streaks moved in the shader, white coming and red going, on streets and in flight lanes sorted by height and heading. Works: stacks and plumes lit from below. Each is an emitter with its source drawn; bloom comes from them alone.
- **From orbit** the same terms, summed in closed form a district, replace what Earth gets from NASA’s map, for any world with a `city`.

## 7. The ground and the weather

- **Seated.** A district stands on Astra’s own ground, terraced at the district’s scale, so a city climbs its hills in steps. Sea and slopes past `keep.relief` stay unbuilt; a shore gets quays.
- **Streets are a ground layer.** Asphalt, paving and deck plate are materials in the ground’s own layering, agreed with the ground up close lane, so the street has the same micro-relief, wetness and puddles as any other ground.
- **Weather** is the weather lane’s: the city reads its wetness and snow (darker, glossier streets and lamp reflections when wet; snow on roofs and ledges by its rule, melted round vents). Wear reads the world’s climate: streaks where it rains, dust and bleaching where it does not.

## 8. Cost on each level

Budgets to be measured on the owner’s GPU and on Low in software, slice by slice; the first numbers are the research’s estimates and are replaced by measurements in each slice’s evidence.

| | Low | Mid | High | Ultra |
| --- | --- | --- | --- | --- |
| kit reach (m) | 200 | 300 | 450 | 600 |
| kit instances | 6,000 | 12,000 | 24,000 | 40,000 |
| rooms behind glass, reach (m) | 80 | 150 | 250 | 400 |
| glass mirrors | the sky | the sky | the sky | the sky and its neighbours |
| districts with a lot table | 4 | 9 | 16 | 25 |
| blocks a ray may walk before it takes the mean | 24 | 40 | 64 | 96 |
| shadow reach for kit (m) | 94 (the grove’s) | | | |

Nothing is dropped on Low: ranges, counts and steps only.

## 9. Where it lives

- `src/astra/city/` (new; a subfolder, so Astra’s baseline does not hash it): `lattice.js`, `districts.js`, `streets.js`, `lots.js`, `massing.js`, `lights.js` (pure, each with its test in `src/astra/tests/city-*.mjs`); `grammar.js` (pure); `tables.js` (a district’s lot table, pure) and its worker; `glsl.js` (the far twin and the walk through the tables, held to the JavaScript by a test that runs both in a browser); `kit.js` (the scene and pools).
- Existing files, each touched only by text behind `elevated('city')`, each agreed with the Astra planet lead first: `elevate.js` (the name), `terrain.js` (the height and the shading’s two terms), `render.js` (the kit’s scene beside the grove’s), `shader.js` (the night term for a world that is not Earth).
- A named world: its row gains `city`; the flight’s `clutter` grid is not drawn where `city` is on. Coruscant’s row, places and switch stay Atlas worlds I’s.
- Sizes (a storey, a street, a deck, a pad) go to the one table of sizes when it lands (#2934).

## 10. What is proved, tested and checked

- **Lean** (`proofs/Proofs/`, a note each under `docs/stack/lean/`): the frontage split is exact and every lot is at least its minimum; the canyon’s sky share is in (0, 1], is 1 with no walls and falls as the canyon deepens; the filtered window term’s mean equals the unfiltered pattern’s for every blend weight, so light is conserved across distance; a massing never exceeds its lot’s height and its mean is the closed form the far view uses.
- **Tests**: every rule file; a corner named the same from every face that shares it; determinism (any order); the far twin against the rules on a grid of points, and a ray through a lot table against the rules’ own roof; a planet’s mean albedo within 0.12 to 0.16.
- **The judge**: a `city` reference group by view from the photographs, measured as the ground is (`docs/superpowers/evidence/astra-judge/README.md`), with the lead of that lane.
- **By eye**: each slice’s shots (street, rooftop, 2 km, 60 km, orbit; noon, dusk, night; Ultra and Low) in software for the lane’s own check, then a PICTURE REQUEST for the owner’s GPU.

## 11. Order, and what is not in it

1. **The rules**: lattice, districts, closed-form streets, lots, heights, massing, with tests and the first proofs. Nothing drawn.
2. **A district from the air**: the march’s twin behind `city`, on a test world; 2 km and 60 km, day. Shadows and canyons from the march.
3. **Night and orbit**: window, lamp and traffic light with the filtered mean; the orbit terms.
4. **The street**: the kit, the grammar, the facade’s shader, on one district.
5. **Planet-wide**: hubs, bands, trench arteries, heat fields, kept water, levels; then Coruscant’s row with Atlas worlds I.

Not in this design: people and vehicles as things (traffic is light until a later design); interiors to walk; radial and organic street patterns (they need a traced table a district); a city on a generated inhabited world from Astra’s catalogue (the hook is `city`, the rule for who gets one is later); sound; the node renderer’s twin.
