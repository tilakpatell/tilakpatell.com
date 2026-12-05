# Planets stand a whole reach apart, and the fingerprint is taken again

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/expanse/gen/systems.js` (`planetsOf`, `systemReach`, `systemClaim`, `WIDE_MAX`), `gen/extras/systems.js` (`fieldsOf`), `gen/stations.js`, `gen/fixtures/fingerprint.json`, `expanse/shared/links.test.js`, `expanse/scene/expanse.js` (`MOST_REACH`)

## Context

The generator laid a system's planets two of the bigger neighbour's radii and 40 to 400 apart, and then gave each planet moons out to 4.4 of its radii, a giant's out to 6.4, and rings. So a planet went round inside its neighbour's moons: in three sectors, 1,047 of 2,364 neighbouring pairs, in 546 of 823 systems. With different years the two come level again and again, and one passes through the other's moons, or a ship parked at one of them.

Nothing short of moving something a live link names mends it. Keeping step, as sibling moons do (`moonLanes.js`), needs the two a set angle apart, and a planet's place on its orbit is the fingerprint's. One rate of turn for a whole system is against orbit speed by distance. Pulling the moons in fits about half the pairs.

The rule stood that an id resolves to the place it did, and the middle layer's fingerprint was “written once, never rewritten”. The owner was asked, with the numbers, and said yes.

## Decision

- **A planet stands its whole reach, and its neighbour's, and the same 40 to 400, clear of the one inside it** (never closer than the old law set two bare planets). Its reach is its body's, its rings' and its moons'. Every draw is made in the order it always was, so a planet's name, kind, colour, size, moons and rings are as they were, it is on the same line out from its star at the same height, and a system has the planets it had: only how far out each goes round changed, and with it its year.
- **Each planet keeps its `slot`**, the orbit the old law gave it, and **a system keeps its `claim`**, its reach by those slots. The generator places everything round a system by the claim: a system beside a hand-made place, the lattice's things, the sector's lists, its gargantuan, its comets and its station. So none of those moved. `reach` is the truth, for the drawing and the universe's own reading of what is in a system.
- **A system's field goes out with it**, to the same share of its reach it stood at of its claim, or a planet would plough through it; where there is no room that far out it stays where it was. None is lost and none renumbered.
- **Three things keep the old law whole**: the three systems the flight's roster flies (its thirteen planets are held byte for byte), and the Core's own sector, `E:0,0`, whose systems stand among the hand-made places and clear of the arrival's line of sight by the reach they had.
- **No system is wider than `WIDE_MAX`** (6,500): one that would be is drawn in towards its slots by one share, just enough. The scene builds by that (`MOST_REACH` 8,000 to 9,500).
- **The fingerprint and the links' digests were taken again, once, on purpose**: `fixtures/fingerprint.json` (24 of its 25 sectors), and in `links.test.js` the `planets` and `extras` digests of every sector but the Core's. No count moved, and its `systems`, `moons`, `stations`, `things` and `wonders` digests are main's still.

## Consequences

- No planet passes through a neighbour's moons or rings, but in the kept systems, and in the few (under one in a hundred) drawn in to `WIDE_MAX`.
- A link to a generated planet past its system's first, or to a moon of one, or to a field or a rig on one, opens further out from its star than it did, on the same bearing. A link to a system, a station, a thing, a wonder, a comet, a gargantuan or any list row but a field's opens where it did.
- A system is wider: its reach at the median 1,750 to 2,400, the widest 3,400 to 6,500. Two systems are never under about 6,100 apart, so the widest two can overlap as spheres: 26 pairs in four sectors (about a thousand systems).
- A system's belt has room between its planets now: in the Rime's sector 192 of its 263 belts lie between two planets, where 74 did.
- About twenty of a sector's 7,950 lattice things now lie where a planet passes, kept for their links; and three fields in 281 lie inside a neighbour's wider reach.
- Whoever changes `planetsOf` again takes the fingerprint and those two digests again, with a reason as plain as this one.
