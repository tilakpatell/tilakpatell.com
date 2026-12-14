# The Star Destroyer’s deck: before and after

The pictures behind the claims of the ship’s deck walked as Vader (`src/components/universe/aboard/`, pull request #2481). Every picture is 1,280 by 720, on High, from Chromium’s software renderer in a cloud session (no GPU): the light and the shapes are the site’s, the frame times are not a real chip’s.

## 2026-12-14: the light, the blade and the cape

The owner, of the deck’s first light: “why does the lighting make it look 2d and very weird it needs to look like frostbite engine”, “Fix the cape logic and lightsaber effects”. “Before” is the branch at `f2703f79`, the deck he was looking at; “after” is the branch as it merges. The same poses in both: stood in the command passage at `x 2.2, z 0`, facing down it; the camera behind, or brought round to the front (`__universeDebug.dock.orbit`).

| pair | what to look at |
| --- | --- |
| `passage-before.jpg`, `passage-after.jpg` | the passage from behind Vader. Before: every lamp a point, the floor a blurred cube, no corner darker than the open wall. After: the wall lights and the roof are panels of light, they lie in the polished deck as streaks, and the corners keep their shade |
| `vader-front-before.jpg`, `vader-front-after.jpg` | Vader from the front, blade away. Before: the model’s own 1,024 maps, the cape skinned to his legs. After: his repainted maps, the cape hung as cloth |
| `blade-front-before.jpg`, `blade-front-after.jpg` | the blade lit, from the front: its glow, its light on him and on the deck, itself in the deck |
| `blade-stroke-before.jpg`, `blade-stroke-after.jpg` | a stroke. Before: the trail is flat red triangles. After: a curve through the stroke’s frames that fades along its length |

### How they were made

```
VITE_ASSET_BASE=https://assets.tilakpatell.com node scripts/aboard-check.mjs --quality high --ship destroyer --rooms mid --front --blade --walk --size 1280x720 --out <dir>
```

The “before” set is the same script in a checkout of `f2703f79`, with `--ship` left at its X-wing (the destroyer was not a ship then; the deck was gone down to by the check’s hook).

### What it measured

From the “after” run’s rows (`report.json`’s shape), in the command passage on High:

| | before | after |
| --- | ---: | ---: |
| draw calls, a whole frame (behind Vader) | 41 | 44 |
| triangles, a whole frame | 359,202 | 428,076 |
| draw calls and triangles, blade lit, from the front | 90 and 317,104 | 110 and 423,372 |
| a frame in software GL | 1.7 to 1.8 s | 2.4 to 2.9 s |

- The triangles are more because the deck is drawn a second time for its mirror. A frame costs more on a CPU for that and for the six panels of light; neither is measured on a GPU.
- Six panels of light are lit at once on High (`LEVELS`: 2, 4, 6 and 10 by level).
- The deck’s baked corners: 323,746 points, 311,418 of them with some occlusion, a mean of 0.42 (a passage is a closed place: most of it is near something).
- Vader is drawn in six repainted materials (`MeshPhysicalMaterial`, colour and normal maps at 4,096 on High), 32,958 triangles in the suit, helmet, gloves and capes; before, the model’s own 1,024 maps (the cape’s 512), because the paint was not reaching a body swapped on before its first frame.
- `flying-after.jpg` is the ship row’s fifth ship flown, as the run began: the Star Destroyer with the Imperial HUD. It has no “before”: there was no such ship.
