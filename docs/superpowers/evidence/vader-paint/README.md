# Darth Vader’s painted maps: before and after

Pictures for [pull request 2460](https://github.com/tilakpatell/tilakpatell.com/pull/2460), which laid larger maps over the 2017 game’s Darth Vader ([the asset page](../../../assets/vader-paint.md)). Taken 2026-12-14.

Each pair is the same model (`vader.ultra.glb`), the same camera and the same light. “Before” wears the maps the model ships with; “after” wears the 8,192 cuts of the helmet, the suit and the cape and the 4,096 cuts of the gloves and the inner robe, with the clear coat and the sheen `crewPaint.js` gives them at Ultra.

| Pair | What to look at |
| --- | --- |
| `helmet-front-before.jpg`, `helmet-front-after.jpg` | the dome’s lacquer: grey and blotched before, black with clean highlights after; the grille and tusks as brushed metal |
| `helmet-quarter-before.jpg`, `helmet-quarter-after.jpg` | the mask’s planes and the cheek panel; the dome’s shadow on the mask from the baked occlusion |
| `chest-before.jpg`, `chest-after.jpg` | the chest box’s edges and switches, the leather’s grain, the armour’s lacquer, the belt’s boxes |
| `full-before.jpg`, `full-after.jpg` | the whole figure: deeper blacks, the cape’s wool against the armour’s gloss |

## How they were made

A page in headless Chromium on software GL (SwiftShader) loads the model with three’s loaders and draws it under three’s `RoomEnvironment` and one directional light, ACES tone mapping, 640 × 886 a view. This is a neutral studio light, not a world’s: it shows the maps, not how he reads on Mustafar or aboard the Death Star, which is still to be looked at on a real card ([the galaxy’s hand-off](../../HANDOFF-galaxy.md), “Left”). Low and Mid are unchanged by the pull request, so they have no pair.

A small blocky patch on the armour under the chin is in the “after” pictures: the model’s UVs are stretched there.
