# A ring’s shadow by its slant

Taken 2026-12-15 on `claude/amazing-euler-f6hfua` from `main` at d8cbe681d, against that `main`. Software GL (SwiftShader). The probes were the session’s own and are not kept. The sum is `src/lib/three/ringShadow.js`’s `ringThrough`, and its tests hold it to Beer and Lambert.

Before, a ring let through `1 − kα` of the light however the light crossed it (k 0.85 on the home worlds, 0.8 on the deep-space giants). Now the depth straight through is taken along the slant, `(1 − 0.85α)^(1/μ)` with μ the cosine to the ring’s normal, at least 0.05. Both shaders use the one `ringThrough`.

## What gets through

Old (deep-space giants / home worlds) → new, by the star’s height above the ring’s plane:

| strip α | 90° | 60° | 30° | 12° | 5° |
| --- | --- | --- | --- | --- | --- |
| 0.3 | 0.760 / 0.745 → 0.745 | → 0.712 | → 0.555 | → 0.243 | → 0.034 |
| 0.6 | 0.520 / 0.490 → 0.490 | → 0.439 | → 0.240 | → 0.032 | → 0.000 |
| 1 | 0.200 / 0.150 → 0.150 | → 0.112 | → 0.022 | → 0.000 | → 0.000 |

At normal incidence the deep-space giants go from 0.8 to 0.85 of α, the home worlds’ number: a small change in their look. With the star high the shadow barely changes. With it low, as it is on the map (Music’s star is 18° off its ring, Invincible’s 13°), the shadow deepens a lot: under a dense strip it is near black, as a real ring’s is.

## Music’s ring (the fixed scene)

`main` on the left, this branch on the right. The scene is the one from `../ring-shadow/README.md`: Music’s strip, tilt and radii, lit through `bodyLight`.

With the star 12° off the ring’s plane, the shadow band deepens. Over the whole frame, 6,829 pixels are darker by more than 8 of 255, and none lighter.

![the star 12° off the ring: main, this branch](music-12.jpg)

With the star 60° off it, from the star’s side, the shadow falls on the far side of the planet. Not one pixel changes by more than 8: at this height the slant only lengthens the way through by about 15 %.

![the star 60° off the ring: main, this branch](music-60.jpg)

## Aurelia (a deep-space giant, on the map)

`main` on the left, this branch on the right, from held views on its star’s side, the pace at its whole picture. Over Aurelia’s disc (a box round it, so the stars’ twinkle stays out), mean grey and pixels changed by more than 8:

| view | main | branch | darker | lighter |
| --- | --- | --- | --- | --- |
| from above the ring | 175.1 | 173.7 | 13,310 | 3,702 |
| from below the ring | 165.9 | 163.1 | 14,414 | 1,961 |

The lighter pixels are the cloud bands’ and the stars’ own movement between the two runs. The darker ones are the ring’s shadow, deeper. No page error and no shader error on either side.

![Aurelia from above its ring: main, this branch](aurelia-a.jpg)

![Aurelia from below its ring: main, this branch](aurelia-b.jpg)
