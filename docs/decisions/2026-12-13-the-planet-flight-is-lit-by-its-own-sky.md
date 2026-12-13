# The planet flight is lit by its own sky, shadowed near the ship and by its own land, and metered for snow

## Context

The high-definition audit (`../research/2026-12-13-high-definition-audit.md`) photographed `/fly` over Hoth at High: blown-out white ice with no form, no shadow anywhere, the ship and the landmarks floating over the ground with nothing under them. In the code the flight turned the renderer’s shadow maps off on entry (`module.js`), lit everything by one sun and a hemisphere sky light, had no environment, and kept the house exposure whatever the ground’s albedo. Its look said “no bloom, as nothing burns brighter than the snow”.

The ground is streamed, endless and kilometres wide; the sun never moves while a planet is flown (the fifty’s is fixed, a generated planet’s is its spot’s hour). Choices weighed:

- shadows over the land from a shadow map (cascades over kilometres, a frame’s cost and acne under a low sun), or the land’s own shade from its heights, baked in the terrain worker as each leaf is made;
- the sky light kept with the environment added on top (the ambient doubled), or the environment in its place, its strength measured off the dome so a face turned up takes what the sky light gave it;
- the exposure fixed, or metered off the ground’s albedo, as a camera meters snow.

## Decision

- **The land shades itself.** On High and Ultra the worker bakes, per vertex, how much of the sun reaches it past the land toward the sun and how much of the sky it sees (`horizon.js`), from the planet’s field, so neighbouring leaves agree exactly; the ground’s material takes the sun’s and the sky’s light by them (`flightShade.js`).
- **One shadow map, round the ship.** A square in the sun’s frame, centred a little ahead of the ship, snapped to its texels, reaching down the sun’s ray to the ground (`lightRules.js`’s `shadowPlan`, `shadowReach`): the ship, the clutter, the wonders and the landmarks cast; the ground receives, fading out at the square’s edge. High and Ultra, never by touch; Mid and Low have no shadow map, as before. Shed before sharpness by a two-rung ladder, and by the runtime pace’s first step.
- **The sky is the light.** On High and Ultra the planet’s own dome (a generated planet’s without its sun’s disc, the fifty’s gradient) is baked into `scene.environment` (`lib/three/skyEnv`) in the sky light’s place, measured so a face turned up takes what the sky light gave it, up to a gain of 2; a near-black dome (Mustafar’s) gives what it can and the sky light keeps the rest, or its red would flood everything (`envShare`); baked once, and again only when an occurrence tints the sky.
- **The meter.** On every tier the house exposure is lowered where the ground is bright enough to clip: the light on a face turned 20° toward the sun, times the palette’s albedo, held at the key (`exposureFor`, proved in `proofs/Proofs/FlightLight.lean`). It never raises the exposure: dark worlds stay dark.
- **No bloom.** The flight draws straight to the canvas, with no chain; a lava world’s glow is at white’s edge, not past it; snow is held under the tone map’s shoulder. Said in `look.js`.

## Consequences

High and Ultra draw the scene’s casters once more into a 2,048 or 4,096 map each frame, and every lit material samples the environment; the worker spends about 10 ms more a leaf (against 9 ms for the leaf itself). The horizon is decided at the start by the tier and kept if the pace lowers it. Seen in software GL only: frame times on a real chip are owed (`scripts/perf-probe.mjs`).

## Revisit when

Frame times on a real chip say the shadow map or the environment costs more than the plan allows on High; or the sun starts to move over a flight (the horizon bake would then be owed again as it moves); or a planet gets something truly brighter than white, when the flight would go on the runtime’s chain and bloom it.
