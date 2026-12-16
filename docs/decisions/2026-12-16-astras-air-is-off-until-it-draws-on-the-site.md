# Astra's `air` is off until it draws on the site's own route

## Context

#3023 (2026-12-16, morning) made the site's switches reach Astra for the first time, so from then every hosted planet a visitor flew drew `plants`, `sea-optics`, `air` and `clouds` (and `weather` from #3031). In the afternoon the Rick and Morty lane, then the Astra coordinator, opened `/#/fly/e:1,0:0:3` on the site (vite, Chromium with SwiftShader WebGL2, "Load the 3D", stage "Drawn") and saw Astra's whole frame, ground and sky, drawn black, only the site's ship and traffic lit; the ground up close lane had seen the same earlier. Bisected by the switch list in `src/lib/space/astraSwitches.js` on the same route: none, a hazy desert world; `air` alone, black; main's list, black; main's list without `air`, ground, sky, cloud and haze; #3042's list (`relief`, `dunes`, `cover` added) without `air`, the same. No error in the console. Astra's own proof pages draw `air` in software GL, so the fault is in how the site's hosted flight meets it, and nothing showed it would not be the same on a graphics chip; no picture of the live route had been drawn on one.

## Decision

`air` is taken out of `ELEVATE` in `src/lib/space/astraSwitches.js` and stays out until the air lane has found the cause, fixed it behind the switch and shown the site's own route drawing with it (the world generation checklist's line 12), and, if the fault was software only, a picture on the owner's graphics chip says so. The clouds keep Astra's baseline air for their light. Landed alone, ahead of the trains.

## Consequences

- Every hosted planet draws its ground and sky again in the site's flight, with Astra's baseline air (the morning's picture before #3023, with plants, sea optics, clouds and weather on).
- The lifted air (its scattering tables, haze and twilight) is not seen by visitors until it is fixed; the air lane's work behind it (#3033, #3097) is held to the same line before `air` comes back.
- `src/lib/land/flight/fixtures/expanse.json` is made again: a world's Rayleigh colour in the site's profile follows the switch.

## Revisit when

The air lane shows `/#/fly/<world>` drawing with `air` on, on the site's own route, ground and sky lit, and a picture on a graphics chip agrees.
