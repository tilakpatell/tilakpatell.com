# Evidence: Low’s cube and two more poses (2026-12-15)

The same script, two poses added to it, with Low given the cube round the ship (`skyReflect.js`’s `SKY_REFLECT.low`, 128 texels a face, taken every 12 s). Every `-after` picture of [the first pairs](README.md) was shot again with it in; the High ones match the first afters.

| | High after | Low after, no cube | Low after, 32 texels | Low after, 128 texels |
| --- | --- | --- | --- | --- |
| the ship’s unlit belly | 69, 64, 65 | 10, 11, 11 | 213, 209, 205 | 58, 55, 54 |
| the ship’s lit top | 179, 161, 141 | 157, 137, 112 | 229, 224, 219 | 170, 153, 131 |

At 32 texels a face the sun’s disc filled whole texels of the cube, so its light reached every reflection from far too wide an angle and the hull went near white; at 128, Low’s ship is High’s picture, a little darker in the shade.

- `stations-sun-before.jpg`, `stations-sun-after.jpg` (and `-low-`): the Home stations from beyond them, 220 off, 8° up and 12° round from the way to the star, the home sun low in the frame behind. This is the owner’s “weird gray hue”: before, the asteroids and hulls turned from the sun are a flat light grey, lit by the fill and the ambient; after, they are dark, lit at their edges.
- `middleearth-night-before.jpg`, `middleearth-night-after.jpg` (and `-low-`): Middle-earth from its night side, 3.2 radii off, 15° up and 35° round from the way away from its star (vesper). The map lane asked whether the cloud deck loses its grey: it does not (the middle of the frame 6, 6, 2 before and 5, 6, 2 after). That grey is not the ambient: every world’s night side, its clouds with it, is lit at a fiftieth of the sun (`lib/three/nightSide.js`’s `NIGHT.share`, [the decision](../../../decisions/2026-12-14-the-night-side-is-dark.md)). The orchestrator ruled it black: `claude/night-side-black`.
- `reference-nasa-sts108-342-002.jpg`: a photograph taken in space to hold the afters against, the station’s Pirs docking compartment from the shuttle Endeavour, STS-108, December 2001 (NASA, public domain; images.nasa.gov, STS108-342-002). Sunlit white hull and panels against a black sky, hard shadows, no lift in the black.
