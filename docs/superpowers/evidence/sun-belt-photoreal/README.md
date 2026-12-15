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
| `overview-low-before.jpg`, `overview-low-after.jpg` | Low (`--quality low --level 0`): the same sun, orbit and belt as High, the belt’s small bodies 12,000 where High has 96,000 |
| `belt-low-before.jpg`, `belt-low-after.jpg` | Low inside the belt: the rocks as they were, a few small bodies between them |

Draw calls and triangles for a frame, before to after: overview 125 and 1,568,174 to 119 and 1,568,881; falcon-sun 101 and 1,434,143 to 103 and 1,434,499; belt 60 and 1,300,470 to 62 and 1,300,910. On Low: overview 110 and 444,681 to 115 and 444,783; belt 50 and 174,319 to 51 and 174,689.

What got worse: the orbit line is hard to see from the overview at this size; the sun on `main`’s tone curve is still orange until #2458 lands.

## The grey veil round the home sun (2026-12-14)

`home-sun-veil-before.jpg` and `home-sun-veil-after.jpg`: the overview on High at full sharpness, on `main` and with the lens’s wide skirts gone round a resolved disc (`lib/three/flare.js`’s `WIDE`). Look at the sky between the sun and the picture’s edge: 300 pixels to the sun’s right it read 17, 19, 21 of 255 and reads 8, 9, 13. Drawn in software.
