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
