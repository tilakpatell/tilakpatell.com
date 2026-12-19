# Coruscant, mapped

The owner, 2026-12-16: “Also can we land and walk and it has levels research the actual planet”, “Where is the senate dome and Jedi temple etc”, “Map everything out and stuff”, and of its look, “a modern AAA game like gta 6 NOT gta 5”. This is the map every later change to Coruscant is laid on: what the planet is, what the site has of it today and where, and what is built next, in order. The atlas's record (Core Worlds, square L-9; “Ecumenopolis · City megastructure · Mountainous (Historically) · Temperate (artificial)”; its surface view and the Galactic Senate Chamber; “Traffic crosses the gaps between towers at several heights. A single building can vanish into the haze long before it meets a street.”) is its first source; [Wookieepedia's Coruscant](https://starwars.fandom.com/wiki/Coruscant) and [its levels](https://starwars.fandom.com/wiki/Coruscant_underworld) the second, by link.

## The planet

From the universe's own account (the research: branch `claude/research-ships-in-other-games`, `research/coruscant-as-the-universe-describes-it.md`, each fact with its source there):

- **One city, pole to pole**, 12,240 km across (a degree of latitude is 106.8 km), a 24-hour day, four moons (Centax-1, -2, -3 and Hesperidium), a small blue-white sun far off, the climate artificial. No seas: the water is melted at the poles and piped across the city.
- **Levels counted up from the ground.** Level 1 is the first city, buried and lightless; Level 5127 is the surface, where the plazas and streets are; towers rise over it to about 6,000 m. Wealth rises with height. About 3000 to 5000 is lived in under lamps; 1000 to 3000 is the deep underworld (Level 1313: narrow streets between the great structural towers, signs, broken conduits); the lowest fifty are ruins.
- **What joins the levels:** the underworld portals (shafts for ventilation and shipping that starships fly down), elevated maglevs above and below the surface, turbolifts in the towers.
- **Skylanes:** traffic on ruled routes at fixed heights between the towers, heaviest early and late in the day.
- **How it is divided:** sectors named by coordinates (H-46, "Sah'c Town"), each zoned by purpose (senatorial, financial, industrial).
- **The core** is the Federal District, in the northern hemisphere: the Senate under a dome over 2 km across, 500 Republica, and the Jedi Temple, 1 km tall in a precinct kept low so it rules the skyline. Round it: the Financial District (30 km²), the Works (flat, burnt out, smoke), Verity, Uscru (the opera above, the clubs below), CoCo Town. Umate, the last peak of the old mountains, shows through the floor of Monument Plaza.
- **From orbit:** the night side a continuous field of light under thin controlled cloud.

No source gives the distances between the famous places, a map of the planet, or a level's height. Those are decided here, on the planet's real size.

## What the site has today

Two Coruscants, not yet one:

| | where | what stands there |
| --- | --- | --- |
| the flight (`#/fly/coruscant`) | `planetTables.js`'s row | the Senate at the origin and the Jedi Temple 1.5 km off (the owner's models, 460 m and 420 m), a landing platform, the towers on a 150 m lot grid over 82 % of the lots to the ground's reach, one flat floor near 300 m. Land (L), get out and walk on that floor |
| the ground site (the galaxy's surface) | `galaxy/surface/sites/coruscant.js` | the Federal District on foot at true size: the Jedi Temple, the Processional Way and its statues, the Senate with its pods, 500 Republica, Dex's Diner, the Outlander Club, the Works, skybridges between |

As of this change the flight is met at night, its towers are buildings with lit windows and weathered levels, traffic runs in lanes, and the Senate and the Temple stand in lamps.

## The map, at the planet's size

The planet is 6,120 km in radius and the map is laid on it (the owner: “they are still subject to the size ofthe planet which is data we have and thus we can map these worlds”). The Senate's dome is the origin, at the row's spot, 30° N 60° W on Astra's sphere (the Federal District is in the northern hemisphere); x is metres east, z metres south, and each place's latitude and longitude follow from them. The flight's ground reaches about 38 km, so the core is one flown place; what is further is the sphere's.

The same map is data in `src/lib/land/flight/cityMaps.js` (the owner's first pipeline, “a planetary heightmap/district zone map … that defines mega-sectors”): each district a disc on the sphere with its purpose and its roofs' usual height, each place a point, `districtAt` to ask what any spot is. The Cities lane's generator reads it; a change to the map is a change there and here together.

**The core**

| place | district | at (x, z), m | on the planet | level | state |
| --- | --- | --- | --- | --- | --- |
| The Galactic Senate | Federal District | 0, 0 | 30.000° N, 60.000° W | 5127 | stands at its size: the owner's model 2,100 m across, its ground 1,250 m round; lamps at night |
| The Senate Plaza and the Avenue of the Core Founders | Federal District | 0, −1,600 | 30.015° N, 60.000° W | 5127 | to build: the plaza before the dome, statues down the avenue |
| Monument Plaza (Umate, the last peak) | Federal District | 0, −5,000 | 30.047° N, 60.000° W | 5127 | to build: a kilometre south of the Temple, the one bare rock through the floor |
| The Jedi Temple, in its low-rise precinct | Temple Precinct | 0, −6,000 | 30.056° N, 60.000° W | 5127 | stands at its size and place: the owner's model a kilometre tall, 6 km north of the Senate; lamps at night. Its precinct's low roofs are the Cities lane's |
| The Processional Way | Temple Precinct | 0, −5,500 | 30.051° N, 60.000° W | 5127 | to build: the avenue to the Temple's steps (the ground site has it) |
| 500 Republica | Federal District | −3,200, −800 | 30.007° N, 60.035° W | 5127 and 1,000 storeys up | to place: the ground site's model; 53 skydocks |
| A landing platform | Federal District | −1,900, 900 | 29.995° N, 60.009° W | 5127 | stands |
| Sah'c Town (sector H−46) | borders the Federal District | −3,500, 3,500 | 29.967° N, 60.038° W | 5127 | to place: a canyon lined with towers and a maglev |
| The Financial District (30 km²) | east of the Federal District | 7,500, 0 | 30.000° N, 59.919° W | 5127 | the Cities lane's: banks' towers, the densest and tallest |
| The Works | beyond the Financial District | 15,000, 2,500 | 29.977° N, 59.838° W | 5127 down | to place the ground site's stacks; the Cities lane's ground: flat, burnt out, smoke |
| The Verity District | west, on the Black Line maglev | −8,000, −1,500 | 30.014° N, 60.086° W | 5127 | the Cities lane's: noted for its towers |
| The Uscru District: the opera above, the Outlander Club below | near the Temple | 3,000, −4,500 | 30.042° N, 59.968° W | 5127 and about 4000 | to place: the ground site's club; signs |
| CoCo Town, Dex's Diner | south-west | −5,000, 6,000 | 29.944° N, 60.054° W | 5127 | to place: the ground site's diner; worn streets, a shuttle route |
| Westport | south-west of the Temple | −7,000, −3,000 | 30.028° N, 60.076° W | 5127 | to build: a starport's pads |
| An underworld portal | between the Senate and the Works | 4,500, 3,500 | 29.967° N, 59.951° W | 5127 to 1313 | to build: a shaft 400 m across, rings of light by the level, flown down |
| Level 1313 | under the portal | 4,500, 3,500 | 29.967° N, 59.951° W | 1313 | to build: streets under a ceiling, lit by signs |
| The Ambassadorial Sector (25 km²) | 30 km from the Senate | 21,000, −21,000 | 30.197° N, 59.773° W | 5127 | the Cities lane's: villas, its own small port |

**The planet beyond the core**

| place | on the planet | what it is |
| --- | --- | --- |
| The polar caps and their melt stations | 86° N and 86° S | the only ice; the pipes run from here |
| The Western Sea (Legends) | 28° N, 110° W | the one sheet of open water, made, with floating islands |
| The Factory District | 30° S, 120° E | the antipode of the Federal District: ruined works, nothing over 50 storeys |
| The Southern Underground | 82° S | old tunnels down to the bedrock |
| Sectors by coordinates | a grid of 10° of longitude by 10° of latitude, lettered west to east and numbered north to south | the Federal District's is its own; H-46 is Sah'c Town's by name alone |

**Sizes.** The site's rule is one true scale. Until this change the Senate stood at 460 m and the Temple at 420 m, 1.5 km apart; both are the owner's models still, drawn at their size and in their places (`planetTables.js`: the two places, their landmarks' metres, the platform moved clear; the ground's version is 9 for it, so what a visitor built there is set down again). At that size the Temple's model (35,653 triangles, 2K maps) is coarse close up: it wants its detail raised from its own mesh, which is written as left.

**A level's height.** 5,127 levels cannot each be a storey (that is 15 to 20 km of city). Here a level is a deck of the megastructure: the surface, Level 5127, is the flight's floor; a hundred levels is about 300 m in the upper city, so the towers' crowns stand near Level 5330 and Level 1313 is drawn as one deck at the foot of its portal, not 11 km down.

## The order

1. **The city reads as one city at night** (this change): buildings, lit windows, lanes, moons, landmarks lit. The city itself, from 2 km to the horizon and from orbit, is the Cities lane's generator (`docs/superpowers/specs/2026-12-16-cities-on-astra-design.md`, #3003), with this change as the side it is compared against.
2. **The places at their size and in their places** (the table above), and found: the Senate and the Temple marked on the flight's map and from the air (beacons); the collision of a building made its drawn size; pads at several heights to set down on.
3. **Ships, not only lights.** The site's own speeders and freighters (the owner's models) along the nearest lanes, the lights beyond.
4. **No bare ground.** Lower roofs and lit streets between the towers; the far city's lights on the dome past the ground's reach.
5. **The portal and Level 1313.**
6. **The other places**, each the ground site's own model at the flight's scale: 500 Republica, Dex's, the Outlander, the Works, the Processional Way, Monument Plaza.
7. **The Senate Chamber**, the atlas's interior: tiers of pods round the well.
8. **Astra underneath** (#2954's row): the orbit view and the bedrock when a city cover can be drawn on Astra's ground.

Each step is judged on the owner's GPU against his bar before the next.
