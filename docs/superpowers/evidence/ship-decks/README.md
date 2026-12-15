# The Star Destroyer’s deck: before and after

The pictures behind the claims of the ship’s deck walked as Vader (`src/components/universe/aboard/`, pull request #2481). Every picture is 1,280 by 720, on High, from Chromium’s software renderer in a cloud session (no GPU): the light and the shapes are the site’s, the frame times are not a real chip’s.

## 2026-12-14: the light and the cape

The owner, of the deck’s first light: “why does the lighting make it look 2d and very weird it needs to look like frostbite engine”, “Fix the cape logic and lightsaber effects”. “Before” is the branch at `f2703f79`, the deck he was looking at; “after” is the branch as it merges (shot again the same day once the saber was out, the cape’s sheen brought down and the hull the fleet’s). The same poses in both: stood in the command passage at `x 2.2, z 0`, facing down it; the camera behind, or brought round to the front (`__universeDebug.dock.orbit`).

| pair | what to look at |
| --- | --- |
| `passage-before.jpg`, `passage-after.jpg` | the passage from behind Vader. Before: every lamp a point, the floor a blurred cube, no corner darker than the open wall. After: the wall lights and the roof are panels of light, they lie in the polished deck as streaks, and the corners keep their shade |
| `vader-front-before.jpg`, `vader-front-after.jpg` | Vader from the front, blade away. Before: the model’s own 1,024 maps, the cape skinned to his legs. After: his repainted maps, the cape hung as cloth |
| `flying-before.jpg`, `flying-after.jpg` | the Star Destroyer flown. Before (the branch at `f529e047`): the 2017 game’s hull framed as a fighter is, a sliver low in the view behind the flight panel, the bridge’s grey displays. After: the site’s own hull flown from closer with the aim on it, some 380 px across with all seven bells over the panel, and Vader’s HUD, black and his blade’s red with his chest box’s lamps at each frame’s head |
| `passage-low-after.jpg`, `vader-front-low-after.jpg` | the same two views on Low, beside High’s `-after`: the same panels of light, mirror, shadow and painted Vader, the mirror coarser and two panels lit for six |

The lightsaber is not in these pairs: it is as it is on `main`. A first pass at its glow, its trail and its sound was taken back out of this pull request the same day, at the owner’s word: the saber’s effect is being made in a session of its own and comes to the site from there.

### How they were made

```
VITE_ASSET_BASE=https://assets.tilakpatell.com node scripts/aboard-check.mjs --quality high --ship destroyer --rooms mid --front --walk --size 1280x720 --out <dir>
```

The “before” set is the same script in a checkout of `f2703f79`, with `--ship` left at its X-wing (the destroyer was not a ship then; the deck was gone down to by the check’s hook).

### What each level gets

`destroyer.js`’s `LEVELS` and `floorMirror.js`’s `MIRROR`: every level has the lamps as light, a shadow, the mirror and the room’s cube; Low and Mid spend less on each.

| | Low | Mid | High | Ultra |
| --- | ---: | ---: | ---: | ---: |
| panels of light lit at once | 2 | 4 | 6 | 10 |
| shadow spots, and their map | 1, 512 | 1, 1,024 | 2, 2,048 | 2, 2,048 |
| the deck’s mirror: its size beside the screen’s, and how often it is drawn | a quarter, every other frame | 0.4, every frame | half, every frame | three quarters, every frame |
| the room’s cube | 64 | 128 | 256 | 256 |
| the kit’s maps | 1,024 | 1,024 | 2,048 | 2,048 |
| Vader’s paint | 512 | 1,024 | 4,096 | 8,192 |

Measured in the passage, behind Vader, software GL: Low 21 draw calls and 72,496 triangles, 0.8 s a frame; High 44 and 428,076, 2.4 s. Ultra is not pictured: the browser lost its graphics process for want of memory part-way down the turbolift in this container, twice the High run’s textures being more than it holds. Mid was not shot.

### What it measured

From the “after” run’s rows (`report.json`’s shape), in the command passage on High:

| | before | after |
| --- | ---: | ---: |
| draw calls, a whole frame (behind Vader) | 41 | 44 |
| triangles, a whole frame | 359,202 | 428,076 |
| a frame in software GL | 1.7 to 1.8 s | 2.4 to 2.9 s |

- The triangles are more because the deck is drawn a second time for its mirror. A frame costs more on a CPU for that and for the six panels of light; neither is measured on a GPU.
- Six panels of light are lit at once on High (`LEVELS`: 2, 4, 6 and 10 by level).
- The deck’s baked corners: 323,746 points, 311,418 of them with some occlusion, a mean of 0.42 (a passage is a closed place: most of it is near something).
- Vader is drawn in six repainted materials (`MeshPhysicalMaterial`, colour and normal maps at 4,096 on High), 32,958 triangles in the suit, helmet, gloves and capes; before, the model’s own 1,024 maps (the cape’s 512), because the paint was not reaching a body swapped on before its first frame.
- The cape: its wool’s sheen is a third of what it was (`crewPaint.js`’s `WOOL`). It reads black from behind and in its folds; on High its hem still catches a wall panel as dark grey.
