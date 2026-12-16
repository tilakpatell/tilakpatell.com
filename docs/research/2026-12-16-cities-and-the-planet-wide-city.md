# Cities, and the planet-wide city

The owner, 2026-12-16: “for like generating accurate photorealistic cities make a fable lane that helps that and so it can help coruscant and understand how to make a ecumenopolis and tell it to research the city's in depth and give info and images for it to reference”. This is that research, for the Cities on Astra lane and for whoever dresses a city world (Atlas worlds I, Coruscant first). It is the lead note of three, with a set of reference photographs:

- [Real cities as form, and the planet-wide city as an idea](2026-12-16-real-cities-as-form-and-the-planet-wide-idea.md): streets, blocks, lots, heights, the six views, eight megacities, Doxiadis, megastructures, what a planet of city physically needs, and how the well-known fictional ones were designed (principles only).
- [Generating a city, and drawing one at scale in a browser](2026-12-16-generating-a-city-and-drawing-it-at-scale.md): the papers, what shipped games did, a city on a sphere, and each drawing technique with its cost.
- The photographs: `docs/superpowers/evidence/city-references/` (public domain or CC0 only, grouped by view, each with its source, its licence and what to take from it). Film stills and games’ screenshots are linked there and described, never committed.

## The question

Astra (`src/astra/`) cannot draw a city. A named world’s towers are three code-built shapes on a lot grid (`src/lib/land/flight/leafMesh.js`’s `lotsFor`, `src/components/expanse/flight/ground.js`), and no generated world shows a light on its night side (`src/astra/shader.js` lights Earth alone, from NASA’s map). What must a generator know to make a city that reads as a photograph from orbit, from 60 km, from 2 km and from the street, on every level, when the city may cover the planet?

## What was found, in short

**A city is a hierarchy, and each level reads at one distance.** Region and centres (orbit), districts and arterials (60 km), blocks and massing (2 km), lots, facades and street furniture (the street). Doxiadis’s ekistic units step by about 6 to 7 in population a level, which is a step of about 2.5 in width; that is the spacing a generator’s own levels should keep so no scale is empty.

**Numbers that make it a city and not a pattern.** Blocks are 60 to 280 m (Portland 61 m square, Manhattan 61 by 186 to 280, the Eixample 113 with cut corners, Chinese superblocks 200 to 400). Streets are a hierarchy of about 4, 15, 22, 30 to 40 and 60 to 100 m, and take a quarter to a third of the land. One city mixes several grids at their own angles with an organic core (Boeing’s order φ: 0.9 Chicago, 0.67 Manhattan, 0.05 Tokyo). Density falls from each centre as e^(−r/r₀), r₀ 2 to 8 km, and a big city has several centres. Heights are log-normal a district with a thin tail of very tall towers; a storey is 3.1 m (homes) or 3.9 m (offices). Canyons are 0.5 to 2.5 times as deep as wide in ordinary cities and 3 to 10 in a megacity’s core.

**What each view is made of.**

| view | what carries the picture | what must not happen |
| --- | --- | --- |
| orbit, day | texture and line, not brightness: a city’s albedo (0.12 to 0.16) is cropland’s; roads radiating, a hard coast, pale industrial roofs, airports | a bright or coloured patch; one flat tone |
| orbit, night | roads as lines, centres 30 to 100 times a village, parks and water black, lamp colour by district (sodium orange, mercury blue-green, LED white) | one even glow; one colour; sparkle |
| 60 km | grey-tan fabric with grain by district, arterials one to three pixels wide, shadow specks, haze | individual towers popping; a tile seam |
| 2 km | massing and shadow (1 to 3 heights long), the grid, floor banding, haze taking half the contrast every 0.7 to 7 km | windows as a painted pattern that crawls |
| rooftop | roof clutter (plant, tanks, lift overruns), setbacks as terraces, glass taking the sky’s colour, streets as dark slots | clean flat roofs; glass with nothing to mirror |
| street | a sliver of sky (5 to 16 % of it), light bounced off facades, wet asphalt doubling lamps, furniture every 25 to 35 m, grime by cause | sun on the floor of a deep canyon; clean walls |

**A planet of city is a network, and physics gives it its features.** Doxiadis’s ecumenopolis is bands along corridors with hubs, not even cover. A trillion people at 10 kW each is 20 W/m² over the whole planet, 8 % of the sunlight it absorbs: the heat has to be thrown away on purpose, which is the cause for cooling towers, vents, plumes and radiator fields. Wind skims over a canyon deeper than about two thirds of its width, so depth needs shafts and stacks. The sky seen from a canyon floor is cos(atan(2H/W)): a tenth at five deep, a twentieth at ten, so below about five street-widths the city is lit by lamps at noon. Water stays visible (seas or reservoirs, ice). Towers of 1 to 2 km taper and buttress. Traffic that flies sorts itself into lanes by height and heading. New levels are built on old: the top is clean and simple, the depths old, patched and retrofitted.

**How to generate it.** Growth models (Parish and Müller’s L-system) need the whole city at once and cannot make one tile alone. What can: districts and arterials from integer hashes on a lattice whose corners are shared (so neighbours agree with no pass over the whole), streets inside a district from a tensor field or a rotated grid, lots by splitting each block’s box, and a building from a split grammar (mass, then facade, then floor, then bay) run once into a list of kit pieces. Star Citizen’s ArcCorp, the one shipped planet of city, tiles generic blocks everywhere and spends hand-made detail only at landing zones. The Matrix city’s pipeline (outline, arterials, zones, lots, grammar, instance points) carries over; its renderer does not.

**How to draw it.** One function at many resolutions. Far, a tower is its mean: the window pattern fades to its exact average as it falls under a pixel, so a far tower keeps its light and never sparkles. At night a far building is a sum of light, then part of its district’s glow, then the planet’s. Near, rooms behind glass are a ray against a box (interior mapping), one hash a window choosing the room, the lamp, the blind and whether anyone is home. Traffic is streaks moved in a shader, white coming and red going. Repeat is broken by a hash an instance; wear is a function of cause (under a sill, above the pavement, beside a vent).

## What the site should take from it

The second note’s closing section assumes a terrain of meshes and tile textures. Astra has neither: its ground is a height field marched a pixel at a time (`src/astra/terrain.js`’s `intersectTerrain`), with a twin on the CPU (`terrainHeight`), and what stands on it is instanced in a scene of its own round the visitor (`src/astra/grove.js`). That changes the plan, and makes it simpler:

1. **The city is first a function, like the ground.** `city(direction) → { district, street or lot, roof height, kind, light }` from integer hashes on a lattice on the sphere, written twice as Astra writes its ground: in JavaScript as the rules (tested; the near kit, collision and the judge read it), with a twin in GLSL of the part the far view needs. Nothing is fetched from the network, there is no seam and nothing pops. One answer costs about 150 hashes, too many to ask at every step of a march, so near districts are written by the rules into small tables of lots that the shader reads.
2. **From orbit to about a kilometre the city is relief in Astra’s own march.** After the ground’s hit the ray walks a district’s street grid block by block and meets each lot as true boxes, which gives exact silhouettes and canyons; a second walk toward the sun gives tower shadows and dark canyon floors; Astra’s air gives the haze. The far city has none of the three today. Below a pixel the function returns its filtered mean (height, tone, light), so the 60 km view is the 2 km view averaged and not a second picture.
3. **From orbit it is two terms in the surface’s shading:** land-use tone by day (texture and line, held to the albedo above) and emitted light by night (arterials, centres, lamp colour by district), both from the same density field, for any inhabited world. Earth keeps NASA’s map.
4. **Near (inside about 600 m) the same lots carry real geometry:** a kit of original modular pieces, instanced in a scene round the visitor as the grove’s trees are, assembled by a split grammar, cross-faded with the marched massing so a tower never changes shape as it is approached.
5. **The planet-wide city has cause for what it shows:** hubs and bands, trench arteries, heat-rejection fields and plumes, seas or reservoirs kept, lamp-lit depths, levels by age. Each is a rule with its number in the first note’s list.
6. **Precision is the first risk.** A float in a shader cannot hold a metre on a 6,000 km sphere; Astra’s near ground solves it with a tangent patch (`terrainPatch`, `uTerrainLo`). The lattice has to be addressed the same way (an integer cell from the CPU, metres within it), and the design must say how before any slice.
7. **Judged like the ground.** The photographs beside this note become a city group for the photoreal judge, by view.

The design that follows from this is `docs/superpowers/specs/2026-12-16-cities-on-astra-design.md`, written next.

## Sources

Every source is beside its claim in the two detail notes. Their weak points, as their writers gave them: Doxiadis’s banded form is from secondary sources, not the 1974 book; Manhattan’s canyon ratios and the planet’s heat are computed here; the street-width hierarchy and Tokyo’s lot sizes are typical values, not one source’s; the frame budgets for an integrated and a discrete GPU are estimates nobody measured; the Matrix city’s counts are from press coverage of Epic’s figures.
