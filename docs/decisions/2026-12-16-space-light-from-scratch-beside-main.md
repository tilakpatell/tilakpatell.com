# Space light from scratch, drawn beside main’s, to keep the better

## Context

The owner, 2026-12-16: the space picture is not acceptable; rip the current work apart, build it from scratch as well as adding to it, compare the two and take the best. `docs/health/GRAPHICS.md` (“Light”) asks for light only from the scene and forbids a black environment and a fill with no source. Main’s space light meets the owner’s brightness ask with a raised sky level (`skyLevel.js`’s floor, #2911) and a fill with no source (`liveryCore.js`’s `HULL_FILL`, #2933), and its environment lights reflections only (`spaceLight.js`’s `uSlEnvDiffuse` 0) with no star in it.

## Decision

The map draws one of two space lights (`lightMode.js`), chosen by the address: main’s, or, with `?light=scratch`, one built from what is in the scene alone. That one lights the shade by the captured sky (the environment’s diffuse on), keeps the sky off the probe so it is counted once (the probe carries the near worlds’ light), has no floor and no hull fill, and paints the key’s star into the environment as a small bright disc, so a plate can catch it. Both are drawn on the owner’s GPU at the same poses, and the better one becomes the only one.

## Consequences

Nothing changes for a visitor until the comparison is made: without `?light` the map is main’s. The from-scratch light is darker far from home (the sky there is dim) and brighter in the band, a nebula or a world’s light; whether exposure or a stated exception carries the far rim is the orchestrator’s ruling, asked on #2900.

## Revisit when

The comparison is shot: keep one light and delete the switch.
