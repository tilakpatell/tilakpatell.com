# The Solar System’s bodies: before and after

Pictures for [the Solar System’s bodies from measured maps](../../../assets/solar-bodies.md), taken 2026-12-14 on `claude/real-solar-bodies`. None of these bodies has a place on the universe map yet, so each is drawn alone by `scripts/preview/solar.html`: one sphere, one sun, nothing else, in headless Chromium 1243 on software WebGL at 1280 × 720, the camera 4.2 radii out. “Before” is the same sphere wearing the stand-in the site has today for that body (Astra’s file under `public/astra/explorer/assets/`, Solar System Scope’s, with no relief); “after” wears the measured colour and normals. `lit` has the sun 35 degrees off the camera, `terminator` 85.

| Pair | What to look at |
| --- | --- |
| `moon-lit-before.jpg`, `moon-lit-after.jpg` | the Moon: the LROC mosaic at 8,192 against a 4,096 map, and craters that take the light |
| `moon-terminator-before.jpg`, `moon-terminator-after.jpg` | the terminator: flat shade before; after, crater rims and walls stand out of the dark, from LOLA’s heights |
| `mars-lit-before.jpg`, `mars-lit-after.jpg` | Mars: Viking’s own colour, less saturated than the painted orange, with MOLA’s relief |
| `mars-terminator-before.jpg`, `mars-terminator-after.jpg` | the volcanoes and the canyon at the terminator |
| `mercury-lit-before.jpg`, `mercury-lit-after.jpg` | Mercury: MESSENGER’s monochrome basemap at 8,192 against 4,096. It is darker than the stand-in |
| `mercury-terminator-before.jpg`, `mercury-terminator-after.jpg` | crater relief at the terminator |
| `venus-lit-before.jpg`, `venus-lit-after.jpg` | Venus: not like for like. Before is a painted cloud deck; after is Magellan’s radar map of the ground under the clouds, tinted, which no eye sees. `solarMaps.js` marks it `radar` so a scene can decline to draw it as the planet’s face |
| `venus-terminator-before.jpg`, `venus-terminator-after.jpg` | the same, with Magellan’s heights |
| `jupiter-lit-before.jpg`, `jupiter-lit-after.jpg` | Jupiter: Cassini’s map, 3,601 across, against a 4,096 map that is partly painted. The measured one is softer, most of all at the poles |
| `jupiter-terminator-before.jpg`, `jupiter-terminator-after.jpg` | the same at the terminator; no relief on either |
| `moon-low-lit-after.jpg`, `moon-low-terminator-after.jpg`, `mars-low-lit-after.jpg`, `mars-low-terminator-after.jpg` | Low’s level, 1,024 colour and normals: the same body, softer |

Software rendering says nothing of a graphics chip’s frame time. Take them again with the dev server up (`npx vite`) at `/scripts/preview/solar.html?body=moon&dist=4.2&sun=85`, adding `&map=/astra/explorer/assets/moon.webp` for a before and `&width=1024` for Low.

## Saturn’s rings

Taken the same way on `claude/saturn-rings` with `&rings=<degrees above the ring plane>`: a flat ring wearing the strip, unlit and unshaded, round a sphere in Solar System Scope’s Saturn map (the same in both). “Before” wears Astra’s ring strip (`public/astra/explorer/assets/rings.png`, Solar System Scope’s, 8,192 × 500), stretched over the same radii, which is near but not exactly where it belongs; “after” wears the measured strip.

| Pair | What to look at |
| --- | --- |
| `saturn-rings-open-before.jpg`, `saturn-rings-open-after.jpg` | 22 degrees above the plane: the B ring is opaque and bright, as it is, and the C ring thin enough to see the planet through; the Cassini Division and the Encke gap are sharp |
| `saturn-rings-edge-before.jpg`, `saturn-rings-edge-after.jpg` | 3 degrees above |
| `saturn-rings-close-before.jpg`, `saturn-rings-close-after.jpg` | closer in: the measured ringlets, a texel 8 km of radius |
| `saturn-rings-low-open-after.jpg` | Low’s 1,024 strip, to set beside `saturn-rings-open-after.jpg` (Ultra’s 8,192): the same rings, the finest ringlets merged |

The measured rings are brighter against the planet than the painted ones, a warm grey-tan set by Cassini’s portrait; with no shading in this preview that is the strip’s own values, not a judgement of how they will look lit.

