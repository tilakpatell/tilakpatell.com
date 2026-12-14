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

A page in headless Chromium on software GL (SwiftShader) loads the model with three’s loaders and draws it under three’s `RoomEnvironment` and one directional light, ACES tone mapping, 640 × 886 a view. This is a neutral studio light, not a world’s: it shows the maps, not how he reads on Mustafar or aboard the Death Star, which is still to be looked at on a real card ([the galaxy’s hand-off](../../HANDOFF-galaxy.md), “Left”). Low and Mid were unchanged by that pull request; their pairs are below.

A small blocky patch on the armour under the chin is in the “after” pictures: the model’s UVs are stretched there.

## 2026-12-14: Mid and Low

The owner: “Give low everything too just make it work”. Before this, Mid and Low kept the model’s own maps, because the smallest cut of the paint was 4,096 and their limits are 1,024 and 512. They now wear cuts of the same paint at those sizes ([the asset page](../../../assets/vader-paint.md)).

Each picture is the helmet and then the whole figure, 1,280 by 720, on the body that level loads (`vader.lod1.glb`), the level’s own texture limit on, under the same neutral room and sun as the pairs above. “Before” is that body in the maps its file came with, which is what the level drew until now; “after” is `paintCrew` at that level.

| Pair | What to look at |
| --- | --- |
| `levels-low-before.jpg`, `levels-low-after.jpg` | Low, the 512 cut. The dome is grey and blotched before, black lacquer with clean highlights after; the mask’s planes and the grille read as metal |
| `levels-mid-before.jpg`, `levels-mid-after.jpg` | Mid, the 1,024 cut: the same, a size up. Its “before” is Low’s to the byte: the lighter body’s own maps are 512 wide, under both limits |

```
VITE_ASSET_BASE=https://assets.tilakpatell.com node scripts/crew-paint-shots.mjs --tiers low,mid
```

What it measured (its `report.json`):

- Low and Mid: five materials of five painted (helmet, suit, gloves, robe, cape), each a `MeshPhysicalMaterial`; colour and normal maps 512 wide at Low and 1,024 at Mid. Before: a `MeshStandardMaterial` each, the model’s maps at the same widths.
- The figure is 8,052 triangles at both levels, as before: the paint changes no shape.
- No clear coat is drawn in these pictures: `DETAIL` has none at Low, Mid or High on `main` today, and the coat’s mask is loaded only where it has. The cuts carry their `coat` maps for the day it does.

What is not better:

- The chest box’s blue button and the belt’s green lamps are darker in the paint than in the model’s own maps. That is so at High too (the 4,096 cut has them dark); the small cuts did not add it, and they do not mend it.
- A first try wrote every small map lossy, and the helmet’s highlights broke into squares at 512. The lacquered parts’ normal, `orm` and `coat` maps are lossless now, which is most of the cuts’ weight: 4.1 MB for Mid and 1.1 MB for Low.
- A physical material costs more than a standard one a pixel. That cost on a weak chip is not measured: these are software frames.

