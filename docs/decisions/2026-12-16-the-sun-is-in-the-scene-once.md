# The Sun is in the scene’s light once, as the key

## Context

The owner: “why is the xwing and the ships not have proper lighting and reflection? They look white without details”. The universe map lit everything in the Sun’s system with two lights for the one Sun. The key (`scene.js`’s `lights()`, `lighting.js`’s `lightAt`) comes from the star that lights the place, casts the ship’s shadow, is dimmed by a world across it and falls with distance; the map’s exposure is set by it (`filmTone.js`’s `exposureOf(KEY)`: a white face square to the key reads 0.84). Beside it stood a point light at the Sun, `sunLight` (`SUN_LIGHT`: `#ffd6a8`, 890 / 85^1.4 = 1.77, no decay, no shadow, to the heliopause), kept from the days the home sun stood at the ring’s middle and was the stations’ only light ([Earth is home, and the Sun an orbit off](2026-12-15-earth-is-home-and-the-sun-an-orbit-off.md)).

Together a sunward face took 4.12 in red where the exposure expects 2.35, orange, and every shadow the key cast was lit at 1.77 from the same side: shade could be no darker than 0.43 of light. The light’s reference ([a CPU path tracer](2026-12-16-a-cpu-path-tracer-is-the-lights-reference.md)) found the map’s ship path within 13 % of right, but on a stage with one star: the map itself was not that stage. Measured on the flown ships, High, software GL ([what landed](../superpowers/landed/universe/2026-12-16-the-sun-lights-a-ship-once.md)): the X-wing at `far-rim` 129 / 122 / 105 of 255 with both, 97 / 98 / 89 with the key alone; the Falcon 86 / 72 / 58 and 55 / 50 / 45.

## Decision

The point light is removed. A star is in the scene’s direct light once, as the key (and as the fill, where a second star is near). `scripts/ship-light-measure.mjs --check` fails when a second light of a star’s is on the flown ship.

Not chosen: giving the point light a shadow (two shadow maps for one Sun, and still twice its light); folding its 1.77 into the key (the exposure, the hull’s level, the worlds’ shares and the reference are all on a key of 2.35).

## Consequences

- Ships, stations and rocks in the Sun’s system are darker by the second light’s share and no longer orange, and their shadows are as dark as the sky’s own light leaves them. A ship parked behind a station is in its shadow. This changes how the owner’s stations read at home: it is the photoreal rule’s gain (one Sun, real shade), not a restyle, and the stations’ materials and the key are untouched.
- The exposure’s white is true in the Sun’s system: `hullSurface.js`’s `setHullLight` keeps the white it was handed (`ASTRA.exposure`), and the Star Destroyer’s paint is no longer lifted for a scene that was already three quarters over.
- Past `FULL.sun` (1.2 of Earth’s orbit) the key falls by the square to its floor, and the point light no longer holds the outer system at 1.77: the outer system is in the key’s dusk, as every other star’s is.
- `HomeRing.lean`’s `lit_kept` keeps its theorem and changes its words; `homeRing.test.js` holds the stations in the whole of the key.

## Revisit when

A picture from the desktop shows the home stations too dark to read at the exposure the key sets: then the answer is the exposure or the sky’s fill, measured against the reference, not a second Sun.
