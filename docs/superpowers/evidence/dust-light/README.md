# A star’s glare in the dust: the shafts off and on, and the numbers

The pictures and numbers for `docs/decisions/2026-12-13-a-stars-light-is-seen-in-the-dust.md`, taken 2026-12-13 on `claude/youthful-goldberg-27fndv` with `main` at 85047d9b merged in. Software GL (SwiftShader), 1280 × 720, the pace held at its whole picture (`--level 0`): the pictures are right, a frame’s time means nothing, and none was taken.

```
node scripts/dust-light-shots.mjs --quality high --poses belt-sun,station,falcon-sun --full
node scripts/dust-light-shots.mjs --quality mid --poses belt-sun
node scripts/dust-light-shots.mjs --quality low --poses belt-sun
```

In each picture the left is the shafts held off (`__universeDebug.dust(0)`), the middle as the place has them, and the right, where there is one, the gain held at 1: a belt’s dust wherever the pose is. The scene moves between the three (the rocks drift, the station turns), so only the light is to be compared.

## In the belt, the sun behind the ship (high)

![the Falcon in the belt against the sun: off, on](high-belt-sun.jpg)

## Parked at the Home station (high)

![the Home station against the sun: off, on, at a belt’s strength](high-station.jpg)

## Above the belt, out from the sun (high)

![the Falcon against the sun from open space: off, on, at a belt’s strength](high-falcon-sun.jpg)

## In the belt (mid)

![the same pose as the first, on mid: off, on](mid-belt-sun.jpg)

## The numbers

`mean` is the frame’s mean brightness, 0 to 255, over the whole screenshot with its HUD.

| level of detail | pose | the dust round the eye | gain | the light added at its most (linear r, g, b) | mean, off | mean, on |
| --- | --- | --- | --- | --- | --- | --- |
| high | `belt-sun` | 1 | 1 | 0.4, 0.269, 0.157 | 95.44 | 100.64 |
| high | `station` | 0.458 | 0.476 | 0.191, 0.128, 0.075 | 105.52 | 107.92 |
| high | `falcon-sun` | 0.3 | 0.3 | 0.12, 0.081, 0.047 | 101.17 | 103.82 |
| mid | `belt-sun` | 1 | 1 | 0.4, 0.269, 0.157 | 95.55 | 104.39 |
| low | `belt-sun` | 1 | 1 (wanted) | none: no pass is made | 94.67 | 94.43 |

- No page error and no shader error at any of the three levels.
- The pass is one draw of a quarter-size target (400 × 225 here, the scene being drawn at 1600 × 900). The frame’s draw calls read 96 to 99 at these poses with the shafts off or on: the rocks in view move them by more than the one.
- At the station the dust round the eye is 0.458: the station sits at the belt’s inner edge. The gain there is the eased one, read as the ship settled at its park, so it is not exactly the dust.
- Before the pace was held, every picture of the map from this container was taken at the pace’s last step, where the shafts are off and much of the map’s light with them: a chip that draws in software calibrates there. `universe-check.mjs` has `--level 0` for the same reason.

## What was tried first, and read as fog

Two rules were built and looked at before this one: the dust’s glow as a rule of the distance from the star (six of its radii out), times how much of the way to the star was clear; and the same with the glow drawn in to three radii and nothing added on the star’s disc. The home sun is some 45° across from the home stations, so either glow covered the frame: at a strength that showed, the sun’s face, the gas giant and every hull were washed; at a strength that did not wash, nothing could be seen. Their pictures were not kept.
