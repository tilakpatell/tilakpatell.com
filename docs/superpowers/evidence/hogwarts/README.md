# Hogwarts: the evidence

The numbers and the pictures the Hogwarts lanes keep (the design’s §2 and §4.14: `docs/superpowers/specs/2026-10-21-hogwarts-world-design.md`). Data and text only; a picture over 1 MB goes to the bucket through `scripts/assets-publish.mjs` and is linked from here.

## Lane C, task 1: the grounds and the castle outside

Measured on 2026-10-21 on the owner’s desktop (the node renderer on WebGPU, its graphics chip), headless Chromium at 1440 × 900, `/hogwarts?at=dusk` (the world’s 19:54 on the first night of the term: the windows coming on, the sky still lit), after the world had drawn for six seconds at each pose. `renderer.info`: the last frame’s draws and triangles (the lake’s mirror on high is its own render, before the frame’s, and isn’t in them), and the geometries and textures the renderer holds. The poses are the design’s six, as far as the grounds reach before the rooms land: the castle across the lake from a boat, the lawn below the east front, the great doors, the courtyard door to the Grand Staircase, the pitch, the station.

| pose | where | high: draws | high: triangles | high: geometries / textures | low: draws | low: triangles | low: geometries / textures |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- |
| a boat on the lake | 300 m south of the castle, 2.2 m over the water | 84 | 550,716 | 45 / 59 | 24 | 65,141 | 16 / 21 |
| the lawn | below the east front, looking up at it | 104 | 687,495 | 47 / 63 | 27 | 68,217 | 17 / 21 |
| the Great Hall’s door | the great doors from the steps | 98 | 603,070 | 50 / 63 | 27 | 73,231 | 17 / 21 |
| the Grand Staircase’s door | the courtyard door, from the courtyard | 99 | 659,407 | 47 / 63 | 27 | 67,843 | 17 / 21 |
| the pitch | the south end, looking up its length | 56 | 538,869 | 51 / 61 | 27 | 85,806 | 20 / 27 |
| the station | the platform, the lake’s arm beyond | 60 | 885,434 | 53 / 65 | 24 | 83,923 | 18 / 21 |
| **the most** | | **104** | **885,434** | | **27** | **85,806** | |
| the design’s ceiling (§2) | | 400 | 1,400,000 | | 220 | 450,000 | |

What the tiers draw (`world/hooks.js`’s `TIERS`, the design’s §4.14): low draws no shadows, no blades, no scans on the ground and the far castle always (one draw, its windows baked into it); mid casts the sun’s shadow to 40 m, grows the blades and draws the near castle within 150 m; high casts to 60 m, mirrors the castle in the lake (a half-size picture of the castle, the hills and the ground, its own draws) and keeps the ink line for the cast; ultra draws the near castle to 420 m and adds ambient occlusion.

The grounds build in about a second before the first frame (the land baked into 4 m grids, about 200 ms; the ground’s maps, 300 to 500; the castle near and far, 60 to 200; on a machine running three other lanes’ builds the same work took two and a half seconds), each step handing the browser its turn.

The pictures (960 × 600, WebP, here):

- `c1-dusk.webp`: the castle across the lake from a boat at dusk, the windows coming on and the lake giving them back
- `c1-shore.webp`: from the south shore at noon, the whole of it on its crag and in the water
- `c1-noon.webp`: the cliff and the Great Hall at noon
- `c1-night.webp`: from a boat at midnight, the moon up

What is left for the grounds’ second task (`world/grounds/`): the Whomping Willow, Hagrid’s hut, the greenhouses’ insides, the pitch’s hoops and stands, the forest’s edge, the covered bridge’s sway, the station.

## The frame, the light and the land: the measure (2026-12-03)

`node scripts/hogwarts-check.mjs` stands at the design’s six fixed poses and three more (the arrival’s station, the lawn by night, the lawn again once the rooms are left; the south shore joined later, for the lake’s own cost) on `high` and `low`, and writes a row each: the frame’s draws and triangles as the graphics chip was sent them (every GL call of the frame, the shadow passes, the lake’s mirror and the post chain’s own among them, so more than `renderer.info` says of the last scene pass), programs and textures live, the frame times’ spread, shaders linked while standing there, three’s mid-frame compiles as the frame guard counts them, and the main thread’s share of a frame. `node scripts/perf-probe.mjs hogwarts` is the journey (the load, the lawn stood on and walked, the Great Hall, a match), with `PROFILE=1` for where the main thread’s time goes. The poses and the design’s budget are `scripts/lib/hogwarts-poses.mjs`; the numbers of a run are `<LABEL>.json` and `<LABEL>.md` here, its pictures under `lab/hogwarts/` (not kept: the script remakes them).

The container draws in software (SwiftShader, four cores), so a frame’s time here is for comparing one run with the next and never a claim about a real chip. The pace is held for a run (`lib/three/pace` would soften every pose on a software renderer), so each pose is the same pixels every time: 1440 × 824 of canvas at the tier’s own ratio (1.25 on `high`, 1 on `low`).

### Before: `main` on 2026-12-03 (`before.json`)

| tier | pose | draws | k tris | programs | textures | geometries | p50 ms | p95 ms | worst 1 % ms | max ms | over 50 ms | linked | mid-frame | main ms | ready s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| high | the arrival’s station | 82 | 97 | 40 | 50 | 45 | 1539.6 | 1811.4 | 1811.4 | 1811 | 19 | 3 | 0 | 7.1 | 26.7 |
| high | the shore in the boat | 87 | 874 | 101 | 78 | 92 | 9866 | 10060.9 | 10060.9 | 10061 | 3 | 60 | 0 | 193 | – |
| high | the lawn, mid-afternoon | 161 | 780 | 98 | 71 | 80 | 4027.1 | 4174.3 | 4174.3 | 4174 | 7 | 11 | 0 | 12.3 | 70.3 |
| high | the lawn, the first night | 165 | 807 | 101 | 71 | 80 | 4228.8 | 4382 | 4382 | 4382 | 7 | 0 | 0 | 9.8 | – |
| high | the pitch in a match | 98 | 614 | 108 | 72 | 106 | 8251.4 | 9696.6 | 9696.6 | 9697 | 3 | 3 | 0 | 17.9 | – |
| high | Hogsmeade’s street | 42 | 469 | 112 | 73 | 85 | 6365.3 | 6392.1 | 6392.1 | 6392 | 4 | 4 | 0 | 9.9 | – |
| high | the Great Hall | 98 | 523 | 154 | 103 | 127 | 2444.2 | 3163.4 | 3163.4 | 3163 | 11 | 6 | 0 | 9.2 | – |
| high | the Grand Staircase | 168 | 109 | 225 | 97 | 129 | 1598.4 | 1709.2 | 1709.2 | 1709 | 18 | 0 | 0 | 6.4 | – |
| high | the lawn again, the rooms left | 165 | 849 | 237 | 97 | 98 | 4359.3 | 4452.7 | 4452.7 | 4453 | 6 | 0 | 0 | 17 | – |
| low | the arrival’s station | 45 | 23 | 29 | 32 | 48 | 251.8 | 293 | 297.3 | 299 | 118 | 0 | 0 | 2.9 | 13.8 |
| low | the shore in the boat | 68 | 153 | 62 | 45 | 96 | 304 | 354.2 | 414.2 | 414 | 97 | 1 | 0 | 3.6 | – |
| low | the lawn, mid-afternoon | 67 | 114 | 49 | 34 | 46 | 222 | 253.6 | 277 | 279 | 134 | 0 | 0 | 3.9 | 16.7 |
| low | the lawn, the first night | 67 | 114 | 49 | 34 | 46 | 220 | 254.6 | 331.5 | 366 | 134 | 0 | 0 | 3.7 | – |
| low | the pitch in a match | 54 | 103 | 53 | 34 | 67 | 316 | 358.4 | 392.1 | 392 | 95 | 0 | 0 | 3.6 | – |
| low | Hogsmeade’s street | 27 | 103 | 55 | 35 | 47 | 251.3 | 300.5 | 338.3 | 345 | 117 | 0 | 0 | 3 | – |
| low | the Great Hall | 66 | 179 | 94 | 53 | 86 | 365 | 422 | 463.9 | 464 | 80 | 0 | 0 | 4.7 | – |
| low | the Grand Staircase | 88 | 32 | 151 | 47 | 87 | 209 | 250.8 | 289.2 | 298 | 141 | 0 | 0 | 3.5 | – |
| low | the lawn again, the rooms left | 65 | 113 | 159 | 44 | 57 | 220.5 | 248.3 | 281.1 | 293 | 135 | 0 | 0 | 3.8 | – |

What it says:

- Every pose is inside the design’s table (400 draws and 1,400,000 triangles outside on `high`, 220 and 450,000 on `low`, 300 and 800,000 in a room) with most of it unspent: the worst is 874,000 triangles in the boat.
- The frame is not the main thread’s: 3 to 18 ms of a frame is script (193 ms in the boat is shaders still being linked, sixty of them, as the arrival’s sets come in). It is the pixels: `high` costs eighteen times `low` at the lawn for the same view.
- A room is not let go of: 98 programs and 71 textures at the lawn, 237 and 97 back at it after the Great Hall and the Grand Staircase.
- Hogsmeade’s street is an empty moor on `main`: the village is not stood on the grounds yet.

### Where the frame goes (the lawn, `high`, one thing left out at a time)

`SKIP=<part> VIEW=640x400 TIERS=high node scripts/hogwarts-check.mjs lawn` (`?skip=`, `world/grounds.js`): the same pose with one part of the grounds not drawn or one pass of the chain not run, against the whole at 1,133 ms a frame.

| left out | frame ms | saved | share |
| --- | ---: | ---: | ---: |
| nothing | 1,133 | | |
| the ground’s photo scans (`scans`) | 469 | 664 | 59 % |
| the castle | 1,000 | 133 | 12 % |
| the lake’s mirror (`reflection`), no water in view | 1,007 | 126 | 11 % |
| the sun’s shadows | 1,051 | 82 | 7 % |
| the scatter (trees, bushes, tufts) | 1,082 | 51 | 5 % |
| the grade | 1,105 | 28 | 2 % |
| the blades | 1,116 | 17 | 2 % |
| bloom, the sky, the canopy, the anti-aliasing | | under 12 each | |
| scans, mirror, shadows, blades, bloom, grade and anti-aliasing together | 302 | 831 | 73 % |

### The first fixes (the same three poses, `VIEW=640x400`, `high`, `main` against the branch)

| pose | `main` ms | branch ms | |
| --- | ---: | ---: | --- |
| the lawn | 1,122 | 614 | −45 % |
| the south shore, dusk | 2,790 | 1,444 | −48 % |
| the pitch in a match | 2,371 | 929 | −61 % |

- **The ground reads only the scans a point wears** (`world/ground.js`). Every scan at every size on every pixel was about thirty texture reads a pixel: a lawn a hundred metres off read the cliff’s rock six times to multiply by nought. Each read but the lawn’s own now sits behind the weight it is mixed by, with the ground’s slopes across the screen taken once before any branch and handed to the reads inside one (`grad`); a lawn pixel is about eight reads. The picture is the same (the weights under 0.004 are the ones not read).
- **The lake’s mirror is drawn when there is water to see, and on `high` every other frame** (`rules/mirror.js`, `world/lake.js`): the water is known as a grid of points and the frame asks whether any is in view. On the lawn facing the castle it was a second drawing of the whole grounds for a picture nobody saw.
- **The water’s ripple is a picture, read twice** (`world/lake.js`’s `rippleData`): it was twelve evaluations of a noise a pixel. And the sky the water gives back is the plain one where the mirror’s picture covers it.
- **The far shadow cascade is drawn every fourth frame** (`lib/three/light/sun.js`’s cadence, asked for by `world/grounds.js`).
