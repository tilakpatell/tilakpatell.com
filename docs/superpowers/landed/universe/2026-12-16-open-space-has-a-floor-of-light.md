# Open space has a floor of light

On 2026-12-16, `claude/space-shade-floor` gave the map’s open space a floor of diffuse light ([the decision](../../../decisions/2026-12-16-open-space-has-a-floor-of-light.md)).

A shaded hull or rock in single-star space was lit by the Milky Way’s glow alone, 0.0031 of the key, about 3 of 255: black on the screen, as the owner reported. `skyLevel.js`’s `shadeFloor` now holds the probe’s level at `SHADE_FLOOR` (0.043 of the key) in the sky’s own colour, so a mid-grey hull’s shade is about 30 of 255 and a rock’s about 24. `skyLevel.test.js` holds the floor, its colour and both figures. Measured from the code and `sky-glow.webp`; not yet seen on the owner’s GPU.
