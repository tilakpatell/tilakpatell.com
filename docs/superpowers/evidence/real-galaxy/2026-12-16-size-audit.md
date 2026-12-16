# Every size in the Universe, against one scale

2026-12-16, on `main` at `a61f7815f`; corrected the same day (the rulers are 41.7 million apart, not 41,700). The rows are code in `src/components/universe/sizes.js`, and `sizes.test.js` holds the outliers as found until the rule closes each. The owner: “sizing needs a fix overall for all thigns in the universe” (of the nebulae, meant for everything), under his standing rule of one true scale and real space. Each number is read from the code named beside it, at the place it is set, not measured on a frame.

The map has two rulers. `src/data/hulls.js`’s `MAP_METRE` (0.027 map units a metre) sizes every ship and the people on foot, true. `src/lib/space/milkyway.js`’s `U` (20,000,000 units a parsec) places the stars. They disagree by 41.7 million: a parsec by `MAP_METRE` would be 833 trillion units (8.33 × 10¹⁴). Between them, `milkyway.js`’s law (`bodyRadius`, `orbitOf`: Earth 86, Earth’s orbit 150,000, each to the power 0.6) sizes the home system’s bodies and orbits, and the rest of the map keeps sizes of its own.

| thing | on the site (u) | in metres by `MAP_METRE` | in parsecs by `U` | real | real ÷ site, by `MAP_METRE` | set in |
| --- | --- | --- | --- | --- | --- | --- |
| a person on foot | 0.0486 | 1.8 m | | 1.8 m | 1 | `universe/foot.js`’s `METRE` = `MAP_METRE` |
| X-wing | 0.362 | 13.4 m | | 13.4 m | 1 | `data/hulls.js` |
| Millennium Falcon | 0.938 | 34.75 m | | 34.75 m | 1 | `data/hulls.js` |
| Imperial Star Destroyer | 43.2 | 1,600 m | | 1,600 m | 1 | `data/hulls.js` |
| Lucrehulk, the longest hull | 85.6 | 3,170 m | | 3,170 m | 1 | `data/hulls.js` |
| a home station (a core world), across | 37 | 1,369 m | | made up | | `universe/universes.js` `CORE` × `STATION` |
| a home belt rock, middling | 0.81 | 30 m | | | | `universe/scale.js` `ROCK_SCALE` × 0.27 |
| a Rick and Morty moon (Gazorpazorp), across | 17.6 | 653 m | | made up | | `universe/universes.js` `MOONS` |
| the Moon, across | 78.6 | 2,911 m | | 3,475 km | 1,190 | `universe/layout.js` `MOON`, `bodyRadius(0.2727)` |
| Earth, across | 172 | 6,370 m | | 12,742 km | 2,000 | `milkyway.js` `EARTH_R` |
| a fandom world, across | 140 to 176 | 5.2 to 6.5 km | | made up | | `universe/universes.js` `FANDOMS` × `WORLD_SCALE` |
| a generated Earth-sized planet, across | 52 | 1,926 m | | 12,742 km | 6,620 | `expanse/gen/astraSystems.js`, 26 · r^0.6 |
| the Sun, across | 2,874 | 106 km | 0.000144 | 1,391,400 km | 13,100 | `milkyway.js` `starRadius(1)` |
| a generated Sun-like star, across | 330 | 12.2 km | 0.0000165 | 1,391,400 km | 114,000 | `astraSystems.js`’s `light`, 165 · (r / R☉)^0.6 |
| a deep-space star (Volt), across | 380 | 14 km | 0.000019 | made up | | `universe/deep.js` (after `STAR_SCALE`) |
| Earth’s orbit, radius | 150,000 | 5,556 km | 0.0075 | 1 AU, 149.6 million km | 26,900 | `milkyway.js` `EARTH_ORBIT` |
| a generated system, its outermost orbit | at most about 2,940 | 109 km | 0.000147 | | | `astraSystems.js`’s `layout`, 1,500 + 180 a planet |
| a nebula (the Cradle), its cloud | 6,000 | 222 km | 0.0003 (57 AU) | a few to a hundred light-years | about 400 billion at 10 ly | `universe/deep.js` `cloud` |
| a made galaxy, its disc’s radius | 0.84 to 1.8 million | 31 to 67 thousand km | 0.04 to 0.09 | about 15,000 pc | about 7 × 10¹² | `lib/space/galaxies.js` `REACH`, 7 to 15 sectors of 120,000 |
| a parsec | 20,000,000 | 741,000 km | 1 | 3.09 × 10¹⁶ m | 41.7 million | `milkyway.js` `U` |

## The outliers

Each is more than a factor of three off what stands beside it on the same ruler.

1. **The moons of the Rick and Morty worlds** (about 650 m across) are smaller than a Star Destroyer (1,600 m) and half a home station. Moons are drawn smaller than the ships that visit them. *Closed 2026-12-16 ([the record](../../landed/universe/2026-12-16-the-curves-worlds-at-their-own-size.md)).*
2. **Earth** (6.4 km across) is four Star Destroyers long, and the Moon under two. On the ships’ ruler the home bodies are 1,200 to 2,000 times too small; on the stars’ ruler (`U`) they are 3,000 (the Sun) to 35,000 (the Moon) times too big. They are true to neither.
3. **Generated planets and stars against the home system’s.** A generated Earth-sized planet is 52 u across where Earth is 172, and a generated Sun-like star 330 u where the Sun is 2,874: one law (`bodyRadius`) for home, another (`astraSystems.js`’s 26 and 165) for the rest, 3.3 and 8.7 times apart.
4. **A generated system is 50 times smaller than the home system.** Its outermost orbit is at most about 2,940 u; Earth’s alone is 150,000.
5. **Nebulae** (the owner’s example): 6,000 u, 57 AU by `U`, where a nebula is light-years across and holds stars. 400 billion times too small by the ships’ ruler, about 10,000 by the stars’.
6. **Galaxies** are 0.04 to 0.09 pc across by `U`, about 170,000 times too small by the stars’ own ruler.
7. **The two rulers meet** where a ship flies from its system to the next: `HYPER` (`nav.js`) and the jump’s timing (`jumpSeconds`) bridge `MAP_METRE` and `U`, and every place that assumes systems lie within a sector of each other (the real-scale relayout, B2.3) sits on that seam.

## The rule, proposed (not built)

Sizes of things are true, on one ruler, `MAP_METRE`: people, ships, stations, rocks, moons, planets, stars, nebulae and galaxies alike. Distance alone may be compressed, for play, by one stated law, and the compression never changes how big a thing is drawn. Inside a system that law is `orbitOf`’s; between systems it is `U`’s and the jump’s. Agreed with the deep-space lane (2026-12-16): a nebula’s extent is a distance, not a body, scaled by the law between systems: its true radius × (the map’s spacing between neighbouring systems ÷ 5 ly, about the true spacing near the Sun). The map’s spacing, measured over five sectors of the generator: 10,900 u (`src/components/universe/sizes.js`’s `neighbourSpacing`). A test holds every row above to it: a thing’s size over `MAP_METRE` within a stated tolerance of its real size, and every distance by its law. What it needs first, and who owns each part, is in [the left file](../../left/real-galaxy/one-true-scale.md).
