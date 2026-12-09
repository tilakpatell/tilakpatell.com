# The home sun out-sizes every world again, the home system grown about it

**Date:** 2026-12-09 · **Status:** accepted · **Where:** `src/components/universe/{scale,layout,universes,stations,ship,lanes,phone,scene,systems}.js`, `src/components/universe/arrival/parks.js`, `src/components/universe/scale.test.js`

## Context

When the worlds grew half again ([a sun out-sizes the worlds it lights](2026-12-08-a-sun-out-sizes-the-worlds-it-lights.md)), the home sun stayed at 75: the stations’ ring was 140 from it, its corona wants the ring 1.8 of its radius out, and the ship’s ceiling was 100, 20 over it. The biggest world is 88.2, so the home sun was the one star smaller than a world. The owner, 2026-12-09: “if the home sun needs to be bigger than make it bigger and spread out the other worlds”.

Every rule the sun was held by is a ratio to something else in the home system: the ring 1.8 of its radius, the ceiling 20 over it, 3.5 times the biggest station, a station seen from the parked eye 0.85 of the ship, the stations’ gaps against their size (`scale.test.js`). Growing the sun alone breaks them all at once. Growing everything about it by the same factor keeps them all.

## Decision

- **The home sun is 110**, a fifth past the biggest world (88.2 × 1.2 = 105.8, rounded up), as every other star stands to the worlds it lights. `scale.test.js` holds it there again.
- **The whole home system grows about it by the same factor**, `scale.js`’s `SUN_SCALE` (110 / 75): the stations’ ring (140 to 205), the stations themselves (12.6 to 18.5 across: `universes.js` writes the factor out, having no imports, and `stations.js`’s detail follows), the belt’s band and height, the system’s edge (332 to 487), the ceiling (100 to 147), the big ships’ high lanes (105–135 to 154–198), the phone’s place past the belt, the sun’s light’s reach and the overview’s height.
- **What is the ship’s own is not grown**: the room the drive opens over (`ship.js`’s `HOME_RAMP`, 300) and the room by a station’s door (8). The way the drive opens is about how the ship slows, not how big the system is.
- **The belt keeps its density**: it sows `SUN_SCALE` squared more rocks across the wider band (1,103 where it was 513), as `ROCK_SCALE` sowed the square of it fewer.
- **The arrival’s crossing stays the same way off the ship** (`arrival/parks.js`’s `lane.at` divided by `SUN_SCALE`): the park backs off with the bigger sun, so the freighter crossing in front is as big and as quick as it was, the home system further behind it.

## Consequences

- The stations go round on a ring half again as wide, by the same Kepler law: a year of 25.4 minutes (14.3 before), at 0.85 of a unit a second (a unit before). A station’s card says “210 out … a year of 25 minutes”.
- A hop to the next station takes 9.3 s at most (9.1 before), and to the one across the sun 17.2 s (16.5): the drive opens further on the longer way, so the bigger system is crossed in nearly the same time. The bar for the hop across is 18 s, not 17.
- Super speed still kicks in by eight seconds weaving out to Invincible, as before.
- The arrival park is about 1,350 off on a desktop and 2,230 on a phone held upright (920 and 1,520 before).
- The four home beacons sit past the wider edge, 727 out (572 before), and the express ramps that face them (the gate’s, the Curve’s portal’s, the Maw’s) turned a little with them (`__fixtures__/nodes.json`, ids kept). The generated core sector’s four beacons are those same four, so its fingerprint was taken again (`expanse/gen/fixtures/fingerprint.json`); every generated system and its id is as it was. The lanes laid about the stations and the three level ships parked inside the home system were taken again (`fixtures/lanes-level.json`), and so was the home traffic’s recording (`fixtures/traffic-core.json`): the same ships drawn in the same order, flying further out.
- What the growth keeps is proved in Lean (`proofs/Proofs/Home.lean`: every share and past-so-many rule, the ceiling’s room, the crossing’s way off the ship, the belt’s thickness, and the slower year by the same law), and the debris ring’s frame round-trips exactly (`proofs/Proofs/Rocks.lean`), by `docs/health/RULES.md`’s “Maths is proved in Lean”.
- Nothing past the home system moved: the worlds stand round their own stars in deep space, 238,000 or more away, and every deep-space rule held without a change.

## Revisit when

- The worlds grow again: the home sun grows with `SUN_SCALE`, and the home system with it.
- The ship’s ceiling is to be lower than 147, or the high lanes are to come down, so the home system can’t grow about a bigger sun.
- A world comes to go round the home sun.
