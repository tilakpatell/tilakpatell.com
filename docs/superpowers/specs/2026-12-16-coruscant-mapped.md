# Coruscant, mapped

The owner, 2026-12-16: “Also can we land and walk and it has levels research the actual planet”, “Where is the senate dome and Jedi temple etc”, “Map everything out and stuff”, and of its look, “a modern AAA game like gta 6 NOT gta 5”. This is the map every later change to Coruscant is laid on: what the planet is, what the site has of it today and where, and what is built next, in order. The atlas's record (Core Worlds, square L-9; “Ecumenopolis · City megastructure · Mountainous (Historically) · Temperate (artificial)”; its surface view and the Galactic Senate Chamber; “Traffic crosses the gaps between towers at several heights. A single building can vanish into the haze long before it meets a street.”) is its first source; [Wookieepedia's Coruscant](https://starwars.fandom.com/wiki/Coruscant) and [its levels](https://starwars.fandom.com/wiki/Coruscant_underworld) the second, by link.

## The planet

- **One city, pole to pole.** 12,240 km across, a 24-hour day, four moons, no seas (its water is piped from the poles). No bare ground is seen anywhere: where the towers stop there are more towers below.
- **5,127 levels.** Level 5127 is the top, open to the sky: the Federal District, the Senate, the Jedi Temple, 500 Republica. Each level down is older, darker and poorer; below about Level 5000 no daylight reaches. Level 1313 is the underworld the stories go to: streets under a ceiling, lit by signs.
- **The portals.** Round shafts hundreds of metres across cut straight down through the levels, lit rings marking each, wide enough to fly a freighter down. They are how a ship goes between the surface and the underworld.
- **The skylanes.** Traffic in ruled lanes at many heights, between the towers and across the canyons, day and night.
- **Its districts.** The Federal District (the Senate, its plaza and Processional Way to the Temple); the Works, the old industrial quarter, stacks and smoke; the Uscru entertainment district (the Outlander Club); CoCo Town (Dex's Diner); Monument Plaza, where the one bare peak of the old mountains stands through the floor.

## What the site has today

Two Coruscants, not yet one:

| | where | what stands there |
| --- | --- | --- |
| the flight (`#/fly/coruscant`) | `planetTables.js`'s row | the Senate at the origin and the Jedi Temple 1.5 km off (the owner's models, 460 m and 420 m), a landing platform, the towers on a 150 m lot grid over 82 % of the lots to the ground's reach, one flat floor near 300 m. Land (L), get out and walk on that floor |
| the ground site (the galaxy's surface) | `galaxy/surface/sites/coruscant.js` | the Federal District on foot at true size: the Jedi Temple, the Processional Way and its statues, the Senate with its pods, 500 Republica, Dex's Diner, the Outlander Club, the Works, skybridges between |

As of this change the flight is met at night, its towers are buildings with lit windows and weathered levels, traffic runs in lanes, and the Senate and the Temple stand in lamps.

## The map (the flight's metres, the Senate's dome at the origin, north up the −z)

| place | at (x, z) | level | state |
| --- | --- | --- | --- |
| The Galactic Senate | 0, 0 | 5127 | stands; lamps at night |
| The Jedi Temple | 1400, −600 | 5127 | stands; lamps at night |
| The Processional Way | between them | 5127 | to build: a lit avenue and its statues from the Senate's plaza to the Temple's steps |
| 500 Republica | −1100, 250 | 5127 | to place: the ground site's model, at the flight's scale |
| A landing platform | −800, 500 | 5127 | stands |
| Landing platforms, tiered | on the megablocks' faces | 5100 to 5127 | to build: pads at several heights a ship sets down on, with a way inside |
| CoCo Town, Dex's Diner | −500, −950 | 5127 | to place |
| The Uscru district, the Outlander Club | 700, −1000 | 5127 | to place; signs |
| The Works | −1500, −900 | 5127 down | to place: stacks, smoke, the trenches the row's `works` biome already cuts |
| Monument Plaza | 2400, 900 | 5127 | to build: the one bare peak through the floor |
| A portal | 600, 1100 | 5127 to 1313 | to build: a shaft 400 m across, rings of light by the level, flown down |
| Level 1313 | under the portal | 1313 | to build: a walkable level under a ceiling, signs for light |

## The order

1. **The city reads as one city at night** (this change): buildings, lit windows, lanes, moons, landmarks lit.
2. **Find and reach the places.** The Senate and the Temple marked on the flight's map and from the air (beacons); the collision of a building made its drawn size; pads at several heights to set down on.
3. **Ships, not only lights.** The site's own speeders and freighters (the owner's models) along the nearest lanes, the lights beyond.
4. **No bare ground.** Lower roofs and lit streets between the towers; the far city's lights on the dome past the ground's reach.
5. **The portal and Level 1313.**
6. **The other places**, each the ground site's own model at the flight's scale: 500 Republica, Dex's, the Outlander, the Works, the Processional Way, Monument Plaza.
7. **The Senate Chamber**, the atlas's interior: tiers of pods round the well.
8. **Astra underneath** (#2954's row): the orbit view and the bedrock when a city cover can be drawn on Astra's ground.

Each step is judged on the owner's GPU against his bar before the next.
