# The home sun and belt, before and after

Pictures for pull request #2467 ([the decision](../../../decisions/2026-12-14-the-home-system-is-seen-not-drawn.md)), 2026-12-14. Each pair is one pose of `src/components/universe/poses.js` on High at 1280 × 720, the pace held at full sharpness, the before on `main` (96fa4710) and the after on `claude/universe-sun-belt-photoreal`:

```
node scripts/universe-check.mjs --quality high --level 0 --poses overview,falcon-sun,belt --frames 3
```

Drawn in software (SwiftShader); nothing here was timed on a graphics chip.

| pair | what to look at |
| --- | --- |
| `overview-before.jpg`, `overview-after.jpg` | the sun’s rays and wide orange disc gone; the grey orbit ring a faint line; the belt fine specks, lit beyond the sun and dark on the near arc, where it was 6-pixel pebbles |
| `falcon-sun-before.jpg`, `falcon-sun-after.jpg` | the photosphere at Astra’s strength: granules less burnt out, the limb darker than the disc and no streamers off it |
| `belt-before.jpg`, `belt-after.jpg` | inside the belt: the same rocks at the same size near the ship; small bodies between them further off |
| `falcon-sun-after-under-film-2458.jpg` | the after with the map’s film (pull request #2458) merged locally to look, the HUD on: the disc gold, as Astra’s, where `main`’s shoulder leaves it orange |

Draw calls and triangles for a frame, before to after: overview 125 and 1,568,174 to 119 and 1,568,881; falcon-sun 101 and 1,434,143 to 103 and 1,434,499; belt 60 and 1,300,470 to 62 and 1,300,910.

What got worse: the orbit line is hard to see from the overview at this size; the sun on `main`’s tone curve is still orange until #2458 lands.
