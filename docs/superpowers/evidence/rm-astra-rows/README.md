# The ten Rick and Morty worlds as Astra worlds: a first table

For [what is left](../../left/c137/the-curves-worlds-what-the-weather-lane-leaves.md), item 7: the owner’s “Make sure u use astra world generation and then make it rick and morty themed”. This is the starting material for the ten rows of the named-worlds table (the design is draft #2734’s, on branch `claude/named-worlds-astra`); it is not that table, and no world here has been looked at as a picture.

**What it is.** For each of the ten, the world in Astra’s own catalogue nearest its atlas entry’s GENERATOR PARAMETERS, found by searching the planets of 20,000 generated systems (`lookup('u1:mw:<n>')`, `src/astra/expedition.js`) and scoring kind, temperature, pressure, sea share, radius and haze. `rows.json` holds each one’s own numbers in the row’s `astra`, `host` and `moons` shape, as Astra generated them, so each row is a consistent world and not ten numbers typed in. `find.mjs.txt` is the search as it was run (a scratch script, kept as text; the weights are in it).

| the world | Astra’s address and name | kind | surface | air | sea | radius | haze | tint | star | moons |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Gazorpazorp (`gazorpazorp`) | `u1:mw:4091:4` Kataran | dry | 304 K | 1.05 bar | 0 % | 5,768 km | 0.74 | `#dfa26c` | K V | 0 |
| Bird World (`birdworld`) | `u1:mw:7195:1` Ameriven | wet | 295 K | 1.48 bar | 57 % | 6,415 km | 0.23 | `#60ade0` | M V | 0 |
| Earth C-137 (`cronenberg`) | `u1:mw:16470:3` Amian | wet | 288 K | 0.957 bar | 68 % | 6,000 km | 0.19 | `#60ade0` | M V | 0 |
| Planet Squanch (`squanch`) | `u1:mw:13483:3` Veder | wet | 300 K | 0.805 bar | 79 % | 6,079 km | 0.16 | `#659fdb` | M V | 1 |
| Pluto (`pluto`) | `u1:mw:11986:5` Sylianar | ice | 56 K | 0.00965 bar | 0 % | 2,864 km | 0.01 | `#c7a597` | G V | 1 |
| Gear World (`gearworld`) | `u1:mw:2869:4` Tavonum | dry | 300 K | 1.75 bar | 0 % | 6,112 km | 0.78 | `#b16440` | K V | 0 |
| The Immortality Field Resort (`resort`) | `u1:mw:5932:4` Casaveth | wet | 279 K | 0.979 bar | 56 % | 6,630 km | 0.21 | `#67a6ac` | M V | 1 |
| Nuptia 4 (`nuptia`) | `u1:mw:3966:5` Kelelin | wet | 290 K | 1 bar | 58 % | 5,955 km | 0.08 | `#67a6ac` | G V | 0 |
| The Purge Planet (`purge`) | `u1:mw:18017:1` Uladeves | dry | 293 K | 0.793 bar | 0 % | 5,901 km | 0.79 | `#9f9288` | M V | 1 |
| Snake Planet (`snakeplanet`) | `u1:mw:16206:2` Edenis | wet | 305 K | 1.12 bar | 57 % | 6,647 km | 0.22 | `#659fdb` | K V | 1 |

**What is still to do before any of these is a row** (the rulings are quoted in what is left):

- **The seed and the spot, by hand.** Each row’s `seed` here is the catalogue world’s own. Whether its ground is that planet (Gazorpazorp’s level dust plain with mesas, Bird World’s flooded basin) has not been looked at: read the height round candidate spots (`lib/space/world.js`’s `heightOf`) and choose the seed and the `spot` where the world’s places can stand.
- **The atlas’s own values over the catalogue’s.** The tint, the Rayleigh triple and the cloud here are the catalogue world’s, not the entry’s: Gazorpazorp’s dust is `#dc9030` under an amber sky with a giant red-brown neighbour; Bird World has one large pale banded moon twice its sun across; Earth C-137 has one moon and a G-type sun (its catalogue match goes round an M dwarf and has none). Suns, moons and neighbours come from each entry’s SKY AND LIGHT (the atlas is on branch `claude/wizardly-heisenberg-pmemhp`, `docs/superpowers/evidence/rm-atlas/worlds/`).
- **Where the catalogue has nothing close.** Astra makes no wet world with under 55 % sea, so Bird World, Nuptia 4 and Snake Planet are wetter here than their entries; its smallest frozen planet is 2,864 km where Pluto is 1,188; no generated world is a city of gears. Those are authored rows with their own materials from native 4K sources, and a `needs` entry where Astra cannot draw the thing yet.
- **The style row** (palette, relief, cover) and the pictures that judge it: Gazorpazorp first.
