# A planet dived into from the universe has its noon where its star stood

## Context

[A generated planet’s hour is its landing spot’s](2026-12-05-a-generated-planets-hour-is-its-landing-spots.md) gave each generated planet one seeded noon, so everyone on a chart saw one sun. From orbit, though, the planet’s lit side is the universe’s: a pilot who dove into the day side could come down at night. That entry said to revisit it once the dive hands over where the star stood, “a fourth number in `?at=`”. One number can’t name a place on a sphere, so it takes two: the noon’s latitude and longitude.

## Decision

- **The dive names its noon.** At the hand-off, `universe/landing/sceneLanding.js` takes the way from the planet’s middle to its star into the body’s own frame, as it does the spot. The flight’s face (`expanse/shared/flight.js`’s `route`) writes it as the spot under the sun: `?at=<lat>,<lon>,<bearing>,<noon lat>,<noon lon>` (`lib/land/flight/spot.js`).
- **The flight stands its sun there.** `lib/land/flight/arrival.js`’s `landingOf` puts the noon on the spec (`round.noon`), and `expanse/flight/skyLook.js`’s `noonOf` takes it ahead of the seeded one. The hour still doesn’t move once you’re down.
- **A plain link is as it was.** With no noon in `?at=` (a typed link, a saved one, an older build’s), the planet’s seeded noon stands. A rogue world has no star, so its dive names none.

## Consequences

- The day side seen from orbit is the day side you land on, and the night side is night.
- Two pilots on one chart who dove at different times can see two suns: the room is named by the chart, not the hour. A link shared from a dive carries its noon, so whoever follows it sees the same sky.
- The noon is fixed as you dive. The planet goes on turning in the universe, and the ground doesn’t.
- A moon’s noon is its star’s, not its planet’s, which is right for its daylight. Its planet still doesn’t hang overhead.

## Revisit when

- Pilots together want one sun: the room would carry its noon, the first pilot’s, to the others.
- The owner wants time to pass on the ground: the noon would turn from where the dive saw it.
