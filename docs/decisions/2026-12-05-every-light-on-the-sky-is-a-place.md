# Every light on the sky is a place

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/lib/space/{starSky,galaxies}.js`, `src/lib/three/starLook.js`, `src/components/universe/sky/{stars,starField,galaxies,galaxyField,place,shaders,index}.js`, `src/components/universe/{mapSky,aim,scene,deepspace}.js`, `src/components/expanse/gen/{space,sector,systems,job}.js`, `src/components/galaxy/{skyStars,sky,scene}.js`, `src/components/galaxy/nodes/sky.js`

It amends [the stars are the place’s own](2026-12-05-the-stars-are-the-places-own.md), whose “No star is a place you could reach” is the thing this changes, and [the sky is what is out there](2026-12-03-the-sky-is-what-is-out-there.md). The design is `docs/superpowers/specs/2026-12-05-every-light-is-a-place-design.md`; what other games do is `docs/research/2026-12-05-skies-whose-stars-are-places.md`.

## Context

The owner’s words: the sky should not look painted, it should be “vibrant and living and every dot/star/galaxy is an actual thing in the world we can go to, like No Man’s Sky”. Then: the same quality and the same mechanics in the Star Wars galaxy, the universe and the Curve. Then: the galaxy’s twinkle is better than the universe’s but still not good, and the sky must not be fixed.

What was painted, found by reading the code:

- **The universe map’s far stars** were a catalogue repeated through a lattice. They had places, but none you could go to.
- **Its far galaxies** were eight pictures that rode with the camera (`deepspace.js`) and specks worked out in the band’s shader. They never came closer.
- **Its band** was the home galaxy’s, wherever in the universe the ship was: sixty sectors out, the same band still went round the sky.
- **The Star Wars galaxy’s stars** were 12,000 points thrown from the system’s seed. Only the named systems and the nearest 24 uncharted ones were real.
- **The “twinkle”** in the galaxy was not a twinkle. Its stars were one pixel across, and a one-pixel star hops from pixel to pixel as the ship turns.

## Decision

- **One rule for a star that is a place** (`lib/space/starSky.js`, pure; `lib/three/starLook.js`, the GLSL). A star’s light is its class’s, falling with the distance; brightness and size are a floor and a gain a doubling. It is drawn as a small round light at least three pixels across, a halo and spikes on the brightest, a slow waver of its own (none under reduced motion), and the one the nose is on beats. Both skies use it.
- **The universe’s far stars are the Expanse’s systems** (`sky/stars.js`, `sky/starField.js`). The first six systems of every sector within 8 sectors of the ship (7 on mid, 5 on low or a small screen) are stars where they are. A whole sector takes 28 ms to make, so `expanse/gen/space.js` gains `leadSystems`: a sector’s first systems read alone, in under a tenth of a millisecond, held equal to the whole sector’s by tests. A worker reads them (`leadJob`, a pool of its own); the book of stars wraps round the ship and asks only for the sectors left behind.
- **The middle layer is left out of the far sky.** Its first systems are the old flat chart’s, all within 500 of one level; from on that level they drew a line of lights across the sky. They are still that layer’s own specks near the ship.
- **Galaxies are places** (`lib/space/galaxies.js`, pure). Space is cut into cells 240 sectors a side and about two in five hold a galaxy, with its own size, kind, turn, colours and name, from the cell’s numbers. Home’s is one of them, handed in. `sky/galaxyField.js` draws the 48 biggest on the sky (32 on mid, 20 on low), each a disc in its true plane and a round heart, the arms worked out a pixel with no picture stored.
- **The sky is seen from the galaxy you are in** (`sky/place.js`). The band, its heart and its two colours are the nearest galaxy’s, the band turned as that galaxy lies, and it fades by how far out of the disc the ship is. Out between galaxies there is no band: the one left behind is a galaxy on the sky.
- **The painted ones are gone.** `deepspace.js`’s eight galaxies and their atlas, the band shader’s `deepField`, and the thin scatter of the band’s own stars over the dark. The band keeps its grain where its own light is: stars too many and too far to tell apart.
- **Any light can be aimed at** (`aim.js`, `mapSky.targets`). A hand-made place still wins the cone. Among generated ones the nose’s truest wins, a bright one drawing it from further than a faint one. A far star’s name is read alone (`leadSystem`) before its sector is made. A galaxy is aimed at by name and the jump comes out by the first system of its heart’s sector. The Curve has the same sky and the same aim; a jump from it goes by the portal home, as every generated place does.
- **The Star Wars galaxy’s stars are the atlas’s systems** (`galaxy/skyStars.js`, pure). All of the 6,832 uncharted systems that would show are stars where they lie from the system you are in, in their own star’s colour. The nose picks any of them after the named beacons. The atlas is a flat chart, so distance counts by a gentler power than the square (documented in the file): counted as the square, the far ones would all be lost.

## Consequences

- A jump moves the sky as a real one moves: near stars swing a long way, far ones a little, and the star flown at is the sun arrived under.
- The universe’s sky draws one more call (the galaxies) and one fewer (the eight pictures). Its points are 29,478 on high, 20,250 on mid, 7,986 on low, most of them too faint to draw from any one place; about 8,000 show on high.
- The home sky’s stars are other stars than they were, again. The band, the heart and the gas at home are as they were.
- `/galaxy`’s stars are other stars than they were, and the test that pinned the first 4,200 random ones is replaced by tests that each is an atlas system where it lies. Its bake is unchanged.
- From Tatooine’s rim side the sky is nearly empty of stars, and thick toward the core: that is where the systems are.
- The numbers are in `docs/superpowers/evidence/living-sky/`.

## Revisit when

- The Expanse’s systems fill all space evenly, inside a galaxy and out between them. If intergalactic space should be dark, the generator is where that is decided, not the sky.
- The middle layer’s systems are wanted in the far sky: `leadSystems` would have to read that layer’s appended systems, which keep off its wonders and clearings.
- The galaxy’s node twin (`galaxy/nodes/sky.js`) is drawn at run time: it places the same stars but keeps its old sprite, so its picture is no longer `sky.js`’s (`scripts/twin-parity/cases/galaxy-sky.js` gives neither side an atlas).
- A real chip shows a galaxy’s picture and its band disagreeing at the hand-over (1.6 to 3 reaches out): `BAND_OUT` and `DISC_THICK` are the numbers.
