# Where the ground's detail stops, and what craters and ice ridges add

2026-12-16, branch `claude/astra-landforms`. Measured in Node on `src/astra/terrain.js`'s `terrainHeight`, the function the flight's collision, the walker and (as its shader twin) the picture all read: 400 random directions a kind, seed 4242, the height difference between two points a distance L apart (root mean square, metres), and the slope over 10 m. The script is in the pull request's description; it is twenty lines over `terrainHeight` and `setElevations`.

## As flown today (no ground switch on: `levels.js` asks for `plants`, `sea-optics`, `air`, `clouds`)

| kind | 1 m | 4 m | 16 m | 64 m | 256 m | 1 km | 4 km | 16 km | 65 km | slope at 10 m, p50 / p90 / p99 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ice (6), r 2,400 km | 0.052 | 0.21 | 0.83 | 3.3 | 13 | 42 | 130 | 267 | 433 | 1.6° / 4.6° / 9.0° |
| desert (2), r 6,000 km | 0.037 | 0.15 | 0.60 | 2.4 | 9.9 | 36 | 105 | 281 | 646 | 1.1° / 3.1° / 6.2° |
| rock (0), r 1,700 km | 0.113 | 0.45 | 1.8 | 7.0 | 26 | 89 | 262 | 587 | 870 | 3.4° / 10.6° / 18.5° |
| ocean land (1), r 6,000 km | 0.106 | 0.42 | 1.7 | 6.4 | 26 | 113 | 319 | 992 | 1,100 | 1.0° / 8.0° / 22.6° |

From 1 m to 256 m every row grows in proportion to L: a tilted plane. The finest octave of the base ground is `N(24.6/H)`, a 244 m lattice on ice and rock, 345 m on an ocean world and 406 m on a desert, 6.6 to 11 m high; the finest crater texel is 160 m. A near patch (`terrainPatch`) adds swells and stones within about 240 m of the eye and fades above 150 m; it is not in `terrainHeight`, so collision does not stand on it.

A hillshade of the same function (768 px over 6 km and 3 km) shows the two crater atlases as facets: 8-bit values read bilinearly, a texel of 160 m in steps of 2.2 m on ice and 5.6 m on rock, and a texel of 1.06 km in steps of 12 m and 30 m.

## With `relief`, and with `relief` and `landforms`

| kind, switches | 1 m | 4 m | 16 m | 64 m | 256 m | 1 km | slope at 10 m, p50 / p90 / p99 | µs a sample |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ice, relief | 0.065 | 0.23 | 0.88 | 3.5 | 13 | 42 | 1.9° / 4.9° / 9.2° | 11 |
| ice, relief and landforms (first cut) | 0.144 | 0.56 | 1.9 | 6.3 | 20 | 47 | 2.6° / 13.6° / 22.0° | 25 |
| rock, relief | 0.127 | 0.50 | 1.9 | 7.1 | 26 | 89 | 4.1° / 11.4° / 17.6° | 10 |
| rock, relief and landforms (first cut) | 0.138 | 0.54 | 2.0 | 7.3 | 28 | 90 | 4.3° / 12.0° / 20.7° | 13 |
| desert, relief | 0.091 | 0.32 | 1.1 | 3.1 | 11 | 37 | 1.9° / 6.5° / 15.4° | 13 |
| ocean land, relief | 0.348 | 1.2 | 3.8 | 9.6 | 29 | 108 | 3.8° / 22.5° / 43.9° | 8 |

`relief` alone hardly moves ice or rock (its amplitude there is 11 to 37 m at 6 km with a fine gain of 0.55), and what it adds is value noise with water-cut gullies, on ground no water ran on. The first cut of `landforms` is the one measured here (craters from 1.8 km down, ridges that broke at every cell); the landed one also replaces the atlases with craters up to 118 km and runs its ridges long, and its hillshades show rims, ejecta, central peaks and double ridges where the old ground shows texels.

## The shader against the CPU

`node src/astra/tests/landforms-gpu.mjs`, software GL, 96 points on a rock world and an ice world: forms worst 2.2 cm on forms up to 70 m; large craters worst 2.8 cm on floors up to 1,448 m deep.

## The real thing, to hold each kind against

| kind | reference | measured numbers |
| --- | --- | --- |
| airless rock | the Moon (LOLA), Mercury | simple craters 0.196 D deep with a rim 0.036 D (Pike 1977); complex over about 16 km on the Moon, 10 km on Mercury, depth 1.044 D^0.301 km; cumulative count as D^-2 over a kilometre, steeper below; ejecta thickness 0.14 R^0.74 (r/R)^-3 m (McGetchin 1973) |
| ice | Europa, Enceladus, Ganymede (Galileo, Cassini); Antarctica (REMA) | Europa's ridges 100 to 300 m high, double ridges 1 to 2 km across; ice-sheet surfaces 0.1° inland to 1 to 3° at the margin; crevasses 0.5 to 20 m wide; sastrugi 0.1 to 1.5 m; pressure-ridge sails 1 to 2 m, 12 m at most |
| dry | Mars (MOLA, HiRISE), the Namib, the Colorado Plateau (USGS 3DEP) | valley networks 0.1 to 0.3 km of channel a square kilometre; linear dunes 50 to 150 m high and 1 to 3 km apart, slip faces 30 to 34°; shield flanks 3 to 6° |
| wet | Earth (SRTM, 3DEP) | slope against drained area S = k A^-0.45; Hack's law L = 1.27 A^0.6 km; drainage density 2 to 5 km a square kilometre in humid land; valleys V-shaped where rivers cut, U-shaped under ice; a shelf about 80 km wide to 130 m deep |
