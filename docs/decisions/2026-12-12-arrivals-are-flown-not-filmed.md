# Hogwarts’ arrivals are flown in the world, not filmed

## Context

Codex’s draft (#1963) brought the factory Falcon into Hogwarts as two finished H.264 films, a smooth landing and a crash, drawn from the world ahead and played in a video element while the page loaded. The owner, 2026-12-12, on watching them: “The crash is wrong and not even natural it has to be natural as we're falling and also the ship is backwards lol”, and “the heating animation is wrong and stuff make it less of a film and more so the ship in the universe entering the world then crashing.” The films’ flights were keyframed curves, the crash’s bounce among them; the arrival Falcon’s model has its nose on +z where the films flew it nose −z; the films opened on a burn of their own, not the one the map draws as its ship dives.

## Decision

No arrival films. The map’s own ship dives into the air through the map’s own burn and cloud; a hot entry into Hogwarts is a rough dive (`entry.js`’s `LIVE_CRASH`, `roughFx`) handed on as a crash. The overlay holds the cloud’s colour over the page while the world prepares (`landingHold.js`), and Hogwarts brings the ship down in its own scene: a crash stepped as a falling body (drag, failing lift, a wing dropping, the strike on its lowest point, a bounce, a plough and a slew), a smooth landing flown onto the pitch. The model is turned half round.

## Consequences

- The fall, the strike and the slide come out of the step, not keyframes, and the tests hold what makes them natural: falling till the strike, two contacts, a plough over 50 m, slewing, at rest flat, clear of the pitch and short of the lake.
- What is seen is the world drawn live at the visitor’s own tier, and the walk begins where the camera ends.
- The two films (about 14 MB), `arrivalFilm.js`, the films’ flights and `scripts/arrival-film.mjs` are gone.
- The landing is drawn on the visitor’s device: a slow one draws it slowly, where a film would have played at its rate. It is a few puffs, a ribbon and one model on the world it was loading anyway.
- Only the factory Falcon comes down so; any other ship into Hogwarts has the way cover, and its scripted entry cutscene no longer plays there.

## Revisit when

Another ship, or another world, is to come down in its own scene, or a slow device cannot draw the landing smoothly.
