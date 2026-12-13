# Planets stand at a real system's distances and are the kind their star's light makes

**Date:** 2026-12-08 · **Status:** accepted · **Where:** `src/components/expanse/gen/systems.js` (`LAW`, `planetsOf`, `lastReach`, `systemClaim`), `gen/starlight.js`, `gen/stations.js` (`poleHeight`), `gen/extras/systems.js` (`fieldsOf`), `universe/places/around.js` (`hereZone`), `gen/fixtures/fingerprint.json`, `expanse/shared/links.test.js`

## Context

The owner asked for better scaling, orbits and distances between planets and their stars, and for rocky and gas worlds to be where they would be: “Remember it’s space.” The generator put every system’s first planet exactly three star sizes out, laid the rest by their size alone (the step from one orbit to the next anywhere from 1.17 to 2.74, p10 to p90), and drew each planet’s kind at random, wherever it went round. So lava worlds were as common at the edge as close in, gas giants as common next to the star as past it, and a giant round a red dwarf was up to 1.7 times its star’s size (eight sectors, 2,334 systems, 8,935 planets).

A real system’s planets stand further apart the further out they are (each about 1.4 to 2 times the one inside it), and their kind goes with how warm their orbit is: scorched rock close in, water where it stays liquid, giants and ice past the frost line, further out round a hotter star. The game presses distances, so these are pressed too: by a square root, Mercury is about four of the Sun’s sizes out, Earth six and a half, Neptune thirty-six.

Systems stand at least about 6,100 apart, so a law as wide as Sol’s would make neighbouring systems overlap.

## Decision

- **Where each goes round** (`LAW`): the first planet 4 to 5.5 of its star’s sizes out, each next one a step further (1.3 to 1.7 times, by `jitter` either way), less of a step in a system of many planets so its last comes no further than 24 star sizes or 4,000; never closer than its whole reach, its neighbour’s and its 40 to 400 gap. A system that would reach past 4,000 is laid again with the largest step that keeps it inside (six halvings, down to the gaps alone), so its planets’ kinds are the ones where they end up. `WIDE_MAX` (6,500) stays the hard edge: past it, a system is drawn in towards its old slots.
- **What each is** (`starlight.js`): each star class holds an orbit as warm as Earth’s (`WARM`, in its own sizes: O 46, G 6.6, M 3.7, the dead stars faint), and the share of it a planet goes round at picks the zone and the weights of the kinds that form there (`ZONES`: scorched, hot, temperate, cool, giants, far). Nothing alive goes round a dead star. A giant is at most 0.6 of its star’s size.
- **What stays**: every draw is made in the order it always was, so a planet keeps its id, name, seed, bearing and height, and a system its planets’ number. The old law is still worked out first, and each planet keeps its `slot`, what the old planet reached past it (`slotReach`, from its last moon’s draws alone) and, where it could come near a station’s pole, its whole extent (`slotExtent`). A system’s claim and its station go by those, so no system, station, lattice thing, wonder, comet or gargantuan moved. The roster’s three systems and the Core’s sector keep the old law whole.
- **A system’s here-zone reaches past its own station’s park**, so a ship at a station, or just undocked, is in its system: where a system parks goes by its planets and can now be nearer in than its station.
- **A field whose new spot has no room** tries the spot its claim gave it whenever claim and reach differ (a claim can now be the larger), so none is lost.
- **The fingerprint and the links’ digests were taken again, on purpose**: `fixtures/fingerprint.json` (24 of 25 sectors; the Core’s is main’s), and in `links.test.js` the `planets`, `moons` and `extras` of every sector but the Core’s. `systems`, `stations`, `things` and `wonders` are main’s.

## Consequences

Measured over the same eight sectors, main then this (`gen/` with a scratch test, 2026-12-08):

- The first planet 4.1 to 5.4 star sizes out (p10 to p90), from 3; the step 1.22 to 1.99, from 1.17 to 2.74. A system’s reach at the median 3,171 (from 2,489), p90 4,423 (4,464), p99 5,606 (5,682).
- Kinds go with warmth, by the share of its star’s warm orbit each goes round at (the median): lava 0.51, desert 1.04, oceans and forests 1.09, rock 1.24, gas giants 3.11, ringed 3.5, ice 4.46; on main every kind stood between 1.25 and 1.97. Round O and B stars it is lava, rock and desert (411 of their 452 planets), the rest hot giants; round a red dwarf the temperate band is close in, and three in four of its planets are giants or ice. Giants are at most 0.6 of their star, from 1.7.
- In nine sectors 6,284 of 9,606 generated planets are another kind, and there are 19,938 moons where there were 17,727: 5,781 of main’s moon ids are gone, so a link to one finds nothing (`resolvePlace` gives null), and 7,992 are new. A link to a planet opens it further out from its star on the same line; a link to a system, a station, a thing, a wonder, a comet or a gargantuan opens where it did.
- Systems overlap more as spheres: 91 pairs of the 6,540 within 20,000 of each other, from 62. About 20 of a sector’s 7,950 lattice things lie where a planet passes, as before, and more lie inside a system’s reach (186 to 221 a sector, from 129 to 173). Eight of 425 fields lie inside a neighbour’s reach, from five.
- A sector costs about a tenth more to make. Some planets are laid more than once (2.6 times a system on average), and a tenth of the old law’s planets are measured whole for a station’s pole. As first written it was 40% more, and CI’s budget for ten middle-layer sectors (600 ms of CPU) read 706. Four cuts bring it back without changing a number the generator gives:
  - a kind a planet is only tried as is measured from its ring’s and moons’ draws, not made (`systems.js`’s `drawsFor`, `reachOf`);
  - its moons are made once, from the same draws, for the kind it ends up;
  - a laying out that will be thrown away stops once it is past `LAW.reach`;
  - `seed.js`’s `rngOf` draws in 32-bit halves, as `hash64` does, held draw for draw to the BigInt loop by a test.

  Over ten middle-layer sectors, best of ten, CPU: main 206 to 217 ms, this 223 to 247. A whole-output hash of 195 sectors, 190,497 planets, is the same before and after the cuts. Sectors are made in the worker pool (`gen/job.js`).
- Companions have more room inside the first planet, so nearly all those drawn fit: 29 systems in a hundred have one, from 21, and 7.6 have two, from 4.1.

## Revisit when

The owner wants systems spread as wide as Sol’s pressed distances (Neptune at 36 star sizes), which needs systems further apart; or moon links matter enough that a planet should keep its old number of moons.
