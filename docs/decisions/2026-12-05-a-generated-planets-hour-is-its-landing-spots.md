# A generated planet’s hour is its landing spot’s

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/expanse/flight/{skyLook,sky,star,dome,scene,weather}.js`

## Context

The owner asked for the quality of the sky. Standing in a generated planet’s flight (`/fly/e:…`), the sky was the weakest picture on the site: two colours, a flat sheet of cloud, a moon that was a disc of one colour, rings drawn with a sine, no sun at all, no night, and a dark band along the horizon where the fogged ground met the dome. The lanes’ design (`superpowers/specs/2026-12-05-worlds-space-sky-free-roam-design.md`, lane S2) asks for a sun, clouds with depth, a night with stars, moons and rings, and a sky that agrees with the planet’s air, weather and star.

A night needs an hour, and the flight had none. Three ways to give it one were weighed.

- **A clock that runs.** The light, the fog and the dome’s colours would all move every frame, and two pilots in one room would have to agree on the time.
- **The hour of the dive.** The universe knows where the star stood when you came down, but a plain link to `/fly/e:…` does not, and the body turns under you in orbit.
- **The hour of the spot.** The planet’s noon is one place on its sphere, from its seed. The sun’s height where you fly is the angle between that place and the chart’s middle.

## Decision

- **The hour is the spot’s and does not move** (`skyLook.js`: `noonOf`, `sunOver`, `hourOf`). Everyone on one chart sees one sun. Come down on the far side and it is night. A rogue world has no star and no day. A cloud deck keeps the light it had.
- **The sky is numbers first** (`skyLook.js`’s `skyLookOf`, pure): the air’s two colours by day, at dusk and at night, the sun’s colour and size from its system’s star (`star.js`), the clouds’ cover and colours from the weather, how many stars show, and the light and fog the scene takes. `sky.js` draws them; `scene.js` keeps the wiring.
- **The horizon is the fog’s.** The house look fogs the far ground toward its own sky function, after the tone map, in the numbers the screen shows. The dome draws that function first, in those numbers, and hands the house the same two colours (`createSky(…).air`). Everything else the dome adds is nothing at the horizon.
- **The night is lit by what the ground gives back.** Its light is 0.05 over the ground’s brightness, held between 0.2 and the day’s 1.7, so basalt and snow can both be walked by.
- **The fifty roster planets and the named worlds are as they were**: the old dome (`dome.js`, string for string, `fixtures/skyDome.json`), the old light and the old fog. Only a spec with a `sky` of its own takes the new one.

## Consequences

- One draw call for the dome, as before; no new texture. Nothing changes after the first frame but one clock uniform.
- About half of all landings are by night or near it. A lava world’s night is close to black but for its glow.
- The falling snow, rain, sand and ash are dimmed by the hour (`weather.js`’s `fallColour`); what glows of itself is not.
- From orbit the planet turns and its lit side is the universe’s; the ground’s noon is the planet’s own. The two are not the same place.
- An occurrence’s tint still eases the dome’s two colours and the fog’s; with the house’s fog mix lowered while it plays, as before.

## Revisit when

- The dive hands over where the star stood (a fourth number in `?at=`), so the ground’s hour is the one seen from orbit.
- The flight moves to the node renderer or draws through a post chain: the dome’s and the house’s numbers are the screen’s only while the flight draws straight to the canvas.
- The owner wants time to pass on the ground.
