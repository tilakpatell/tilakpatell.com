# Earth is home, and the Sun an orbit off at its true size

## Context

The owner, 2026-12-14: “Put the home system things around our solar system earth etc”, and the placement table approved the same day ([the design](../superpowers/specs/2026-12-14-the-map-is-the-real-milky-way-design.md), [the plan](../superpowers/plans/2026-12-14-the-home-system-is-the-solar-system.md)). The six stations went round a made-up home sun at the map's middle, 1,437 across on the system law, with Earth (`travel`) one of its worlds out on a ring of its own. Step 1 named home apart from the Sun (`HOME_AT`, `BELT.at`) with nothing moved.

## Decision

Home stays the map's origin for good, and Earth stands there, held: `layout.js` lays `travel` at `HOME_AT`, and the stations' ring, the belt and the system's edge keep their sizes in the old ring's unit (110, `RING_UNIT`: the ring 286, 3.3 of Earth's radii), so nothing a station, a lane or a save reads moves. The Sun goes out to Earth's orbit, `[-orbitOf(1), 0, 0]`, at the law's size (`starRadius(1)`), and the Moon's constants (`MOON`) are its body and orbit on the same law, not drawn until its measured maps are in.

- **Light.** The Sun lights its whole system: `lighting.js`'s reach is the heliopause's, whole to 1.2 of Earth's orbit, so home is fully lit. The map's own light (`SUN_LIGHT`, `scene.js`'s `sunLight`) comes from the Sun and is whole through its system, as the key is, to the heliopause, at the strength the home sun's light gave the ring (890 / 85^1.4). By the square law it would light a ship four of the Sun's radii out 750 times brighter than home, white in the first picture taken.
- **The ring, round Earth.** What the ring is laid clear of (`RING_CLEAR`, 242) is now room round Earth: past all Earth reaches by half again, and the ring with a reach and a park inside the Moon by more than 100. `HomeRing.lean` restates its theorems so (`moon_clear`, `ring_numbers` with Earth's, the Moon's and the Sun's bounds, `lit_kept` in place of `lit_same`); `hill_apart` weighs the stations against Earth.
- **Generated space.** A keep-out of 8,000 round the Sun (`keepOuts.js`'s `SUN_KEEP`, as home's) holds a generated system or field off it. It costs sector `E:-1,0` 23 things and 2 fields that lay inside it; no system, planet, moon, station or wonder moved, so every saved link to a generated system still opens what it did (`links.test.js` says why its fixture was taken again).
- **Far off.** The Sun's row in `landmarks.js` is never drawn wider than its true size from home and hands over inside the far plane as the Maw does.
- **Kept as they were**, each in the code with its why: the drive keeps the room round the ring's middle; the autopilot goes round Earth as wide as it went round the home sun (`ship.js`'s `berth`); a pocket's star is the nearest only inside its pocket; Earthside's beacon stays where it was laid; Earth has no lane ramp; Halcyon's reserved system keeps its number; the arrival's opening shot is framed on home's middle.

## Consequences

- The belt still rings home, 150,000 from the Sun it should go round, until the sun and belt lane rebuilds it as the main belt; Aurelia, Glacia and the Wanderer still ring home until each goes to its host.
- Past the Solar System the Sun is still drawn at its size from home, not a point; the other planets and the Moon are constants, not bodies.
- The star field lane moves the sky's eye to `pcOf(ship, SUN.at)`.

## Revisited

- 2026-12-15, on the owner's “make sure everything follows space physics” (the orchestrator's ruling): the Sun's light and its key go by the square of the true distance all the way in, whole at Earth's orbit (`FULL.sun`) and up to `SUN_MOST` at its face; the white ship was the exposure's, not the law's, and the one-picture lane's meter (`lib/three/filmTone.js`'s `METER`) stops the camera down for a key over home's.

## Revisit when

- The main belt is built: the belt leaves home and `belt_clear` goes with it.
- The custom worlds go to their hosts, or the Moon is drawn: its body is checked against the ring as `moon_clear` says.
