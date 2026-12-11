# The map never shows the ship’s stand-in in its model’s place

## Context

The ship you fly is built in code at once (its stand-in) and its own model, a file of up to 2 MB, is mounted over it when it has come and its shaders are made (`src/components/universe/shipDress.js`). The map’s loading screen waits for that model ten seconds at most (`scene.js`’s `shipBy`); a slower network brought the map up on the stand-in, and the model came in over it a few seconds later under a soft flare (`shipSwap.js`’s `swapFlare`). The owner, 2026-12-11: “when rendering the map sometimes the not fully rendered ship comes first and then the rendered actual correct version a few seconds later.”

## Decision

The stand-in is veiled while its model is coming (`shipSwap.js`’s `veilShip`): the ship’s pivot is hidden, and with it its parts and its plumes, till the model is mounted, or till none is coming (a garage build, a load that failed), when the stand-in is the ship. Only a model twenty seconds late (`VEIL_MS`, twice the loading screen’s own wait) lets the stand-in show, so a bad network never leaves the map with no ship. A ship that comes onto a map already seen a while comes in under the same soft flare the swap had.

## Consequences

- On a slow network the map can come up with no ship for the seconds between the loading screen’s ten and the model’s coming; the ship then appears under the flare rather than changing its shape on screen.
- Everything else the ship does goes on while it is veiled (its flight, its sounds, the camera on it); only its drawing waits. The exhaust lights nothing on a hidden pivot, so no flame burns from an empty space.
- The cutscene’s worker and the planet flight are unchanged: the worker never swaps a hull on screen already, and the planet flight waits for its own.
- `scripts/ship-load-check.mjs` reads a new mark, `universe:ship-shown`, made only when the stand-in is shown after all.

## Revisit when

The ship’s models are small enough to come inside the loading screen’s wait on any network the site supports, when the veil and its fallback can go; or a visitor reports a map with no ship on it for long.
