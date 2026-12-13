# A generated system’s planets are spread out and formed by their star’s light

**Date:** 2026-12-08 · **Status:** accepted · **Where:** `src/components/expanse/gen/{systems,tables,stations}.js`, `src/lib/space/starlight.js`, `src/components/universe/places/around.js`

## Context

The owner’s ask, in their words: “The scaling/orbit/distance between planets and their stars/suns needs to be better and how they are rocky and gas etc. Can you improve it and more realistic […] Rememebr it’s space.”

Measured over the 1,296 systems and 4,982 planets of sectors −4 to 4 bar the Core (`addBodies(makeSector(…))`) on `main` at `c04e2da0`:

- **Where.** Every system’s first planet went round at three of its star’s radii (the first law’s `slot`); each next one a whole reach and 40 to 400 further ([spaced out on 2026-12-05](2026-12-05-generated-orbits-keep-keplers-law-one-way.md), #1547). A neighbour’s orbit was 1.17, 1.50 and 2.76 times the one inside it (tenth, median and ninetieth percentile), with no system shape to it: a system of seven spread as a system of two did.
- **What.** A planet’s kind was drawn from one table whatever its distance or its star. Measured by where a world is lit as the Sun lights the Earth (this decision’s full light), the scorched band was 31% rock, 18% ice and 14% gas, and the habitable band 8% ocean and 6% forest; 357 of the 1,965 planets inside the hot line were gas giants.
- **How big.** A planet’s size was its kind’s, whatever its star’s: the biggest planet of a system was 0.54 of its star at the median, 1.13 at the ninetieth percentile and 1.98 at the most, so one system in ten had a planet bigger than its sun.
- **The light.** `starlight.js`’s `FULL_RADII` put a sun’s full light 5.5 radii out, the old law’s second planet: it lit worlds, but nothing formed by it.

## Decision

- **Full light is a star’s habitable belt.** `FULL_RADII` is where a star lights a world as the Sun lights the Earth: a sun’s 7.8 radii, a red dwarf’s 5.6, a blue giant’s 14, a white dwarf’s 4.6 and a pulsar’s 3.5. `fullOf` is unchanged.
- **Kinds form by zone.** `tables.js`’s `ZONES` cut a system by its full light (scorched under 0.62, hot under 0.88, temperate to 1.25, cool to 1.65, the giants’ band to 3.2, cold past it), each with its kinds’ weights; `HOSTS` leans them by star (no forest round a blue star, a white dwarf or a pulsar; fewer giants round a red dwarf; a pulsar’s worlds rock). A scorched world has no moons or rings. `kindsAt(zone, class)` is the weighted table.
- **Sizes by kind, under the star.** `PLANET_SIZE_OF` gives each kind its range (a giant 54 to 96, a rock 14 to 42), and no planet is more than `GIANT_OF_STAR`, 0.55, of its star (eight at the least).
- **Spread by `LAW`.** The first goes round 0.45 to 0.85 of the way to full light, never nearer than 3.6 star radii and its own reach. A system spans 2 to 4.2 from its first to its last (Trappist-1’s 5, Kepler-90’s 14 and the Sun’s 77, pressed), its steps sharing that span evenly, a little each way (12%), between 1.2 and 1.8: a system of many is packed close, one of two spread out. Each is still a whole reach and the same 40 to 400 clear of the one inside it, and never nearer than its slot. A system wider than `LAW.MOST`, 4,400, has its steps shortened by one power, just enough; past `WIDE_MAX`, 6,500, even close packed, it is drawn in towards its slots, as before.
- **Formed where it settles.** A planet that fitting moves into another zone forms again as that zone’s, and the system is fitted again (`REFORM`, three passes at most, never back to a zone already tried).
- **Nothing placed by a claim moves.** Ids, names, seeds, bearings and heights, how many planets, each planet’s `slot`, the star and the system’s place are the first law’s draws, in their order; the law draws from a stream of its own. A system’s `claim` is measured by its slots and the bodies the first law drew there (`claimOf`, with a lean `reachesOf` for those bodies, only where one could set it), so stations, the lattice’s things, comets and every field placed by a claim stay where they were. A planet whose first-law body could meet its station’s pole keeps that body’s extent as `slotOut` (`stations.js`’s `poleHeight`). The roster’s systems and the Core’s sector, E:0,0, keep the first law whole.

## Consequences

- The same systems measured again: the first planet goes round 3.8, 4.6 and 6.2 star radii out (tenth, median, ninetieth percentile); a neighbour’s orbit is 1.22, 1.44 and 1.81 times the one inside it; the biggest planet is 0.38 of its star at the median, 0.55 at the ninetieth percentile and 0.74 at the most (a dim star’s eight). A system reaches 2,792 at the median (2,547 before), 4,400 at the ninetieth percentile (4,392) and 6,000 at the most (6,470).
- Kinds follow the light: the scorched band is 49% lava, 35% rock and 12% desert; the habitable band 30% ocean, 23% desert, 22% forest and 21% rock; the giants’ band 40% gas, 27% ice and 19% ringed; the cold 56% ice and 22% gas. Gas giants inside the hot line: 30 of 1,564, the rare hot giant. 19 of the 4,966 planets outside the roster’s systems settle on a zone’s line as the other zone’s kind.
- The universe holds as many planets as before (4,982), but fewer forests (276 to 181) and oceans (412 to 311), more deserts (521 to 802), and fewer moons (9,185 to 8,310: scorched worlds have none).
- With the first planet further out, nearly every companion star drawn has room inside it: about three systems in ten have one (one in five before) and one in twelve two (one in twenty-odd).
- A system’s station keeps its place, but its first planet no longer pushes the system’s park round it past the station’s, so `around.js`’s `nearRows` widens a system’s park to hold its station’s: 70 of 423 stations would have stood outside their system’s zone, and none do.
- Fields laid by a system’s reach, not its claim, move out with it. Systems whose reaches overlap: 24 pairs to 29; planets whose whole reaches cross a neighbour’s: 3 to 3, all in the roster’s systems.
- The generator makes a system in 71 to 78 µs where it took 52 to 61 (warm, best of five, Node), measuring the first law’s bodies for the claim; sectors are made in the worker pool (`gen/job.js`), and a full sector, its things with it, is within the noise of before.
- `fixtures/fingerprint.json` (24 of 25 sectors) and `expanse/shared/links.test.js`’s planet, moon and extras digests were taken again; every system, station, thing and wonder digest, and every claim (`systems.test.js`), is as it was. A shared link to a generated planet opens the same planet, by its id and name, at the same bearing, but its kind, size and orbit may be new. Generated planets are not built on, so `TERRAIN_VERSION` stays; a saved landing on one comes down on its new ground.
- The flight’s tests that took a generated planet for its kind now take one that is still that kind (Raelnox, Themvi and Vianaemviax for Siapho, Layooein and Xieequu, which formed as giants).

## Revisit when

- Stars are drawn at true sizes, white dwarfs and pulsars above all: `FULL_RADII` and the zones are counted in the generator’s star sizes.
- The owner wants more hot giants, or planets out past `LAW.MOST`.
- The claim need not be held as it was: the first law’s bodies would no longer be measured, and the generator’s extra time would go with them.
