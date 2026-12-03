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
- **The ground’s detail scans are read at an anisotropy of four on `high`** (`world/ground.js`’s `SCAN_ANISO`; sixteen on `ultra`). With the reads cut down the scans were still over half the frame wherever level ground runs away from the eye, and it was the sixteen: the pitch at 959 ms a frame at sixteen, 729 at four, 527 at one (the same view, `VIEW=640x400`).
- **The arrival’s sets are built when it is first played** (`arrivalLater.js`): the station, the boats and the forty in them, the steps and the Hat were built at every boot. A visitor already sorted now stands on the lawn with 79 programs and 65 textures where there were 98 and 71, and in the Great Hall with 152,000 triangles where there were 523,000 (the arrival’s sets were being drawn under the room).
- **Under the pace the grounds let go of the mirror, then the blades** (`world/grounds.js`’s `lower`, steps 2 and 3): the module’s `lowerQuality` did nothing until now.
- **The bell is baked a slice a frame** (`world/ambience.js`): all at once it was 60 ms in the frame of the first key pressed.

### After: the branch on 2026-12-03 (`after.json`), against the before

The same script, the same poses, the same pixels.

| tier | pose | draws | k tris | programs | textures | p50 ms before | p50 ms after | |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| high | the arrival’s station | 82 → 73 | 97 → 85 | 40 → 41 | 50 → 51 | 1539.6 | 1327.8 | −14 % |
| high | the shore in the boat | 87 → 77 | 874 → 1013 | 101 → 97 | 78 → 79 | 9866 | 4175.4 | −58 % |
| high | the lawn, mid-afternoon | 161 → 117 | 780 → 886 | 98 → 79 | 71 → 65 | 4027.1 | 2106.7 | −48 % |
| high | the lawn, the first night | 165 → 112 | 807 → 884 | 101 → 80 | 71 → 65 | 4228.8 | 2061.7 | −51 % |
| high | the south shore, dusk | 77 | 960 | 94 | 69 | – | 2915 |  |
| high | Hogsmeade’s street | 42 → 28 | 469 → 586 | 112 → 97 | 73 → 70 | 6365.3 | 2380.4 | −63 % |
| high | the pitch in a match | 98 → 94 | 614 → 876 | 108 → 104 | 72 → 71 | 8251.4 | 2552.9 | −69 % |
| high | the Great Hall | 98 → 71 | 523 → 152 | 154 → 132 | 103 → 88 | 2444.2 | 2240.2 | −8 % |
| high | the Grand Staircase | 168 → 132 | 109 → 26 | 225 → 186 | 97 → 92 | 1598.4 | 1544.4 | −3 % |
| high | the lawn again, the rooms left | 165 → 115 | 849 → 906 | 237 → 188 | 97 → 89 | 4359.3 | 2134.7 | −51 % |
| low | the arrival’s station | 45 → 45 | 23 → 23 | 29 → 29 | 32 → 32 | 251.8 | 247.4 | −2 % |
| low | the shore in the boat | 68 → 68 | 153 → 153 | 62 → 62 | 45 → 46 | 304 | 310.4 | 2 % |
| low | the lawn, mid-afternoon | 67 → 40 | 114 → 74 | 49 → 28 | 34 → 21 | 222 | 206.9 | −7 % |
| low | the lawn, the first night | 67 → 40 | 114 → 74 | 49 → 28 | 34 → 21 | 220 | 206.7 | −6 % |
| low | the south shore, dusk | 42 | 83 | 32 | 26 | – | 277.8 |  |
| low | Hogsmeade’s street | 27 → 21 | 103 → 82 | 55 → 34 | 35 → 27 | 251.3 | 239.4 | −5 % |
| low | the pitch in a match | 54 → 46 | 103 → 82 | 53 → 38 | 34 → 27 | 316 | 309.5 | −2 % |
| low | the Great Hall | 66 → 58 | 179 → 121 | 94 → 69 | 53 → 51 | 365 | 334.1 | −8 % |
| low | the Grand Staircase | 88 → 82 | 32 → 11 | 151 → 114 | 47 → 46 | 209 | 204.8 | −2 % |
| low | the lawn again, the rooms left | 65 → 38 | 113 → 73 | 159 → 116 | 44 → 43 | 220.5 | 208 | −6 % |

Outside on `high` a frame is half to a third of what it was, with fewer draws, programs and textures at every pose; the triangles are up where the new blades are (300,000 of them on `high`, inside the design’s 1,400,000). `low` was already cheap and is a little cheaper. The rooms are the rooms lane’s and are measured here only for what the frame’s changes did to them.

| | before | after |
| --- | --- | --- |
| the arrival’s station | ![](frame-before-station.webp) | ![](frame-after-station.webp) |
| the shore in the boat | ![](frame-before-boats.webp) | ![](frame-after-boats.webp) |
| the lawn, the first night | ![](frame-before-lawn-night.webp) | ![](frame-after-lawn-night.webp) |
| the lawn, mid-afternoon | ![](frame-before-lawn.webp) | ![](frame-after-lawn.webp) |

### Not measured, and found on the way

- **WebGPU.** No adapter comes up in the container’s headless Chromium (`GPU=webgpu node scripts/perf-probe.mjs hogwarts` never reaches the world), so TRAA’s and the ink line’s cost and the pipelines made late are for the owner’s desktop to read; “not assessed” is not a pass.
- **A hitch over 50 ms** means nothing on a software renderer, where every frame is one. What stands in for it here: shaders linked while standing at a pose (0 to 14 once a pose has settled; 55 in the boat, as the arrival’s sets come in while the ride is already playing: the village lane’s), mid-frame compiles by the frame guard’s count (0 everywhere), and the main thread’s 3 to 18 ms.
- **The main thread’s profile** (`PROFILE=1`): nothing of the world’s own over a millisecond a frame. Two things three’s node renderer does on WebGL 2 are the bulk of it: every kit pool’s instance matrices sent again whole each half second (410 KB a pool, `lib/three/kitNodes.js`), and a uniform buffer of an instanced mesh under a thousand instances sent again at every draw of it in every pass (about 95 a frame, 8 KB each).
- **Entering a room** holds the frame for its build and its shaders’ links together (4.4 s here in the Great Hall, 2.9 s of it waiting on links): `rooms/host.js`, the rooms lane’s.
- **A dark band across level ground from the air**, where the sun’s far cascade ends: there on `main` with or without the cadence, gone with `SKIP=shadows`; `lib/three/light/sun.js`’s.
