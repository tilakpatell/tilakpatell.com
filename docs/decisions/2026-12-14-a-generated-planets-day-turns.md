# A generated planet’s day turns as it is flown

## Context

The owner’s photoreal list (2026-12-14, [the decision](2026-12-14-the-universe-is-photoreal.md)) asks for “a sun and sky that move through the day, with morning haze, harsh noon, warm dusks and lit nights”. The flight’s hour was fixed: a planet’s noon is one spot on it, the sun’s height where you fly is the angle to it (`skyLook.js`), and it never moved. Two things were built on that. The sky, the lights, the fog and the meter were made once from one look. And the land’s shade from the sun was baked a vertex in the terrain worker for that one sun (`horizon.js`, about 10 ms a leaf), so a sun that moved left every leaf wrong.

Baking the leaves again as the sun goes was weighed: about 300 leaves at 20 ms each for every few degrees, in the workers the ground streams through, and no way yet to ask a shown leaf again without making its mesh again.

## Decision

The spot under the sun goes round the planet’s pole once a day (`skyLook.js`’s `noonAt`), from the hour the visit found, so a dive still lands at the hour seen from orbit. A day is 48 minutes for a planet that turns once in an earth’s day (the modern open-world games’ own), longer for a slow turner by its `spin`, between 24 minutes and two hours. A world locked to its star, a rogue and the authored fifty keep their hour.

The sky is asked again each time the sun has moved 0.086° (`module.js`’s `DAY_STEP`, under a second), and what was made from the look takes the new one in place: the dome’s uniforms, the sun’s and the sky’s light, the fog’s sky and its reach, the shadow map’s frame, the weather’s base (`scene.js`’s `relook`).

The land keeps its horizon, not its shade: the angle of the ground against the sky toward the two ways the sun is low in, its rising and its setting (`sunWays`), a byte each, and the shader sets the sun’s own height against the two, shared by which way the sun stands nearer (`flightShade.js`). Nothing is baked again. High in the sky the land seldom stands in the sun’s way, so two ways are enough. The moons’ light at night is not held by that horizon.

The exposure opens as the light falls, as a camera’s would within limits: the meter’s exposure times (noon’s light / now’s)^0.5, between 1 and 1.35, eased over 1.5 s (`lightRules.js`’s `adaptOf`, `easeTo`). Bright ground is still held under the key.

## Consequences

- Dusk and night are reached by waiting, and a shadow moves as you watch. An authored planet’s leaf is baked as before.
- Between its rising and its setting the sun’s way is neither of the two kept: a ridge to the north or south of a high sun is shaded by the nearer way’s horizon, which is close at noon (the sun is over most horizons) and least right at mid-morning under a steep wall.
- The hour is each visit’s own clock: two pilots on one planet who arrived at different moments see different suns, and back in orbit the planet is lit as the map has it. A shared clock is owed with the map’s.
- A leaf’s light is three bytes a vertex where it was two. The dome’s environment is baked again as the colours change, at most once every three seconds.
- An event that holds the sky restores the hour it found; the next look, under a second later, puts the hour right.
- Settlements’ lamps at night and a morning’s low haze are not in this: the first is with the lit models, the second with the weather.
- Proved in `proofs/Proofs/FlightDay.lean`. Seen in software GL only.

## Revisit when

A leaf can be asked again without its mesh (then the horizon can be read toward the sun’s own way), or the map gives planets a shared clock.
