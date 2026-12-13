# The home stations go round the sun 2.6 of its radius out, past where its glow fades

## Context

The owner, 2026-12-12: “make it so the home sector is further from the sun and use lean proofs and proper galaxy logic.” The six stations went round the home sun 1.87 of its radius out (`layout.js`’s `RING`, 140 × `SUN_SCALE`, 205), a ring held only by being past the corona’s brightest light (1.8 radii) and no further than kept the stations big across the gaps between them ([the home sun’s growth](2026-12-09-the-home-sun-out-sizes-every-world-again.md)). Their nearest side was 168 from the sun’s middle, 25 past its hot zone (`starHeat.js`, 1.3 radii) and inside the corona’s glow, which `sun.js` draws whole out to 0.55 of its reach of four radii (2.2) before it fades.

## Decision

The ring is `RING_OUT` of the sun’s radius out, by a rule, not a number: every station’s whole reach, its landing bay and a ship parked off it on the sun’s side are out past where the corona starts to fade. With the biggest reach (Home’s, 36.96) and a park’s gap (`ship.js`’s `PARK`, 4), that is 2.57 radii; `RING_OUT` is 2.6, the next tenth, so the ring is 286. `HOME_OUT`, the ring’s growth (39 / 28, 1.39), moves the belt out with it (383 to 545, its rocks sown `HOME_OUT²` more so it is as thick; its height as it was) and the system’s edge (`HOME_RADIUS`, 487 to 678), and the sun light’s reach; its strength already followed the ring. Everything that reads `HOME_RADIUS` (the edge the overview frames, the ceiling’s line, the chart, the home beacons, traffic, the phone out past the edge) moves with it.

What it keeps is proved over the reals in `proofs/Proofs/HomeRing.lean` and held on the real constants by `homeRing.test.js`: the ring clears the glow and the hot zone by the triangle inequality (`ring_clear`, `ring_numbers`); the belt clears the ring by a reach again (`belt_clear`); six evenly round a ring are its radius apart, past two reaches (`chord_six`, `spaced`); two stations’ Hill spheres, for bodies of the sun’s density, never meet at any ring while a station is under half the sun across (`hill_apart`); by Kepler’s 3/2 the year grows `HOME_OUT^1.5`, 25 to 42 minutes, and the stations go round slower, 0.85 to 0.72 a second (`ring_year`, `ring_slower`); and the sun light, grown as the ring to the 1.4, lights them as before (`lit_same`).

## Consequences

- The sun no longer glows over the stations; a station seen from the next one along is smaller: across the gap a station is 0.11 to 0.13 of it (0.16 to 0.18 before), and from parked at one the next looks 0.65 of the ship (0.87). `scale.test.js`’s floors were lowered to these, with the reason beside them.
- The arrival’s shot takes the sun smaller on an open part narrower than 0.9 of its height (`arrival/parks.js`’s `narrow`), so the wider ring stays whole across a phone held upright, the only screen it did not fit; phones keep to the Classic site in any case.
- Three fixtures were taken again, and only the parts the ring moves: the lanes about a station or a ship parked by the ring (`lanes-level.json`), the home traffic (`traffic-core.json`), the four home beacons and the three ramps that face them (`__fixtures__/nodes.json`).
- The overview stands further back to frame the wider system, past where `farStars.js` drew the stations (`STATION_REAL`, 2,500 from the camera): it is 3,250 × `HOME_OUT` (4,530), which also takes in a tablet held upright, whose overview (3,040 off before, 4,220 now) had drawn the ring bare of stations on `main` too. `homeRing.test.js` holds it for a desktop, a wide screen, a tablet either way up.
- The belt holds 1.94 times the rocks (about 2,140 drawn on a desktop, 1,100 before), in the same instanced draws.

## Revisit when

- The stations grow (`HOME_SCALE`) or the corona’s reach changes: the rule sets a new `RING_OUT`, and the tests say which way.
- The owner finds the stations too small across the wider ring: grow them, not the ring back in.
