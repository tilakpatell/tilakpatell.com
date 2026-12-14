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

Filled in with the “after” set: a frame’s draw calls and triangles in the passage, the lit panels, the deck’s baked points, what Vader is drawn in.
