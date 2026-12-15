# Nothing floats on a generated planet, and nothing is passed through

## Context

The owner, 2026-12-15: “in the generated worlds there should be no random floating or phase through things”. On main every placed thing on a generated planet's ground stood at its middle's height, so on a slope its downhill side hung in the air (a 4.7 m rock on the steepest ground allowed, 0.7 m a metre, hung 3.3 m). Two kinds of wonder floated by design on every world, the floating isle (an upturned rock spire 120 to 380 m up) and the drifting light. The walker went round nothing but its own parked ship, and the ship's crash read the bare ground only, so trees, rocks, standing stones and fallen columns were walked and flown through. The route lane is moving the ground to Astra's renderer, whose CPU height will be the ground's.

## Decision

Everything placed stands by one rule, `src/lib/land/flight/seat.js`'s `seatOn(heightAt, x, z, r)`: on the lowest ground its footprint covers (its middle and its rim, a point every 3 m), deeper by what a slope can hide between those points. Heights are read only through the `heightAt` handed in, so the rule moves to Astra's height unchanged. A world with ground has no floating kind: only a gas giant's deck has isles and lights, as cloud and beacons in it. Everything standing has a solid: the walker goes round the clutter's bodies (`groundCore.js`'s `solidsNear`) and the wonders' (`wonderScene.js`'s `solidsAt`); the ship crashes into, and is never let down onto, what stands on the ground (`topUnder`).

## Consequences

- A rock, a tree, a tower or a wonder is buried a little on its high side rather than hanging on its low one.
- A world's floating or glowing touch now stands as an arch or a crystal grove.
- `src/lib/land/flight/seat.test.js` puts every clutter kind and every standing wonder on flat, steep, ridged and rolling ground and fails if any foot is above the ground under it, or if a standing kind has nothing to hit; `scripts/ground-seat-check.mjs` reads every placed thing a planet draws in a browser.

## Revisit when

The ground is drawn by Astra: its CPU height is handed to `seatOn` in place of the leaves'; or a floating thing is wanted with a cause that holds it up (a tether, a beam), which would be a kind of its own.
