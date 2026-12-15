# One picture, scaled by the machine: before and after

The pictures behind the scaling lane’s pull requests, a pair a view: `<view>-before.jpg` from `main` ahead of the change, `<view>-after.jpg` on the branch, the same pose, hour and level. All were drawn in a cloud container on software WebGL (SwiftShader), 1280 × 720 at 1×, so they show what is drawn and say nothing of speed. Remade with a dev server on each checkout and a Playwright page left 45 s on the route.

## Low’s row has every feature (2026-12-14, `claude/photoreal-low-rows`)

`src/lib/device.js`’s Low row gained its shadows (a 512 map), its bloom (a quarter) and its smoothed edges (two samples); `src/lib/budgets.js` gave Low 64 falling leaves. High is not touched, so the pairs are Low’s: `?quality=low&software=on&calibrate=off`.

| pair | route | what to look at |
| --- | --- | --- |
| `music-low-before.jpg`, `music-low-after.jpg` | `#/music` | the lamps, the pool’s candles and the string of lights now glow; the courtyard’s floor loses its dark banding. Measured: 4.9 % of pixels differ by more than 16 of 255 |
| `universe-low-before.jpg`, `universe-low-after.jpg` | `#/universe` | almost nothing, and that is the finding: the map’s own gates (`small`, `tier !== 'low'`) still decide its picture on Low, not the row. 1.7 % of pixels differ, the stars’ twinkle among them |
| `flight-low-before.jpg`, `flight-low-after.jpg` | `#/fly/hoth` | the flight’s light rig is still off under High (`src/components/expanse/flight/lightRules.js`), so no shadow appears; the difference (20.6 % of pixels) is the ship having moved between two shots of a moving flight, not the row |

Nothing got worse in these three views. What a real weak chip does with shadows and bloom on Low is not measured.
# Evidence: one picture, every world

The numbers and pictures behind [the one-picture lane](../../HANDOFF-one-picture.md). Software rendering throughout (Chromium’s SwiftShader); nothing here was measured on a graphics chip.

## The pipeline on its test scene (2026-12-14)

`node scripts/picture-check.mjs --pairs docs/superpowers/evidence/one-picture` remakes everything in this section. The scene is `scripts/fixtures/picture-check.js`: a grey card (18%), white paper (90%), a chrome ball and a red painted ball on dull ground under a painted clear sky, the sun 38° up, a wall 400 m off and one 4 km off. 1,280 × 720, High.

The two renderers, held to each other:

| view | the key | the sky on a level face, classic | the same, node renderer | pixels further apart than 8 in 255 |
| --- | --- | --- | --- | --- |
| lit side | 2.077 | 0.0779, 0.1161, 0.2523 | 0.0779, 0.1161, 0.2523 | 0.24% |
| unlit side | 2.077 | the same | the same | 1.55% (the shadow’s edge, filtered differently) |
| far, 6 km of air | 2.077 | the same | the same | 0.08% |
| space, lit side | 2.350 | 0.0059, 0.0059, 0.0083 | 0.0059, 0.0059, 0.0083 | 0.21% |
| space, unlit side | 2.350 | the same | the same | 0.02% |

Before and after, the same scene and camera. Before is the old way: the house look as it comes, a hemisphere light of 1, the sun at 2.6, Neutral × 1.4 (the Shire’s numbers). After is `joinPicture` alone. No world is in these: this change moves none.

- `lit-before.jpg`, `lit-after.jpg`: from the sun’s side. Look at the chrome ball (black before, the sky and the ground after), the shadows under the balls, and the ground’s colour (tinted by the shade colour before).
- `unlit-before.jpg`, `unlit-after.jpg`: from the shaded side. Look at the shadows thrown toward the camera (none before), the shaded faces (a flat tint before, the sky’s blue after) and the chrome.
- `far-before.jpg`, `far-after.jpg`: the two walls far off. Look at the wall 4 km away: as sharp as the near one before, taken by the air after.

Worse after: the picture is darker overall than the house look’s, whose hemisphere light of 1 and exposure of 1.4 lit everything from every side. That is the lift the lane removes.

## The ramped standard material (2026-12-14, `claude/epic-planck-qi89fm`)

A figure (a capsule, a head, a cap of hair) and a floor under `joinPicture` with a painted day sky and the key casting, 256 × 256 on the classic renderer, scaled to 512. Before: `MeshToonMaterial` with a three-band gradient (40, 120 and 255 of 255), C-137’s way today. After: `picture.material({ ramp })` with the same gradient, colours and pose.

- `ramp-lit-before.jpg`, `ramp-lit-after.jpg`: from the key’s side. Look at the bands, at the same angles after as before (the gradient read as toon reads it), and the shadow, tinted by the sky after.
- `ramp-unlit-before.jpg`, `ramp-unlit-after.jpg`: from the shaded side. Look at the shaded faces: the gradient’s lowest texel lit by the key and nothing else before, the sky’s blue after. The body there read (33, 73, 104) before and (44, 107, 194) after, the same as a plain standard material’s.

Worse after: the floor and the skin lose some of their warmth to the sky’s blue, as a plain standard material’s do under the same sky; the toon material took no sky at all. This sky is brighter at its horizon than step 5 of the hand-off holds a dome to.

## The ship stage (2026-12-15, `claude/epic-planck-qi89fm`)

The Shipyard’s showroom and the chart’s ship view share one stage (`src/components/universe/shipyard/shipStage.js`). These are shot through it as the chart builds it, without the showroom’s floor disc, from the key’s side and from the other, 960 × 600 on software WebGL, cropped about the ship. Before: the dock’s hemisphere, key, fill and rim, raw; the Falcon’s exterior with its hemisphere, key, rim and bounce under ACES. After: `joinPicture`, one key and the painted sky. The X-wing is the hull built in code: its model had not loaded in the time the shot gave it, the same before and after.

- `shipyard-falcon-lit-before.jpg`, `shipyard-falcon-lit-after.jpg`: from the key’s side. Look at the panels’ recesses, blue with the sky after, and the hull, sunlit and near neutral under its key at 35°: its mean brightness 117 against 141, the rim, the bounce and the hemisphere gone.
- `shipyard-falcon-unlit-before.jpg`, `shipyard-falcon-unlit-after.jpg`: from the other side. Look at the dish’s shadow on the hull, none before, and the shade, blue after.
- `shipyard-xwing-lit-before.jpg`, `shipyard-xwing-lit-after.jpg`: look at the engines’ shadows on the lower wing, none before, and the canopy, black before.
- `shipyard-xwing-unlit-before.jpg`, `shipyard-xwing-unlit-after.jpg`: the shade takes the sky, (120, 121, 139) on average after against (136, 136, 143).

Worse after: the Falcon’s lit side is darker, lit by its key alone. At its exterior’s own 24° it read 104 and blue-grey; the key went to 35° on the PBR review.

## The key's shadow offsets in texels (2026-12-15, `claude/epic-planck-qi89fm`)

The picture's key holds its shadow off a surface by half a texel of its square along the normal and three texels down the ray, at any scale, where it held fixed metres before. Software WebGL throughout.

- `keyoffset-world-unlit-before.jpg`, `keyoffset-world-unlit-after.jpg`: `scripts/picture-check.mjs`'s scene from its unlit side, cropped about the shadows. Look at where each shadow meets the thing that throws it: a pixel or two darker after, nothing else (0.129% of the frame, none lighter, the same on the node renderer).
- `keyoffset-falcon-unlit-before.jpg`, `keyoffset-falcon-unlit-after.jpg`: the Shipyard's Falcon from its unlit side, magnified, under the stage's own shadow before and the picture's after, a texel and a half along the normal for its hull. The edges are softer after (the picture's filter, radius 3 against the stage's 1.3).
- `keyoffset-falcon-unlit-half-texel.jpg`: the same at the picture's half texel, without the hull's offset: the mottling across the top is acne, 17.7% of the hull's pixels darker. It is why the stage passes its own.

