# The map is the real Milky Way

2026-12-14. The owner: “I dont like how tilakaptell.com we can see our cusotm planets and maw in the distance and thye are scaled so bad. I want it realsitic.” And: “Like astra make it so we are using actual real NASA milky way galaxy and generated planets are ones that we dont really know or care about in our real galaxy and then so its realsitic and then if they generate more we can make it up. For custom planets choose a system and just replace a similar planet (does that make sense)? Put the home system things around our solar system earth etc”.

This is the design, written before any code. It is built to the defaults in “Questions for the owner”; none of them is waited on.

## What is wrong today

Measured from the code on `main` (5792a7c8), in map units (u):

- **The layout is invented.** Every place hangs off an invented home sun at the origin (`src/components/universe/layout.js`): six stations on a ring 286 u out, thirteen fandom worlds in seven neighbourhoods 150,000 to 400,000 u away (`neighbourhoods.js`), twenty-odd wonders (`deep.js`), the Maw 33,000 u from home.
- **Sizes are lifted to be seen.** `scale.js` multiplies: worlds by `WORLD_SCALE` 4.5, deep-space suns by `STAR_SCALE` 2, the Maw by `HOLE_SCALE` 6 (a shadow 180 u, a disk 2,160 u), the home sun to 110 u so that it is “a fifth past the biggest world”. A sun is 1.3 Earths across.
- **Far things are drawn as discs.** `farStars.js` and `landmarks.js` put every hand-made star, world and the Maw on the sky by direction, whatever the distance, so from home the custom worlds and the Maw hang in view of each other.
- **Two scales that disagree.** The sky already draws the measured catalogue with parallax at 1 parsec = 1,789 u (`sky/catalogFrame.js`: 536.6 pc to a drift of 960,000 u). At that scale the stations are 0.009 pc wide and Alpha Centauri would sit 2,400 u from the home sun. And the galaxy’s heart is 480,000 u away (`sky/place.js`’s `HEART_OUT`), which is 268 pc at the sky’s own scale; the real one is 8,178 pc.

Astra (`tilakpatell/astra-universe`) is the reference. It keeps every place in kilometres in doubles, draws each body in its own radius-relative frame, turns a body from a point into a disc when it passes about half a pixel (`companions.js`), and crosses between places on a timed course whose length grows with the logarithm of the distance (`nav.js`, `flight.js`). It has no flown ship of a fixed length, no stations and no landings on a curved ground; the site has all three, so the site cannot take Astra’s one linear scale. It takes Astra’s truths instead: real places, real hosts, true angular size, and nothing drawn that could not be seen.

## The design

### 1. Two frames, one rule between them

**The galactic frame** is the truth. Every place has a position in parsecs from the Sun, in the frame the star field already uses (`sky/catalogFrame.js`, pull request 2463): +X to the Galactic centre, +Y to the south Galactic pole, +Z to longitude 90°. A place is given as right ascension, declination and parsecs from its catalogue row and turned by the one matrix the catalogue was built with.

**The map frame** is what is flown: map units in doubles, the camera rebased to the origin every frame as it is today (`relative.js`). It is the galactic frame times one number:

> `U` = 20,000,000 u to the parsec (6.13 million u to the light year).

So Proxima is 26 million u from the Sun, Tau Ceti 72 million, the Galactic centre 1.64 × 10¹¹. A double holds that to 0.00003 u. Nothing but the camera-relative offset reaches the GPU, as now.

Why not the sky’s present 1,789: a system that is flown (stations 16 u, a world 86 u, orbits tens of thousands of u) must be far smaller than the gap to the next star. At 20 million the drawn Solar System out to its gate (2.65 million u, below) is a tenth of the way to Proxima, so no system overlaps another and no star stands inside another’s orbits.

**The map’s origin stays at the middle of the home ring**, which is now Earth’s centre (part 3). The ninety-nine files that take home as the origin stay true. The Sun is at `SUN.at`, and a galactic place is `SUN.at + U × parsecs`.

`SECTOR` (`src/lib/space/address.js`) grows a thousandfold with it, from 120,000 u to 120,000,000 u: a sector is a cube of real space **6 parsecs** a side. Ids keep their form. The Galactic centre is sector 1,363 out; ids hold 2²⁶.

New, pure and tested: `src/lib/space/milkyway.js` (the frame, `U`, parsecs to map and back, the laws below).

### 2. Inside a system: one power law, stated

A system cannot be flown at its true proportions (Earth’s orbit is 23,455 Earth radii; at the map’s fastest, 900 u a second, the Sun would be 37 minutes from Earth and Neptune 19 hours). So inside a system every length, a radius or an orbit, is drawn on one monotone law, the same family as the deep-space lane’s compressed distance:

> a body’s radius = 86 u × (its radius in Earth radii)^0.6
> a planet’s orbit = 150,000 u × (its semi-major axis in AU)^0.6
> a moon’s orbit = its planet’s drawn radius × (its orbit in planet radii)^0.6

Order is kept, every ratio is kept in kind (bigger is bigger, further is further), and nothing is sized by hand. The exponent and the two anchors are the only constants; they live in `milkyway.js`, and the law’s monotonicity and its inverse go to `proofs/Proofs/SystemLaw.lean` (the owner’s rule on maths).

What it gives the Solar System:

| body | radius (u) | orbit from the Sun (u) | at super speed from Earth |
| --- | --- | --- | --- |
| Sun | 1,437 | 0 | 2 min 47 s |
| Mercury | 48 | 84,900 | |
| Venus | 83 | 123,500 | 29 s at its nearest |
| Earth | 86 | 150,000 | home |
| Moon | 39 | 1,006 from Earth | 1 s (3 s at the pulse drive) |
| Mars | 59 | 193,100 | 48 s at its nearest |
| the main belt | | 240,700 to 301,400 | 1 min 41 s |
| Jupiter | 362 | 403,500 | 4 min 42 s |
| Saturn | 324 | 582,000 | the jump |
| Uranus | 197 | 883,000 | the jump |
| Neptune | 194 | 1,156,000 | the jump |
| the Kuiper belt | | 1,156,000 to 1,570,000 | the jump |

From the stations the Sun’s disc is 0.55° in radius (the real one is 0.27°), Jupiter at its nearest 0.08°, Mars 0.08°: the Sun is a small hard disc, the planets are points that grow as they are flown at. This is the picture the owner asked for: nothing in the home sky is a big disc but Earth below and the Moon beside it.

The ship and the stations are props at their own scale (`LENGTH`, `HOME_SCALE`, `ROCK_SCALE` stay): a station is a fifth of Earth across. That is the one thing still out of proportion, and it is named as a question below.

### 3. The home system is the Solar System

- **Earth is the `travel` world**, moved home. It wears the measured maps of pull request 2459 and is the middle of the home ring.
- **The stations ring Earth**, not the Sun: the same ring of 286 u (3.3 Earth radii, clear of the air, inside the Moon at 1,006 u), the same spacing, the same parks and lanes. `RING_OUT` is restated in Earth radii; `proofs/Proofs/HomeRing.lean` changes its theorem from “clear of the corona” to “clear of the air and inside the Moon”.
- **The Sun** is at 150,000 u, 1,437 u in radius, where the ephemeris puts it.
- **The planets are where they are tonight.** Their places come from the J2000 elements Astra uses (`elements.js`), evaluated for the UTC day, so every pilot agrees and nothing moves within a visit (a real orbit does not, in an hour). The stations still go round Earth on the shared clock.
- **The Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus and Neptune become bodies.** `layout.js` exports the table; they are drawn by the planets lanes’ own code (`planets.js`), wearing the maps `docs/assets/real-bodies.md` lists. Until a body has its maps it is not drawn at all rather than drawn invented.
- **The home belt becomes the main belt**, between Mars and Jupiter, and **the rim becomes the Kuiper belt**. Rocks to fly among are then a minute and a half from the stations rather than round them.
- **The Vault** keeps its short flight from home: beyond the Moon, on the far side from Earth (2,400 u out). **The graveyard** goes to the main belt. **The Star Wars gate** is a built thing, not a planet, and replaces nothing: it stands at the heliopause (120 AU, 2,650,000 u), the edge of the home system.
- **The Rick and Morty pocket** (`SECTORS.rickmorty`) is another universe, reached only by portal, and is not in the Milky Way. Its origin leaves the galaxy’s drawn space (far off the plane, where the catalogue is empty), and nothing of it is drawn from outside or the other way.

### 4. Every custom world, and the planet it replaces

All thirteen fandom worlds and every wonder in `deep.js`’s `WONDERS`, from the code. Hosts, radii, temperatures and distances are the NASA Exoplanet Archive’s rows as Astra ships them (`assets/exoplanets.gz`); a parsec is 3.2616 light years.

| world (id) | what it is | real system | the planet it replaces | why it is similar | from the Sun |
| --- | --- | --- | --- | --- | --- |
| Earth (`travel`) | Earth | the Sun | Earth | it is Earth | 0 |
| Earth-616 (`marvel`) | a blue and green Earth | Tau Ceti (G8 V, 5,310 K) | Tau Ceti f (1.81 R⊕, 636-day year) | the nearest Sun-like star with a world in its temperate zone; Earth’s light, a little gold | 3.60 pc, 11.8 ly |
| C-137 (`rickmorty`) | an Earth | Teegarden’s Star (M7 V) | Teegarden’s Star b (1.05 R⊕, 277 K) | the most Earth-like size and warmth known this near | 3.83 pc, 12.5 ly |
| the Music room (`music`) | an orange world with air | HD 219134 (K3 V, 4,798 K) | HD 219134 c (1.47 R⊕) | a rocky world under an orange sun | 6.53 pc, 21.3 ly |
| Cybertron (`transformers`) | a world of metal | GJ 367 (M1 V) | GJ 367 b (0.74 R⊕, 8 g/cm³) | measured to be nearly all iron: a metal planet | 9.41 pc, 30.7 ly |
| Dot Matrix (`gaming`) | airless, grey-green | LHS 3844 (M5 V) | LHS 3844 b (1.29 R⊕) | measured to be a bare rock with no air | 14.88 pc, 48.5 ly |
| Viltrum (`invincible`) | red-brown, heavy | LHS 1140 (M4.5 V, a red sun) | LHS 1140 b (1.73 R⊕, 5.6 M⊕) | a dense heavy world in red light | 14.99 pc, 48.9 ly |
| the Caribbean (`caribbean`) | a world of sea | Kepler-22 (G5 V) | Kepler-22 b (2.1 R⊕, 279 K) | the first temperate world found, thought an ocean world | 194.6 pc, 635 ly |
| Middle-earth (`middleearth`) | green and temperate | Kepler-62 (K2 V) | Kepler-62 e (1.61 R⊕, 270 K) | the warm one of two temperate neighbours | 300.9 pc, 981 ly |
| the Highland moor (`potter`) | cool, wet moor | Kepler-62 | Kepler-62 f (1.41 R⊕, 208 K) | the cold one, next orbit out: the two stay neighbours, as they are today | 300.9 pc, 981 ly |
| Scranton (`office`) | woods and sea | Kepler-442 (K, 4,402 K) | Kepler-442 b (1.34 R⊕, 241 K) | among the most Earth-like worlds known | 366.0 pc, 1,194 ly |
| Albuquerque (`breakingbad`) | desert | Kepler-452 (G2 V, 5,757 K) | Kepler-452 b (1.63 R⊕, 385-day year) | a Sun like ours, a year like ours, and older and drier: Earth’s desert cousin | 551.7 pc, 1,800 ly |
| the hyperspace gate (`starwars`) | a gate | the Sun | none: it is built | the way out of this galaxy stands at its system’s edge | 120 AU |
| Aurelia (`aurelia`) | a banded, ringed gas giant | Epsilon Eridani (K2 V) | Epsilon Eridani b (a Jupiter, 3.5 AU) | a cold gas giant in a system with dust rings | 3.20 pc, 10.4 ly |
| Glacia (`glacia`) | an ice giant | GJ 687 (M3 V) | GJ 687 c (4.1 R⊕, 99 K) | a cold Neptune | 4.55 pc, 14.8 ly |
| Ember (`ember`) and its rock and ocean worlds | an orange star | HD 40307 (K2.5 V) | HD 40307 b and g (g is 255 K) | an orange dwarf with a rock close in and a temperate world further out | 12.94 pc, 42.2 ly |
| Halcyon (`halcyon`) and its rock and gas worlds | a blue-white star | Beta Pictoris (A6 V, 8,039 K) | Beta Pictoris c and b (both giants) | a young blue-white star with giants; the rock is made up | 19.74 pc, 64.4 ly |
| the Twins (`twins`) | a close pair | 61 Cygni A and B (K5 V, K7 V) | the pair itself | two near-equal orange suns | 3.49 pc, 11.4 ly |
| the Wanderer (`wanderer`) | a rogue world | PSO J318.5−22 | itself | a real planet with no star | 22.2 pc, 72 ly |
| the Lantern (`lantern`) | a pulsar | the Vela pulsar (PSR B0833−45) | itself | the nearest bright young pulsar | 287 pc, 936 ly |
| the Cradle (`cradle`) | a nebula | the Orion Nebula (M42) | itself | a cradle of stars | 412 pc, 1,344 ly |
| the Veil (`veil`) | a nebula | the Veil Nebula (the Cygnus Loop) | itself | it is the Veil | 725 pc, 2,400 ly |
| the Maw (`maw`) | a black hole | Sagittarius A* | itself | part 5 | 8,178 pc, 26,670 ly |
| the Vault, the graveyard | built things | the Sun | none | part 3 | home |
| the Citadel, its sun, the portals’ far ends, the ten moons | the Curve | not this galaxy | | part 3 | |

A custom world keeps its own built radius (72 to 88 u: 0.74 to 1.04 Earths on the law, a believable rocky world) and takes its planet’s orbit, year and sun. **A landmark sun that a world goes round becomes that world’s real host** (`vesper`, `auryn`, `brio`, `volt`, `laurel`, `maris`, `solano`, `chorus`, `schism`, `lodestar`): the star’s radius and colour come from the catalogue row through the law, its invented name is kept as an alias the search finds, and a spare (two worlds share Kepler-62, Earth’s sun is the Sun) retires. `neighbourhoods.js` becomes this table. The twelve family systems (`src/lib/space/families.js`) and the seven supernova sites follow the generated rule (part 6).

### 5. The Maw

**The Maw is Sagittarius A\***, 8,178 pc out along +X at the Galactic centre, where the sky’s gold heart already points. It stops roaming (`deep.js`’s `mawAt`). Its size is the law’s: 4.3 million suns give a Schwarzschild radius of 12.7 million km; the shadow (2.6 of them) is 14,600 u, where today it is 180. From anywhere but its own neighbourhood it is nothing at all, as the real one is: its place in the sky is the heart of the band, and the nav map marks it.

What each choice does to travel:

| the Maw is | distance | free flight | the jump (part 7) | what is seen |
| --- | --- | --- | --- | --- |
| Sagittarius A* (the default) | 8,178 pc | never: 5.8 years at super speed | 10.6 s | the galaxy’s crowded heart round it; nothing from home |
| Cygnus X-1 | 2,200 pc | never | 9.8 s | a 21-sun hole feeding on a blue supergiant, with a real disk and jets; a shadow of 9.5 u, smaller than a station |
| Gaia BH1 (the nearest known) | 478 pc | never | 8.8 s | a dormant hole with no disk at all, beside a Sun-like star |

Either way it is reached only by the jump, so nearness buys nothing. Only Sagittarius A* is big enough to be the place the Maw is today (a shadow to fall into, a disk to skim) without being enlarged.

### 6. Generated planets

A generated system keeps its address (`E:sx,sz:i`), and its address now names a real star.

- **The rule.** Sector (sx, sy, sz) is the 6-parsec cube centred on that many sectors from the Sun. Its **hosts** are the catalogue stars in that cube that nobody knows: no proper name, no Bayer or Flamsteed letter (only a Hipparcos, Henry Draper or Gliese number), not a host in the table above, not among the hundred brightest. They are sorted by catalogue id. System *i* of the sector, in the generator’s own order, takes host *i*: its true place, and a sun of that star’s real class (`expanse/gen/systems.js`’s `starOf` is given the class from the star’s spectral type or colour index, where today it draws one by weight). Its planets are generated from the system’s seed as now. A real, obscure exoplanet host among them keeps its real planets’ orbits and sizes for the first of its generated worlds.
- **When there are more systems than hosts**, the rest are made up, and a made-up star must not contradict the catalogue: it is fainter than the catalogue could have seen from the Sun (apparent magnitude past 12 at its distance, so a K or M dwarf or a white dwarf, never a giant); it stands at least 0.3 pc from every catalogue star; and none is made up within 25 pc of the Sun, where the census is close to whole. Its place in the cube is from the system’s seed.
- **The numbers.** The catalogue (HYG, 109,400 stars) has 318 stars within 10 pc and 3,051 within 25: about 16 to a sector near the Sun, against the generator’s 8 to 24 systems. By 100 pc it is about one to a sector and past 250 pc almost none, so out there nearly every generated sun is made up. That is the real galaxy’s own shape: the far stars are the ones nobody has catalogued.
- **A side table** carries what the drawn catalogue leaves out (`public/astra/sky/hyg-*.bin` is position, magnitude and tint only): `scripts/real-hosts.mjs` reads Astra’s `hyg.gz` and writes, a sector a row, the hosts’ catalogue numbers, classes and places, fetched a sector at a time. Who owns that script is asked of the orchestrator; it touches no file of the star field’s.
- **Fingerprints.** `expanse/gen/fingerprint.test.js` pins where every system of 25 sectors is. Places and sun classes change; ids, seeds, planets and names do not. The fixture is re-taken once, and the test gains what it could not say before: every host of a pinned sector is a catalogue row inside that sector’s cube, and every made-up star keeps the three rules above.

### 7. Scale: what is drawn, and how a place is found

- **One rule for size:** a body is drawn at its true angular size from the ship, its radius over its distance, always. Past the far plane it is drawn on the sky shell at that size (the hand-over `farStars.js` and `landmarks.js` already make, now for every body and with no floor). Under half a pixel it is a point whose brightness is its magnitude, on the star field’s one brightness scale; a planet of another star is fainter than anything that scale shows, so it is not there.
- **So:** from one system, another system is its star, a point in the catalogue’s field (the host’s own catalogue row, never a second dot). A planet is a disc only inside its own system. The Maw, a nebula and a pulsar are seen from where they could be.
- **Markers are interface, not discs.** A chosen destination gets a bracket on the glass at its bearing with its name and its distance in light years or AU (`places/scenePlaces.js`’s tags). Nothing is drawn in the world to stand for it.
- **The nav map** takes Astra’s levels (`map.js`): the system (orbits on the law, labelled in real AU), the neighbours (25 light years, true places), the galaxy (the Milky Way from above with the Sun, every custom place and the Maw marked, real distances on a 1-2-5 scale bar). The chart’s power projection (`chart/projection.js`) stays; its ranges are restated in parsecs. Search finds a place by its fandom name, its real name or its catalogue number (the row is the deep-space lane’s).
- **Travel.** Inside a system the ship flies as now (cruise 3.3, boost 12, pulse 300, super speed 900 u a second): Earth to the Moon in seconds, to Mars in under a minute, to Jupiter in five. Between stars there is only the jump: free flight is open (nothing turns the ship back) but a parsec is six hours at super speed, and the HUD says so in light years. The jump’s tunnel lengthens with the logarithm of the distance, as Astra’s courses do: `2.45 s` inside a system as now, and between stars `clamp(4 + 1.5 × log10(1 + light years), 4, 12)`: Proxima 5.1 s, Tau Ceti 5.7 s, Kepler-452 8.9 s, the Maw 10.6 s. The bound and its monotonicity go to Lean with the law.
- **Saves and other pilots.** A save and a pilot’s broadcast name a place by id and an offset from it; an old save’s raw position is read as the place it was nearest. The protocol’s version rises once.

### 8. What `scale.js` becomes

| constant | fate |
| --- | --- |
| `LENGTH`, `ROCK_SCALE` | stay: the ship’s and the rocks’ prop scale |
| `HOME_SCALE` | stays: a station against the ship |
| `HOME_SPREAD`, `SUN_SCALE`, `HOME_OUT` | retire: the ring is stated in Earth radii, the Sun by the law |
| `WORLD_SCALE` | retires: a world’s radius is the law’s; Earth is the anchor, 86 u (what `travel` is today) |
| `STAR_SCALE` | retires: a star’s radius is the law’s (a red dwarf of 0.12 suns 403 u, the Sun 1,437, Beta Pictoris 1,862) |
| `HOLE_SCALE` | retires: a hole’s shadow is the law’s, from its mass |
| `SPREAD` | retires: a place is where its catalogue row is |

`scale.test.js`, `homeRing.test.js`, `worldRings.test.js`, `ship.test.js`, `nav.test.js`, `layout.test.js`, `neighbourhoods.test.js` and the expanse’s fingerprint are rewritten to hold the new truth as strongly: every body’s radius and orbit is the law of its catalogue row; every custom place is within a thousandth of a parsec of its row; no two systems’ drawn extents meet; no body but a system’s own is wider than half a pixel from another system’s star.

### 9. What each quality level draws

The same galaxy and the same places on every level; nothing is faked or left out on Low and Mid.

| | Low | Mid | High | Ultra |
| --- | --- | --- | --- | --- |
| places, hosts, orbits, the jump | all | all | all | all |
| catalogue stars (the star field’s files) | 15,167 | 15,167 | 109,400 | 109,400 |
| a far body on the sky shell | true size, redrawn at 15 Hz | true size, 30 Hz | every frame | every frame |
| bodies’ maps | the level’s size (`src/lib/detail.js`) | | | native |
| the system’s small bodies (the belts) | fewer, the same extent | | | |

No frame time here is measured on a graphics chip: these containers have none.

### 10. Files, and whose they are

| file | whose | what changes |
| --- | --- | --- |
| `src/lib/space/milkyway.js`, `src/data/realPlaces.js`, `proofs/Proofs/SystemLaw.lean` | new, this lane | the frame, the laws, the table of part 4 |
| `universe/layout.js`, `scale.js`, `deep.js`, `neighbourhoods.js`, `maw.js` (place and size) | this lane | parts 3 to 5 and 8 |
| `universe/farStars.js`, `landmarks.js`, `nav.js`, `trips.js`, `chart/*`, `NavMap.jsx` | the universe’s; asked of the orchestrator before each | part 7 |
| `src/lib/space/address.js` (`SECTOR`), `expanse/gen/sector.js`, `systems.js`, `space.js`, the fingerprint | the endless universe’s | part 6 |
| `sky/catalogFrame.js` (`PC_PER_DRIFT`), `sky/survey.js`, `sky/place.js` (`HEART`, `REACH`) | the star field lane | `U`; the heart at 8,178 pc; the survey’s fade restated in parsecs |
| `catalogue/`, `places/ids.js`, `resolve.js`, `scenePlaces.js`, `lib/space/galaxies.js`, `things/gargantuans.js`, the search row | the deep-space lane | one rule with theirs; `GALAXY_CELL` is in sectors and must be restated |
| `planets.js`, `planetMaps.js`, `deepScans.js` | the planets and NASA maps lanes | the new bodies of part 3, from this lane’s table |
| `sun.js`, `belt*.js`, the orbit lines | the sun and belt lane | the Sun at its place and size; the belt as the main belt |
| `src/lib/three/filmTone.js` | the picture lane | nothing: sizes and brightness are never lifted |

### 11. The order of pull requests

Each is small, and each that changes the picture commits its pairs under `docs/superpowers/evidence/real-galaxy/`.

1. This page.
2. `milkyway.js`, `realPlaces.js`, the Lean proofs, their tests. Nothing drawn.
3. The home system: Earth home, the ring round it, the Sun and the Moon at their places and sizes; the true-angular-size rule in `farStars.js` and `landmarks.js`. Pairs: home looking out; home’s sky on Low.
4. The other planets as bodies, the main belt, the Kuiper belt, the gate, the Vault.
5. The custom worlds to their hosts; `SPREAD`, `WORLD_SCALE` and `STAR_SCALE` retire; `U` goes to the star field. Pairs: a custom world from inside its system.
6. The Maw at Sagittarius A*; `HOLE_SCALE` retires. Pairs: the Maw far and near.
7. The nav map’s levels, the jump’s length, the brackets. Pairs: the nav map.
8. `SECTOR` at 6 parsecs and the generated hosts; the fingerprint re-taken.
9. Saves, the protocol, the Curve’s pocket out of the galaxy.

## Questions for the owner

Each is built to its default now.

1. **Inside a system, a law or the truth?** Default: the 0.6 power law (part 2), so the home system is flown in minutes. The other way is true proportions (the Sun 109 Earths across and 23,455 Earth radii away), which is Astra’s, and makes every trip inside a system a jump.
2. **The stations against Earth.** Default: they keep their size (a fifth of Earth across), since their insides are walked. The other way shrinks them to specks beside Earth and breaks the walk from the bay to the rooms.
3. **Which hole is the Maw?** Default: Sagittarius A* (part 5).
4. **Where do the stations go?** Default: round Earth. The other reading of “around our solar system” is round the Sun among the planets, as today’s ring.
5. **The home belt.** Default: it is the real main belt, a minute and a half from the stations. The other way keeps an invented ring of rock at Earth, which the real Earth does not have.
6. **Famous hosts.** Default: a custom world may take a known system (Tau Ceti, Kepler-452); only generated planets keep to stars nobody knows.
7. **The Star Wars gate** at the heliopause, or beside Earth where a new pilot sees it at once. Default: the heliopause, with a bracket on the glass.

## What is tested, and how it is checked

- `milkyway.test.js`: the frame against the catalogue’s own matrix; the laws and their inverses; the jump’s length; no system’s extent reaches its nearest neighbour.
- `realPlaces.test.js`: every row of part 4 against the archive’s numbers; every fandom and every wonder in `deep.js` has a row, so a new one cannot be added without a place.
- The rewritten layout tests of part 8, and the fingerprint of part 6.
- `lake build` for `SystemLaw.lean`.
- In a browser: `node scripts/autopilot-check.mjs --routes /universe` on each picture change, the pairs looked at, and touch on a tablet for the nav map.

## Not in scope

The star field, the survey and the deep field (their lanes); the bodies’ materials and maps; the film curve; Battlefront; the Curve’s inside; new models.
