# Evidence: the universe map joins the one picture

The before pictures for the change that moves the universe map (`/universe`) onto the shared picture ([the hand-off](../../HANDOFF-one-picture.md)): `joinPicture` in space, the ambient light and the cool far-side fill retired, a hull’s shade lit by the sky’s own light and the nearest worlds’ instead. The after pictures join them from the same poses when that change is made. Software rendering (Chromium’s SwiftShader), 1,280 × 720; nothing here was measured on a graphics chip.

## Before (2026-12-14)

`node scripts/one-picture-map-shots.mjs before` (the dev server up on port 5187) made these, on `main` as it stood with the map’s film (#2458) in and before any change of this lane’s to a scene; `… after` shoots the same poses again. A second whole run of it matched the first to a mean of 0.12 levels in 255 a pixel, with at most 0.04% of pixels more than 8 apart (the stars twinkle by the wall clock; nothing else moved).

The poses, in the map’s own axes with the worlds’ clock at 0 (the home sun at the origin, the Home station at 0, 0, 286), the map’s own 34° lens:

| picture | level | camera | what is in it |
| --- | --- | --- | --- |
| `ship-lit-before.jpg` | High | 0.8 from the ship, from the star’s side | the Falcon’s top, the star on it |
| `ship-unlit-before.jpg` | High | the point straight through the ship from there | its belly, the star behind it |
| `station-lit-before.jpg` | High | 150 from the Home station, 64° off the star’s side | the station lit, obliquely |
| `station-unlit-before.jpg` | High | the point straight through the station | the station back-lit, the star’s disc beside it |
| `ship-lit-low-before.jpg`, `ship-unlit-low-before.jpg`, `station-lit-low-before.jpg`, `station-unlit-low-before.jpg` | Low | the same four | the same four |

The ship stands at 45, 0.3, 286, its nose along +x, rolled 0.65 rad so its top is turned to the star (a level saucer takes the star edge on), 45 along the orbit from the station’s own park, which is in the station’s shadow. The station turns to face the camera, so both of its pictures show one face, front-lit and then back-lit.

The lights as the scene had them, the same on both levels: the key 2.35 (`#fff6eb`); the fill 0.36 (`#8497e6`), shining almost straight at the unlit camera’s side; the ambient (`#626a8a`) hidden, a light probe standing in for it.

What a hull’s shade is today, the median colour over a disc on it, as displayed:

| | High | Low |
| --- | --- | --- |
| the ship’s unlit belly | 138, 131, 139 | 47, 52, 73 |
| the ship’s lit top | 211, 191, 171 | 183, 169, 152 |
| the station’s docking bay, back-lit | 146, 135, 130 | 24, 24, 31 |

On High the unlit belly is a neutral mid-grey at about three fifths of the lit side’s level; on Low it is a dim blue at about a quarter. Low has no probe round the ship, no shadow, no traced light and a different sky, so Low and High are two pictures today. Which term gives how much of the fill was not taken apart: the far-side fill and the ambient’s probe on both levels, and on High the probe round the ship (the sun and its glow as environment light) is the likely reason its shade is grey and not blue.

## After (2026-12-14)

`node scripts/one-picture-map-shots.mjs after`, the same poses, with the change made and the traced-light lane’s #2496 under it (the probe levelled by the sky’s own light, the cube round the ship lighting reflections only).

The pair to look at first is `station-unlit-before.jpg` and `station-unlit-after.jpg`: the home station with its sun in the frame. Before, the side turned from the sun is a light grey-blue, lit by the fill and the ambient; after, it is in shade and the sun’s side is the bright one.

The middle of the frame, as displayed:

| | High before | High after | Low before | Low after |
| --- | --- | --- | --- | --- |
| the ship’s unlit belly | 138, 131, 139 | 69, 64, 65 | 47, 52, 73 | 10, 11, 11 |
| the ship’s lit top | 211, 191, 171 | 179, 161, 141 | 183, 169, 152 | 157, 137, 112 |
| the station, back-lit | 131, 106, 94 | 103, 88, 81 | 88, 59, 51 | 48, 32, 30 |

- `ship-unlit-before.jpg`, `ship-unlit-after.jpg`: the hull turned from the star falls to half of what it was on High and keeps its panels; it is neither black nor a flat tint.
- `ship-lit-before.jpg`, `ship-lit-after.jpg`: the lit side loses about a sixth, the share the fill and the cube’s diffuse were adding to it as well.
- `station-lit-before.jpg`, `station-lit-after.jpg`: the station from the sun’s side, lit obliquely, with its far faces now in shade.
- The four `-low-` pairs: the same on Low.

Worse after, and why: on Low the ship’s shade is near black (10, 11, 11) where High’s is 69, 64, 65. Low has no cube round the ship (`spaceLight.js`’s `PLAN.low.probe` is false), and that cube’s reflections are most of what High’s shade still takes; the sky’s own level is faint, as the Milky Way’s light is. Turning Low’s worlds’ light on was tried and changed nothing (11, 12, 12). Low needs the cube round the ship, smaller or less often, before its shade matches High’s: the space light’s plan is the traced-light lane’s, and is asked for there.
