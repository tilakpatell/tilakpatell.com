# Astra's sea at dusk, and by water type

**Astra's sea at dusk, and by water type** (2026-12-15, `claude/astra-sea-dusk`, behind the `sea-optics` elevation, on top of [its own air](2026-12-15-astras-sea-reflects-its-own-air.md)). Three additions to `src/astra/ocean.js`'s `oceanColor`. With the elevation off, the text is the baseline's, so the owner's sea stays the default. Each addition is tested in `tests/swell.mjs`.

- **The dusk horizon.** The glow round the sun was added to the reflected sky before the hour's dimming (`light·(.15+.85·√mu)`). But `sun` has already come through the air, reddened and dimmed, so at sunset the glow was dimmed twice. It is now added after the dimming. The scattered skylight the sea reflects also takes the sun's colour as it reaches the sea, toward the horizon only, because low in the sky that light is the low sun's scattered once. The zenith keeps the air's blue, and at noon the sun is white, so nothing changes there.
- **Water types.** The bed shows through the water down and back (Beer–Lambert), with diffuse attenuation per metre running from clear tropical ocean (Jerlov type I, 0.36, 0.062, 0.024 in red, green and blue) to green coastal water (type 3, 0.46, 0.11, 0.10). The water's warmth, less its plankton bloom, chooses between them, and a warm sea's bed is pale carbonate sand. A clear warm sea reads turquoise in its first ten metres and deep blue past forty. A cool or blooming one goes green and loses its bed within a few metres. Deep water keeps the body it had.
- **Moving light on the bed.** Near the eye, the waves focus the sun on a clear shallow bed into a net of bright lines that drifts with time. It is strongest under a high sun and fades with depth.

Rivers and lakes keep `lakes.js`, the owner's: silt and sediment plumes from brown to olive, foam ribbons and bubbles carried by the current, and standing waves over rough reaches. That is already the river's look and motion, so nothing there was replaced.

**Measured** with the judge's cameras (512 × 288, software GL: numbers, not the picture proof). Mean Lab, the sky in the 14 rows just above the horizon against the water in the 10 rows just below it:

| world, dusk from the shore | sky above: L, b | water before: L, b | water now: L, b |
| --- | --- | --- | --- |
| pelara-ocean | 62.0, +8.9 | 47.0, −3.8 (sky-optics only) | 47.5, +3.9 |
| pelara-coast | 55.2, −1.0 | 40.4, −14.1 (baseline) | 41.1, +5.2 |

At noon the water below the horizon keeps its blue (pelara-ocean b −9.8 under a sky of +4.8). On pelara-coast at noon, the shallows from 2 km and from the shore turn from a flat teal into a turquoise that shows the sand under it, and the green open shelf beyond stays green.

**Cost.** On water pixels only: one `exp` per channel, a mix, and two noise lookups for the bed's light, near the eye only. Nothing measurable in software GL. Not yet timed on a graphics chip.
