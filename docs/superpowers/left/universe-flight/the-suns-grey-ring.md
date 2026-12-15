# The sun's grey ring

The owner, 2026-12-15: “Make it so the sun doesn't have a grey hue around it.” On the Jedha pictures (`docs/superpowers/evidence/sd-scale/sheet.jpg`) the sky round the sun is a dull grey wash. Not yet measured. Start by sampling rings of pixels at 1, 2, 4 and 8 sun radii, in Jedha's air, on a clear world, at sunset and in space, and read the saturation and hue of each. Then trace the grey to its source:

- the surface sky's haze term (`galaxy/surface/nodes/skyfog.js`'s `uSfHaze` and `uSfHalo`, `sky.js`'s `hazeColor`: Jedha's is `#e8dccc`, a near-grey)
- the fog colour mixed in without the sun's tint
- a glare card
- the film's shoulder desaturating the highlights

Done is: in air, a white core and a warm, saturated forward-scatter fading into blue; in space, a clean disc with a tight bloom on black; and a test that renders the sun and fails if any ring's saturation falls below both of its neighbours'.
