# City references

Photographs of real cities, by the view they are seen from, for anyone who generates, draws or judges a city on the site (the Cities on Astra lane, Atlas worlds I for Coruscant, the photoreal judge). The owner, 2026-12-16: “research the city's in depth and give info and images for it to reference”. The research they go with: [cities, and the planet-wide city](../../../research/2026-12-16-cities-and-the-planet-wide-city.md).

## How it is made (2026-12-16)

- 50 photographs at 1,024 pixels on the long side (JPEG, quality 82; 7.2 MB in all, the largest 290 kB), in a folder a view: `street` (12), `rooftop` (8), `2km` (6), `60km` (7), `orbit-day` (7), `orbit-night` (10).
- `sources.json` holds a record a picture: `file`, `view`, `time` (day, dusk or night), `city`, `title`, `author`, `date`, `source` (the page it came from), `licence`, and `shows`: what a renderer should take from it.
- **Licences, held strictly.** 43 are NASA’s (public domain: astronaut photographs from the station and the shuttle, Goddard’s Black Marble, NASA Headquarters’ photographers over New York and Washington), fetched from NASA’s image library (`images-api.nasa.gov`). 7 are Wikimedia Commons files whose licence the Commons API gave as CC0 on the day, checked one by one. Nothing under CC BY or CC BY-SA, no film still, no game’s screenshot. They are references only and are never shipped in the site.
- Every picture was opened and looked at before it was kept. Left out: false-colour satellite panels, frames whose caption named the wrong place or time, a frame by an ESA astronaut (ESA’s licence is CC BY-SA), and two with a person large in the frame.
- Wikimedia Commons refused most searches on the day (HTTP 429), the US forces’ picture service (DVIDS) and the Library of Congress refused all, so the street and rooftop groups are thinner and narrower than the orbit ones.

## How to read a group

| view | what the group is for |
| --- | --- |
| `street` | the canyon at eye level: the sliver of sky, light bounced off facades, wet asphalt doubling lamps, signs, mixed lamp colours at night |
| `rooftop` | across a skyline and down onto roofs, at dusk and at night: glass taking the sky’s colour, lit windows as a share of a facade, streets as slots of light |
| `2km` | the aerial oblique: massing and shadow, the grid, floor banding, haze taking the far blocks (a carrier aircraft is in the sky of each: ignore it) |
| `60km` | a whole city as fabric: grain by district, arterials as lines, rivers and parks, the edge against open land |
| `orbit-day` | a metropolitan region by day: a grey-tan patch told by texture and line, not by brightness |
| `orbit-night` | lights: roads as lines, centres many times brighter than edges, water and parks black, sodium orange against LED white and mercury blue-green |

## What each group still lacks

- **street**: no Chongqing, Mumbai, São Paulo, Shanghai or Dubai; NYC is over-represented and mostly Times Square (billboard-heavy, not a typical canyon); no wet-night Manhattan avenue at true eye level without a landmark; no daylight Asian canyon.
- **rooftop**: no daylight high view across a skyline except one Times Square shot with people's heads in frame; no Hong Kong Peak view, no Shanghai or Dubai from a tower; no looking straight down on roofs.
- **2km**: only New York and Washington, all from one shuttle-carrier flight series with the 747 in the sky (mask it out). No Asian megacity, no night aerial, no dusk.
- **60km**: one hazy Mumbai frame; no Asian megacity by day at this scale (Hong Kong, Shanghai, Tokyo day close-ups). Night is Tokyo only.
- **orbit-day**: no Hong Kong/Pearl River Delta in true colour, no Cairo/Nile by day.
- **orbit-night**: good coverage; Black Marble is one greyscale VIIRS crop with labels; no Black Marble colour regional crop (Europe, eastern US, Japan).

Next to try when the hosts allow: Commons `incategory:CC-Zero` for Chongqing, Mumbai, São Paulo, Dubai streets; Commons `PD-USGov` Navy/Air Force aerials of Hong Kong, Tokyo, Dubai; DVIDS from a network it lets through; Library of Congress Highsmith archive (public domain by the photographer's gift) for US street and rooftop views; eol.jsc.nasa.gov searches for daytime ISS frames of Hong Kong, Tokyo and Shanghai.


## Linked, not kept: pictures that are not free to publish

Each is for looking, not for copying into the repo.

1. Blade Runner 2049, Los Angeles 2049 concept art (Syd Mead / Denis Villeneuve team), e.g. https://www.artstation.com/search?query=blade%20runner%202049%20concept : endless dark low-rise sprawl under smog, light only at towers and ads; how a city reads at 2 km in murk.
2. Star Wars Coruscant concept art (Doug Chiang, Erik Tiemens), https://www.starwars.com/databank/coruscant : planet-wide city as layered texture from orbit to street; scale cues by levels of haze.
3. Star Citizen ArcCorp (Area 18), https://robertsspaceindustries.com/galactapedia/article/VJkx1A1VrE-arccorp : a whole planet of industrial blocks seen from orbit; grid regularity versus believable variation.
4. Cyberpunk 2077 Night City photo-mode shots, https://www.cyberpunk.net/en/night-city : street canyon at night with wet asphalt, vertical signage, volumetric fog; the target mood for the street view.
5. The Matrix Awakens (Unreal Engine 5 city sample), https://www.unrealengine.com/en-US/blog/introducing-the-matrix-awakens-an-unreal-engine-5-experience : procedural megacity at street and rooftop scale with photoreal materials and traffic; the benchmark for real-time.
6. Marvel's Spider-Man 2 Manhattan from the air, https://insomniac.games/game/marvels-spider-man-2/ : rooftop-to-street transitions, roof clutter (water tanks, HVAC), street grid legibility at 100-500 m.
7. Microsoft Flight Simulator 2024 photogrammetry cities (Tokyo, New York), https://www.flightsimulator.com/ : what 0.5-3 km obliques look like built from real data; good for tile and LOD seams.
8. Kowloon Walled City archive photos (Greg Girard and Ian Lambot, "City of Darkness"), https://www.cityofdarkness.co.uk/ : extreme density, rooftop forest of antennas; vertical texture.
9. Hong Kong's Monster Building (Yick Cheong Building, Quarry Bay), CC BY-SA on Commons: https://commons.wikimedia.org/wiki/Category:Montane_Mansion : the courtyard of stacked windows; balcony and AC-unit repetition with variation.
10. Chongqing aerials and night skyline (CC BY-SA on Commons), https://commons.wikimedia.org/wiki/Category:Aerial_photographs_of_Chongqing : towers on hills over rivers, layered bridges, the steepest real megacity terrain.
11. Chongqing Hongyadong at night, https://commons.wikimedia.org/wiki/Category:Hongyadong : stacked stilt buildings lit warm against a cliff; vertical streets.
12. Michael Wolf, "Architecture of Density" (Hong Kong facades), https://photomichaelwolf.com/ : flat, horizonless facades of tower blocks; window grid noise and colour.
13. Mumbai Dharavi and Bandra aerials (Johnny Miller, "Unequal Scenes"), https://unequalscenes.com/ : informal settlement roofs (blue tarps, tin) next to towers seen at 200-500 m.
14. São Paulo by helicopter (CC BY-SA Commons), https://commons.wikimedia.org/wiki/Category:Aerial_photographs_of_S%C3%A3o_Paulo_(city) : a sea of 20-30 storey slabs to the horizon, helipads on roofs.
15. Shanghai Lujiazui from the Shanghai Tower top (CC BY-SA Commons), https://commons.wikimedia.org/wiki/Category:Views_from_Shanghai_Tower : looking down on 400 m towers; haze and river.
16. Dubai Marina from above at night (CC BY-SA Commons), https://commons.wikimedia.org/wiki/Category:Dubai_Marina_at_night : tower cluster lighting, roads as orange strips, dark sea.
17. Tokyo from the Skytree observation deck (CC BY-SA Commons), https://commons.wikimedia.org/wiki/Category:Views_from_Tokyo_Skytree : uniform low-rise to the horizon with tower clusters; the "texture" view.
18. Akira (1988) Neo-Tokyo background paintings, https://en.wikipedia.org/wiki/Akira_(1988_film) : night city lighting design from altitude; how stylised light still reads as a city.
19. Ghost in the Shell (1995) Hong Kong-based city backgrounds, https://en.wikipedia.org/wiki/Ghost_in_the_Shell_(1995_film) : canal-level and street-level layering, rain, signage.
20. Dune / Foundation planet-city concept art (Trantor), https://www.artstation.com/search?query=trantor : planet-scale city from orbit by day and night; terminator line with city lights.
21. Halo Infinite / Halo 5 New Mombasa skyline, https://www.halopedia.org/New_Mombasa : megacity from 1-5 km with atmospheric scattering.
22. Mirror's Edge Catalyst City of Glass rooftops, https://www.ea.com/games/mirrors-edge/mirrors-edge-catalyst : clean rooftop-scale geometry, roof clutter and sightlines.
23. Google Earth 3D (Hong Kong, Tokyo), https://earth.google.com/web/ : true photogrammetry at 0.5-3 km for any megacity, including the ones missing above (Chongqing, Mumbai, Dubai).
24. NASA Black Marble 2016 colour regional crops on Earth Observatory, https://earthobservatory.nasa.gov/features/NightLights : public domain, but not fetched here; the colour regional crops (Europe, eastern US, Japan) would complete orbit-night.
