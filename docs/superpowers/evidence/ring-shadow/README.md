# A ringed world and its ring, each in the other’s shadow

Taken 2026-12-14 on `claude/amazing-euler-f6hfua` from `main` at 6e2935c0b. Software GL (SwiftShader). The probes were the session’s own and are not kept; the hooks are `src/lib/three/ringShadow.js` and its tests.

## The hooks on their own

The scene is a sphere and a ring, built as `planets.js` builds Music’s. The ring has the same tilt, the same radii in planet radii and the same strip (`ringPass.js`’s `BANDS.music`), and is lit the same way (a standard material with its emissive). The planet is lit through `bodyLight`. The scene is fixed and drawn twice with the same camera: on the left without the hooks, on the right with them. The sun is put 33° off the ring’s plane, so both shadows read at this size. In the map, Music’s star is 18° off it, and Invincible’s is 13°.

From the sunward side: the ring’s strip lies across the planet, and the planet’s shadow cuts the ring behind it (top right).

![the sunward side: without, with](bench-day.jpg)

From above, the star behind the planet: the planet’s shadow across the ring.

![from above: without, with](bench-top.jpg)

From the side: the ring’s shadow, banded as its strip is, across the day side.

![from the side: without, with](bench-side.jpg)

## On the map

Worked out from the live uniforms at Music and at Invincible, each from 3.2 of its radii out on its star’s side. The share is of 4,000 random points of the planet’s sunlit half, those whose light the ring takes 3 % or more of:

| world | ring’s strip from / to (world units) | ring’s opacity | star off the ring’s plane | share of the day side shaded | darkest |
| --- | --- | --- | --- | --- | --- |
| Music | 100 / 152 | 1 | 18.1° | 14.9 % | 0.17 of the light |
| Invincible (its dust) | 115 / 153 | 0.2 | 13.5° | 4.9 % | 0.91 of the light |

Invincible’s ring is a faint band of dust (`DUST_OPACITY`), so its shadow is faint too. Its rocks take the planet’s shadow with the dust, and cast none of their own. No page error and no shader error at either world.

![Music from its sunward side, on the map](music.jpg)

A frame of the map can’t hold a before and after: the worlds turn and things fly through between two frames. And in the held views tried here (`__universeDebug.state.held` with a view of its own), the scene counted neither world as in view, so their ticks did not run, this one included. Flown to, they ran.
