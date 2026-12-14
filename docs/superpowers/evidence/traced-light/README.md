# The light traced against the worlds: off and on, and the numbers

The pictures and numbers for `docs/decisions/2026-12-14-light-is-traced-against-the-worlds-as-spheres.md`, taken 2026-12-14 on `claude/traced-light` (before `main` at b7f53de5 was merged in). Software GL (SwiftShader), 1280 × 720, High, the pace held at its whole picture (`--level 0`): the pictures are right, a frame’s time means nothing, and none was taken. The time is owed on the owner’s machine (`scripts/perf-probe.mjs`, with `__universeDebug.light.parts({ trace })` off and on).

```
node scripts/traced-light-shots.mjs --quality high --poses falcon-sun,belt,station,middleearth-limb,middleearth-night
node scripts/traced-light-shots.mjs --quality high --poses umbra-middleearth,umbra-caribbean
```

In each picture the left is the trace held off (`light.parts({ trace: false })`) and the right on, a few frames apart. The scene moves between the two (the rocks drift, the station turns, a world’s things go round it), so only the light is to be compared. Every pose compiled and drew with no page error: the shader is good in WebGL 2.

## What they show, plainly

At the five fixed poses the trace changes little that the eye can find: nothing in them stands in a world’s shadow, and the Falcon’s hull is rough enough that a world in its reflection is a soft share of the probe’s, which already holds that world blurred. The two umbra poses (the ship moved straight behind a world from its star) show the key at the ship put back whole (`fix` at its cap, 20; 16.7 on red, where Middle-earth’s air bends its sunset round) and each point’s own shadow laid on, so the ship is as dark as before and not darker; the chase camera had not come round to the ship there, so those two are numbers only. A pose with a station or a ship in a moon’s shadow, and a glossy hull close to a world, is owed ([the hand-off](../../HANDOFF-space-light.md)).

## Parked at the Home station

![the Home station against the sun: off, on](high-station.jpg)

## Above the belt, out from the sun

![the Falcon against the sun: off, on](high-falcon-sun.jpg)

## In the belt

![the Falcon in the belt: off, on](high-belt.jpg)

## By Middle-earth’s limb, and over its night side

![the Falcon at Middle-earth’s limb: off, on](high-middleearth-limb.jpg)

![the Falcon over Middle-earth’s night side: off, on](high-middleearth-night.jpg)

## The numbers

From `high.json`. `casters` are the worlds traced against, nearest first; `fix` the key’s correction at the ship (1 in the sun); `calls` the frame’s draw calls off and on (they move with the scene, not the trace: it adds no pass and no draw); `mean` the picture’s mean, 0 … 255; `changed` the share of pixels that moved by more than 2 between the two (the scene’s motion counted in).

| pose | casters | fix | calls off → on | mean off → on | changed |
| --- | --- | --- | --- | --- | --- |
| falcon-sun | transformers, marvel, invincible | 1, 1, 1 | 96 → 97 | 100.36 → 100.35 | 6.2 % |
| belt | transformers, marvel, invincible | 1, 1, 1 | 67 → 67 | 53.94 → 53.78 | 42.6 % (rocks drifting) |
| station | transformers, marvel, invincible | 1, 1, 1 | 99 → 99 | 115.57 → 116.53 | 35.9 % (the station turning) |
| middleearth-limb | middleearth, potter, rickmorty | 1, 1, 1 | 45 → 45 | 57.93 → 57.90 | 7.7 % |
| middleearth-night | middleearth, potter, rickmorty | 1, 1, 1 | 69 → 48 | 65.28 → 65.28 | 6.2 % |
| umbra-middleearth | middleearth, potter, rickmorty | 16.67, 20, 20 | 46 → 45 | 68.94 → 68.03 | 6.6 % |
| umbra-caribbean | caribbean, travel, office | 20, 20, 20 | 47 → 46 | 55.13 → 55.12 | 13.2 % |

Passes added by the trace: none. Its cost is in the lit materials’ fragment shader: per lit fragment, three worlds for the shadow (two `asin`, an `atan`, and the overlap’s two `acos` where a world is near the star’s disc) and, below `TRACE.rough`, three for the reflection.

## Again, after the physical look

`main` at 96fa4710 merged in (#2456: the map's physical look, the house shade off), three poses shot again the same way: every shader compiled, no page error, nothing added.

| pose | fix | calls off → on | mean off → on |
| --- | --- | --- | --- |
| station | 1, 1, 1 | 104 → 104 | 119.56 → 119.08 |
| middleearth-limb | 1, 1, 1 | 50 → 50 | 57.85 → 57.80 |
| umbra-middleearth | 16.67, 20, 20 | 51 → 50 | 67.80 → 67.83 |
