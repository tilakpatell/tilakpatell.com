# The map’s camera stops down near a sun, and never opens up in shade

## Context

The owner, through the orchestrator (2026-12-15): “make sure everything follows space physics”. The real-galaxy lane moves home to Earth and lets the Sun’s light fall with the square of the distance, so a ship four of the Sun’s radii out stands in about 755 times home’s light, 9.6 stops over. The map’s exposure was held at one value everywhere, as Astra holds one ([the film](2026-12-14-the-map-is-shot-on-film.md): `METER.follow` nought, `METER.down` 1.5), so under a square law a hull near the Sun is drawn pure white. Capping the light at a few stops over home would keep the picture but break the physics the owner asked for.

## Decision

The meter in `src/lib/three/filmTone.js` follows the key one way. `METER.followDown` is 1: a key over its full strength stops the camera down stop for stop, to `METER.down`, now ten stops, as a camera metered on what is sunlit does, so a sunlit face near a sun is drawn as a sunlit face at home. `METER.followUp` stays nought: a key under full (a world’s shadow, an eclipse, the far side of a system) does not open the camera, so the picture never pumps in shade and shade stays black, as in photographs taken in space. The light is not capped: past ten stops, what is still over the film’s white is the shoulder’s and the glare’s (`glareLine`). Rise and fall are eased as before.

## Consequences

- At home’s light the key is at full and nothing changes; only `src/components/universe/scene.js` calls `meteredExposure`.
- Near a sun the lens’s glare line moves with the exposure, so the sun’s disc and specular glints glare and lit paint does not.
- `proofs/Proofs/FilmTone.lean`’s `stops_bounds` is stated for any share, so it holds for both.

## Revisit when

The far reaches of a system, under a square law, are seen to be lost in the dark on a real chip: then `METER.followUp` is raised, with a measurement.
