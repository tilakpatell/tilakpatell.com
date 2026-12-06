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

What is left for the grounds’ second task (`world/grounds/`): the Whomping Willow, Hagrid’s hut, the greenhouses’ insides, the pitch’s hoops and stands, the forest’s edge, the covered bridge’s sway, the station. (Done in task 2, below.)

## Lane C, task 2: the landmarks

Measured on 2026-10-21 the same way (the desktop’s graphics chip on WebGPU, 1440 × 900, the world’s dusk), with the landmarks built and every lane on `main` in the world with them (Lane D’s rooms and arrival, Lane E’s wand, broom and match, Lane F’s Map, term and notice board), so the counts are the whole world’s, not the grounds’ alone. The poses are fixed now, so a later lane can measure the same ones: each a camera through the development hook’s `view(at, look)` (heights over the ground where it stands):

| pose | the camera (x, z; eye over the ground) → where it looks | high: draws | high: triangles | high: memory (textures / geometry) | low: draws | low: triangles | low: memory |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- |
| a boat on the lake | (10, 250) 2.2 m over the water → the castle, (−10, 70, −40) | 175 | 674,364 | 342 / 24 MB | 111 | 147,381 | 35 / 5 MB |
| the lawn | (196, −14), 1.7 m → the castle’s east front | 220 | 858,727 | 368 / 46 MB | 94 | 137,825 | 35 / 6 MB |
| the Great Hall’s door | (72, −8), 1.7 m → the great doors | 130 | 759,350 | 368 / 46 MB | 43 | 104,435 | 36 / 5 MB |
| the Grand Staircase’s door | (32, −36), 1.7 m → the courtyard door | 129 | 736,567 | 368 / 47 MB | 42 | 101,941 | 36 / 6 MB |
| the pitch | (300, 34), 1.7 m → up its length | 97 | 597,134 | 368 / 48 MB | 53 | 108,837 | 36 / 6 MB |
| the station | (540, −452), 3.3 m → along the platform | 92 | 862,263 | 370 / 51 MB | 49 | 124,469 | 39 / 6 MB |
| **the most** | | **220** | **862,263** | | **111** | **147,381** | |
| the design’s ceiling (§2) | | 400 | 1,400,000 | | 220 | 450,000 | |

Since task 1 the draws went up with the other lanes’ things in the world (the wand and its practice set, the broom, the Map’s figures, the notice board) and with the landmarks: the Willow five draws (its trunk, its bones, its fronds, its crown, the book), the hut and its paddock eight, the greenhouse’s insides five, the pitch five, the forest’s edge three, the stone circle one, the station nine. The triangles hardly moved: everything a landmark repeats is instanced (the Willow’s bones and fronds, the pumpkins, the logs, the pots and plants, the Tentacula’s vines, the sleepers, the smoke, the centaurs) and the rest is merged by material. The memory is the renderer’s own count, render targets and all: on high the textures are mostly the chain’s targets at the window’s size. Inside Hagrid’s hut: 19 draws, 1,950 triangles.

Where the landmarks are walked, the counts stay under the ceiling too: the Willow’s slope at noon 165 draws and 1,034,953 triangles, the hut 147 and 1,122,702, the stone circle with the castle behind it 212 and 1,061,388, the forest’s edge at night 113 and 1,320,587 (the pines in sight, the most of anywhere on the grounds).

The pictures (960 × 600, WebP, here):

- `c2-willow.webp`: the Whomping Willow on its slope at noon, its limbs drooping, its fronds stirring
- `c2-hut.webp`: Hagrid’s hut, its smoke, the woodpile, the paddock’s fence and the forest behind
- `c2-pitch.webp`: the pitch from over the staff stand: the six stands in the houses’ colours, the hoops, the lake’s arm beyond
- `c2-greenhouse.webp`: inside greenhouse three: the benches, the pots and the Tentacula at the far end
- `c2-circle.webp`: the stone circle at the covered bridge’s end, the castle beyond
- `c2-station.webp`: Hogsmeade station at noon, the scarlet train (a stand-in until the cast lane’s Express) at the platform
- `c2-forest.webp`: the forest’s edge at night, the lanterns lit down the path
- `c2-hutroom.webp`: inside Hagrid’s hut, the fire and the kettle

## Lane 2: the castle outside and the landmarks, in relief

Measured on 2026-12-03 in a cloud container: headless Chromium on software GL (SwiftShader), 960 × 600, `/hogwarts?at=lawn` with a save that has seen the arrival, the camera put by the development hook’s `view` over the ground at each pose, `renderer.info` read after five seconds. Main is `f78a9910b`, shot the same way from its own checkout. A frame’s triangles are everything it draws: the view, the sun’s cascades and the lake’s mirror.

| pose | main: draws | main: triangles | this lane: draws | this lane: triangles |
| --- | ---: | ---: | ---: | ---: |
| the great doors, from the lawn (noon) | 112 | 798,459 | 105 | 805,377 |
| the great doors, close | 107 | 742,499 | 115 | 842,336 |
| the great doors at night | 112 | 788,595 | 121 | 912,876 |
| the lawn at dusk | 139 | 763,881 | 157 | 940,148 |
| the viaduct | 150 | 930,971 | 154 | 997,142 |
| the pitch’s stands | 107 | 641,391 | 153 | 901,986 |
| Hagrid’s hut | 74 | 980,421 | 110 | 1,040,946 |
| the station | 61 | 877,433 | 102 | 653,408 |
| the south shore at dusk | 110 | 781,771 | 154 | 853,959 |
| the Owlery (the most this lane saw) | | | 96 | 1,041,102 |
| the design’s ceiling (§2) | 400 | 1,400,000 | 400 | 1,400,000 |

On `low` the same poses draw at most 109 times and 379,665 triangles (the pitch’s stands; the ceiling is 220 and 450,000).

What it cost on the way, and what brought it back: with the models in and nothing trimmed the pitch’s view was 1,415,541 triangles and the Owlery’s 1,389,810; the station was 680 draws while each carriage was its ninety parts. Merging a model’s parts by material took the station to 157 draws; mirroring the far castle’s one draw in place of the near castle, casting from the castle only within 190 m and from a model’s near cut only, and not drawing a set of models past 420 m took the pitch to 892,865.

The pairs (main on the left, this lane on the right; WebP, here):

- `l2-doorsclose-noon.webp`, `l2-doors-noon.webp`: the great doors: a portal in orders over steps, boarded leaves on strap hinges, windows in surrounds with mullions and sills, a plinth course and string courses
- `l2-doors-night.webp`: the same at night: the lit windows’ mullions dark against the pane, their reveals and sills warm
- `l2-lawn-dusk.webp`: the castle from the lawn at dusk
- `l2-viaduct-noon.webp`: the viaduct: its piers run to the deck, the arches ringed in voussoirs (and the slivers at their feet gone)
- `l2-stands-noon.webp`: the pitch: pleated canvas, gored roofs, a timber tower in each gap
- `l2-hut-noon.webp`: Hagrid’s hut, the model in place of the octagon
- `l2-station-noon.webp`: the station: the brick house and the Express in place of the boxes
- `l2-shore-dusk.webp`: across the lake at dusk, the mirror now the castle’s light cut
- `l2-cloister-noon.webp` (both this lane’s): the cloister along the courtyard’s east wall, and inside greenhouse three through its panes

Later slices (the porch over the great doors, the cloister, the walls’ buttresses, loops and corbels, lead hips and lucarnes) took the great doors from the lawn to 122 draws and 995,736 triangles and the courtyard to 117 and 1,067,175; the most this lane has seen on `high` is the courtyard looking at the clock tower, 132 and 1,151,055. A model is fetched when you first come within 470 m of it: from the lawn the hut, the stone circle, the station’s house and the Express (6.4 MB) are not fetched until walked toward.

After the tower heads, the flèche, the Owlery’s loft, the bridge’s roof, the jetty and the boats: the lawn 130 draws and 909,634 triangles, the Owlery 96 and 1,063,711, the boathouse from the water 145 and 903,241, the south shore at dusk 155 and 895,562.

The lane’s last numbers (head `5beb17050`, the same poses): on `high` the great doors 119 draws and 981,409 triangles, at night 125 and 1,006,973; the lawn at dusk 161 and 1,027,648; the castle from the lake 175 and 1,027,609; the courtyard at the clock tower 135 and 1,197,457; the Owlery at night 107 and 1,276,583 (the most); the pitch’s stands 154 and 945,722; the hut 110 and 1,036,793. On `low`: the doors 61 and 176,932, the lawn at dusk 67 and 157,131, the lake 113 and 253,970, the stands 107 and 408,025 (the most). `l2-doors-noon.webp`, `l2-doors-night.webp` and `l2-lawn-dusk.webp` are remade at that head; `l2-lake-noon.webp` (both this lane’s) is the castle from the lake and the boathouse’s door at the stair’s foot.

`l2-greenhouses-noon.webp` (both this lane’s): the greenhouses at noon and at night. Their glass takes the scene’s light (the model lit its panes from within at full strength whatever the hour, and across the lake at dusk they were the brightest thing on a dark shore: `l2-shore-dusk.webp` is remade without it) and writes its depth (the lake showed through them from above when it wrote none).

After lane 1’s frame (#1388) was merged in (head `26539bbc6`), the same poses: on `high` the great doors 108 draws and 1,201,382 triangles, the south shore at dusk 124 and 1,076,070, the castle from the lake 127 and 857,966, the lawn at night 107 and 1,076,995, the pitch’s stands 125 and 1,142,181; on `low` the doors 54 and 153,819, the lake 86 and 214,027, the stands 80 and 368,082. The lake still mirrors the castle’s light cut and the boathouse under `rules/mirror.js`.

The castle’s share of the lawn’s frame, by `scripts/hogwarts-check.mjs lawn` with and without `SKIP=castle` (`high`, 640 × 400, software GL, about eight frames a run, so a coarse figure): 1,029 ms a frame with it and 805 ms without, 145 draws and 1,207 k triangles against 123 and 913 k. The castle is about 22 % of the frame here, 22 draws and 294 k triangles a frame (the view and the cascades within 190 m). Lane 1 measured about 12 % for main’s castle before this lane’s relief; on a software renderer triangles cost as pixels do, so the share on a graphics chip will be nearer theirs. The stone’s reads are unchanged by this lane.

### Against main, back to back

One container, one after the other, `node scripts/hogwarts-check.mjs lawn pitch shore`, `VIEW=640x400`, software GL (a frame’s median; a run is a handful of frames, so a figure moves by several per cent between runs). Main is `184e2513a` (lane 1’s frame merged); “first” is this lane before the trims below, “trimmed” after them.

| pose | tier | main: p50 ms | first: p50 ms | trimmed: p50 ms | over main | triangles, main → trimmed |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| the lawn | high | 817 | 1,061 | 950 | +16 % | 892 k → 1,009 k |
| the south shore at dusk | high | 1,169 | 1,220 | 1,233 | +5 % | 1,000 k → 1,071 k |
| the pitch in a match | high | 839 | 864 | 863 | +3 % | 893 k → 1,083 k |
| the lawn | low | 57 | 101 | 59 | +3 % | 74 k → 85 k |
| the south shore at dusk | low | 82 | 92 | 82 | +1 % | 83 k → 90 k |
| the pitch in a match | low | 81 | 126 | 70 | −13 % | 82 k → 83 k |

What was trimmed: the castle’s fine work (the windows’ surrounds, mullions and sills, the string courses, the corbels, the buttresses’ set-offs, the walls’ loops) is a mesh of its own (`castle:fine`), drawn only within 175 m of the castle’s middle (the Owlery’s by its own distance) and into no shadow cascade; on `low` the pitch’s towers, the greenhouses and the boathouse are left out (low’s castle, the far cut, draws the kit’s own greenhouses and boathouse, as main’s low does), a landmark past 280 m is not drawn, and every other model is fetched and drawn from half as far. The `low` rows are the mean of two runs each, main and this lane alternating; `high` was not touched by that round.

Which kind of cost the rest is: the lawn again at a quarter of the pixels (`VIEW=320x200`) is 468 ms on main and 571 ms here on `high`, 22 ms and 38 ms on `low`. The gap is about the same milliseconds at either size (103 against 133 on `high`; measured before the last round on `low`, which then took the triangles out), so it is the triangles’ cost, not the pixels’: a software renderer pays for every vertex, a graphics chip barely notices these, and the frame stays inside the design’s ceiling.

### The first download, after #1386

What the world fetches up to fifteen seconds after its first frame, from a cold cache, by the network’s own log (asset files only, the page’s code left out; headless, the lawn’s start). Before #1386 none of the grounds’ models existed, so their share was nothing.

| visit | tier | #1386 as merged: all assets | of which the grounds’ models | after: all assets | of which the grounds’ models |
| --- | --- | ---: | ---: | ---: | ---: |
| returning (the lawn) | high | 14.4 MB | 3.70 MB | 11.7 MB | 0.95 MB |
| first (the arrival) | high | 15.4 MB | 0 | 15.4 MB | 0 |
| returning (the lawn) | low | 3.2 MB | 0 | 3.2 MB | 0 |

What #1386 fetched at the lawn: the boathouse’s middle cut (1.41) and light cut (0.59), the pitch’s towers (0.70), the Willow’s middle (0.46) and light cut (0.16), the greenhouses (0.25), the boats (0.13), the stones. What was wrong: both cuts of a model were fetched as soon as it was within 470 m. Now a model’s light cut is fetched within 330 m (the boathouse and its boats, under their cliff, within 200 m) and its middle cut only within 150 m; nothing is drawn past 320 m. What is left at the lawn is the towers’ and the greenhouses’ light cuts, both in sight from the start. On a first visit the grounds’ models are not fetched at all during the arrival; the rest of that download (the cast, the trees’ kit, the ground’s scans) is other lanes’.

### The castle’s scans, out of a first visit’s boot

The same log on main `03743c0e5` and with the castle’s three scans (`/cc0/castle`, 1.55 MB) fetched when the castle is first in reach rather than when the world opens:

| visit | tier | main: all assets | of which the castle’s scans | this: all assets | of which the castle’s scans |
| --- | --- | ---: | ---: | ---: | ---: |
| first (the arrival) | high | 13.07 MB | 1.55 MB | 11.52 MB | 0 |
| returning (the lawn) | high | 12.77 MB | 1.55 MB | 12.77 MB | 1.55 MB |
| first (the arrival) | low | 5.54 MB | 0 | 5.54 MB | 0 |
| returning (the lawn) | low | 3.21 MB | 0 | 3.21 MB | 0 |

A returning visitor stands within the castle’s reach, so fetches them at once as before; the far cut is drawn until they are in and the near castle after, so it never stands in its stand-in grey. `l2-boot-noon.webp`: the lawn’s start at noon at the first frame and two seconds in, main above and this below.

## The cast whole, and the hall inside its budget (2026-12-03, pull request #1397)

Lane 1’s second slice. The method for the figures: a bare page that loads one model on a classic renderer with one light (no world, no ink line, no shadows), so a fault that shows there is the model’s and one that only shows in the world is the world’s; then the same figure in the world, close, on `high`, `mid` and `low`.

### What the torn figures were

| test | what it showed |
| --- | --- |
| `high`, the ink hull off | still torn: not the hull |
| `high`, `?skip=shadows` | still torn: not the shadows |
| `high`, the `lo` cut | whole: the `hq` and `mid` cuts themselves |
| the cuts’ edges | every shared edge runs opposite ways in its two triangles: wound consistently, so not the winding (#1388’s reading) |
| normals against faces, Hagrid’s `hq` | 3,955 of 13,962 triangles have a corner normal facing away from its own face (`lo`: 291 of 2,496) |
| the same after `cast/normals.js` | 59 |
| skin weights along edges, Hagrid’s `mid` | 756 of 23,919 edges change by half or more from one end to the other, most between a shoulder and a thigh; Gimli of the Road’s cast: 30 of 37,539 |
| the crowd’s body, cut to 1,500 triangles, in plain grey | sound; with its picture on, shredded: the cut crosses the atlas’s seams |

- **Normals smooth to a crease** (`cast/normals.js`): the models’ normals were averaged by place alone, so where a coat’s outside and its lining share a point, or a seam is pleated back on itself, faces looking opposite ways shared a normal that pointed anywhere. Each corner now takes the faces round its place within 72° of its own.
- **The skin’s cliffs worn down** (`cast/skin.js`): a place whose weights differ from a neighbour’s by more than 0.12 is moved toward its neighbours’ mean until none does. At 0.3 the seated coat was still gashed.
- **The far crowd’s paint at its vertices** (`cast/paint.js`): a far body draws a colour a vertex, read from its picture made small; the near cut (within 6 m) keeps its seams and its picture.
- **The ink hull without folded triangles** (`cast/normals.js`’s `facing`): a triangle folded under its neighbours has its back to the eye, and pushed out it lay on the cloth as a black shard.

| | |
| --- | --- |
| Hagrid’s `hq` cut in plain grey under one light: the models’ normals above, made again below | ![](cast-normals.webp) |
| Seated in the boat on `high`: `main` before, the branch after | ![](cast-seated-high.webp) |
| Seated in the boat on `mid`: before, after | ![](cast-seated-mid.webp) |
| The hall’s crowd on `low`: before above, after below | ![](cast-crowd-low.webp) |
| The hall’s crowd on `high`: before above, after below | ![](cast-crowd-high.webp) |
| The loaded hall on `high`, after | ![](cast-hall-high.webp) |
| The hall at night on `high`, after, #1386 merged (a far body is its paint’s flat colours: no face at that distance) | ![](cast-hall-night.webp) |
| The platform on `high`, after | ![](cast-platform-high.webp) |

Left: seated on `high`, the lower back of Hagrid’s coat still shows a few jagged wedges. The pleats and the heat weights are made on the desktop (Blender, a GPU), which the container cannot run; what is done here is done as a figure loads.

### The Great Hall, loaded (`high`, the staff sat and all four of the crowd’s bodies drawn)

| | triangles in the frame | the crowd’s | the figures’ |
| --- | ---: | ---: | ---: |
| before | 828,578 | 326,780 | 141,561 |
| after | 405,233 | 196,200 | 91,552 |
| a room’s budget | 800,000 | | |

Those three rows are the branch before the castle lane’s furniture for the hall came in with #1386. With it merged, the same hall by day is 588,151 triangles in the frame (the room’s own 592,597, of which the crowd 196,200 and the figures 91,552), and at night, when its lamps cast and more of the castle’s people are in it, 826,787: 3 % over a room’s budget, where the same night on the old cast would be about 180,000 more. What is left of it is the room’s shadow pass and its furniture, the rooms lane’s and the castle lane’s.

The far body is 900 triangles on `high` (1,500), 700 on `mid` (1,100) and 500 on `low` (700): it carries its paint at its vertices, so it needs no triangles to hold an atlas together. Figures take the middle cut on `high`; the fine one is `ultra`’s. A skinned mesh has a sphere wide enough for any pose it takes (`REACH`), so it is culled from the main pass, the shadow passes and the mirror alike; it was drawn in all of them wherever it stood.

### What a visit to the hall leaves

Programs three holds (`renderer.info.memory.programs`) on the lawn after one, two and three visits to the Great Hall with its people in it, `high`:

| | one | two | three |
| --- | ---: | ---: | ---: |
| before | 114 | 127 | 136 |
| after | 114 | 114 | 114 |

The shadow pass keeps a record of every object it has drawn, tied to the light’s own material and the template’s geometry, neither of which goes when a figure does: eight skinned vertex stages a visit, one a member of staff. A figure’s meshes now dispatch `dispose` and its bones’ texture goes with it. The measure’s `lawnTwice` row holds it: the lawn after two more visits against the lawn before them, failed over the design’s 12 % (`held` 127 → 129 on `high`, 48 → 50 on `low`). The older `programs` column counts GL’s `createProgram` less `deleteProgram`, and on WebGL 2 three (0.186.1) never calls the second (`WebGLBackend.destroyProgram` drops its record only), so that column only grows (118 → 194 over the same two visits) whatever is held.

The arrival’s sets are let go four seconds after a ride ends (`arrivalLater.js`): on `low`, in the common room after the Sorting, 87 geometries, 49 textures and 72 held programs before; 56, 44 and 48 after.

### Tried and not landed

- **`wear()`’s triplanar reads behind their weights** (`lib/three/coreNodes.js`, shared): each of the three reads behind `weight > 0.004`, the slopes taken once outside. Measured twice each way on `high` at 640 × 400: the Great Hall 1,268 and 1,237 ms a frame plain, 1,365 and 1,335 branched (8 % slower); the lawn 898 and 869 plain, 818 and 848 branched (6 % faster). The earlier warning held: a `grad` read inside a branch costs about what the skipped reads save in software, and more where the worn surfaces fill the screen. It wants a real chip before shared code changes for it; a scan taken off a surface where it is not seen (the rooms lane’s plain stone) is the cut that works here.
- **A caster list for the shadow cascades**: what casts on the lawn is already short, about 40,000 triangles (the castle 27,000, a few pines and rocks; the ground and the blades cast nothing), and the figures are culled per cascade now.

### The table on this branch, lane 2 merged (`after-cast.json`, 1440 × 900)

Not yet the table after all four lanes: the rooms’ and the village’s had not landed, and Hogsmeade’s pose still stands where `main` puts it.

| tier | pose | draws | k tris | programs | held | textures | geometries | p50 ms | p95 ms | worst 1 % ms | max ms | over 50 ms | linked | mid-frame | main ms | ready s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| high | the arrival’s station | 72 | 52 | 39 | 61 | 50 | 47 | 1284 | 1529.5 | 1529.5 | 1530 | 6 | 1 | 0 | 6 | 29.1 |
| high | the shore in the boat | 100 | 890 | 115 | 186 | 81 | 113 | 3975.8 | 3975.8 | 3975.8 | 3976 | 1 | 73 | 0 | 2133.6 | – |
| high | the lawn, mid-afternoon | 144 | 911 | 102 | 156 | 69 | 105 | 2232.8 | 2257.5 | 2257.5 | 2258 | 3 | 13 | 0 | 31 | 87.4 |
| high | the lawn, the first night | 147 | 1185 | 118 | 183 | 81 | 111 | 2285.7 | 2346.1 | 2346.1 | 2346 | 3 | 0 | 0 | 10.2 | – |
| high | the south shore, dusk | 124 | 1051 | 135 | 206 | 84 | 122 | 3072.4 | 3072.4 | 3072.4 | 3072 | 2 | 0 | 0 | 13.3 | – |
| high | Hogsmeade’s street | 49 | 601 | 138 | 210 | 85 | 123 | 2590.8 | 2794.4 | 2794.4 | 2794 | 3 | 0 | 0 | 9.2 | – |
| high | the pitch in a match | 106 | 1052 | 144 | 218 | 85 | 146 | 1691.3 | 1786.8 | 1786.8 | 1787 | 4 | 0 | 0 | 13.1 | – |
| high | the Great Hall | 76 | 148 | 169 | 251 | 98 | 160 | 2274.7 | 2297.5 | 2297.5 | 2298 | 3 | 0 | 0 | 5.9 | – |
| high | the Grand Staircase | 135 | 27 | 234 | 269 | 118 | 173 | 1479.3 | 1665.5 | 1665.5 | 1666 | 5 | 0 | 0 | 4.9 | – |
| high | the lawn again, the rooms left | 131 | 1152 | 236 | 220 | 115 | 142 | 2309 | 2367.5 | 2367.5 | 2368 | 3 | 0 | 0 | 9 | – |
| high | the lawn, the Great Hall twice more | 137 | 1158 | 325 | 222 | 119 | 144 | 2154.6 | 2481.2 | 2481.2 | 2481 | 3 | 0 | 0 | 10.3 | – |
| low | the arrival’s station | 47 | 21 | 28 | 44 | 28 | 48 | 261.4 | 314.2 | 321.4 | 321 | 30 | 0 | 0 | 3.6 | 13 |
| low | the shore in the boat | 89 | 260 | 74 | 122 | 41 | 119 | 347.5 | 452.5 | 460.7 | 461 | 22 | 3 | 0 | 5.4 | – |
| low | the lawn, mid-afternoon | 51 | 86 | 50 | 79 | 22 | 55 | 222.1 | 292.8 | 312.7 | 313 | 34 | 0 | 0 | 4.2 | 16.3 |
| low | the lawn, the first night | 51 | 86 | 50 | 79 | 22 | 55 | 215.2 | 264.8 | 282 | 282 | 35 | 0 | 0 | 3.6 | – |
| low | the south shore, dusk | 51 | 91 | 54 | 87 | 27 | 61 | 282.9 | 349 | 410.6 | 411 | 27 | 0 | 0 | 3.9 | – |
| low | Hogsmeade’s street | 29 | 88 | 56 | 90 | 28 | 62 | 251.1 | 319.4 | 320.4 | 320 | 31 | 0 | 0 | 3 | – |
| low | the pitch in a match | 49 | 84 | 60 | 96 | 28 | 80 | 254.1 | 324.8 | 326.7 | 327 | 32 | 0 | 0 | 3.5 | – |
| low | the Great Hall | 59 | 182 | 88 | 133 | 56 | 109 | 435.3 | 763.7 | 763.7 | 764 | 17 | 0 | 0 | 5 | – |
| low | the Grand Staircase | 82 | 11 | 134 | 143 | 55 | 109 | 205 | 262.1 | 341.7 | 342 | 37 | 0 | 0 | 3.2 | – |
| low | the lawn again, the rooms left | 46 | 80 | 136 | 98 | 52 | 79 | 211.1 | 270.8 | 271.7 | 272 | 37 | 0 | 0 | 3.3 | – |
| low | the lawn, the Great Hall twice more | 46 | 80 | 207 | 100 | 57 | 82 | 212 | 268.5 | 285.7 | 286 | 37 | 0 | 0 | 3.4 | – |

| tier | the boot slice, MB | of | every pose walked, MB | of |
| --- | ---: | ---: | ---: | ---: |
| high | 16.6 | 10 | 36.6 | 48 |
| low | 8.1 | 10 | 14.1 | 48 |

On `high` the boot slice is over the design’s 10 MB (16.6; 8.1 on `low`) since the castle lane’s models landed: the one failure of the run. `held` on the lawn goes 220 → 222 on `high` and 98 → 100 on `low` over two more visits to the hall.

### What the boot slice fetches on `high` (a first visit, the address to the boats; `<LABEL>.json`’s `boot`)

16.6 MB against the design’s 10 (8.1 on `low`). By folder, heaviest first:

| | MB | |
| --- | ---: | --- |
| `/kit/naturemega` | 4.9 | the kit’s files are a family each: `giantpine.glb` 1.2 MB for the one giant pine the forest plants, `birch.glb` 1.2, `commontree.glb` 0.8, `pine.glb` 0.6, `bush.glb` 0.4, `flower.glb` 0.3 |
| `/cc0/galaxy` | 5.3 | the ground’s and the kit’s scans at 1K, colour and relief: needles 1.0, gravel 0.8, grass 0.7, bark 0.7, rock 0.6, stone 0.5, tiles, metal, wood |
| `/cc0/castle` | 1.6 | ashlar, rubble, slate |
| `/models/middleearth/cast` | 1.9 | the crowd’s four stand-in bodies and their clips (the platform, the boats) |
| `/models/hogwarts/cast` | 0.7 | Hagrid and the first-years’ own |
| `/models/hogwarts/hall` | 0.5 | the Sorting Hat, fetched at the station for the last beat |

Not brought down here. The two that would do it are assets’ work, a pull request of their own: the kit’s families cut to a file a model (the grounds plant nine of its models; about 3 MB), and the scans fetched small first with the 1K set after the first frame (about 3 MB). The Hat can wait for the steps (the village lane’s `world/arrival/`). The measure fails the run at 10 MB until then.

## Lane 4: the arrival, Hogsmeade and the play (pull request #1385)

Shot through the development hook in the container (software GL, `high`, 960x540 or smaller); the numbers are `renderer.info`’s at the same frames.

| what | before | after |
| --- | --- | --- |
| the platform (89 draws, 129k triangles; 103, 234k) | ![](l4-station-before.webp) | ![](l4-station-after.webp) |
| the Entrance Hall (74, 125k; 106, 156k) | ![](l4-hall-before.webp) | ![](l4-hall-after.webp) |
| the harbour (92, 143k; 130, 187k) | ![](l4-harbour-before.webp) | ![](l4-harbour-after.webp) |
| Honeydukes’s front at night (the street 109, 453k; 116, 750k) | ![](l4-shop-before.webp) | ![](l4-shop-after.webp) |
| Lumos on the lawn at night | ![](l4-lumos-before.webp) | ![](l4-lumos-after.webp) |

After only: the station’s wide ![](l4-station-wide.webp) the way down to the boats (it looked at a wall before) ![](l4-path-after.webp) under the cliff (it was black before: the boats had run off their route) ![](l4-cliff-after.webp) the street under snow ![](l4-snow-after.webp) the road’s post on the grounds ![](l4-road.webp) the Sorting with the Hat’s model ![](l4-sorting.webp) Honeydukes under the rooms’ host ![](l4-honeydukes-room.webp)

Counted in the final merge: Honeydukes in and out three times leaves 134 geometries, 93 textures and 203 programs after each; the Hog’s Head 95, 96, 96 textures. The Hat’s model is first asked for at the steps (no request through the station’s part). Shader links through a played ride from the platform into the lake: 60 under the black held at the platform’s end, 11 under black and 3 half veiled in the path’s first second, 3 with the picture showing.

## The follow-up to the cast’s slice (2026-12-03)

### The nature kit as the grounds use it

The kit ships a family a file, and the grounds plant sixteen of its 116 models. `scripts/hogwarts-kit.mjs` writes those sixteen, each with its far cut, to `public/kit/hogwarts/` (the kit’s own files are not touched: the galaxy’s surfaces, the Road, the Expanse and Hogsmeade’s pines read them as they did), and the grounds’ scatter and shore load that pack. By the network’s log, a first visit on `high`, the address to the boats (`node scripts/hogwarts-check.mjs station boats shore`, 960 × 600):

| | the kit’s files | the boot slice |
| --- | ---: | ---: |
| `main` (e98c32c85) | 4.9 MB | 14.8 MB |
| with the grounds’ own pack | 1.9 MB | 11.8 MB |

By file: `giantpine.glb` 1,242 → 335 KB (one giant pine of five), `birch.glb` 1,158 → 437, `commontree.glb` 770 → 293, `pine.glb` 564 → 339 (three of five), `bush.glb` 444 → 132, `flower.glb` 297 → 120, `grass.glb` 83 → 21, `pebble.glb` 116 → 59, `rock.glb` 157 → 126, `fern.glb` 69 → 61. The same view of the lakeside’s trees on the kit’s own files and on the grounds’ pack: 22 pools and 5,638 instances both times, 254 of 576,000 pixels different by more than a sixteenth (the wind and the clouds).

![](kit-subset-trees.webp)

What is left of the boot slice’s 11.8 MB: the scans 6.9 (the ground’s and the trees’ 5.3: needles 1.0, gravel 0.8, grass 0.7, bark 0.7, rock 0.6, stone 0.5, tiles, metal, wood; the castle’s 1.6), the crowd’s four stand-in bodies and their clips 1.9, the kit 1.9, the Hogwarts cast 0.7, the Sorting Hat 0.5. The scans small first was not done: it moves the 1K set to after the first frame and adds the small set’s bytes, and the design’s slice is by what is fetched for the arrival, not by when; it would look better on a log cut at the first frame and be worse on this one. What would bring it under 10: the Hat with its beat (0.46, on #1385 already) and the castle’s three scans fetched when the near castle is within its reach (1.6: nothing of it is drawn from the station or the boats; `world/castle/materials.js`, the castle lane’s), which leaves 9.75.

### The Great Hall on main as it is (the rooms’ lane’s hall, the cast of #1397)

No light in the rebuilt hall casts a shadow, so there is no shadow pass by night or by day. Loaded, on `high`: 557,625 triangles in the frame by day (the crowd 196,200, the figures 94,720); by night the same room read 460,425 with two of the crowd’s four bodies baked (99,000), so about 557,000 with all four: inside a room’s 800,000. On `low`, by night, all four bodies: 316,268 (the crowd 49,402 at 99 places).

| | |
| --- | --- |
| by night, `high` | ![](hall-rebuilt-night-high.webp) |
| by night, `low` | ![](hall-rebuilt-night-low.webp) |
| by day, `high` | ![](hall-rebuilt-day-high.webp) |

The night pictures are on `main` with #1400 in (0572ca162). Before it the far crowd read grey by night on `high`: the hall took its people into the room’s look once, before the far bodies had been baked, so the late ones never had it (the paint was never at fault: the far bodies’ colours are the same on both tiers, a mean of about 0.30, 0.20, 0.14, linear). The hall now takes them in as they arrive. Loaded by night on `high` with three of the four bodies baked: 533,141 triangles in the frame, about 582,000 with the fourth.

### The whole table, all four lanes on main (`after-all.json`, 2026-12-03) against the before of #1388 (`before.json`)

`main` at 03743c0e5 (the frame’s lane, the castle’s, the rooms’, the village’s, the cast’s slice) with this follow-up; the same script, 1440 × 900, the same poses but the sixth, which now stands in the village’s street (`room('hogsmeade')`, its `street` view) where it stood on an empty moor.

| tier | pose | draws | k tris | textures | p50 ms before | p50 ms after | | held programs |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| high | the arrival’s station | 82 → 94 | 97 → 138 | 50 → 50 | 1539.6 | 1912.2 | 24 % | 65 |
| high | the shore in the boat | 87 → 109 | 874 → 955 | 78 → 77 | 9866 | 4753.8 | -52 % | 195 |
| high | the lawn, mid-afternoon | 161 → 144 | 780 → 914 | 71 → 78 | 4027.1 | 2113.4 | -48 % | 163 |
| high | the lawn, the first night | 165 → 134 | 807 → 1132 | 71 → 84 | 4228.8 | 2374.4 | -44 % | 172 |
| high | the south shore, dusk | 128 | 1000 | 85 | – | 2960.1 |  | 195 |
| high | Hogsmeade’s street | 42 → 51 | 469 → 301 | 73 → 100 | 6365.3 | 3121 | -51 % | 233 |
| high | the pitch in a match | 98 → 104 | 614 → 1170 | 72 → 90 | 8251.4 | 2200.1 | -73 % | 202 |
| high | the Great Hall | 98 → 39 | 523 → 195 | 103 → 96 | 2444.2 | 2592.1 | 6 % | 221 |
| high | the Grand Staircase | 168 → 55 | 109 → 90 | 97 → 115 | 1598.4 | 1381.5 | -14 % | 217 |
| high | the lawn again, the rooms left | 165 → 127 | 849 → 1114 | 97 → 112 | 4359.3 | 2264.5 | -48 % | 197 |
| high | the lawn, the Great Hall twice more | 127 | 1114 | 114 | – | 2341.9 |  | 197 |
| low | the arrival’s station | 45 → 89 | 23 → 118 | 32 → 22 | 251.8 | 427.5 | 70 % | 45 |
| low | the shore in the boat | 68 → 91 | 153 → 266 | 45 → 35 | 304 | 395.7 | 30 % | 126 |
| low | the lawn, mid-afternoon | 67 → 51 | 114 → 89 | 34 → 24 | 222 | 224 | 1 % | 86 |
| low | the lawn, the first night | 67 → 51 | 114 → 89 | 34 → 24 | 220 | 226.3 | 3 % | 86 |
| low | the south shore, dusk | 60 | 95 | 28 | – | 283.6 |  | 92 |
| low | Hogsmeade’s street | 27 → 41 | 103 → 80 | 35 → 39 | 251.3 | 274.3 | 9 % | 128 |
| low | the pitch in a match | 54 → 47 | 103 → 120 | 34 → 28 | 316 | 262.6 | -17 % | 97 |
| low | the Great Hall | 66 → 76 | 179 → 264 | 53 → 57 | 365 | 456.2 | 25 % | 151 |
| low | the Grand Staircase | 88 → 54 | 32 → 90 | 47 → 54 | 209 | 181.9 | -13 % | 109 |
| low | the lawn again, the rooms left | 65 → 45 | 113 → 83 | 44 → 51 | 220.5 | 236 | 7 % | 92 |
| low | the lawn, the Great Hall twice more | 45 | 83 | 53 | – | 221 |  | 92 |

| | the boot slice, MB | of | every pose walked, MB | of |
| --- | ---: | ---: | ---: | ---: |
| high | 11.4 | 10 | 15.9 | 48 |
| low | 4 | 10 | 6 | 48 |

What it says:

- Outside on `high` a frame is about half what it was at every pose but the station: the lawn 4,027 → 2,113 ms, the boat 9,866 → 4,754, the pitch 8,251 → 2,200, the village 6,365 → 3,121, with more triangles drawn than before (the castle in relief, the blades, the village built).
- **The station is dearer on both tiers** (1,540 → 1,912 ms on `high`, 252 → 428 on `low`: 45 draws and 23,000 triangles became 89 and 118,000 on `low`), and the boat on `low` (304 → 396). That is the rebuilt arrival, the village lane’s; on `low` it is the one place the world got slower.
- **The Great Hall on `low` is dearer** (365 → 456 ms, 179,000 → 264,000 triangles): the rebuilt hall and its furniture. On `high` it is level (2,444 → 2,592) with a third of the draws.
- Every pose is inside the design’s draws and triangles. Programs held on the lawn do not grow over two more visits to the hall (197 and 197 on `high`, 92 and 92 on `low`).
- The download: every pose walked is 15.9 MB on `high` of the 48 allowed and 6 on `low`. The boot slice on `high` is 11.4 MB, the one failure of the run, 1.4 over: the castle’s three scans (1.6 MB), fetched at boot though nothing of the near castle is drawn before the lawn, are what is left to move (`world/castle/materials.js`).

Hagrid at the push-off on `high`, `main` before #1388’s winding and now:

| before | now |
| --- | --- |
| ![](frame-before-boats.webp) | ![](frame-all-boats.webp) |

He is whole but for a few pale wedges low on the coat (the cuts’ own, in the handoff). He reads dark because he is seen from behind with his lantern beyond him at night: that is the shot’s staging and its light (the village lane’s `world/arrival/`), not the figure’s surface; and the boat still sits in the strand to its gunwale at this beat.

Hogsmeade’s street as the sixth pose now stands in it (`high`): ![](frame-all-hogsmeade.webp)

### The boot slice with every cut in (`main` at c121a3753 and this branch, 2026-12-03)

A first visit on `high`, the address to the boats, by the network’s log (`node scripts/hogwarts-check.mjs station boats`): **9.8 MB**, under the design’s 10, and the run passes its line. From 16.6 with the castle’s lane first merged: the castle’s grounds models by distance (#1398), the nature kit as the grounds use it (this pull request, 3.0), the Sorting Hat with its beat (#1385, 0.46), the castle’s scans when the castle is first in reach (#1401, 1.6). What it is now: the kit 1.9, the crowd’s four stand-in bodies and their clips 1.9, the ground’s and the trees’ scans 5.3, the cast on stage 0.7.

### Lane 4, after: a phone’s station (pull request to follow #1385)

`scripts/hogwarts-check.mjs`, software GL, 1440x900, run one after the other on the same machine (a frame’s time here moves by 30 ms from run to run, so only pairs are compared):

| low | draws | k tris | p50 ms |
| --- | --- | --- | --- |
| the station, the first station file on today’s tree | 45 | 19 | 342 to 351 |
| the station, `main` (03743c0e5 and after) | 89 | 118 | 467 to 479 |
| the station, a phone’s cut | 52 | 55 | 364 to 406 |
| the boat, `main` | 90 | 263 | 445 |
| the boat, a phone’s cut | 101 | 268 | 442 |
| the boat, nothing of the arrival drawn at all | 80 | 227 | 420 |

The first station costs 342 ms on today’s tree, not the 252 of the first table: about 90 ms of the difference is not the station’s. On the boat the arrival’s own things (the boats, the bank’s lanterns, the cliff) are 41,000 of 268,000 triangles and nothing measurable of the frame. `high` was not measured (its runs did not finish in the time allowed under load).

![](l4-station-low.webp) The push off, before ![](l4-pushoff-before.webp) and after ![](l4-pushoff-after.webp)

### The village and the arrival, second pass (`claude/hogwarts-village-2`, 2026-12-03)

Before is `main` at b16594d6, after is this branch, each picture at the same pose and hour (left before, right after), `high` unless named. Counts are `scripts/hogwarts-check.mjs station hogsmeade`, software GL at 1440x900, the two runs one after the other on the same machine: a frame’s time here is for comparing the runs, not a frame rate.

| tier | pose | draws | k tris | p50 ms |
| --- | --- | --- | --- | --- |
| high | station, before → after | 97 → 97 | 147 → 145 | 2,144 → 2,149 |
| high | Hogsmeade, before → after | 48 → 48 | 301 → 399 | 2,303 → 2,808 |
| low | station, before → after | 52 → 52 | 55 → 55 | 336 → 332 |
| low | Hogsmeade, before → after | 41 → 41 | 80 → 80 | 261 → 294 |

The upper windows in depth (Honeydukes at 16:00, the Three Broomsticks at 21:00): the frame stands proud with the glass set back in it, a drip over the head, a transom and iron opening lights; the quarries each tipped in the lead, so they glint under the lamps. ![](v2-windows-day.webp) ![](v2-windows-night.webp)

The street’s near end walls, which it sees side on: a bay or a window and a side door on each, the upper end windows casements. ![](v2-street.webp) ![](v2-street-night.webp) On `low` the village is drawn as before (no new pieces): ![](v2-street-low.webp)

Honeydukes and the Three Broomsticks at 16:00 (mean luminance 97 → 79 and 89 → 72, against the Hog’s Head’s 70 and the library’s 41): ![](v2-honeydukes.webp) ![](v2-broomsticks.webp)

Hagrid at the push off, the second boat’s light stood astern of him on `high`: ![](v2-pushoff.webp) The lake’s mist from the boat, its far banks faded and their tops broken: ![](v2-boat-mist.webp)

The station on `high`, taken apart (each part hidden in turn at the station pose, `lab`’s breakdown, one run): the whole frame 2,096 ms; the station set hidden 580 ms (97 → 19 draws, 150k → 2k triangles); its twelve lights alone off 1,800 ms. So the station set is about three quarters of the frame, its lights about a fifth of that, and the rest its geometry and fill: no one part to cut.

### The village and the arrival, third pass (`claude/hogwarts-arrival-3`, 2026-12-03)

Before is `main` at 72a7d581, after is this branch. Counts are `scripts/hogwarts-check.mjs station hogsmeade`, software GL at 1440x900, the two runs one after the other on the same machine: a frame’s time here is for comparing the runs (about 30 ms of noise on low), never a frame rate. The pictures are taken with the camera held still at the same route time on both (left before, right after); the check’s own pictures are not, since a faster frame carries the ride further in the same seconds.

| tier | pose | draws | k tris | p50 ms |
| --- | --- | --- | --- | --- |
| high | station | 97 → 98 | 143 → 141 | 2,124 → 1,274 |
| high | Hogsmeade | 53 → 50 | 400 → 343 | 2,575 → 2,241 |
| low | station | 52 → 51 | 55 → 55 | 282 → 216 |
| low | Hogsmeade | 41 → 41 | 80 → 80 | 234 → 227 |

The station on `high`, the wide held at 1 s (a part-by-part probe, each part hidden in turn, one run: the frame 1,955 ms; the set’s solid surfaces 1,383 of it, of which the ground, the bank, the hills and the pines 676; its eleven lights 257; the steam 233). What each cut gave, the same probe: the far set lit by the night alone (no lamp reaches it, so its surfaces no longer loop over the point lights), no scan worn on it, and drawn after the platform and the train so what they hide of it is never shaded; the lamp lights four where there were six, put on the cut at the lamps each shot looks along (−32 and 28 lit nothing seen in the wide); the canopy’s own light gone (the lamp at 28 lights its underside); the face light on Hagrid alone; the steam’s per-pixel fractal noise read from a 64 × 64 tile made in code. Together 1,955 → 1,280 ms at the held wide and 2,122 → 1,512 ms in Hagrid’s close. ![](v3-station.webp) ![](v3-hagrid-close.webp) On `low`, 306 → 221 ms held: ![](v3-station-low.webp)

Hogsmeade: the houses’ geometry had gone 119k → 176k triangles in #1408 (the end walls’ shop windows full of goods 31k of it, the casements’ iron opening lights 10k), and the shadow pass draws most of it twice. The casements’ opening lights, transoms and drips and the goods on the end walls’ shelves are now merged apart in a near zone a pair of houses facing each other across the street (42k triangles in all, three materials a zone) and put away past 24 m from a zone’s bounds (28 m to come back, so it never flickers). The windows themselves, their frames in depth and the end walls’ bays stand at every distance. The street pose, unchanged: ![](v3-street.webp) Low builds no near pieces and is as it was: ![](v3-street-low.webp) Where the zone up the street comes on (along −71, 3×): a few specks of goods in a window already lit. ![](v3-street-near.webp)

Hagrid at the push off on `mid`, which has no second light to lend: a warm lift on his coat over the same stretch (as much as that light gives a surface facing it, a little more at his edges), on his own materials’ node twins. ![](v3-pushoff-mid.webp)

The reflection seen coming and going at the push off: on the path down the bank the castle’s windows lie in the water; at the push off the lake’s mist was put on whole with the boats and hid them. It is now thin at the push off and gathers over the glide’s first eight seconds (43 s on `high`): ![](v3-pushoff-mirror.webp)

The grounds’ pieces on the boat ride (the coordinator’s check): the arrival hid every top-level piece the grounds stand (module.js’s `outside`) under the station and set every one visible again on the lake, whatever the grounds had chosen for it. It now remembers each one’s own choice when it hides it and gives that back. Measured on `main` at 74817d679 (the castle already guarding its own near and far) against this branch, the station played first and then the boats: the same pieces hidden on both (the squid and five pieces the grounds put away in their own step) and the same counts, `low` 121,660 triangles and 84 draws on both, `high` 1,076k and 1,081k (a frame’s noise, the mirror drawn every other frame). Nothing else in the list was being forced on; the change keeps it that way.

Close-ups for the texture bar on `high` (the platform and a carriage’s side; the engine and the station house; Honeydukes’ front and its inside; the Three Broomsticks and the Hog’s Head inside, after the rooms’ kit change of #1417): ![](v3-close-platform-train.webp) ![](v3-close-engine-house.webp) ![](v3-close-front-honeydukes.webp) ![](v3-close-broomsticks-hogshead.webp) What falls short and is not fixed here: the engine’s and the carriages’ sides are one painted colour with a highlight, no panelling, rivets or roughness to them (the train is built in code a material a colour; a scan worn on it would put back the fill this pass took out, and the cast lane’s Express may replace it); the village’s plaster and its painted doors and fascia boards read flat at a few metres; inside, the shops’ walls, the counters and the Hog’s Head’s fireplace are flat colour under the lamps, where the floors and the station’s stone read as materials. Each is a material pass of its own (a painted-metal and a plaster surface with a normal and a roughness of their own), not a small change. The shops against `main` just before #1417 (the rooms’ kit change): all three read much warmer and more saturated after it, the floors’ planks better, but the Three Broomsticks’ and the Hog’s Head’s walls and bar go a flatter, stronger orange (reported to the rooms lane: the kit can be opted out per room).

The stair at 124 s: the shot ran on up at its own pace through the last of the first-years and into Hagrid’s back; it now eases to a stop three metres behind the last of them (`shots.test.js` holds it there). ![](v3-stair.webp)

### The arrival and the village, a material pass (`claude/hogwarts-arrival-3b`, 2026-12-03)

The surfaces the third pass found short of the bar, mid and high only (low draws as it did). Left before, right after, `high`, the camera held at the same place.

The train (`world/arrival/livery.js`): its paint as painted metal, worked out from where a point is on the train with no picture read. The carriages have their panels between the window bays, the beading standing proud and a waist moulding; the engine and tender have rows of domed rivets along the lower plates and a seam every 1.08 m. Both are duller and rougher toward the rails, with faint streaks down the sides, and the black of the frames takes only the soot. The relief is a bump from the height's own change across the pixel, faded out past 30 m where a line narrower than a pixel would shimmer. ![](v3b-train.webp) ![](v3b-engine.webp)

The village outside (`world/hogsmeade/materials.js`): the plaster wears its scan stronger (0.42 → 0.62) with a limewash mottle in broad and fine patches; the painted doors, frames and boards let the grain through (0.3 → 0.68) with the paint worn rougher in places; the fascia boards take the same mottle under their lettering. The mottle reads the noise the snow already reads, twice. ![](v3b-front.webp)

What it costs, `scripts/hogwarts-check.mjs station hogsmeade` on `high`, `main` at 904ccdb0 then this branch (software GL, for comparing the runs only): the station 961 → 968 ms (109 → 110 draws, 139k → 143k triangles: a frame's noise), Hogsmeade's street 2,035 → 2,118 ms (53 → 53 draws, 345k → 345k). Low is not touched.

Not reached in this pass: the shops inside (walls, counters, the Hog's Head's fireplace and the orange the Three Broomsticks and the Hog's Head took after #1417), the boats' lantern streaks on the water, the village's roofs from the air, low's harbour and stair.

### The arrival and the village, the material pass continued (`claude/hogwarts-arrival-3c`, 2026-12-04)

Mid and high only; low draws as it did. Left before (`main` at 63e95761), right after.

The boats’ lantern streaks on the water (`world/arrival/flotilla.js`): they were broken by two even waves along their length, which drew a stack of equal pills; they are broken now by the steam’s noise tile drifting down the streak, read at two scales, so the light comes and goes in glints of its own sizes. The water as bright as before on average (55 against 54 grey levels under the boats). The glide at 55 s on `low`: ![](v3c-streaks.webp)

The village from the air (`world/hogsmeade/road.js`): its field on the grounds stands the High Street’s houses now, from the village’s own plans (a stone ground floor, a plaster upper floor, a slate gable roof and the chimneys a house), three draws on mid and up. The broom’s `airVillage` pose, `high`: 73 → 75 draws, the triangles within a frame’s noise (1,034k → 1,031k), 2,649 → 2,566 ms; `low` 27 draws and 38k triangles on both. ![](v3c-air.webp)

The shops inside (`rooms/village/shell.js`, every village room’s walls): the plaster wears its scan plainly (0.5 → 0.72), smoke a little darker under the ceiling, scuffs at the foot, broad patches where it was limewashed again. The Three Broomsticks and the Hog’s Head (main at its default hour, this branch at 20:00, the same light): ![](v3c-broomsticks.webp) ![](v3c-hogshead.webp)

The orange in the Three Broomsticks and the Hog’s Head is the hour’s, not the rooms’ or the kit’s: entered straight from the grounds, with no visit to the village, at 16:00 both are almost one orange (saturation 0.97, the blue channel about 5 of 255), at 20:00 both are as they should be (0.24 and 0.27). Something the grounds set by the hour reaches a room and the rooms’ host does not set it back (it resets a room’s shade, its light to measure by and its exposure, and clears the fog). That is the host’s or the grounds’ to find, not a room’s.

The second boat’s light lent astern of Hagrid at the push off (`high`, left by #1442): it slid off his back across the water as the boats gathered way; it now dims where it stands, is moved while it is out and comes up again at its boat (a walk of the push off a second at a time, four frames landed: his back lit at 41 s, the light out by 44 s, at its boat by 47 s, no slide seen; the sampling is coarse).

The village’s plaster outside, its mottle finer and stronger (the broad patches 2.4 m across, the fine 0.4 m, ±30 %), and the fascias’ (0.45 m, ±22 %), read from the mipmapped noise so it does not shimmer far off: ![](v3c-front.webp)

### The arrival and the village, the hour kept out of the rooms (`claude/hogwarts-arrival-3d`, 2026-12-04)

Mid and high only for the looks; low draws as it did. Pictures on `high`, software GL; `main` at 06f1c916.

The hour in the rooms (`rooms/host.js`, `world/grounds.js`): the grounds' post grade drains colour toward a moonlit blue by the hour (`uNight`, from the windows' count), and every room was drawn through the same chain. So a room went grey of an evening and stood at its own saturated orange by day: mean saturation on `main` at 16:00 and 20:00, the Three Broomsticks 0.95 and 0.23, the Hog's Head 0.98 and 0.27, Honeydukes 0.80 and 0.27. The host now tells the grounds when a room is up (`grounds.indoors(true)`) and the drain is held at nothing until the room is left; the village's street and a room standing in the world (the Astronomy Tower) keep the grounds' grade. `rooms/host.test.js` checks the host says so on the way in and the way out (it fails on `main`). Every room shares the one chain, so the castle's rooms were the same leak, all three asked after: on `main` at 16:00 and 20:00, Filch's office 0.94 and 0.16, the Divination room 0.92 and 0.34, the Potions dungeon 0.86 and 0.16; on this branch 0.94, 0.92 and 0.85 at both hours. Filch's office, top `main` at 16:00 and 20:00, bottom this branch: ![](v3d-filch.webp) Their orange by day is their own lamps' and walls', which the night drain used to hide after dark; with the leak gone they are that warm at every hour, and toning them is for whoever has those rooms.

The shops inside (`rooms/broomsticks.js`, `rooms/hogshead.js`, `rooms/honeydukes.js`): with the hour no longer greying them, their lamps and fills were too orange at every hour; the lamps and the hemispheres' sky nearer white on mid and up (the Broomsticks' lamps #ffc488 → #ffe4cc, the Hog's Head's #ffb060 → #ffdcbc, Honeydukes' #ffd6a0 → #ffe6cc). Mean saturation now: the Three Broomsticks 0.81, the Hog's Head 0.83, Honeydukes 0.68, the same at 16:00 and 20:00 (between `main`'s day and night). The Broomsticks' bar front a dark kick, a pilaster between each panel, a rail under the counter's top and the brass rail's brackets; its back bar backed in smoked mirror, the lamps and the bottles caught in it where the bare oak read as one board. Top row `main` at 16:00 and 20:00, bottom this branch at 16:00 and 20:00: ![](v3d-broomsticks.webp) ![](v3d-hogshead.webp)

The shop fronts at arm's length (`world/hogsmeade/house.js`, `materials.js`): a shop door's leaf in boards standing off a backing painted near black (the joints dark lines at a few metres), three ledges a shade darker, strap hinges along the top and bottom ledges with their nail heads, and a thumb latch in the ring's stead; a boot scraper by the step. All in the house's near zone, so past it the door is the plain painted one it was. Gladrags at 10:00 from 3 m, the morning sun across its door (Honeydukes faces north-west and never has the sun on its front by day): ![](v3d-door.webp)

The fascia's paint worn at its edges: lighter grey oak through the paint in flakes along the board's top and bottom and at its ends, a few chips across its face, rougher where it is gone. Honeydukes at 17:00 from 4 m, the low sun along the street (`main`'s lettering fell back to a plain serif because its worktree could not serve the site's fonts): ![](v3d-fascia.webp)

What it costs, `scripts/hogwarts-check.mjs hogsmeade`, `main` then this branch (software GL, for comparing the runs only): Hogsmeade's street on `high` 48 → 54 draws (the doors' boards and iron in the houses' near zones, a paint and an iron mesh more a zone in view), 342k → 345k triangles, 2,667 → 2,655 ms; on `low` 41 draws and 80k triangles on both, 273 → 262 ms. The rooms: the Broomsticks two meshes more on mid and up (the kick and the smoked mirror, each its own paint); the hour's fix is one uniform set on the way in and out.

Not done: low's harbour and stair, still as they were. The castle rooms' warmth (above) is theirs to tone. Probe note: the host brings a room's meshes in three a frame, the largest first; on software GL a frame takes seconds, so a picture taken soon after entering the village misses its smallest meshes, the fascias among them (every earlier front close-up here lacks its lettering for that reason, not because the site does).

### The rooms toned, now the hour leaves them be (`claude/hogwarts-arrival-3e`, 2026-12-04)

Once the hour stopped greying the rooms (the section above), the castle's rooms stood at their own saturated orange at every hour. This pass surveys every room the host can enter, then moves the warm lamps and the hemisphere fill of the orange ones nearer white on mid and up. Lights and fills only: no geometry, no change to the grade. Low keeps every colour.

The tool (`rooms/parts/warm.js`, `warmToward(hex, k)`): a warm colour (its hue orange to yellow) is taken `k` of the way to the grey of its own brightness, so the room is lit no dimmer. A coloured light (the Potions dungeon's green, Ravenclaw's blue, Slytherin's green) is left as it is. The rooms built on `common/shared.js` take it as `light.tone`; the Grand Staircase and the seventh-floor corridor call it on their own lamps.

The survey: mean saturation (HSV, the frame at 1000 × 625 less the site's bar), every room entered from the lawn at 16:00 on `high`, software GL, `main` at e8eaf96f then this branch. A room left as it was has its before reading only. The shops, toned last pass, are here for scale.

| room | before | after |
| --- | --- | --- |
| Filch’s office | 0.94 | 0.73 |
| Gryffindor dormitory | 0.93 | 0.91 |
| the Divination room | 0.92 | 0.83 |
| the library | 0.91 | 0.76 |
| Slytherin dormitory | 0.89 | (as it was) |
| the kitchens | 0.88 | 0.71 |
| the seventh-floor corridor (Room of Requirement) | 0.88 | 0.71 |
| Gryffindor common room | 0.88 | 0.82 |
| the Grand Staircase | 0.88 | 0.68 |
| Hufflepuff dormitory | 0.86 | 0.81 |
| Slytherin common room | 0.86 | (as it was) |
| the Potions dungeon | 0.85 | 0.71 |
| McGonagall’s office | 0.82 | (as it was) |
| the Hog’s Head | 0.80 | (as it was) |
| History of Magic | 0.79 | (as it was) |
| Lupin’s office | 0.79 | (as it was) |
| Hufflepuff common room | 0.79 | (as it was) |
| the Three Broomsticks | 0.78 | (as it was) |
| the trophy room | 0.75 | (as it was) |
| the staff room | 0.75 | (as it was) |
| the Great Hall | 0.74 | (as it was) |
| Snape’s office | 0.72 | (as it was) |
| Charms | 0.67 | (as it was) |
| Honeydukes | 0.65 | (as it was) |
| Muggle Studies | 0.64 | (as it was) |
| Transfiguration | 0.64 | (as it was) |
| Ravenclaw dormitory | 0.60 | (as it was) |
| Ancient Runes | 0.57 | (as it was) |
| Ravenclaw common room | 0.56 | (as it was) |
| Defence Against the Dark Arts | 0.42 | (as it was) |
| the hospital wing | 0.40 | (as it was) |
| the Headmaster’s office | 0.39 | (as it was) |
| the passage under the Willow | 0.28 | (as it was) |
| Arithmancy | 0.25 | (as it was) |
| the Shrieking Shack | 0.22 | (as it was) |
| the Owlery | 0.21 | (as it was) |

Toned: Filch's office (`tone` 0.6), the library (0.55), the Divination room, the kitchens, the Potions dungeon and the seventh-floor corridor (0.5), the Grand Staircase (0.4). The common rooms keep their houses' colours. Gryffindor's common room (0.35) and dormitory (0.4) and Hufflepuff's dormitory (0.3) are toned only so their stone reads as stone. The Gryffindor dormitory still measures 0.91 because the frame is its red hangings and rug, which stay. Slytherin's common room and dormitory are green by their house and are left as they were.

The three worst, before (left) and after:

![](v3e-filch-office.webp)
![](v3e-gryffindorDorm.webp)
![](v3e-divination.webp)

### The rooms, second pass: the hall of hidden things dressed, low’s tint, the hall’s distant crowd (2026-12-03)

Measured with the poses of `scripts/hogwarts-check.mjs` and four more (the Room of Requirement’s hall of hidden things and its corridor at their named views, the library’s aisle, the Great Hall from its doors at 21:30), each stood at until what the room draws had held still for 16 s (a room comes in a few meshes a frame, and in software a frame is two or three seconds on `high`: at the script’s six seconds a room is half shown), then measured for eight. Software GL, 1440x900, `main` at b16594d6 against this branch, one run after the other. A frame’s time here is for comparing the two runs only (about 30 ms of noise on `low`; on `high` eight seconds is three or four frames, so its times move more), never a frame rate.

| room | tier | before: draws / k tris / p50 ms | after |
| --- | --- | --- | --- |
| the Great Hall, at the door (the world’s hour) | high | 82 / 411 / 3209 | 83 / 391 / 3137 |
| the Great Hall, from its doors at 21:30 | high | 85 / 558 / 3457 | 89 / 482 / 3403 |
| the Grand Staircase | high | 65 / 156 / 1754 | 65 / 156 / 1733 |
| the hall of hidden things | high | 33 / 43 / 1832 | 56 / 97 / 2000 |
| the seventh-floor corridor | high | 42 / 4 / 1275 | 42 / 4 / 1334 |
| the library | high | 37 / 206 / 2525 | 37 / 206 / 2407 |
| the Great Hall, at the door | low | 76 / 174 / 375 | 77 / 190 / 384 |
| the Great Hall, from its doors at 21:30 | low | 77 / 186 / 369 | 77 / 190 / 364 |
| the Grand Staircase | low | 54 / 94 / 196 | 54 / 96 / 195 |
| the hall of hidden things | low | 28 / 16 / 184 | 51 / 59 / 217 |
| the seventh-floor corridor | low | 37 / 4 / 173 | 37 / 5 / 171 |
| the library | low | 31 / 193 / 319 | 31 / 196 / 315 |

- The hall of hidden things (`rooms/parts/hidden.js`): piers up the side walls under hammerbeam trusses and a pitched boarded roof, a pointed bay round each high window with its tracery and leaded glass, a great window in the far gable, a plinth, a string course and a cornice, dusty shafts of light down from the west windows (one draw), the dark under each hill, and things you know in the heaps (wardrobes, trunks, chairs stacked on chairs, brooms, books, mirrors). Well inside a room’s 300 draws and 800,000 triangles on both tiers. ![](rooms2-hide-high-before.webp) ![](rooms2-hide-high-after.webp) ![](rooms2-hide-low-before.webp) ![](rooms2-hide-low-after.webp)
- Low’s tint (`rooms/parts/tint.js`, in the kit’s merge): a scanned surface that low leaves unscanned takes a colour at each vertex (a mottle a few metres across, warm and cool, each piece a shade of its own, a wall’s foot darker), its big boxes cut into cells of about three metres. No texture is read. It shows most on floors and big walls; the Grand Staircase’s own shell and the Great Hall’s don’t go through the kit’s merge, so they take none. On low the rooms moved by no more than the run-to-run noise; the Great Hall at its door drew 16,000 more triangles, of which about 4,000 are the tint’s cells (the rest is how many of the school had sat down when it was measured: 186 to 190 thousand from the doors). ![](rooms2-tint-staircase-low-before.webp) ![](rooms2-tint-staircase-low-after.webp) ![](rooms2-tint-corridor-low-before.webp) ![](rooms2-tint-corridor-low-after.webp) ![](rooms2-tint-library-low-before.webp) ![](rooms2-tint-library-low-after.webp) ![](rooms2-tint-hallNight-low-before.webp) ![](rooms2-tint-hallNight-low-after.webp)
- The hall’s distant crowd (`cast/crowd.js`): past 15 m of the eye a figure is drawn from a third cut of 450 triangles (half the far cut’s, its paint at its vertices as the far cut’s is), baked when a place first wants it; mid and low keep their two cuts. 76,000 fewer triangles from the doors by night (the crowd’s own count there 121,000 after), 20,000 at the door. The far tables read as they did before, by night as by day (the pictures; `rooms/host.js`’s look on what arrives is untouched). The 850,000 quoted for the hall on `high` was not reached at any of these poses (558,000 was the most); the hall’s other 360,000 or so are its own stone, candles and tableware. ![](rooms2-crowd-hall-night-high-before.webp) ![](rooms2-crowd-hall-night-high-after.webp)

## The grounds and the lessons, third pass (2026-12-03)

Software GL, 1440x900, `main` at 72a7d581 against this branch, one run after the other; each pose held still and measured over 8 s (a lesson over 5 s) after a rendered frame. Frame times are for comparing the two runs only: about 30 ms of noise on `low`, and on `high`, at two or three seconds a frame, eight seconds is three or four frames. They are never a frame rate. The boggart lesson brings its three shapes out in a random order, so its two runs may stand at different shapes.

| pose | tier | before: draws / k tris / p50 ms | after |
| --- | --- | --- | --- |
| the lawn, mid-afternoon | high | 136 / 898 / 1902 | 136 / 901 / 1936 |
| the south shore, dusk | high | 128 / 1007 / 2588 | 109 / 1000 / 2564 |
| the duelling club | high | 89 / 974 / 2591 | 90 / 991 / 2497 |
| the boggart | high | 108 / 1013 / 2521 | 84 / 973 / 2610 |
| the lawn, mid-afternoon | low | 51 / 65 / 183 | 44 / 63 / 183 |
| the south shore, dusk | low | 60 / 66 / 219 | 42 / 60 / 205 |
| the duelling club | low | 43 / 56 / 229 | 40 / 56 / 235 |
| the boggart | low | 45 / 93 / 265 | 40 / 55 / 229 |

The first download on a first visit on `high` is 9.8 MB as before (`scripts/hogwarts-check.mjs station boats`).

- The boggart’s dementor (`play/lessons/boggart.js`): at full strength it was dark and solid already; yesterday’s pale still was its fade out of the wardrobe, which in software on `high` lasts many seconds of wall time, as a frame is two or three of them and the lesson’s clock is held to a step a frame. Two faults were real. Its cold smoke was the spells’ additive glow in a near-black colour, and added light can only pale: a grey haze over the cloak and pale blobs left on the wardrobe. It is now a smoke that takes light away (`play/glow.js`’s dark cards, a subtractive blend both backends draw). And its hover was added to its eased position every frame, so how high it floated went with the frame rate (its hood out of the top of the view on `low`). Its arrival in eight frames on high and on low: ![](g3-boggart-seq-high.webp) ![](g3-boggart-seq-low.webp) Before and after, the same moment: ![](g3-boggart-high.webp)
- The duelling stage (`play/lessons/kit.js`): a raised stage, not a table. Its top is a lip over a skirt set in all round, dark under the lip, a dark ground round its foot (the shadow low draws none of), two steps up at each end and a post at each corner with a gold cap; the runner runs its length with a darker border inside the gold edges, bands across and a gold lozenge in each, so its length reads in the rhythm going away. Still one merged mesh, one draw. ![](g3-duel-high.webp) ![](g3-duel-low.webp)
- The stone circle (`world/placed.js`, `world/heroes.js`): the standing stone is a shape-only model whose note said the world paints it with the cliff’s rock, and nothing did, so eleven stones wore one flat dark colour. Each now wears the ground’s rock scan by world position (so no two stones are alike); the scan is the one the ground already holds, no byte more. The Willow’s model is painted with its bark the same way. Low keeps the flat colour. ![](g3-circle-day-high.webp) ![](g3-circle-dusk-high.webp)
- The Willow’s fronds (`world/grounds/willow.js`): a strand was cut into dashes of one width, so a curtain read close to as a dotted grid. Each strand is now a chain of leaves (widest mid-leaf, pinched between), each strand its own shade, each leaf lighter along its rib, and a frond is three cards a sixth of a turn apart (two before, one edge-on as a line from many views; low keeps two). ![](g3-willow-day-high.webp) ![](g3-willow-dusk-high.webp)
- The hut’s timber and the paddock’s fence (`world/grounds/hut.js`): they wear the wood scan, fetched once you are within 220 m of the hut (the arrival’s boats already fetch it on a first visit). Up close the grain shows faintly under the timber’s dark tone: a smaller gain than the stones’. ![](g3-paddock-day-high.webp) ![](g3-paddock-dusk-high.webp) ![](g3-hut-day-high.webp) ![](g3-hut-dusk-high.webp)
- Low outdoors: the wand’s practice set by where you start (a dozen props) was drawn from the south shore half a kilometre off, and the Willow’s limbs and fronds (never culled) round no tree past where its trunk’s model stops being drawn. Things the wand can take are not drawn past 150 m (`play/wandfx.js`), and the Willow’s own parts go where its trunk does. Ground deep under the water was already left out on low. ![](g3-lawn-low.webp) ![](g3-shore-low.webp) ![](g3-lawn-high.webp) ![](g3-shore-high.webp)
- Close to the ground on `high`, unchanged in this pass: the lawn underfoot, a path’s edge by the forest, the south shore, a stone’s foot, the fence. ![](g3-close-lawn-high.webp) ![](g3-close-path-high.webp) ![](g3-close-shore-high.webp) ![](g3-close-circle-high.webp) ![](g3-close-fence-high.webp)

### The rooms, third pass: one scan read on square stone, the mottle under the scans, paintings in the frames (2026-12-03)

`main` at 72a7d5811 against `claude/hogwarts-rooms-3` (main merged in), every castle room stood at its spawn (and the Great Hall from its doors at 21:30, the library's aisle, the hall of hidden things) until what it draws had held still for 16 s, then measured for 8 (scripts/hogwarts-check.mjs's probe). Software GL, 1440x900, one run after the other. The times only compare the two runs: about 30 ms of noise on `low`; on `high` eight seconds is two to four frames, so a room's time there moves by about a tenth on its own (the common rooms' +3 to +10 % are that). Never a frame rate. Each picture is before on the left, after on the right, the same pose and hour.

| room | tier | draws | k tris | p50 ms | |
| --- | --- | ---: | ---: | ---: | ---: |
| the Great Hall, at the door | high | 83 → 87 | 392 → 382 | 3,507 → 3,003 | -14 % |
| the Great Hall, from its doors at 21:30 | high | 86 → 91 | 449 → 452 | 3,719 → 2,795 | -25 % |
| the Grand Staircase | high | 63 → 65 | 140 → 143 | 1,977 → 1,677 | -15 % |
| the library, its aisle | high | 37 → 39 | 206 → 209 | 2,556 → 1,770 | -31 % |
| the hall of hidden things | high | 56 → 58 | 97 → 99 | 2,475 → 1,616 | -35 % |
| the Potions dungeon | high | 57 → 61 | 122 → 123 | 2,044 → 1,689 | -17 % |
| the Charms classroom | high | 41 → 42 | 30 → 32 | 1,768 → 1,164 | -34 % |
| the Defence classroom | high | 45 → 44 | 14 → 16 | 1,582 → 1,090 | -31 % |
| the kitchens | high | 52 → 55 | 141 → 144 | 1,968 → 1,565 | -20 % |
| the Owlery | high | 37 → 37 | 53 → 54 | 1,506 → 1,428 | -5 % |
| the Astronomy Tower’s top | high | 120 → 129 | 995 → 990 | 2,546 → 2,719 | +7 % |
| Gryffindor’s common room | high | 61 → 64 | 64 → 64 | 2,012 → 2,185 | +9 % |
| Slytherin’s common room | high | 55 → 55 | 57 → 57 | 1,875 → 1,556 | -17 % |
| Ravenclaw’s common room | high | 53 → 56 | 60 → 60 | 1,747 → 1,926 | +10 % |
| Hufflepuff’s common room | high | 62 → 63 | 60 → 60 | 2,102 → 2,172 | +3 % |
| the Shrieking Shack | high | 32 → 36 | 3 → 3 | 2,275 → 1,512 | -34 % |
| the passage under the Willow | high | 28 → 28 | 24 → 24 | 1,756 → 1,718 | -2 % |
| the Great Hall, at the door | low | 77 → 77 | 190 → 190 | 461 → 404 | -12 % |
| the Great Hall, from its doors at 21:30 | low | 77 → 77 | 190 → 190 | 438 → 406 | -7 % |
| the Grand Staircase | low | 56 → 56 | 105 → 118 | 228 → 221 | -3 % |
| the library, its aisle | low | 31 → 31 | 196 → 196 | 348 → 338 | -3 % |
| the hall of hidden things | low | 51 → 51 | 59 → 59 | 258 → 254 | -2 % |
| the Potions dungeon | low | 51 → 51 | 110 → 110 | 307 → 267 | -13 % |
| the Charms classroom | low | 35 → 34 | 18 → 18 | 232 → 251 | +8 % |
| the Defence classroom | low | 40 → 37 | 16 → 16 | 245 → 245 | +0 % |
| the kitchens | low | 42 → 42 | 81 → 81 | 239 → 217 | -9 % |
| the Owlery | low | 32 → 32 | 31 → 31 | 257 → 262 | +2 % |
| the Astronomy Tower’s top | low | 53 → 53 | 61 → 61 | 334 → 349 | +4 % |
| Gryffindor’s common room | low | 56 → 53 | 64 → 64 | 314 → 248 | -21 % |
| Slytherin’s common room | low | 50 → 46 | 57 → 57 | 217 → 231 | +6 % |
| Ravenclaw’s common room | low | 48 → 48 | 58 → 58 | 261 → 253 | -3 % |
| Hufflepuff’s common room | low | 57 → 54 | 60 → 60 | 225 → 240 | +7 % |
| the Shrieking Shack | low | 26 → 26 | 2 → 2 | 212 → 226 | +7 % |
| the passage under the Willow | low | 23 → 23 | 22 → 22 | 225 → 224 | +0 % |

- **One read of a scan on square stone** (`lib/three/coreNodes.js`'s `wear(…, { single })`, off by default; `rooms/kit.js`): a piece whose every face is square to the world's axes (walls, floors, boards, panelling) goes to its material's twin, which reads its scan once a pixel along the axis it faces, not three times; anything curved, sloped or turned keeps the three. On a square face the three's weights are that axis's alone, so the picture is the same, and the close-ups show no stretch and no line along the boxes' edges. A material with both kinds of piece is two draws (0 to 9 more a room, well inside 300). `high` is a seventh to a third cheaper in most rooms. Every other world's program is the one it had (its key is unchanged, tested).
- **The Grand Staircase on high**: as many lamps as before the first pass (eight); what the first pass added was its stone scanned three ways at every pixel under them. With the single read it is 1,977 → 1,677 ms here, about where it stood before the first pass, and nothing cheaper was left worth its look.
- **Low's tint where it was missing**: the Great Hall's and the Grand Staircase's shells did take it already (the kit's merge, checked in the page); what stayed one flat fill there was the freestone (their mouldings, shafts, cornices and balusters, the most of their stone), now tinted lighter and uncut (no triangles added), and the staircase's swinging flights, tinted in their own geometry. Low is level.
- **The mottle under the scans** on `mid` and `high`: low's tint at under half its strength, a colour a vertex, so a scan's repeat doesn't band a long wall as plainly (the Charms classroom's ashlar). It softens the repeat; it does not end it.
- **Paintings, not cards**: `picture()` (Charms, Defence, the kitchens, three common rooms, the Room of Requirement) drew a canvas as two flat coloured boards. Each is now a cell of the portraits' painted atlas cropped to its frame, one material painted once a page: one draw a room where each tone was one.

Close up, a wall, a floor and a wooden surface (21:30):

| | high | low |
| --- | --- | --- |
| the Great Hall | ![](rooms3-greatHall-wall-high.webp) ![](rooms3-greatHall-floor-high.webp) ![](rooms3-greatHall-wood-high.webp) | ![](rooms3-greatHall-wall-low.webp) ![](rooms3-greatHall-floor-low.webp) ![](rooms3-greatHall-wood-low.webp) |
| the Grand Staircase | ![](rooms3-staircase-wall-high.webp) ![](rooms3-staircase-floor-high.webp) ![](rooms3-staircase-wood-high.webp) | ![](rooms3-staircase-wall-low.webp) ![](rooms3-staircase-floor-low.webp) ![](rooms3-staircase-wood-low.webp) |
| the Charms classroom | ![](rooms3-charms-wall-high.webp) ![](rooms3-charms-floor-high.webp) ![](rooms3-charms-wood-high.webp) | ![](rooms3-charms-wall-low.webp) ![](rooms3-charms-floor-low.webp) ![](rooms3-charms-wood-low.webp) |
| the library | ![](rooms3-library-wall-high.webp) ![](rooms3-library-floor-high.webp) ![](rooms3-library-wood-high.webp) | ![](rooms3-library-wall-low.webp) ![](rooms3-library-floor-low.webp) ![](rooms3-library-wood-low.webp) |

Every room at its spawn, high and low: ![](rooms3-greatHall-high.webp) ![](rooms3-greatHall-low.webp) ![](rooms3-greatHall_doors-high.webp) ![](rooms3-greatHall_doors-low.webp) ![](rooms3-staircase-high.webp) ![](rooms3-staircase-low.webp) ![](rooms3-library_aisle-high.webp) ![](rooms3-library_aisle-low.webp) ![](rooms3-requirement_hide-high.webp) ![](rooms3-requirement_hide-low.webp) ![](rooms3-potions-high.webp) ![](rooms3-potions-low.webp) ![](rooms3-charms-high.webp) ![](rooms3-charms-low.webp) ![](rooms3-defence-high.webp) ![](rooms3-defence-low.webp) ![](rooms3-kitchens-high.webp) ![](rooms3-kitchens-low.webp) ![](rooms3-owlery-high.webp) ![](rooms3-owlery-low.webp) ![](rooms3-astronomy-high.webp) ![](rooms3-astronomy-low.webp) ![](rooms3-gryffindor-high.webp) ![](rooms3-gryffindor-low.webp) ![](rooms3-slytherin-high.webp) ![](rooms3-slytherin-low.webp) ![](rooms3-ravenclaw-high.webp) ![](rooms3-ravenclaw-low.webp) ![](rooms3-hufflepuff-high.webp) ![](rooms3-hufflepuff-low.webp) ![](rooms3-shack-high.webp) ![](rooms3-shack-low.webp) ![](rooms3-tunnel-high.webp) ![](rooms3-tunnel-low.webp) 

Short of the bar and not done here:

- **Low, close up**: the tint's patches are three or four metres across and live at the vertices, so a big wall seen from arm's length on `low` still reads as one fill (`rooms3-greatHall-wall-low`). Finer would want a coursed-block pattern worked out in the shader (no texture read, a few sums a pixel) and a measure on `low` that it costs nothing; it is new shader work, not a tweak.
- **The scan's repeat**: the mottle softens it; a scan's rows still recur every scan's width on a long wall. Randomised tiling in `wear` is the fix; with `single` it costs one more read a pixel where triplanar would cost three.
- **The freestone on high** is plain by design (a scan on its mouldings was a fifth of the hall's frame); its mottle is faint on a shaft's few vertices.
- **Judged fine on the walk**: the Owlery, the kitchens, Potions, the library, the hall of hidden things, the four common rooms (their pictures aside), the Shack (its boarded windows are boards with the night behind, not paint) and the passage under the Willow. The Astronomy Tower's top is about a million triangles on `high` before and after: the grounds and the castle round it, not the room.
- **Hagrid’s hut** (the grounds lane’s room, built from the same kit; `main` at 1cd6e3ff against this branch): `high` 40 → 44 draws, 4,000 triangles both, 1,310 → 1,064 ms; `low` 35 → 35 draws, 238 → 233 ms. ![](rooms3-hut-high.webp) ![](rooms3-hut-low.webp)

## The castle’s pictures (2026-12-03, branch `claude/hogwarts-pictures-4`)

The owner: “Make more pictures and stuff”, and “the textures and stuff has to be perfect”. The inside walls were bare: the only paintings were the Grand Staircase’s 65 (sixteen subjects, a head a few flat ellipses), and every other room had flat two-colour boxes in gilt frames.

What changed, in `src/components/hogwarts/rooms/paintings/` and `rules/paintings.js`:

- **Paintings painted in code** (`brush.js`, `heads.js`, `sitters.js`, `scenes.js`, `plates.js`, `tapestry.js`): form shaded by strokes laid along it, every stroke a few bristles of slightly different colour; faces with sockets, lidded eyes, a lit nose bridge, lips, cheeks and the lines of age; hair, beards, hats; cloth in folds; collars (ruff, lace, band, chain); grounds (dark glow, curtain, window, column); then varnish, dirt toward the frame, the canvas weave and craquelure. 137 invented subjects: 78 portraits (busts, half-lengths, full lengths, pairs, the staircase’s named few, a knight on a pony, a spaniel, a sleeper, the Fat Lady and her back), 12 landscapes, 8 still lifes, 4 hunts, 4 feasts (the monks at supper among them), 5 maps, 3 star charts, 10 botanical and 8 creature plates, 5 tapestries. No real painting copied, no one’s likeness.
- **Sharp at arm’s length**: a picture within reach is a 512-texel cell of a 2048 atlas (16 to an atlas); one out of reach a 256 cell (64 to an atlas); low paints at half. The atlases are painted in a worker on an OffscreenCanvas (`atlas.js`, `paint.worker.js`, the runtime’s worker pool), a cell a turn on the main thread where there is none; nothing is downloaded and nothing is added at boot (the worker is 68 KB, loaded with a room).
- **A draw or two an atlas**: each picture an instance of a plane (or an oval) reading its rectangle of its atlas; the frames (gilt, dark oak with a gilt slip, black, gilt oval, an iron rod for a tapestry) merged into the room’s kit.
- **Hung so nothing repeats within sight**: `hang()` gives each spot the subject nearest its shape that is not hung within 8–12 m already; a crowded wall is cut by `salon()`.
- **The Grand Staircase** (`rooms/stairPictures.js`): every bay of every floor hung floor to ceiling, 944 pictures on high (65 before), clear of the windows, the great doors, the landings’ doors and torches and the platforms’ corbels. The named sitters keep their frames; the wanderer still walks; Violet’s eyes follow you along the wall (two more cells, shown by which side of her you stand). Six suits of armour along the Entrance Hall’s north wall.
- **The other rooms**: the Great Hall’s ends hung with four tapestries, twenty portraits up between its windows and the stretch by the dais hung close (81 pictures, 0 before), armour either side of the doors; Charms 52 (3 flat before), Defence 41 (3) and two suits of armour, the kitchens 43 (1), the library’s walls over the stacks 96 (0) and two marble busts, the Potions dungeon 8 plates (0), the Room of Requirement’s 7 painted where they were flat.
- **The common rooms and dormitories** are the houses lane’s (#1433, merged first): each declares its bare walls as `hangs`, `commonRoom` turns them into `picture()` calls, and this branch paints them (`paintings/hung.js`, called just before `kit.build`). Gryffindor 3, Slytherin 4, Ravenclaw 2, Hufflepuff 4; the dormitories: Gryffindor 6, Slytherin 2, Ravenclaw 0, Hufflepuff 6. After only (the rooms are new on `main`): ![](pictures/houses-gryffindor-hearth.webp) ![](pictures/houses-gryffindorDorm-beds.webp) ![](pictures/houses-hufflepuff-room.webp) ![](pictures/houses-hufflepuffDorm-beds.webp) ![](pictures/houses-ravenclaw-room.webp) ![](pictures/houses-ravenclawDorm-beds.webp) ![](pictures/houses-slytherin-hearth.webp) ![](pictures/houses-slytherinDorm-beds.webp)
- **Low only gets cheaper**: low hangs the rooms’ old pictures painted, none of the new walls, no armour or busts; the staircase hangs 56 (65 before) in one atlas, one draw.

Measured with `node scripts/hogwarts-room-shots.mjs room:view …` (software GL, 1280 × 800, the hour 16:00, each view held 7–12 s; the room’s own draws and thousands of triangles, `info()`). On `high`, before is `main` at 97eff1ac (with #1417’s kit and pictures) and after is this branch merged with it, shot one after the other; the `low` rows were shot against the branch’s first base, 1cd6e3ff, before the merge.

| room · view | tier | before: draws / k tris | after |
| --- | --- | --- | --- |
| greatHall · doors | high | 85 / 398 | 91 / 395 |
| greatHall · dais | high | 86 / 423 | 94 / 463 |
| staircase · shaft | high | 48 / 94 | 58 / 220 |
| staircase · fourth | high | 48 / 94 | 58 / 220 |
| staircase · top | high | 48 / 94 | 58 / 220 |
| library · aisle | high | 23 / 209 | 30 / 226 |
| potions · benches | high | 40 / 107 | 44 / 108 |
| charms · class | high | 23 / 32 | 27 / 40 |
| defence · platform | high | 24 / 16 | 31 / 28 |
| kitchens · tables | high | 37 / 144 | 42 / 149 |
| requirement · corridor | high | 18 / 5 | 21 / 5 |
| greatHall · doors | low | 75 / 178 | 75 / 178 |
| staircase · shaft | low | 46 / 94 | 46 / 93 |
| charms · class | low | 25 / 18 | 18 / 18 |
| library · aisle | low | 20 / 196 | 20 / 196 |

Every room stays inside its 300 draws and 800,000 triangles. The Great Hall’s dais view’s rise is mostly the seated crowd, which differs run to run.

Before (left) and after (right), the same view and hour:

![](pictures/staircase-shaft.webp) ![](pictures/staircase-fourth.webp) ![](pictures/staircase-top.webp)
![](pictures/greatHall-doors.webp) ![](pictures/greatHall-dais.webp) ![](pictures/greatHall-hourglasses.webp)
![](pictures/charms-class.webp) ![](pictures/defence-platform.webp) ![](pictures/kitchens-tables.webp)
![](pictures/library-aisle.webp) ![](pictures/library-stacks.webp) ![](pictures/potions-benches.webp)
![](pictures/requirement-corridor.webp)

On low: ![](pictures/low-staircase-shaft.webp) ![](pictures/low-charms-class.webp) ![](pictures/low-greatHall-doors.webp)

At arm’s length: the atlas’s cells as painted at 512 (`node scripts/hogwarts-paintings-preview.mjs`) ![](pictures/closeups-atlas.webp) ![](pictures/closeups-tapestries.webp); in the world, Hesper Quill a metre off ![](pictures/closeup-quill.webp), a tapestry at the hall’s door (shot before the tapestries’ faces were given their shading) ![](pictures/closeup-hall-tapestry.webp), a suit of armour in the Entrance Hall at arm’s length ![](pictures/entrance-hall-armour.webp), a bust in the library ![](pictures/closeup-library-bust.webp), and Quill’s picture as painted at 1024, edges feathered ![](pictures/closeup-quill-painted.webp).

After the coordinator’s review: a clipped shape’s edge in the painter is feathered (two soft lines of the form’s own colours along it), so no outline is a pixel staircase at 512; gilt frames wear the kit’s metal scan over their gold (rubbed rolls, dark hollows), the black frames the wood scan, the oak ones their grain, on mid and high (low keeps the plain gold); the armour wears the metal scan and the busts the stone scan, faintly.

Not done, and why:

- No eyes that follow on more than one sitter, and no sitter asleep by night: each costs a cell in the named atlas, which holds fifteen of its sixteen already.
- The faces are a painter’s simplification, better than the ellipses but not a portraitist’s; hands are only fingers round what is held.
- The Grand Staircase’s 0e-a frame (Violet) hangs where the potions door on the Entrance Hall’s east wall stands; it did before, and moving the named frames is the staircase plan’s, which another pull request is changing.
- No clocks, trophy cases or rugs beyond what the rooms had: the armour and the busts were done instead, few and well.

## Flying throughout the grounds (2026-12-03)

The broom out of the lesson and over the whole place: `play/air.js` (the air a broom flies, your broom on B, the rings and the hats), `rules/airspace.js` (the castle’s parts stood up to their heights, the landmarks to theirs, where a figure stands on a flat top, the edge), `rules/courses.js` (two ring courses, three hats) and `rules/flight.js` (solids with heights and spires, landing on flat tops only, a tumble off a wall or into the ground, a dive that gathers speed, the edge’s wind, a gentle `settle`). Measured with `scripts/hogwarts-check.mjs lawn airCastle airLake airVillage` (the three air poses are new in `scripts/lib/hogwarts-poses.mjs`), 1440×900, the pace held, software GL: frame times compare run with run only.

| tier | pose | draws | k tris | programs | textures | geometries |
| --- | --- | --- | --- | --- | --- | --- |
| high | the lawn, mid-afternoon | 129 | 907 | 112 | 82 | 110 |
| high | over the castle, from a broom | 91 | 872 | 119 | 88 | 114 |
| high | along the lake, from a broom | 94 | 691 | 127 | 89 | 117 |
| high | up the arm to the village, from a broom | 73 | 1049 | 130 | 90 | 120 |
| low | the lawn, mid-afternoon | 45 | 64 | 57 | 24 | 61 |
| low | over the castle, from a broom | 29 | 49 | 57 | 24 | 60 |
| low | along the lake, from a broom | 52 | 56 | 62 | 25 | 71 |
| low | up the arm to the village, from a broom | 29 | 43 | 66 | 31 | 75 |

Every air pose is inside the outside budget (400 draws and 1.4 M triangles on high, 220 and 450 k on low). What flight adds to a frame: one draw for every ring of both courses (an instanced torus, 15 rings) and one for the three hats; spray and mist ride on the cards and the fog already there. Nothing is fetched: the hat is built from code (`play/props.js`), so the download is as it was.

| | |
| --- | --- |
| ![Over the castle](air-castle.webp) | ![Along the lake](air-lake.webp) |
| Over the castle’s roofs from a broom, two of the towers course’s rings beside the spires. | Along the Black Lake toward the cliff, the lake run’s first ring low on the water. |
| ![Up the arm to the village](air-village.webp) | ![Landed on a wall walk](air-wallwalk.webp) |
| Up the arm toward Hogsmeade: on the grounds the village is only its field (the village is a room, below). | Landed on the wall walk by the Astronomy Tower (`settle`, B), the broom lying at your feet, the hat there found. |
| ![The towers course](air-course-towers.webp) | ![The lake run](air-course-lake.webp) |
| The towers course: in over the courtyard, between the Headmaster’s tower and the Grand Staircase. | The lake run’s rings, low over the water toward the end rock. |
| ![Coming down on the Entrance Hall’s roof](air-roof.webp) | ![In the edge’s wind](air-edge.webp) |
| Coming down on the Entrance Hall’s battlemented roof. | Past the grounds’ edge, the wind turning you home and the mist thickening. |

In third person (#1427, merged in): the rider on the broom, seen from behind, over the courtyard at about 90 m, a ring of the towers course on the left.

![Flying in third person](air-third-person.webp)

## The spellbook and the spells you find (2026-12-03)

The first half of `docs/superpowers/specs/2026-12-03-hogwarts-spellbook-and-duels-design.md`. Pictures from `node scripts/hogwarts-spellbook-shots.mjs` (software GL, 1280 × 800, `high`), booted with a save that has four spells found, the Nightshade light on the wand and the first dark spell’s achievement.

- The spellbook, from the Menu, on the binder’s parchment: the wheel’s nine as taught, then the found ones, school and dark, each with what it does in a duel, its price and where it was found, the rest with their hints; up to three carried onto 1, 2 and 3 for a duel. ![](spellbook-spells.webp)
- Its unlocks: the wand’s lights and finish each achievement opens, the ship paint Nocturne in the shipyard, and the four achievements; a locked one says how to earn it. ![](spellbook-unlocks.webp)
- A page in the Shrieking Shack (the pale one in the middle, the spell’s violet in it; the gold card on the left is a Chocolate Frog card), and the moment it’s read: its line under the spell’s name, a whisper and two low notes, the wand’s light the spell’s colour for five seconds. ![](find-page.webp) ![](find-read.webp)
- The duelling club with found spells on 1, 2 and 3 (the objective lists them): Vinculum on its way down the stage, slow and green, its two strands coiling, the wand’s tip in Nightshade. ![](club-vinculum.webp)

What it costs: a page is one mesh in the room it hangs in (at most one a room), sharing a material per spell colour; a found spell’s look in a duel is drawn in the duel’s card pool and the bolt it already had, so no draw is added outdoors or in a room. Nothing is added to the first download: the spellbook is its own lazy chunk, and the rest is in Hogwarts’ chunk.

## The houses, PR 1: four common rooms unlike each other (2026-12-03)

Spec: `docs/superpowers/specs/2026-12-03-hogwarts-houses-design.md`. Software GL, 1280x800, each room gone into from the lawn and stood at three views worked out the same way from its own plan (`scripts/hogwarts-common-shots.mjs`: from the door across the room, halfway to the fire looking at it, up from the middle), held 9 s, then measured; the close-ups at the room's own `near*` views. `main` at 8ed834cb before, this branch after (`main` merged in). Each sheet is before on top, after under it, the same three views.

What made the four one room in four colours, walked before: three of them the same ring of 28 stone runs (`roundWalls`) and a flat or hemispherical ceiling; the same `fireplace()` on the far wall of every one; one light recipe (a hemisphere and the fire's orange) differing only in tint; the same sofa, armchair, low table, rug and board; no sound; the bed a spot in the floor plan.

- Gryffindor: a round tower room, small and crowded, under a cone of timber rafters with an iron wheel of candles; an inglenook in a chimney breast with settles and a fender; deep bays in a thick wall with seats and the grounds sixty metres down in them; two stairs winding up the wall. ![](houses7-gryffindor-high.webp) The fender at arm's length: ![](houses7-gryffindor-nearFender-high.webp)
- Slytherin: long and low (22 × 9 m), a carved oak coffered ceiling on corbels, the whole south wall lake glass (fish, an eel, weed, the squid; knock and it comes), the lake's light moving on the floor and the ceiling, a carved chimneypiece with silver serpents, carved chairs, chess, a cabinet of old silver. ![](houses7-slytherin-high.webp) The glass and the ceiling close: ![](houses7-slytherin-nearLake-high.webp) ![](houses7-slytherin-nearCeiling-high.webp)
- Ravenclaw: an octagon, tall arched windows with the mountains and the lake far below in them, bookcases in every pier, the star dome ribbed in bronze, a slim marble hearth, a telescope, a window seat, Rowena's statue. ![](houses7-ravenclaw-high.webp) A pier's books by a window: ![](houses7-ravenclaw-nearBooks-high.webp)
- Hufflepuff: a clover, a low round middle under an earthen dome on oak beams with roots in it and three round alcoves off it (a brick oven-hearth with a copper hood and a kettle; a sofa nook and a dresser; the round dormitory doors), round windows at the grass, pots everywhere. ![](houses7-hufflepuff-high.webp) A window at the grass: ![](houses7-hufflepuff-nearPlants-high.webp)
- The dormitories, one each, from their door: ![](houses7-gryffindorDorm-door-high.webp) ![](houses7-slytherinDorm-door-high.webp) ![](houses7-ravenclawDorm-door-high.webp) ![](houses7-hufflepuffDorm-door-high.webp)
- On `low`, from the door: ![](houses7-rooms-low.webp)

Draws and thousands of triangles, the frame as the renderer counts it (the room, the HUD's minimap and the ghost):

| room | view | high before | high after | low after |
| --- | --- | --- | --- | --- |
| Gryffindor | door / hearth / up | 51/39, 49/56, 43/38 | 71/71, 58/65, 43/50 | 61/71, 49/65, 39/50 |
| Slytherin | door / hearth / up | 51/32, 44/48, 36/36 | 72/78, 56/62, 44/48 | 63/78, 47/62, 36/51 |
| Ravenclaw | door / hearth / up | 53/60, 51/60, 47/59 | 56/106, 55/106, 48/97 | 48/104, 48/104, 41/96 |
| Hufflepuff | door / hearth / up | 53/35, 45/41, 41/34 | 63/63, 54/49, 47/48 | 52/63, 44/49, 38/48 |
| the dormitories | door | (new) | 39–50 / 21–25 | 32–42 / 21–25 |

Every room is under the design's 300 draws and 800k triangles. Low is cheaper in draws (fewer lights, no scans); its triangles are the same as high's (see below).

Not done, with why:

- The Hufflepuff quilts are each one colour, not patchwork: a patchwork wants a painted texture per quilt and the kit's beds take a colour; one canvas shared by all of them is a later pass.
- Low draws the same triangles as high (Ravenclaw's 100k is its thousand books and the star dome): the books have no tier yet (`parts/shelves.js` is shared with the library); low is still a third of the budget.
- The view from a window is painted along the ray (sky, ridge, lake, grounds), not the real terrain and castle: drawing the grounds into a room standing two kilometres under them would cost the room's whole budget.
- The rooms' sounds are made on the bus and were heard only as code here (no audio in a headless check); their timing is tested (`sound.test.js`).
- The common rooms' hanging points are `picture()` calls (the paintings lane paints them); none of the pictures in them is this lane's. The pictures here were taken just before two last changes (the hanging points made `picture()` calls, and earth on the Hufflepuff alcoves' walls), which they do not show.

## The houses, PR 2: your house changes how you play (2026-12-03)

Spec: `docs/superpowers/specs/2026-12-03-hogwarts-houses-design.md`, PR 2. Software GL, 1280x800, a Hufflepuff's visit on `high` (`lab/pr2shots.mjs`, not kept).

First, the surfaces PR 1 left flat (the coordinator's list, against the owner's bar): brick and marble have no scan in the set, so both are drawn in the shader from where they are in the world (`rooms/common/furnish.js`: `brickMaterial`, courses at their true size on a face of any size, each brick its own shade; `marbleMaterial`, polished, veined where a warped noise crosses zero). The copper wears the metal scan; Hufflepuff's walls a limewash with the plaster scan read strong; Gryffindor's cone is boards whose grain shows under a brighter wheel, its fire's light and the exposure down so the settles stop going pink; every chair's and sofa's cloth a nap (the plaster scan read small and strong).

- Hufflepuff's hearth in brick courses, Helga beside it; the limewashed wall and a window at the grass: ![](houses7b-close-hufflepuff-hearth.webp) ![](houses7b-close-hufflepuff-wall.webp)
- Gryffindor's inglenook in brick, and the cone's boards over the wheel: ![](houses7b-close-gryffindor-inglenook.webp) ![](houses7b-close-gryffindor-cone.webp)
- Ravenclaw's hearth in veined marble (the firelight washes it warm), and an armchair's cloth: ![](houses7b-close-ravenclaw-hearth.webp) ![](houses7b-close-ravenclaw-chair.webp)
- Slytherin's carved chairs at the table and the coffers overhead, at arm's length: ![](houses7b-close-slytherin-chairs.webp) ![](houses7b-close-slytherin-ceiling.webp)

What the house changes (`rules/houses.js`, one trait each, different in kind; none shuts anyone out):

| house | trait | where it is felt |
| --- | --- | --- |
| Gryffindor | nerve: down for 0.55 of the time | the trick step on the stairs (`rooms/staircase.js`); a stun in a duel when the duels lane fills `modsOf` from this table |
| Slytherin | ambition: an unkind cast costs half | a spell at a person outside a duel (`play/wandfx.js`); a jinx's price in a duel, the same way |
| Ravenclaw | wit: a hint, a glint | the knocker's hint after a wrong answer; a hidden card glints and you're told something gold is in the room (`play/cards.js`) |
| Hufflepuff | plenty: more found, the kitchens know you | the elves greet you as from next door and give double (`rooms/kitchens.js`); Honeydukes adds a sugar mouse (`rooms/honeydukes.js`) |

- The crest on the points chip, and the House Cup with your house's trait over the glasses: ![](houses7b-cup.webp)
- "Ask the Hat again" on the Menu (the arrival from the stool; the new house's trait and colours follow, points stay where they were won): ![](houses7b-menu.webp)
- Your own board pins your house's notices first: a prefect's, and another house's password overheard on the stairs (each house's door takes your own word or that week's, `wordFor`): ![](houses7b-board.webp)
- A word from your head of house when ten or more are won or lost at once, the trait said as you're sorted, and the achievements `hp-house-<house>` and `hp-borrowed` are tested in `play/school.test.js`.

Not done, with why:

- Robes, tie and trim in house colours as others see you: the online link's step is a fixed format (`middleearth/towns/travellers.js`'s `writeStep`), and a house needs a field the server reads; not cheap, so not in this pass.
- The Willow throws you rather than knocking you down, so Gryffindor's nerve has nothing to shorten there; the trick step and the duel are where it is felt.
- Asked again, the Hat changes the house the term and the HUD hold at once; the wand keeps the house it was made with for a misdeed's cost until the world is next opened.
- The duel side of the traits waits on the duels lane's `modsOf` (#1443): whichever lands second fills it from `TRAITS`.

## Hogwarts VII 1/2, part one: the whole staff on the roster (2026-12-03)

The design: `docs/superpowers/specs/2026-12-03-hogwarts-staff-design.md` (the gap list opens it). Pictures made with `node scripts/hogwarts-staff-shots.mjs` (the staff stood in a row in the Charms classroom; `HALL=1` for the high table; `CLOTH=<name>` for the cloth at arm’s length), on `high`, software GL.

The eight with no figure of Lane B’s, from ten metres (Lupin, Sinistra, Trelawney, Binns, Babbling, Vector, Burbage, Pomfrey, left to right): each a shape before a face. ![](staff-row.webp)

Each close, in the same order: ![](staff-close.webp)

The cloth at arm’s length (Sinistra’s: the weave, the stars, the gold band at the hem; a 512 × 256 canvas a figure, no stretched or blurred texel at this range): ![](staff-cloth.webp)

The high table, fourteen chairs where there were eight (Trelawney and Binns aren’t kept one). Each teacher is raised on a stack of books until their shoulders stand half a metre over the table top (`rooms/plan/greatHall.js`’s `HIGH_TABLE`, `seatLift`). The toy bodies are short in the body, and sat at the dais’ floor they were heads on the table’s edge; Flitwick is raised most. ![](staff-high-table.webp)

| tier | pose | draws | k tris | p50 ms |
| --- | --- | --- | --- | --- |
| high | the Great Hall, fourteen at the high table | 43 | 200 | 1460 |
| low | the Great Hall, fourteen at the high table | 88 | 198 | 339 |

(The budget is 300 draws and 800,000 triangles in a room. The staff aren’t drawn outside by day, the walkers stand people only at night and in rooms, so no outside pose moves.)

Not done in this part, and why:

- **Their own figures.** The eight stand in Middle-earth’s toy-proportioned bodies under code-built dress, as the cast stood in before Lane B; a figure of their own each wants the owner’s GPU (Lane B’s `scripts/hogwarts-cast.mjs`). Listed for the `desktop-jobs` queue, not blocking.
- **Low’s cloth** is a plain colour a part, as the rest of `low` is.
- **The mantle** was a tube standing off the body (it read as a ring round the neck on these toy bodies). It is now a short cape cut to the shoulder line: from close round the neck it slopes out and down past the shoulders, wider across than deep. Trelawney’s is the same cut, longer and wider, as a shawl.
- **Rooms and lessons** are parts two and three.

## Hogwarts VII 1/2, part two: a room for each of the staff (2026-12-03)

Fourteen new rooms on the room kit, lazy modules registered in `rooms/index.js` (`rooms/staff/index.js`), each reached by a real door, and the Map’s spot of each now inside it. Each has its teacher standing there when their day (`rules/people.js`) has them there; at any other hour “Speak to” says where the Map has them. Speaking to one tells the world `met`; part three counts it. Pictures from `ROOMS=<room>@<hour>,… node scripts/hogwarts-staff-shots.mjs` (`TIER=low` for low), each room at an hour its teacher is in it. Counts are the frame’s, at the room’s spawn (budget: 300 draws and 800,000 triangles).

| room | door | who | what only it has | to do | high draws | high k tris | low draws | low k tris |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The Transfiguration classroom | 4th floor, east landing | McGonagall | the cabinet of halfway things, the brass cages, the door to her office | look at the snuffbox; look in the cages | 41 | 30 | 33 | 17 |
| Professor McGonagall’s office | her classroom’s back door | McGonagall (the hour before supper) | the tartan tin of biscuits, the half-played chess game, the essays in two exact piles | take a biscuit | 44 | 23 | 37 | 10 |
| The Divination room | 6th floor, east landing | Trelawney | the trapdoor and silver ladder, the crystal balls, a cup over in its saucer on every table | look into a crystal ball | 56 | 95 | 47 | 70 |
| The History of Magic classroom | 2nd floor, west landing | Binns (a ghost) | the armchair he got up from, the timeline, the dust | find the note under a desk; look at the armchair | 52 | 45 | 44 | 44 |
| The hospital wing | 1st floor, west landing | Pomfrey | the iron beds and screens, the cabinet of remedies | take a square of chocolate; read the labels | 48 | 49 | 39 | 37 |
| The Headmaster’s office | 7th floor, east landing (the gargoyle) | Dumbledore | the turning silver instruments, the empty perch and its feather, the old hat on its shelf | speak to the hat; look at the instruments | 47 | 52 | 39 | 25 |
| The Muggle Studies classroom | 2nd floor, east landing | Burbage | the telephone, the plug and socket, the toaster, the wireless, the bicycle | pick up the telephone; ring the bell | 45 | 36 | 38 | 23 |
| The Ancient Runes classroom | 3rd floor, west landing | Babbling | three standing stones cut with runes, the rune-row round the wall | take a rubbing | 36 | 29 | 29 | 16 |
| The Arithmancy classroom | 4th floor, west landing | Vector | the great counting frame, the number square in the floor | add up the square | 44 | 40 | 38 | 27 |
| The trophy room | 1st floor, east landing | (Filch polishes it) | the glass cases, the great cup on its plinth, the plaque rubbed nearly away | read the plaque | 43 | 16 | 37 | 16 |
| The staff room | the Entrance Hall’s west side | Binns of an evening; the staff come and go | the pigeonholes, the wardrobe, the kettle that is always warm | look at the pigeonholes; feel the kettle | 52 | 48 | 44 | 48 |
| Mr Filch’s office | the trophy room’s back door | Filch | the drawer for every pupil, the chains, the confiscated cabinet | look in the cabinet; open a drawer | 34 | 19 | 27 | 6 |
| Professor Snape’s office | the Potions dungeon’s back door | Snape | the jars to the vault, the locked store cupboard, the silver in the cauldron | read the cupboard’s label; look at the jars | 35 | 47 | 27 | 33 |
| The Defence teacher’s office | the Defence classroom’s gallery stair | Lupin | the tank and its shy creature, the battered case, the moon chart | tap the tank; look at the case | 47 | 30 | 40 | 18 |
| The Defence classroom (its teacher now in it) | 3rd floor, west landing | Lupin | (the room was there; Lupin and his office stair are new) | speak to him | 49 | 41 | 41 | 29 |

High, then low, room by room:

- The Transfiguration classroom: ![](staff-room-transfiguration-high.webp) ![](staff-room-transfiguration-low.webp)
- Professor McGonagall’s office: ![](staff-room-mcgonagall-office-high.webp) ![](staff-room-mcgonagall-office-low.webp)
- The Divination room: ![](staff-room-divination-high.webp) ![](staff-room-divination-low.webp)
- The History of Magic classroom: ![](staff-room-history-high.webp) ![](staff-room-history-low.webp)
- The hospital wing: ![](staff-room-hospital-high.webp) ![](staff-room-hospital-low.webp)
- The Headmaster’s office: ![](staff-room-headmaster-high.webp) ![](staff-room-headmaster-low.webp)
- The Muggle Studies classroom: ![](staff-room-muggles-high.webp) ![](staff-room-muggles-low.webp)
- The Ancient Runes classroom: ![](staff-room-runes-high.webp) ![](staff-room-runes-low.webp)
- The Arithmancy classroom: ![](staff-room-arithmancy-high.webp) ![](staff-room-arithmancy-low.webp)
- The trophy room: ![](staff-room-trophy-high.webp) ![](staff-room-trophy-low.webp)
- The staff room: ![](staff-room-staffroom-high.webp) ![](staff-room-staffroom-low.webp)
- Mr Filch’s office: ![](staff-room-filch-office-high.webp) ![](staff-room-filch-office-low.webp)
- Professor Snape’s office: ![](staff-room-snape-office-high.webp) ![](staff-room-snape-office-low.webp)
- The Defence teacher’s office: ![](staff-room-lupin-office-high.webp) ![](staff-room-lupin-office-low.webp)
- The Defence classroom (its teacher now in it): ![](staff-room-defence-high.webp) ![](staff-room-defence-low.webp)

Not done in this part, and why:

- **A greenhouse room**: greenhouse three is already a glasshouse you walk into on the grounds, with its benches, its pots and the Tentacula (`world/grounds/greenhouses.js`). Sprout teaches there, so no second greenhouse was built. Its door belongs to `world/castle/`, which this lane stays out of.
- **The headmaster’s turning stair** is drawn as its top steps going down through the floor. You arrive at the top; the ride up is not animated.
- **Flitwick’s and Sprout’s offices**: their classroom is their office (`office: 'charms'`, `'greenhouses'` in their days).
- **The divination ceiling’s drape** is one cloth cone; at its brightest, under the red lamp, it reads close to a flat red.

## The arrival’s bugs: the load, the intro every visit, the cuts, the boats’ flicker and the sky (`claude/hogwarts-arrival-bugs-8`, 2026-12-03)

Watched in Chromium on software GL at 800 × 500: a cold first visit on high and on low, the ride recorded on a virtual frame clock (rAF and `performance.now` stepped together, 0.05–0.2 s a frame) so a frame’s picture is its own and not the container’s slowness, a second visit and a reload in one profile, a cleared save, the production build on a throttled link (1.6 Mbit/s, 150 ms), and the day driven through the grounds’ clock a world minute a frame with the eye held on the lawn. “Before” is `main` at dd173a63 served beside the branch. Flicker is counted, not judged on stills: a pixel that moves more than 30 grey levels in a frame and comes back within 10 the next (A → B → A).

**The load.** The page drew the walking HUD (the brand, the wand’s card, the players, the Menu) for the whole load, because the world’s held events (the arrival starting, the house) only reach it once it is attached, after its first frame; a first visit then flipped to the ride’s letterbox. Now the HUD waits for the world’s `heard`, and the shared loading veil stands over the load with the grounds’ build as its progress.
![](bugs8-loading.webp)

**The boats’ flicker.** Over the glide and the castle the arrival wrote its moon over the Astronomy Tower into the sky every frame, and the day’s light wrote the clock’s moon back ten times a second: the moon, its halo and its path on the water jumped across the sky. The sky now holds a moon a scene puts there (`sky.holdMoon`). Swinging pixels a frame on the glide: high 2,202 → 513, low 4,017 → 1,369. What is left is a boat passing close by the eye (motion, not flicker) and the castle’s windows, one or two pixels each at this size, shimmering under the boats’ bob (the castle lane’s; a real screen’s resolution and the GPU’s own TRAA judge it, not this).
![](bugs8-boats-flicker.webp)

**The sky at dusk and dawn.** The key light handed from the sun to the moon at el −0.05, where the sun’s had gone to nothing, but the moon’s came on at a sixteenth of its strength there: the light’s colour, strength and shadows stepped. The house shade stepped with it, and the moon’s bearing turned at a step as it cleared 0.1. The lake’s glint switched from nothing to the moon’s whole path the moment the sun was down. Each now comes up from nothing (`rules/clock.js` `keyLight`, `shadeOf`; `world/lake.js` `glintOf`). The frame’s change in that world minute: 1.11 → 0.78 mean grey, the same as the minutes either side.
![](bugs8-dusk.webp)

**The sky at midnight.** The day’s dry cover, its calm and its wind were rolled fresh at midnight: the cloud, the stars and the haze jumped. They are handed from one day to the next over the two hours either side (`rules/weather.js` `daily`). The frame’s change at midnight: 0.93 → 0.04 (0.03 a minute either side).
![](bugs8-midnight.webp)

**A whole day after** (every two hours on low, the lawn):
![](bugs8-day.webp)

**The station’s cut to the platform.** Hagrid’s close eased into the platform’s first shot over 1.6 s across 22 m, sweeping the eye past the engine’s nose; the boathouse to the stair (17 m) and the hall to the stool (17 m, 42°) did the same. They cut now; a test holds every ease under 8 m and 30°.
![](bugs8-hagrid-cut.webp)

**The intro every visit.** The save counted the arrival only at the ride’s end, after the Sorting and the feast (three minutes and more), so a visitor who left before it had it from the station again on every visit. The save now keeps `landed` when a ride first begins: a second visit, a reload and a visit from the home page open on the lawn (“Be sorted” on the board if the Sorting was missed); the Menu’s “The arrival” plays it again; a cleared save plays it again.

## Hogwarts VII 1/2, part three: lessons in their own classrooms (2026-12-03)

First, part two’s rooms against the texture bar on mid and high, from the coordinator’s review. Low is no dearer for any of these.

- **The hospital wing and Muggle Studies:** the plaster was a flat cream, because `plaster`’s concrete scan barely read under the room’s light. Both now wear a limewash with the plaster scan read strongly at a short repeat (`rooms/staff/shell.js`’s `limewash`). The hospital wing also gets a plinth of the castle’s coursed stone round its foot (`plinth`) and a softer fill light.
- **The hospital’s beds and screens:** the mattresses, sheets and screen cloth now carry a weave, where they were near flat.
- **Mr Filch’s office:** the walls are the castle’s rubble stone in place of a flat ochre.
- **The Divination room:**
  - It is no longer one saturated red: the fill is near a candle’s, the lamps are rose, and the fire is amber.
  - The ceiling drape hangs in folds and sags between the points it is caught up at.
  - The drape, the tablecloths and the pouffes carry a weave.
- **Arithmancy:** re-shot with Vector in the cape.

The part-two pictures for these five rooms are replaced in place.

| room | high draws | high k tris | low draws | low k tris |
| --- | --- | --- | --- | --- |
| The hospital wing | 50 | 49 | 41 | 37 |
| The Muggle Studies classroom | 45 | 36 | 38 | 23 |
| Mr Filch’s office | 34 | 19 | 27 | 6 |
| The Divination room | 59 | 97 | 50 | 72 |
| The Arithmancy classroom | 44 | 40 | 38 | 27 |

Lessons now run inside a room. The host is given the `lesson` hook (`play/classLessons.js`, so `module.js` stays under 800 lines). It starts the lesson on the room’s own walk and floor (`lessons.start(id, at, { walker, floorAt, room })`). `world.step`’s room branch steps the lesson and gives it the act key, and its letting go, before the room’s doors. A classroom’s lesson leaves out its stand-in furniture where the room has the real thing, and it stops when you leave the room.

A classroom’s door reads the timetable (`rooms/staff/lessonDoor.js`). During the period it says “Take your place for”. Out of hours it says “Practise”, and toasts when the lesson next is (“Transfiguration is next here at 11:06 today. The room is yours to practise in until then.”).

Two new lessons, each with pure rules, tests and a bot that wins:

- **Transfiguration** (`rules/transfiguration.js`): a match into a needle in four stages, by letting go of a held concentration in a narrowing band.
- **Divination** (`rules/divination.js`): three clumps of leaves in a cup, each read from three shapes; two right of three passes.

Meeting the staff and finishing these lessons earns:

- one house point for each member of staff, the first time you speak to them in their room (`play/school.js`, `met`, saved);
- `hp-staff` for meeting all eleven who have a room;
- `hp-needle` and `hp-sight` for the two new lessons;
- ten points for each lesson, as the others pay.

Each lesson was started by its room’s own door, at an hour it is taught, and its bot played it to the end in the browser (`LESSONS=<room>@<hour>:<lesson>,… node scripts/hogwarts-staff-shots.mjs`). The first picture is as it begins, from an eye held over your place, since the walk’s camera stands behind your body. The second is as it ends.

| lesson | room | the door said | the end | draws | k tris |
| --- | --- | --- | --- | --- | --- |
| Transfiguration | Transfiguration classroom | Take your place for | stage 4 (a needle), no slips; `hp-needle` toasted | 42 | 30 |
| Divination | Divination room | Take your place for | 3 of 3 read; `hp-sight` toasted | 69 | 63 |
| Charms | Charms classroom | Take your place for | the feather at the ceiling, 5 flicks | 36 | 15 |
| Potions | Potions dungeon | Take your place for | the Cure for Boils brewed, all 8 steps | 69 | 125 |
| The boggart | Defence classroom | Take your place for | all three laughed off | 37 | 38 |
| The Patronus | Defence classroom | Take your place for | started; the dementor out of the wardrobe (no bot: played by hand) | 50 | 67 |

- Transfiguration: ![](staff-lesson-transfiguration.webp)
- Divination: ![](staff-lesson-divination.webp)
- Charms: ![](staff-lesson-charms.webp)
- Potions: ![](staff-lesson-potions.webp)
- The boggart: ![](staff-lesson-boggart.webp)
- The Patronus: ![](staff-lesson-patronus.webp)

Not done in this part, and why:

- **Herbology, flying and Buckbeak** stay on the grounds, where they are taught: the greenhouse, the lawn and the paddock are their classrooms.
- **The duelling club** keeps its old door: it is a club, held whenever, not a timetabled lesson.
- **Things to do’s “Go there” for the Patronus** still holds it on the lawn by your start; from the Defence classroom’s door it is held in the classroom.
- **The teacher’s figure in a lesson** is the room’s own (standing where their day puts them); the lessons’ `figure` hook is still null, as before.

## Duels between students (2026-12-03)

The second half of `docs/superpowers/specs/2026-12-03-hogwarts-spellbook-and-duels-design.md`. `node scripts/online-check.mjs --duel` puts Alpha and Bravo, two browsers, sorted, on the lawn five metres apart and facing. Alpha challenges Bravo from Play, in the party’s dialog. Bravo accepts from the notice. Alpha fires (a Vinculum first, then Stupefy) and Bravo shields now and then, until one has two rounds. Both must read the same result, mirrored, and each spellbook must have it in its record. On 2026-12-03 it passed both with the relays faked (`RELAY=fake`) and on the public relays (`BRIDGE=1 NODE_USE_ENV_PROXY=1` through the container’s proxy): 2–0 to Alpha, read so by both, one duel in each record, no page errors. The pictures are from the run on the public relays, in software, at 1280 × 800.

- The challenge, on Bravo’s screen: the notice top centre, Accept or Decline. Nothing happens to anyone who hasn’t accepted. ![](duel-challenge-Bravo.webp)
- Alpha’s side: the objective with the round, the score and the keys (the three carried spells on 1, 2 and 3), “Duelling” over Bravo, and Alpha’s Vinculum, its two green strands, reaching him. ![](duel-Alpha.webp)
- Bravo’s side, a moment later: the round has gone to Alpha (the toast and the score), and Bravo’s own Vinculum, cast during the pause between rounds, was refused, as the rules say. ![](duel-Bravo.webp)
- Over, on Alpha’s side. ![](duel-over-Alpha.webp)
- The duelling club in its own room since the staff’s lessons moved indoors (the Defence classroom’s “Take your place for · The duelling club”), the spells carried on 1, 2 and 3 in the objective and a Vinculum on its way to Malfoy (`node scripts/hogwarts-spellbook-shots.mjs clubroom`). ![](club-room.webp)

What it costs: a bolt is one draw while it flies (the club’s bolt), its trail in the spark pool the world already has. Nothing else is added, outdoors or in a room. The duel’s code is in Hogwarts’ chunk and the pack’s (the pack’s rules load with the site’s online code, as every pack’s do).

The pages, second pass (with the duels): a loose page is no longer a flat card. It is parchment, darker and foxed at the edges, with a few lines of brown ink above and below and the spell’s own figure in its colour in the middle (Fulgur Atrum’s fork, Vinculum’s two strands, Murus’s wall, …). It is curled along its width with one corner lifted, glows faintly, and a mote of its colour drifts up off it now and then. All of it is painted in code on one 640 × 256 canvas the ten pages share (`play/page.js`), one square a page, with each page’s UVs baked into its own card. The close-up above (`find-page.webp`) is the Shack’s page. Every place a spell is found, one small picture each on `low` (`places.webp`, from `node scripts/hogwarts-spellbook-shots.mjs places`): the seven rooms’ pages, each looked at from a step and a half toward it from the door, then the Restricted Section, the forest’s edge after dark and the stone circle at dusk (its find made as it was pictured). The same run measured each page against its room’s walls and furniture (the walk’s colliders): none inside anything. Potions’ was 11 cm from a bench and moved 0.8 m along it; every other page has 66 cm clear or more. ![](places.webp)


## The castle from outside, fourth pass (2026-12-03)

Where a player stands at the castle, eye-high: the courtyard, the terrace under the Great Hall, on the viaduct, in the covered bridge, the boathouse stair’s top landing, the east tower’s foot, the great doors by day and at night; and at arm’s length, a Great Hall window, a grotesque, the courtyard’s flags, a lantern by night, a vane, a plinth in the grass, the doors, the Great Hall’s roof, the long east wall. `scripts/hogwarts-castle-shots.mjs` (its `stand` poses are new), software GL at 1440 × 900, `high` unless named. In each picture the left half is before (`main` at 1cd6e3ff, in a worktree of its own) and the right half after, the same pose and hour.

### What the pictures showed was weakest

- **The windows** were flat navy slabs by day, from every pose: one colour, no leading, no sky in them.
- **The great doors** at night were a black hole between two lit windows; by day the oak read dark and its straps a painted blue in the porch’s shade.
- **The covered bridge** walked through was one near-black brown, roof, posts and braces alike.
- **The courtyard** was bare lawn to the fountain’s kerb.
- **The porch’s stone** at arm’s length was harsh: each block’s bevels thrown either side of the look’s turn from light to shade.
- **Nothing small** on the skyline or the walls: no lanterns at any door or gate, no waterspouts, no vanes.
- **Every surface answered the light alike**: the house look is matte, so glass, lead, slate and iron were as dull as stone.

### What changed

- **A sheen, on asking** (`lib/three/houseNodes.js`): `house.material({ sheen: { specular, shininess } })` is a Phong whose diffuse is the Lambert’s to the bit (three draws its Lambert with the Phong model, specular off), so only the glint is new; the look’s shade takes the glint away in shadow as it takes the light. Without `sheen` it is the same Lambert and the same program (`houseNodes.test.js`). On mid and up the castle’s glass takes a hard glint, its iron a tight one its rust puts out, its lead and slate a broad dull one (the slate’s kept faint dry: its relief is a scan that repeats every three metres, and a stronger highlight banded the Great Hall’s roof with it), and its stone only when it rains. Its timber stays matte. Low is all Lambert, as it was (`castle/materials.test.js`).
- **The glass** (`castle/materials.js`): leaded in diamond quarries a little under a foot across, each quarry a shade of its own, one window in four stained (ruby, blue, green, amber by quarry); the cames show dark in the light at night. By day a smoky green-grey, lighter than before, with the sky in every pane (more at a glancing look) and each quarry giving back its own share of it, so the leading reads from across a court. Each quarry is set a hair askew and only some catch the sun, so a glint glitters in a few and never fills a pane. Shader only. The far castle's windows are `far.js`'s own material, untouched, so the far shimmer from the boats is neither better nor worse.
- **Lanterns** at the great doors and the courtyard door (iron standards beyond the steps), both bridge gates (brackets on the gate towers’ drums, both faces) and the boathouse door, lit first of anything at dusk (`plan.js`’s `LAMPS`, `castle/dressing.js`). Their light on the stone, the steps and the doors’ leaves round them is a pool in the shader, not a light, so nothing else on the castle pays for it.
- **The doors** (`castle/doors.js`): a weathered, silvered oak, much lighter, so its grain reads in the porch’s shade; the straps a warm dark iron, not a painted blue.
- **The covered bridge** (`castle/parts.js`, `materials.js`): its oak a silvered grey-brown; what lies flat (the deck, the boarding under the roof) is boards 0.24 m wide with dark joints and grain along them; and the castle’s timber takes a share of the day’s light thrown up off what is under it by how far a face looks down, so the roof and braces read as wood. Gone at night with the light.
- **The stone**: its scan’s repeat scattered (`wear`’s new `scatter`, below), its relief a little under the scan’s own and eased within a few metres of the eye, moss in the joints at a wall’s foot and on its ledges.
- **The battlements** (seen at arm’s length off a broom since #1434): the merlons and the wall walks’ paving wear the ashlar’s own scan at a metre a repeat, not the walls’ two and a half, so they are built of stones their own size and not of one or two of the wall’s great blocks (`dressed`, a material of its own: one more draw for the near castle; no byte more, it is the same picture).
- **The bridges are solid to a broom**: `plan.js`’s `spans()` gives the viaduct’s piers up to its deck and the covered bridge’s roof in rules/airspace.js’s own box shape, the arches and the walk under the roof left open, and `play/air.js` flies through them with the castle’s other solids (`plan.test.js` holds them to the decks and to `clearOf`).
- **Grotesque waterspouts** off each of the Great Hall’s buttress heads, each leaning its own way; **vanes** on the great towers’ finials; **flags** in the courtyard, from the Grand Staircase’s door round the fountain to the cloister (terrain.js’s worn ways of those names keep the grass off them).
- **`wear({ scatter })`** (`lib/three/coreNodes.js`, after #1417): a slow value noise picks two of eight whole-tile shifts of the scan a pixel and blends them (Inigo Quilez’s third way), read with the unshifted coordinate’s gradients so the mip never jumps; no seam, and a long wall never shows the same stones twice in a row. Off by default: every other caller’s program and key are the one they had (`coreNodes.test.js`).

All of it is code: no texture, no model, nothing fetched. The Hogwarts chunk grows 6.6 KB (2.5 KB gzipped) against `main` at 904ccdb0f, both built here; that is the whole of what the first download gains. Every new piece is merged into the castle’s existing material buckets, so the castle draws what it drew but for the battlements’ `dressed`, one draw. The near castle grows 13,000 triangles (paving 5,200, the lanterns 3,300 in the main mesh, the grotesques and vanes in the fine work); the far castle is untouched (`far.test.js`).

### The pictures

Where a player stands (left before, right after):

![](castle4-courtyard.webp)
![](castle4-terrace.webp)
![](castle4-viaduct.webp)
![](castle4-covered.webp)
![](castle4-stair.webp)
![](castle4-eastFoot.webp)
![](castle4-doorsDay.webp)
![](castle4-doorsNight.webp)

At arm’s length: a Great Hall window (the quarries, the leading, lighter by day), a grotesque from the parapet’s height, the courtyard’s flags, a lantern by night, the Astronomy Tower’s vane, the east tower’s plinth in the grass, the doors, the Great Hall’s roof (no banding from the slate’s sheen):

![](castle4-glassClose.webp)
![](castle4-gargoyle.webp)
![](castle4-pavingClose.webp)

The pale stripe across the flags at 14:00 (on the lawn before them too) is sunlight through a gap between two ranges: three quarters of an hour later the whole court is in shade and it is gone (left 14:00, right 14:45). Not a shadow seam; left as it is.

![](castle4-paving-hours.webp)
![](castle4-lanternNight.webp)
![](castle4-vane.webp)
![](castle4-footClose.webp)
![](castle4-doorsClose.webp)
![](castle4-roof.webp)

The long east curtain wall from the lawn at 13:00, whole and the middle enlarged: before, a row of the scan’s light blocks every two and a half metres; after, `scatter`.

![](castle4-wall.webp)
![](castle4-wall-zoom.webp)

On the curtain wall’s walk by the Astronomy Tower at 14:00, where a broom lands: the merlons and the walk in the battlements’ finer stone (after #1434’s finding).

![](castle4-wallWalk.webp)

Low, the great doors at night: unchanged (low draws the far castle).

![](castle4-doorsNight-low.webp)

### Counts

Each pose held still, then the frame’s draws and triangles as the chip was sent them (`renderer.info` over the whole frame: the shadow cascades and the lake’s mirror in it). The before and after runs were one after the other on the same machine, the same poses in the same order. On `high` in software GL a frame takes seconds, so each figure is one or two frames, and they move with the shadow cascades and the blades by up to ±200,000 triangles and ±15 draws between two runs of the same code (the east tower’s foot read 862,000 and 1,041,000 on two runs of this branch an hour apart). What is exact: the near castle’s own geometry grows by 13,000 triangles and one draw (`dressed`), and low is unchanged to the triangle. The worst pose here is the covered bridge, 136 draws and 1.23 M triangles, within 400 and 1.4 M.

| tier | pose | draws | k tris (frame, as drawn) |
| --- | --- | --- | --- |
| high | the courtyard, 14:00 | 124 → 125 | 1,122 → 1,139 |
| high | the terrace under the Great Hall, 15:00 | 132 → 134 | 1,042 → 923 |
| high | on the viaduct, 16:00 | 108 → 90 | 1,150 → 953 |
| high | in the covered bridge, 15:00 | 138 → 136 | 1,275 → 1,233 |
| high | the boathouse stair’s top landing, 15:00 | 95 → 93 | 891 → 996 |
| high | the east tower’s foot, 14:00 | 91 → 108 | 848 → 1,041 |
| high | the great doors, 16:30 | 97 → 105 | 887 → 1,037 |
| high | the great doors, 21:30 | 95 → 103 | 883 → 1,033 |
| high | the doors at arm’s length, 16:30 | 108 → 103 | 1,019 → 921 |
| high | the Great Hall’s roof, 15:00 | 101 → 93 | 987 → 957 |
| high | a Great Hall window, 15:00 | 125 → 125 | 945 → 1,010 |
| high | a grotesque, 15:00 | 107 → 125 | 814 → 974 |
| high | the courtyard’s flags, 14:00 | 104 → 112 | 1,059 → 1,168 |
| high | a lantern at the doors, 21:30 | 99 → 100 | 976 → 990 |
| high | the Astronomy Tower’s vane, 15:00 | 83 → 76 | 928 → 900 |
| high | the east tower’s plinth, 14:00 | 104 → 100 | 914 → 983 |
| low | the courtyard, 14:00 | 57 → 57 | 77 → 77 |
| low | the great doors, 16:30 | 30 → 30 | 50 → 50 |
| low | the great doors, 21:30 | 30 → 30 | 50 → 50 |
| high | the east curtain wall, 13:00 | 111 → 112 | 988 → 1,005 |
| high | the wall walk by the Astronomy Tower, 14:00 (after: with #1427, #1434 and #1431 merged in) | 116 → 132 | 991 → 1,145 |

### Not done, and why

- **The far → near swap on a slow connection** (item 4): not looked at; no throttled run. The castle already holds its far cut until its scans are in.
- **Normal detail for timber, lead and iron** (item 4): their colour varies in the shader (grain, hammering, rust), but no relief.
- **A real light at the doors**: the lanterns’ light is a pool in the stone’s and the timber’s shader, five lanterns’ worth; the gates’ lanterns glow but light nothing round them.
- **Flags on the towers**: no material bucket suits cloth (the timber’s grain and the iron’s rust would show on it), and a new one is a draw; left.
- **The porch’s stone**: the relief is eased within arm’s length, but its colour is the scan’s, specks and all; it reads calmer, not soft.
- **The grotesques** read as creatures from the parapet’s height and as a knot of stone from the ground; a modelled one would need the owner’s GPU (a desktop job), not code.
- **The stone’s `single` read** (#1417): the castle keeps its three reads, its towers and cones being round, where one read seams.

## Hogwarts VII 1/2, follow-up: the console on entering each room (2026-12-04)

The duels session reported a burst of `THREE.TSL: No stack defined for assign operation` (from a `MeshBasicNodeMaterial`’s `BasicLightingModel.indirect`) on entering the Potions dungeon. It did not reproduce on main at `7c1a53ca` in any of these:

- the Potions dungeon on every tier (low, mid, high, ultra);
- at 09:00, 14:00 and 22:00;
- entered through the staircase or straight in;
- with its lesson played to the end;
- after Professor Snape’s office;
- in the duels session’s own sequence (`scripts/hogwarts-spellbook-shots.mjs clubroom places`: the duelling club, then the shack, the tunnel, the Room of Requirement, Potions and on), run with the console logged.

Nothing in the staff’s rooms builds an `.assign()` outside a shader function, and the spell page laid in Potions uses a standard material, not a basic one. No fix is made for an error that can’t be seen.

What this leaves in place is a check that a room enters with a clean console. `CONSOLE=1 ROOMS=<room>@<hour>,… node scripts/hogwarts-staff-shots.mjs` logs every console error and warning as each room is entered. It ends with a table of console errors per room, and exits 1 if any room logged one, so the next run that sees the error says which room it was. Every staff room and classroom, walked once on `high` (`7c1a53ca`):

| room | console errors on entry |
| --- | --- |
| transfiguration | 0 |
| mcgonagall-office | 0 |
| divination | 0 |
| history | 0 |
| hospital | 0 |
| headmaster | 0 |
| muggles | 0 |
| runes | 0 |
| arithmancy | 0 |
| trophy | 0 |
| staffroom | 0 |
| filch-office | 0 |
| snape-office | 0 |
| lupin-office | 0 |
| defence | 0 |
| charms | 0 |
| potions | 0 |
| library | 0 |
| astronomy | 0 |

Page errors: none. The warnings logged are the software renderer’s own, which every world says in this container: WebGL’s ReadPixels format and stalls, “WebGPU is not available”, a missing `uv` attribute and a `roughness` set on a Lambert material.

## Introduction, round nine: the arrival, the HUD and the site (`claude/hogwarts-intro-9`, `-b` … `-h`, 2026-12-05)

### The arrival’s Sorting and the ride’s frame on a short screen (`claude/hogwarts-intro-9`)

The whole arrival watched as a first visitor at 960 × 540 on low and on high (high forced with `?quality=high`: in this container the runtime floors to low otherwise), a replay from the Menu with Enter at the platform, and the Sorting at 960 × 540, 1440 × 900 and a 390 × 844 window. Before on the left, after on the right.

**The Sorting’s text.** The Hat’s lines lay over the question’s answers and over the house’s card, the card ran off the foot of a 540-high screen with two answers out of sight, and the “Sorted” achievement and the house’s toast came down over the card. The cards, what is said and the wand’s card now stand in one column, the question’s card sized to the height left; the achievement and the toast wait for the house’s card to go.
![](intro9-sorting-ask.webp)
![](intro9-sorting-house.webp)
![](intro9-sorting-phone.webp)

**The ride’s frame.** The letterbox’s bars hung over half the Menu and half the “Enter Straight to the castle” prompt; the house scarf hung over the Menu once sorted. The top row and the foot now stand inside the bars, and the right edge keeps the scarf’s width clear.
![](intro9-letterbox.webp)

### The arrival’s boathouse and the walk up the Great Hall (`claude/hogwarts-intro-9-b`)

960 × 540, the ride from the boathouse’s beat; before on the left, after on the right.

**The boathouse.** The cave’s vault was a half-cylinder stood on its side: it roofed the water and left the quay open, a black nothing over its wall. It is now the half over the top, from the water’s far side to behind the quay’s wall. The fill light was 1.6 of a saturated orange, which washed every surface one yellow; it is 0.95 of a paler warm, so the torches’ pools read. On low (no scans, no shadows) the walls are still flat colour and the grounds’ moon still reaches the stair: the arrival’s `dim()` has been a no-op in the module since it was wired, and hiding the grounds’ lights there would fight the rooms’ host, which hides them for the hall.
![](intro9-boathouse-high.webp)
![](intro9-boathouse-low.webp)

**The walk up the hall.** The eye went up the aisle half a metre off its middle, a head’s width from the seated school’s faces; it keeps to the middle now.
![](intro9-hall-aisle.webp)

### Things to do’s “Go there” for the Patronus (`claude/hogwarts-intro-9-c`)

Until the Patronus was learnt, “Go there” put you on the lawn’s stretch by where you start and held the lesson there, though it belongs to the Defence classroom (play/lessons.js). It now takes you into the classroom and to the lesson’s place there. Before (on the lawn) and after (in the classroom, the lesson running), low, 960 × 540:
![](intro9-patronus-go.webp)

### The passenger’s own lantern on the glide (`claude/hogwarts-intro-9-d`)

The passenger’s eye on the glide (#1494) sits a metre behind its own boat’s lantern, and the glass, bright enough to bloom as a light on the water from a boat’s length off, was a white patch a fifth of the frame from there. The camera stays where it is; the glass is toned by nearness (`world/arrival/flotilla.js`): within arm’s reach it is warm glass round a flame, brightest at the flame’s height in each pane and darker toward the leading; from four metres on it is as bright as it was. High, 960 × 540, ride 52 s; before on the left:
![](intro9-glide-lantern.webp)
![](intro9-glide-lantern-near.webp)

### A first visit’s download before the veil lifts (`claude/hogwarts-intro-9-e`)

A first visit opens on the arrival’s station, a set of its own with the grounds hidden, but the grounds’ ground scans and the growing things round where you start (birch, giant pine, common tree, bush, flower, pebble) were fetched ahead of it, before the veil lifted. When the visit opens on the arrival they now wait until its station has been showing two seconds (`world/grounds.js` and `world/ground.js`, an `after` promise that defaults to none; `module.js` passes one only then). Landing straight on the lawn is unchanged. Measured on the production build, served locally, cold, 1440 × 900, bytes received when the veil lifts (main at 0487bb54 → this branch):

| tier | before the veil lifts | 30 s on |
| --- | --- | --- |
| high | 11.59 MB → 9.13 MB | 11.62 MB → 11.62 MB |
| low | 4.72 MB → 3.83 MB | 4.74 MB → 4.74 MB |

The ride reaches the grounds at the path (28 s): the ground, its gravel and grass and the trees by the lake are in by then. Before on the left, after on the right, high, 29 s:
![](intro9-deferred-path.webp)

### The grounds’ moon kept out of the arrival’s stair (`claude/hogwarts-intro-9-f`)

The arrival asks for the grounds’ moon and sky light at 0.12 of themselves while its harbour, stair and Entrance Hall are up (`dim(k)`), but the module had wired that as a no-op since it was added; on low, with no shadows, the moon lit the stair’s rock walls through the rock, one side beige and one blue. The grounds now take it (`grounds.dim(k)`, through the daylight’s `dim(k)`: the key and sky lights scaled after the house look has taken its measure of the full light, held across the daylight’s relights). Low, 960 × 540, the stair at 117–119 s; before on the left:
![](intro9-stair-low-dim.webp)

Low’s walls there are still flat colour: low wears no scans, and giving it some would make low dearer.

### Further, in brief

- **Charms, Potions and the boggart’s “Go there”** (`-g`): like the Patronus’s, each now takes you into its classroom and starts the lesson at its place there; they were held on the lawn’s stretch by where you start. The duelling club keeps the lawn: its room has no place for it. Low, 960 × 540, each twelve seconds after “Go there”: ![](intro9-goto-classrooms.webp)
- **A lesson’s choices, its toast and the HUD round them** (`-h`): in the boggart’s lesson at 960 × 540 the three jokes’ card lay across the foot’s Leave and Practise prompts and over the Map disc’s edge, and the lesson’s toast across the room’s name and the objective. The card now stands on the prompts, narrow enough to clear the disc; the toast hangs under the brand column (measured) and clears the disc too; on a short screen with a mouse the card is a little tighter so both fit. Before on the left: ![](intro9-lesson-choices.webp)


### The second audit, and the boathouse’s stones (`claude/hogwarts-intro-9-i`)

The whole arrival again on `main` at 7cdb5060, a frame a beat at 1280 × 720, on high and on mid, the hall and the lawn after it at the end: ![](intro9-audit2-high.webp) ![](intro9-audit2-mid.webp)

The list it made, and what was done here: the boathouse’s fallen stones were twenty flat faces each, a cut gem in a cave of rock; they are divided once, their points pushed a little in and out, their normals smoothed. The quay’s bollards, rings, the stage’s rails and the barrels’ hoops wore the kit’s bare iron, which with no sky to mirror down there is a black cut-out; they are painted iron now, a worn dull black that takes the torches. The coiled ropes take the wood scan’s grain, fine, for their twist. Before on the left, high, the stones at the quay’s far end: ![](intro9-boathouse-rubble.webp)

The black frame at the stool (≈158.5 s on both tiers) is the scripted dip between the stool and the Hat lengthened by the Hat’s cut linking fifteen shaders (a stall of 2.9 s in this container): four of them are the seated school’s skinned bodies, each with its own bone buffer and so its own program. Warming the Hat’s view during the hall’s walk moved the stall into the walk, where it shows, so that was not kept; the per-body programs are the figures lane’s, passed on.


### The first landing after #1516, timed (`claude/hogwarts-intro-9-i`)

The production builds of `main` at 56a61bc2 (before #1516) and 7cdb5060 (after), served locally, cold, 1440 × 900, in this container’s software renderer (so the seconds compare one build with the other, never a real machine’s). From the navigation to the veil lifting; the HUD came up in the same tenth of a second each time, so the veil lifting is the first frame you can act in.

| visit | tier | before (s) | after (s) |
| --- | --- | --- | --- |
| first | high | 12.4, 14.3, 11.4 | 12.2, 11.2, 11.6 |
| first | low | 7.9, 9.2, 11.5 | 10.4, 9.9, 10.4 |
| returning | high | 17.0, 17.5 | 18.9, 19.3, 17.3 (with the fix below) |
| returning | low | 14.0, 13.5 | 14.3, 14.9 |

A returning visit opens on the lawn, with no letterbox and the shore’s title, on both builds. But on 7cdb5060 it **was held** as a first visit: the module read the save before the arrival had registered it, the store handed back its envelope, which read as no save at all, and the ground’s scans waited for two seconds of frames on the lawn itself. The save is now registered before it is read (`module.js`, with a test that keeps the store’s envelope); a returning visit on high asks for the ground’s scans before the veil lifts again, a first one still after.


### The Entrance Hall’s banners, and `at=` held only for the arrival (`claude/hogwarts-intro-9-i`)

The four house banners over the marble stair were flat cards of one colour each. They are the rooms’ woven cloth now (`rooms/parts/surfaces.js`’s `clothMaterial`, in each house’s colours), hung in two soft folds from the rod, the stripe down the middle and the hem along the foot following the folds. High, the doors’ shot, before above: ![](intro9-banners.webp)

The ground’s hold (#1516) was keyed on any `at=`, so a link or a shot script opening at a pose on the grounds stood on bare ground for two seconds of the world’s frames (twenty to forty of the wall’s in this container). It now holds only when `at=` is an arrival’s beat or part, the same test the module plays the arrival by; tested for a first visit, a returning one, `at=` a beat and `at=` a pose.

For the outside lane: on mid the lawn at 23:56 is bright green under a purple castle whether a visitor came back to it without the arrival (left) or after the whole ride (middle); on high it is dark (right). So it is mid’s own night, not state the arrival leaves behind: ![](intro9-mid-night-lawn.webp)


### The cuts out of the black hold until what they show has linked (`claude/hogwarts-intro-9-j`)

A cut that comes up out of the black (the station, the path, the boathouse, the Great Hall, the Hat) linked its shaders in the frames after the black had lifted, the hall worst: it is gone into at its cut and its meshes come a few a frame. The black, and the ride with it, now hold at such a cut, drawn for real from where its shot starts, until the renderer’s programs (and the hall’s meshes) have stood still six frames, or 2.5 s of the ride (4 s for the hall). Measured over a whole first ride in this container (software GL; a frame here is up to a quarter of a second of the ride, so on a real machine the hold is far shorter in frames’ worth of links): shader links in frames you see, and the longest frame you see.

| tier | links seen, before → after | under the black, before → after | longest frame seen, before → after |
| --- | --- | --- | --- |
| high | 173 → 27 | 178 → 92 | 3.9 s (under the cliff) → 1.4 s (the platform) |
| mid | 64 → 50 | 238 → 258 | 1.2 s → 1.1 s |

By beat on high, links seen: the hall 88 → 0, the path 14 → 1, the station 11 → 10, the Hat 0 → 0 (its cut was already in the black: the stall there is the dip, now over sooner). What is left in sight is the platform’s and the station’s, hard cuts with no black to hide in, a dozen links each. (The longest frames before were under the cliff with no links in them, the scene’s own cost; main changed the crag between the two runs, so that column is not this change’s alone.)


## Introduction, round ten (`claude/hogwarts-intro-10`, 2026-12-05)

### The Entrance Hall’s window

The tall window of three lights over the marble stair was three flat blue boxes. It is the rooms’ leaded glass now (`rooms/parts/glass.js`’s `createWindows`): diamond quarries in lead, each pane a little different, a candle’s glint in one here and there, the night behind them a moonlit blue a little lighter than the rooms’ darkest (from the stair’s foot the window is what the eye goes to, and a moonless black read as a hole in the wall). The saddle bars and the upright across them are iron that takes the lamps. High, the doors’ beat, before on the left: ![](intro10-hall-window.webp) ![](intro10-hall-window-wide.webp)

### Two banners out of black, and the ride on the new students (`claude/hogwarts-intro-10-c`)

In the Entrance Hall’s torchlight two of the four house banners read as black strips beside the gold and the green: Ravenclaw’s navy and Hufflepuff’s black stripe. The navy is a mid blue now and the stripe a dark brown, both still the houses’ own (`world/arrival/steps.js`’s `banners`). High, the doors’ beat at 134 s, before above: ![](intro10-banners.webp)

The whole ride again on `main` once the six text-to-3D students landed, high, one picture a beat: on the platform, in the boats, up the stair and in the hall they stand, sit and walk in their places, with no bind pose, no sliding, floating or sinking and none facing the wrong way. Two things for the cast: the gamekeeper reads pale on the platform (24 s), and in the hall’s walk (148 s) the heads of the nearest seated students pass large and dark close to the camera. ![](intro10-ride-new-bodies.webp)

### A cut held in the black until its figures and pipelines are in (`claude/hogwarts-intro-10-d`)

The owner, in Edge on a Mac: the arrival and the boats load in slowly, and the doors and the Sorting are a black screen. Reproduced on WebGPU here (Chromium’s SwiftShader adapter, its fallback flag hidden from the runtime, `?quality=high`, `arrive('doors')`): the device was lost seconds in and the runtime rebuilt the world on WebGL 2, after which the doors and the hall drew (black only in their fades). The loss is the figures lane’s (the far castle’s byte attribute, no WebGPU vertex format; a second loss, “Instance dropped”, with that patched here, may be SwiftShader’s). The arrival’s side: the cover over a cut (#1572) lifted once the programs’ count stood still six frames, and on WebGPU the pipeline guard builds a few at a time with a gap between, so the count stood still in a gap and the rest came in in the picture; and a part’s figures were never waited for. The cover now lifts on a pure rule (`world/arrival.js`’s `coverStep`, tested): the count still six frames *and* nothing settling, the renderer’s pipelines on their way (`gfx.settling()`, where the runtime gives it) and the part’s figures (the station’s at the station, the boats’ at the path, the steps’ at the boathouse); always at a cap of ride seconds (the hall 4, the rest 2.5, as before), held past it only while the part’s figures are not in (to 5 at the station, 4 at the path and the boathouse), so the black is no longer than it was where they are in, and can never stay. The cap is counted on the wall’s clock (`createArrival`’s `clock`): a ride frame is at most a quarter second (`RIDE_STEP`), so on slow frames, a shader made in each, a cap in the ride’s seconds was many times as long in the wall’s, all of it black. And the Hat’s shot, from under its brim for sixteen seconds, was a slot a sixth of the view’s height in near-black felt: on a dim screen, a black one. The gap is two fifths of the height now and the felt a brown that takes the hall’s light (`world/arrival/hat.js`). High, the Hat’s beat, before above: ![](intro10-hat-brim.webp)

The whole ride on WebGL (software GL here, so only comparative), before and after, from the station to the feast: on `high` 414.5 s of the wall and 50.8 s of it under black before, 348.5 and 20.8 after (shaders linked in a frame you see: 74 before, 60 after, more of them now at the path’s cut); on `mid` 354.1 and 69.7 before, 355.9 and 69.6 after.

### The hall’s cut waits for the hall (`claude/hogwarts-intro-10-e`)

What else in the arrival waits on the ride’s clock where the eye sees black, after the cover’s cap went onto the wall’s: the fades and the platform’s and the cliff’s holds are the ride’s own time and slow with it (a frame of the ride is at most `RIDE_STEP`, so on frames slower than a quarter second the whole ride slows, not the black alone); the Hat’s brim fades on the ride’s seconds and is never black; the room host’s cover is two frames. One was not bounded by what it waited for: the Great Hall is fetched and built by the room host at its own cut, and until it is in the shot has nothing in it, but the hall’s cover lifted at its 4 s cap whether it was in or not, onto an empty, black room. It now holds while the hall is still coming, to 10 s of the wall at most (`COVER_WAIT.hall`, tested), and the hall’s code is fetched as the steps begin (`rooms/host.js`’s `LOCAL.greatHall.load()`), so at the cut it is built from what is already here.

### The Entrance Hall lit to read (`claude/hogwarts-intro-10-f`)

At the doors’ beat, with McGonagall on the stair at her two lines, the stone read one cold grey and she a dark shape with no face: on a dim screen, the owner’s black. The Entrance Hall’s fill is paler and less orange (1.3 of a warm cream over a brown floor, from 0.95 of an orange that once washed the walls one flat yellow at 1.6), the lamp over the stair at 120 from 75, and McGonagall has a lamp of her own in front of her, as from the candles over the doors, with a short reach so the stair behind her keeps its shadow (`world/arrival/steps.js`). Still night: the torches keep their pools. The picture’s mean (the stage, grey) 68 before and 81 after on `high` and on `mid` alike. At her second line, before above, `high` then `mid`: ![](intro10-doors-light.webp) ![](intro10-doors-light-mid.webp)

On a first visit the ride's first shot is the station, and the module's `ready` now waits on its figures as well as its compile (`world/arrival.js`'s `opening`, through `arrivalLater.js`), so the runtime's loading veil stays up for them (4 s at most, `READY_WAIT`) and the station's cover is the rest, not a black stage.

## Figures, round nine (`claude/hogwarts-figures-9`, `-b`, `-c`, 2026-12-05)

### The others in their houses, and the broom’s rider

Recorded as runs of frames, not stills, by `scripts/hogwarts-figure-shots.mjs` (software GL; `TIER` in the URL). The audit of `main` at 70aeb7cf: the player’s walk, run, backstep, sidestep and sit read the right way side on with no bind pose between clips; the staff walk and idle in a row; the station’s Hagrid holds his lantern. What failed, worst first:

- **The other students online were pale see-through lathes** while you were a rigged figure, and nobody’s house showed. Now each is one of the cast’s students (`play/others.js`), walking at the pace they say, sat on a broom when they fly, with the name card and the chat bubble as before. Your house goes out with your step as the link’s existing `hero` field (`rules/online.js`), so no world’s protocol changes. Top before (`main`), bottom after, Ada a Gryffindor, Bram a Slytherin, Cass a Ravenclaw walking, Dot a Hufflepuff on a broom: ![](figures9-others-high.webp) ![](figures9-others-low.webp)
- **Every student body wore Gryffindor’s trim**, a Slytherin player included. `cast/house.js` recolours the trim in the body’s picture once a body and a house: crimson to the house’s first colour, gold to its second, each keeping its shade; skin, hair and the black robe untouched (told apart by hue, saturation and value together, `house.test.js`). You are dressed again when sorted. The four houses on the player’s own body, high then low: ![](figures9-houses-high.webp) ![](figures9-houses-low.webp)
- **The broom ran through the rider’s chest**: the rider was hung a fixed half metre under the seat. Now the seat goes under the hips as the sitting clip puts them, measured, eased (`play/you.js`’s `seatDrop`, the others’ riders the same). Top the old drop, bottom now: ![](figures9-broom-side.webp)

Not done here: the Great Hall’s tables in their own houses (needs a house on each seat from `rooms/greatHall.js`; asked), duel spectators seeing the spells (the duel expansion’s own messages; later), the Patronus’s “Go there” (it plays the lesson on the lawn, not in the Defence classroom; `module.js`, the intro lane’s, told). For the owner’s desktop: Hagrid’s coat, Buckbeak, the newer professors’ own figures, the stone circle’s feet (the commands are in the pull request).

### A duel seen by those standing by

A duel between two others was invisible to anyone watching: each cast went to the foe alone. Now a cast goes to the whole place as the same one message, naming who it is cast at (`w`); the foe takes it as before, and anyone else there keeps it four seconds as something seen (the duel pack's `seen`, `expansions/duel/rules.js`). The world flies it from the caster toward the other at the duel's own pace, down the rules' stage, and plays its sound (`play/duelists.js`). An older wand's cast, with no one named, still reads. `node scripts/online-check.mjs --duel` (fake relays): ALL OK.

Left before (`main`), right after: Ada and Bram duelling on the lawn, from a step away, one bolt each way held part way for the picture (a frame in this container's software renderer takes longer than a bolt's flight). Only the bolts' sparks show: the bolt's own body (`play/glow.js`'s `createBolt`, transparent) is not drawn on this renderer, here or in the duellists' own view (`duel-Bravo.webp`); an opaque copy of its material, put beside it, draws. Reported, not changed here. ![](figures9b-spectate-high.webp)

### Black cloth that reads as cloth, and the crest in the house’s colours

The robes, Snape’s coat and the students’ hair were painted near pure black (half of a student’s picture under a twentieth of white), so at arm’s length a figure was a black shape with a face. Each picture’s dark cloth is now lifted once, as it loads, to a charcoal of about a quarter of white (some 5 % of the light reflected once drawn, as black wool reflects; a tenth still drew as black), keeping every step of its shading so a fold stays a fold (`cast/cloth.js`). Coloured paint and anything lighter is left alone. On mid and up the figure’s material also takes a soft, dark cloth sheen where it turns from the light; low keeps the model’s own. The crest on the chest is as warm as a face’s shading, so it can’t be told from the skin islands’ edges by colour. It is told by having no skin within three texels, and takes the house’s second colour. The trim is now dyed only where no skin is near too, which keeps the dark red and orange at a face’s edge off the face (`cast/house.js`). Hair and robe share one material and one picture; the next pass tells them apart by the rig.

Two metres off, two first-years (Gryffindor, Slytherin), Snape and McGonagall, left `main` and right after: by day on the lawn on high, by the Charms classroom’s lamps at night on high, and by day on low.

![](figures9c-cloth-high.webp)
![](figures9c-cloth-lamp-high.webp)
![](figures9c-cloth-low.webp)

### The cloth softer and warm, the hair darker than the robe

The quarter-of-white lift read cool and slate grey: the students looked grey-haired by day and washed out by the Charms classroom’s lamps, because their hair shares the robe’s picture. Cloth now lifts to about a sixth of white (some 2.5 % reflected once drawn), neutral and a breath warm. The picture alone can’t tell hair from robe: their patches lie mixed across it, and the head’s rays and the body’s land in the same parts. The rig can: the triangles bound mostly to the head bone are rasterised once into a mask of the picture, and those texels lift less and warmer still (`cast/cloth.js`’s `headOf`). The sheen is kept. `main` left, after right: by day on high, by the lamps on high, by day on low.

![](figures9d-cloth-high.webp)
![](figures9d-cloth-lamp-high.webp)
![](figures9d-cloth-low.webp)

### The Great Hall’s tables in their own houses

Every seat at all four tables wore Gryffindor’s crimson. The hall’s seats already carry their house (the `tag` its cheer matches on), so nothing outside the cast changes. Each instanced set of the crowd keeps a small texture of its places’ trim colours, read by instance in its material, where the crimson of the paint (picture near, vertex colours far) takes the seat’s house colour (`cast/crowd.js`’s `crowdMaterial`, `cast/house.js`’s `crimsonLinear`). It is one draw a set, as before. Crimson is told by its red standing far over its green and blue, and by having as much blue as green: Ron’s orange hair is as red in its darkest shade but far greener than blue, and an earlier cut of the test dyed it. A Ravenclaw seat and a Slytherin seat, `main` left, after right, on high; then the four tables’ seats on low.

![](figures9e-hall-high.webp)
![](figures9e-hall-low.webp)

Ron’s body keeps a maroon tie: its paint is browner than the trim’s crimson, and widening the test to take it would take his hair’s shadows too.

Found on the way: walking up to a table, the nearest bodies were still the far cut at arm’s length (a smear for a face, no eyes). The near cut is baked when first wanted, which takes seconds, and was asked for only at six metres. It is now asked for from fifteen and still shown from six (`crowd.js`’s `lodFor`, `wantsNear`, tested). And the far and distant cuts, a few hundred faces seen from six metres on, are smoothed across a softer crease (about 105°, the near cut keeps 72°), so a cut body’s hair and shoulders shade as one surface rather than facets. On the station’s platform (the intro lane’s finding) the depth of field blurs the nearest first-years, and the before and after there look the same; no picture is offered for it.

## Figures, round ten (`claude/hogwarts-figures-10`, 2026-12-05)

### A compile that links what the frame draws

Entering a room linked its shader programs inside the frames that first showed it: the hitch at every door and at the Sorting’s cut. The runtime’s `gfx.compile` couldn’t warm them ahead, because three r186 keys a render context by attachments, MRT and call depth and `compileAsync` asks with the canvas and no depth, while Hogwarts draws its scene through the post chain’s scene pass, into a four-sample target, four calls deep. `src/runtime/webgpu.js` now starts a compile under that pass’s target and MRT and at the depth the pass was last seen drawing at, and gives all of it back at once (`compileUnder`, `notePassDepth`; three’s files untouched; a test reads three’s source and fails the day what this leans on changes; `docs/stack/three.md` says how to drop it).

Measured with `LINKS=room:<id> node scripts/hogwarts-figure-shots.mjs links` (software GL), each room in a fresh page: before is `main`; after is this branch with the room compiled ahead behind the door’s cover, from its spawn, in four quarters, with the world’s own camera and the whole scene as the root (added locally in `rooms/host.js` for the measure only; that file is the rooms lane’s). Wasted is a program’s same text linked twice.

| room | tier | links before → after | in a frame before → after | wasted after |
| --- | --- | --- | --- | --- |
| Great Hall | high | 116 → 81 | 61 → 18 | 0 |
| Gryffindor common room | high | 48 → 50 | 40 → 8 | 0 |
| McGonagall’s office | high | 30 → 34 | 22 → 4 | 0 |
| Great Hall | low | 60 → 59 | 60 → 16 | 0 |
| Gryffindor common room | low | 25 → 26 | 25 → 8 | 0 |
| McGonagall’s office | low | 19 → 19 | 19 → 4 | 0 |

What still links in a frame (`WHERE=1`): the post chain’s own full-screen programs as a room’s grade changes (three, at depth 0), a skinned figure’s shadow (drawn inside the scene’s draw, which `compileAsync` doesn’t compile) and what comes into the room after the compile (figures and models that finish loading late). The longest frame is the cover’s, behind the black; software GL’s times compare one run with another only.

## Cast, round ten (`claude/hogwarts-cast-10`, `-b` …, 2026-12-05)

The two bodies the crowd and the players wore were the books' leads, repeated; this round makes the school's own students and staff with Meshy from words (no concept picture: there is no picture generator in the cloud), on the cast's shared skeleton.

### The text-to-3D path, and the first student (`claude/hogwarts-cast-10`)

- **`scripts/hogwarts-cast-meshy.mjs`'s `model` step makes a figure with no concept picture from its words**: Meshy's text-to-3D preview in the A-pose (`pose_mode`, remeshed to 14,000 triangles), then its paint (2K, matte, no PBR), then the same rig, clips, cuts and credit as a figure from a picture. The words are `scripts/hogwarts-cast-figures.mjs`'s `words(name)`: the figure's look, the toy's shape and the pose in brief, under Meshy's 800 characters and checked against `NAMES_NEVER`. Each step is kept in the tasks file as it is asked, so nothing is paid for twice; each run writes only its own figure's entry, so figures can be made side by side (the `fetch` step, which writes the cast's shared files, one at a time).
- **Meshy's safety check turns some words down** (the task fails and is refunded): three of six students' first words were declined, all of them giving an age. The words now give none.
- **`student-a`**, a slight boy with curly dark hair (1.42 m): 35 credits (20 the shape, 10 the paint, 5 the rig). Its cuts are 14,000, 8,000 and 2,500 triangles in 316, 196 and 92 KB, under the cast's 4 MB; its own walk and run, the library's idle. 24 joints and no fingers, as every Meshy figure of the cast has (the decision's hands script never landed for Hogwarts): the hand curls by the morph grip.
- `node scripts/rig/rig-check.mjs public/models/hogwarts/cast/student-a.glb`: ok; walk 0.88 m/s, toes slide 0.046 m/s (under the check's limit), lowest sole within 1.9 cm walking and 0.0 cm standing; the run lifts to 8.7 cm (a run's flight). No torn armpit, the legs apart under the robe: ![rig sheet](cast10-student-a-rig.webp)
- The house dye on its picture (`cast/house.js`'s `recolour` after `cast/cloth.js`'s lift, Gryffindor, Slytherin, Ravenclaw, Hufflepuff): 6.2 % of the texels read as the trim's crimson and 5.8 % its gold (Harry's: 2.9 and 1.1), every one on the scarf, the tie and the crest; hair and faces untouched. ![dye](cast10-student-a-dye.webp)
- In the Charms classroom on high (software GL), beside the two old bodies (Harry, Hermione) and in each house's trim, from five metres standing and walking, and at arm's length: ![5 m](cast10-student-a-lineup-5m.webp) ![walking](cast10-student-a-lineup-walk.webp) ![near](cast10-student-a-near.webp)
- Made by `TIER=high LINEUP=student-a node scripts/hogwarts-figure-shots.mjs lineup` (the new `lineup` subject).

### The other five, and the school drawn from the six (`claude/hogwarts-cast-10-b`)

- **Five more students**, from words: `student-b` (tall and broad, very short fair hair, 1.55 m), `student-c` (long straight black hair tied back, rosy cheeks, 1.46 m), `student-d` (small, wavy auburn hair to the shoulders, 1.40 m), `student-e` (tight black curls, a wide smile, 1.48 m), `student-f` (tall and thin, a straight brown fringe and thick brows, 1.53 m). 35 credits each, 175 in all. Cuts 14,000 / 8,000 / 2,500 triangles, 299 to 333 KB at the finest. `rig-check`: every one ok, soles within 1.3 to 2.0 cm walking and 0.0 to 0.1 cm standing, toes sliding 0.030 to 0.074 m/s.
- **Who is drawn from them** (`cast/figures.js`'s `STUDENTS`, `CROWD` and `studentFor(seed)`): every seat of the hall, the boats, the train's platform and the steps by its own index (`cast/crowd.js`, hashed so neighbours differ); each other player by their id (`play/others.js`); you by a seed kept in this browser (`play/you.js`'s `ownSeed`, `tp-hogwarts-you`), the same one each visit and when sorted. The unnamed students' roles (`firstyear`, `student` …, the prefect, and the named boys with no figure of their own) stand in one of the six. Harry, Ron and Hermione are drawn only as themselves.
- **The house dye on six new pictures** (`cast/house.js`): each body paints its gold at its own hue, and three paint hair or skin as warm as it. The dye now keeps off the hair the rig binds to the head (`recolour`'s `keep`, the mask `cast/cloth.js` already makes for the lift), and `TRIM` gives a body its gold's least hue, value or saturation where its own hair or skin shares the rest: `student-d`'s auburn hair (24° to 32°, its gold 34° and over), `student-e`'s brown skin (under 36°), `student-f`'s brown hair (darker than its gold). Before, `student-d`'s hair turned silver in Slytherin and `student-e`'s skin was flecked.
- **The first download**: six bodies loaded whole by the arrival's crowds (the platform's walkers, the steps, the boats), each its cut and its own idle, walk and run, and every near seat's full cut, put the boot slice on high at 9.9 MB (main, three bodies: 9.3) against the 10 MB budget. A crowd now loads each body bare from its small cut, one file of about 90 KB, near seats too, with the library's clips fetched once for all six (`cast/crowd.js`'s `bodyFor`, `cast/figures.js`'s `loadFigure(…, { bare, cut })`); a bare body faces ahead as Meshy's walks do (their hips' twist 0.01 to 0.03), so the library no longer fetches a walk only to read its heading. The trade: a crowd seat at arm's length draws the 2,500-triangle cut and its 512 px picture, where it was cut to 3,800 from the 1,024 px one; you and the named figures are unchanged.

  | | main (three bodies) | six, loaded whole | six, now |
  | --- | --- | --- | --- |
  | boot slice, high | 9.3 MB | 9.9 MB | 9.2 to 9.3 MB |
  | boot slice, low | 2.8 MB | 3.3 MB | 3.0 MB |
  | Great Hall, high (draws / triangles) | 95 / 446k | 90 / 358k | 99 / 416k |
  | Great Hall, low | 103 / 207k | 102 / 188k | 101 / 177k |
  | boats, high | 60 / 342k | 64 / 368k | 70 / 485k |
  | station, high | 72 / 87k | 75 / 89k | 78 / 118k |

  (`TIERS=high,low node scripts/hogwarts-check.mjs greatHall station boats`, software GL; a room's budget is 300 draws and 800,000 triangles, outside 400 and 1,400,000. The triangles move run to run with which seats are near the eye when the frame is counted.)
- Seated at a Great Hall table, at the bench's end, and in a boat on the lake (high), and the lineup on low: ![bench](cast10-six-hall-bench.webp) ![boat](cast10-six-boat.webp) ![5 m low](cast10-six-lineup-5m-low.webp) ![walking low](cast10-six-lineup-walk-low.webp) ![near low](cast10-six-near-low.webp)
- **A light in their eyes** (`cast/eyes.js`): the six are painted with plain dark ovals for eyes, and under the rooms' warm lamps a face at arm's length looked hollow. Each eye is found in the picture as a small, round dark patch ringed by skin (a brow is long, hair and cloth are big or not ringed by a face) and a soft white catch-light painted into its upper part, once a picture, before the cloth's lift. Found: two eyes on b, e and f, one on a and d; none on c (hers are joined to their lashes, and the test that keeps the dot out of a brow keeps it out of them too), none on the old bodies (Harry's behind his glasses, Hermione's likewise joined). A dot in a brow is worse than an eye without one.
- The lineup, the six beside the two old bodies (Harry, Hermione, then a to f), each house in turn, from five metres on high, walking, and at arm’s length: ![5 m](cast10-six-lineup-5m.webp) ![walking](cast10-six-lineup-walk.webp) ![near](cast10-six-near.webp)
- Their rig sheets (idle, walk, cast; four views): ![b](cast10-student-b-rig.webp) ![c](cast10-student-c-rig.webp) ![d](cast10-student-d-rig.webp) ![e](cast10-student-e-rig.webp) ![f](cast10-student-f-rig.webp); the dye on `student-d` and `student-e` with the floors: ![d](cast10-student-d-dye.webp) ![e](cast10-student-e-dye.webp)

### The gamekeeper (`claude/hogwarts-cast-10-c`)

- **The coat was wedges**: the old figure (made on the desktop from a picture) had its long coat cut into shards that stood off the back and tore as he walked. He is made again from words with Meshy, as tall (2.6 m) and the same id: a wild black beard, shaggy hair, a moleskin coat with deep pockets, open and to the knees so the rig can tell the legs apart under it, skinned with the body and swinging with the legs. 35 credits.
- Cuts 14,000 / 8,000 / 2,482 triangles, 450 / 229 / 102 KB. `rig-check`: ok; soles within 3.5 cm walking (a heavy step sinks the heel that far at its lowest), 0.1 cm standing; toes slide 0.065 m/s; his walk 1.68 m/s against the old 0.82, a giant's stride.
- Before (left) and after (right), idle, walk and a cast, four views: ![gamekeeper](cast10-hagrid-before-after.webp)

### The newer staff, each their own figure (`claude/hogwarts-cast-10-d`)

- **Eight teachers stood in other people's bodies** with a dress built in code over them (`cast/dress.js`: Sinistra in McGonagall's, Trelawney and Pomfrey in Sprout's, Binns in Flitwick's, Lupin in Filch's …). Each now has a figure of their own, made from words written for their subject, never from a film: Lupin, defence (a green duelling coat with brass buckles, leather bracers); Sinistra, astronomy (a midnight-blue starred robe and hat); Trelawney, divination (a teal robe of suns and moons, a plum wrap, beads); Binns, history, the ghost (a long grey robe and skullcap; drawn see-through as before); Vector, arithmancy (a charcoal robe with numbers at the hem, a square cap); Burbage, ordinary life (a mustard cardigan over a checked dress); Pomfrey, the matron (navy dress, white apron with a green leaf); Babbling, runes (a rust robe with rune bands, a braid). 35 credits each, 280 in all.
- `cast.json` lists them, so `figures.js` loads their own body and no longer puts the stand-in's dress over it (#1598); their heights are those the castle already gave them.
- Cuts at the finest 289 to 716 KB (Trelawney's beads the heaviest), 14,000 to 14,524 triangles. `rig-check`: all ok. Trelawney and Binns, in robes to the floor, slid on Meshy's own walk (0.124 and 0.308 m/s) and take the library's walk and run, as Sprout does (`--library walk,run`, kept in the tasks file): soles within 0.1 cm.
- **Trelawney's face was scratchy**: streaks and wedges of her robe's teal across her brow and cheeks. Not Meshy's paint (the untouched 14,524-triangle cut is clean): her middle cut could not reach 8,000 triangles with the atlas's seams kept (it stops at 10,279), so the fetch crossed them, and the crossing smeared the robe's islands into her face's. She now keeps her seams (`--seams`, kept in her task entry): the middle cut is 10,279 triangles and 509 KB (was 7,975 and 436 KB), most of the smear gone, one small teal patch left on a cheek on high and mid; ultra's cut is whole. Unsimplified, her face was clean on high too, but her walk's toes slid 0.157 m/s, past rig-check's 0.15, on the robe's hem: not taken. `rig-check`: ok, 0.123 m/s. No credits. Before, after (high) and ultra's cut: ![face](cast10-trelawney-face.webp)
- Each standing and mid-walk: ![staff](cast10-staff.webp)

### Crowd seats made sharp on demand (`claude/hogwarts-cast-10-f`)

- **A crowd boots small and sharpens what you come near.** Every crowd body still boots from its small cut (the first download is unchanged), and a body is made sharp on demand (`cast/crowd.js`'s `sharpen` and `upgrade`): its full cut is fetched and its near seats baked again from it, drawn in place of the small cut's once ready, with nothing torn down meanwhile. Which, and when (`sharpen`, tested): the nearest body within arm's length (6 m) at once, the one beside you in the boat on the ride; any body within 15 m once the crowd has been on screen 20 s (the hall's next tables, a platform walked along). The bakes and cuts are keyed by the file they came from, so a near bake from the small cut and one from the full cut never stand in for each other.
- Boot slice, high (`node scripts/hogwarts-check.mjs station boats`): 9.3 MB, as before (#1598: 9.2 to 9.3). The nearest body in your boat is asked for on the ride (in this container it was asked for later in the ride than the check's window, which the boat strip's log shows, so it is not in the count). On a real chip it comes during the ride: one full cut, about 0.2 MB, about 9.5 MB in all, inside the 9.6 MB the boat was allowed. Two would have been 0.4 MB, over it.
- The bench's end at the Great Hall, at the camera's own pixels, the small cut (main) and made sharp (after 150 s in the hall: `HALL_WAIT=150000 CROP=0.45,0.3,0.55,0.7 node scripts/hogwarts-figure-shots.mjs hall`): ![bench](cast10-bench-near-before-after.webp). At this distance the two are close; the full cut's 1,024 px picture shows in the scarves' stripes and the hair, and more as a seat fills the screen.
- The boat on the ride: in software GL the near bakes outlast the strip, so the strip is the same as #1598's; not shown again.

### The crowd's page error at the station and the boats (`claude/hogwarts-cast-10-m`)

- `node scripts/hogwarts-figure-shots.mjs hall boats` logged a page error on main ("Cannot read properties of null (reading 'element')", in three's morph build), and the station's beats did too. A crowd's set was made with no instances (count 0, hidden until laid out) and an empty set went back to none; built so (a warm-up compiles the hidden ones), three reads a single instance's moment from the influences the crowd's sets have none of. A set is now never drawn with fewer than two (`cast/crowd.js`'s `spareTo`), the spare ones at no size, and the same run logs none.

### The hippogriff (`claude/hogwarts-cast-10-e`)

- **The paddock's hippogriff was a stand-in** of spheres, cones and boxes (`play/props.js`'s `buckbeak`). It is now a model made with Meshy from words (`scripts/hogwarts-cast-meshy.mjs`'s `BEASTS` and its `beast` step: text-to-3D with no pose and no rig, three cuts stood on their hooves at the origin and scaled to 2.2 m): a storm-grey eagle's head, neck, wings and taloned forelegs on a dapple-grey horse's body, hind legs and tail, standing, wings folded. 30 credits. Cuts 16,000 / 9,000 / 3,054 triangles, 271 / 221 / 88 KB; `PROPS.buckbeak.glb` loads the middle one in the stand-in's place, so the lesson's bow, rearing and ride are as they were.
- **A gentle idle in code** (`play/lessons/buckbeak.js`): a breath that lifts his chest, a slow shift of his weight and a turn of the head's whole line, under the rearing and the bow.
- **What a rig would need**: Meshy's rigger takes a biped or a four-legged body, not both with wings; a hippogriff is four-legged with a bird's forelegs and two wings. A rig of its own would want a quadruped skeleton (spine, neck, head, four legs, tail) plus two wing chains (shoulder, elbow, wrist, a few primary feather bones), weighted by hand or by Blender's heat weights on the desktop (`scripts/rig/skin.py`'s way), and a walk, a rear and a wing-beat made for it: the site's clip library has none for a four-legged body.
- Four views, both cuts: ![hippogriff](cast10-hippogriff.webp)

### Trelawney's middle cut whole (`claude/hogwarts-cast-10-g`)

- The small teal patch left on her cheek (#1600) is gone: her middle cut, drawn on high and mid, is now her fine cut's 14,524 triangles, never simplified (`--whole`, kept in her task entry), 562 KB against 509. `rig-check` then measures her walk's toes sliding 0.157 m/s against its 0.15: taken for her alone, as her feet are under a hem to the floor (the coordinator's call). No credits. Before and after: ![face](cast10-trelawney-whole.webp)

### The crowd's seats in both their house's colours (`claude/hogwarts-cast-10-h`)

- **A table wore its house's first colour on Gryffindor's gold.** The crowd's shader (#1537) dyed only the trim's crimson, so a Slytherin table read green and gold, Ravenclaw blue and gold, Hufflepuff yellow and gold, where your own figure and the other players (dyed on a canvas, `cast/house.js`'s `recolour`) wore both. The shader now dyes the gold too, in the house's second colour, told as `trimOf` tells it with each body's floors (`TRIM`): `cast/house.js`'s `seatDye` is the same rule in plain code, and its tests hold every new student's own trim, as measured in its middle and small cuts' pictures (`cast/fixtures/trim-medians.json`), to its table's two colours in each house, and keep a face, a brown skin, auburn and brown hair and the robe as painted. The seat's texture carries the second colour in a second row; one draw a set still.
- Not whole: at the hall's warm lamps a scarf's gold in shade falls under a body's floors here and there (student-b's paler gold, student-e's, whose floor keeps her skin clear) and stays painted, and the crimson's darkest folds stay red. A Hufflepuff seat now reads yellow and black on most bodies, a Slytherin one green and silver.
- Before (left) and after (right), a Hufflepuff and a Slytherin seat on high (`node scripts/hogwarts-figure-shots.mjs hall-houses`), and the four tables on mid after: ![dye](cast10-seat-dye-before-after.webp) ![mid](cast10-seat-dye-mid.webp)

### The Express in scarlet (`claude/hogwarts-cast-10-i`, the owner's “the train is red”)

- **The train read brown at night.** The engine's body was painted a dark maroon (its atlas averaged sRGB 73, 25, 25) and the coaches' livery bands a maroon too (an earlier `recolour`), on a coach exterior marked fully metal, which with nothing to mirror drew a grey-brown. Both are now a true scarlet (`world/heroes.js`'s `recolour`: the engine's whole body atlas, the coach's two panel bands), the wear and the gold lining kept, and the coach's exterior no metal (`matte`). The downloads are not in this container (the owner's token is the desktop's), so `node scripts/hogwarts-models.mjs --repaint express-engine express-coach` lays the livery on the cuts already shipped; a cut made afresh from the download takes the same. Bytes: the engine 1,490 → 1,596 KB and 931 → 981 KB (lo), the coach about the same (556 → 557, 363 → 357).
- Four views of each, before and after (lit as the sheet lights it): ![train](cast10-train-before-after.webp)

### The seats' skin and hair under warm light (`claude/hogwarts-cast-10-n`)

- **The seated school's faces and hair read orange** under the hall's candles (the coordinator's look at the wide from the doors, after the rooms lane's #1647 greyed the hall's stone). In the crowd's shader (`cast/crowd.js`'s `crowdMaterial`, `TEMPER`), a share of a seat's warm, saturated paint is drawn back toward its own grey: hues 4° to 50° from red toward yellow, eased in and out, by how saturated, at most 0.28 of the way. The trims' crimson and the dyed gold are left as they are.
- Measured on each student's picture (the warm skin and hair it touches, their mean saturation): student-a 0.67 → 0.50, b 0.72 → 0.53, c 0.78 → 0.59, d (auburn) 0.85 → 0.58, e 0.56 → 0.47, f 0.70 → 0.51. Ginger stays ginger, skin goes from orange-tan to peach. It holds wherever the crowd sits (the platform's lamps too), not only in the hall.
- Main (left) against this (right), on high: a bench, the high table (the staff are their own figures, untouched) and a bench close-up (`CROP=0.45,0.3,0.55,0.7`). The seating is drawn again each visit, so the faces are not the same faces: ![crowd](cast10-crowd-temper.webp)

## Station, round ten (`claude/hogwarts-station-10`, `-b` …, 2026-12-05; the owner: “improve the lighting and textures and angles for the train station”)

The arrival's station is a set built in code (`world/arrival/station.js`, `train.js`, `platform.js`), its own train among it; the grounds' station after the arrival is `world/grounds/station.js`. The before pictures are `node scripts/hogwarts-figure-shots.mjs beats` (the new subject: each of the station's three beats begun on its own and shot 6 s in), on main a78a3615.

### The paints

- The Express a true scarlet enamel (`#b3141a` the engine, `#a3121a` the carriages, a twentieth of metal where a third had mirrored the night sky into pink and mauve); the platform's flags a warm grey stone (`#7d7367`, was `#aba6a1`, which read as frost under the moon); the fence stained timber (`#5c4a38` over the wood scan, was a near-white, the brightest thing in the night; on low it joins the wood, not the cream); the teal-grey trunks oxblood (`#5e2a22`).
- What it shows: the fence reads as timber and the trunks as leather; the train and the flags move less than their paint does, because the light decides how they read (a blue fill from the sky and the moon over everything, and the lamps' pools laid on as glowing cards). The lighting is the next pull request.
- The wide (high, the 5th frame) and the walk up the platform (the 3rd), before and after; the wide on mid; the fence at arm's length: ![high](station10-paints-high.webp) ![mid](station10-paints-mid.webp) ![near](station10-paints-near.webp)

### The light (`claude/hogwarts-station-10-b`)

- **The night was a blue fill over everything**: the sky's hemisphere light at 1.35 and the moon at 2.1, both blue, bleached the flags to frost and the train's scarlet to pink, and the lamps (38, reaching 17 m) left small pools with nothing warm about them. Now the sky a deeper blue at 0.9 (1.4 on low, which has no moon), the moon at 1.3 for the edges, and each lamp a soft warm white (`#ffc58a`, 24, reaching 22 m, decay 1.4; an orange lamp on a deep red reads salmon, and at 46 the flags by each lamp blew out to cream), its pool card at 0.22. No new light, so no draw or pixel more.
- **The Express was pink-grey, whatever its red**: its flat sides (the cab's, the tender's, the carriages') came out a dusty pink however deep the paint. Tried in turn, each in the platform beat with the tender's side measured: a darker red, a duller finish, the fog off, the steam off, a sheen turned down; none moved it. A blue paint in its place came out grey-blue: a grey laid over the paint, not the paint's own. Out of the house's look it came out scarlet: the look's bounce of the flags' colour up onto low, upright faces. So the Express's enamel (`enamel()` in `station.js`: `#8e0e15` the engine and tender, `#6c0a12` the carriages) is out of the look, its sheen a fifth of a standard paint's, a little red glow of its own (`#300306`) so it is red in the dark. The tender's side, measured: (162, 107, 80) before, (75, 37, 43) now.
- **The gamekeeper's coat read ochre**: the lantern's flicker set its light to 30 every frame, whatever it was made at; now it flickers about its own 9 (and the light on his face 4). And his coat's browns deepened as the figure is cut (`tone` in `scripts/hogwarts-cast-figures.mjs`, `deepen()` in `scripts/hogwarts-cast-meshy.mjs`: hues 12°–45° in the darker half, a little more saturated and lower; no credits, the same model re-cut). The coat reads a dark brown.
- Main (left) against this (right): the wide, the gamekeeper, the walk up the platform, on high and on mid: ![high](station10-light2-high.webp) ![mid](station10-light2-mid.webp) (the first pass, for the record: ![high](station10-light-high.webp) ![mid](station10-light-mid.webp))
- Still to do: the angles (`-c`, below), and the arrival's night grade (the shade's violet over everything, with the intro lane).

### The angles (`claude/hogwarts-station-10-c`)

- **The wide was a crane over the fence**: 4.6 m up and 46° wide, the students small and the train cut at the frame's edge. Now a person's eye on the platform (`STATION_EYE`, 1.62 m, in `world/arrival/shots.js`), between the trunks and the students, a longer lens (36° easing to 40°) down the platform to the engine and its steam: the carriages lead the eye along the left, the lamps along the right. The gamekeeper's and the platform's beats were already at a person's height and stay; a test holds all three between 1.3 and 1.9 m and no wider than 40°.
- The light's revision (left) against this (right), the 2nd, 4th and 5th frames of the wide, on high and on mid: ![high](station10-angles-high.webp) ![mid](station10-angles-mid.webp)

## The arrival's night, round ten (`claude/hogwarts-station-10-d`, 2026-12-05)

The arrival's own night over the grounds' (`world/arrival/grade.js`), the aim a shore at dusk more than a moonlit lawn: warm lanterns, a deep coloured lake, less blue in the mid-tones. Under the hour's night the house look's shade went violet, and the post grade (`world/hooks.js`'s `gradeNode`) drained every colour under the mid-greys 70% toward a cold blue: the Express's scarlet read mauve, the gamekeeper's coat ochre, the lake a flat blue-grey.

- While the ride is on: the house shade times (1.1, 1.04, 0.8), off the violet toward a warm neutral; the moonlit drain at 0.45 of the hour's; the eye at 0.94 of the hour's, so the lanterns carry; the house look's bounce of the ground's colour onto low, upright faces (a grey over a coat's hem, a trunk's side, a boat's strakes) at a quarter of itself. All of it is a uniform's value through `grounds.grade()` (`daylight.js`'s new tint and exposure, `gradeNode`'s new drain), so nothing recompiles at a cut. On with the ride's `night()`, off whenever the ride is not active (finished or skipped) and on the world's dispose. The Great Hall's own lights are the rooms lane's and are left alone.
- Main (left) against this (right), on high: the station's wide and the walk up the platform, the boats on the lake twice, the hall from a bench. The boats and the hall are shot with #1632's crowd fix on both sides (without it the crowd's page error leaves the frame black, on main too). On mid: the station's three beats. ![high](grade10-high.webp) ![mid](grade10-mid.webp)
- With the station's light (#1633) as well (main, the light alone, the light and this): the Express a full scarlet, the coat brown. Together the red is near its limit, so its glow (`#300306` in `station.js`) is looked at again once both are in. ![with the light](grade10-with-light.webp)
- The hall's warm cast on the crowd's faces and hair is the same with and without the grade: it is the hall's light, not the night's.

## Outside, round nine (`claude/hogwarts-outside-9`, `-b` … `-f`, 2026-12-05)

The outdoor lane’s pull requests this round, one part each.

### The castle’s near surfaces (`claude/hogwarts-outside-9`)

Shot with `W=960 H=600 node scripts/hogwarts-outside-shots.mjs <pose>` on `high`, main (`70aeb7cf`) on the left, this branch on the right.

- **The ashlar’s repeat** (`outside9-wall-close.webp`, `outside9-porch-night.webp`): the scan’s few black holes and chips came round every 2.5 m, so a curtain wall at arm’s length read as a grid of dark marks. `scripts/galaxy-textures.mjs` now heals a role’s outliers (`heal`: a pixel darker than 0.7 of the stone round it is drawn back to that stone, the normal map with it); the ashlar was re-made with it. Same size.
- **Timber, iron and lead** (`outside9-door-close.webp`): relief worked out in the shader (`castle/bump.js`), none fetched: the oak furrowed along its grain, an upright face boarded (a door’s leaf its six boards, the joint dark and sunk), iron hammered and pitted, lead dished between its rolls; faded out with distance. Mid and up.
- **The gates’ lanterns** (`outside9-gate-night.webp`): each face of a gate pools its two lanterns’ light on its arch (`materials.js`’s `POOLS`: four more terms, not eight).
- **Pennants** (`outside9-pennants.webp`): one over each lesser tower’s cone, in the houses’ colours by turns, rippling down their length in the vertex shader (`castle/flags.js`). One draw, about 800 triangles; none on low.

| tier | pose | draws before → after | triangles before → after |
| --- | --- | --- | --- |
| high | the lawn, 15:00 | 124 → 125 | 1,114,916 → 1,115,732 |
| high | the east curtain wall at arm’s length, 13:00 | 92 → 93 | 992,277 → 993,093 |
| high | the great doors’ porch, 16:30 | 114 → 115 | 1,020,880 → 1,021,696 |
| high | the viaduct gate at night, 21:30 | 105 → 106 | 1,038,383 → 1,039,199 |
| low | the lawn, 15:00 | 45 → 45 | 63,955 → 63,955 |
| low | the great doors’ porch, 16:30 | 30 → 30 | 50,455 → 50,455 |

Not done here: the far windows’ shimmer from the lake (`far.js`), the stair’s and the harbour’s look on low, the paddock’s rails; the grounds’ trees and the broom’s air are the next pull requests.

### The grounds’ trees and bushes in their own colours (`claude/hogwarts-outside-9-b`)

`outside9-grounds-tints.webp`, main on the left: the lawn where you start, the forest’s edge, Hagrid’s hut, 15:00, `high`.

The scatter’s tints named materials the kit’s files don’t have. The bushes wear the twisted tree’s leaves (an autumn red) and the giant pine’s, so a tint keyed `Leaves` missed them and every bush in the forest, by the lake and on the moor stood a cartoon red; the pines wear the common tree’s bark, so their trunks stood orange. Each tint now names what its model wears (a test reads each model’s materials out of its file); a lone pine out in the open is a lighter green than the forest’s, so its crown is not a black hole in the view from the lawn; the lawn’s flowers are a meadow’s, pale and smaller. No pool, draw or byte added: the same pools, recoloured.

### What a broom meets on the grounds (`claude/hogwarts-outside-9-c`)

A broom flew straight through the lone trees on the lawns, the moor and the lakeside, the four boats at the jetty, the stone circle, the pitch’s towers and a shut gate’s leaves: `play/air.js` knew the castle, the landmarks and the forest’s roof only. Now:

- **Trees**: every tree the scatter places (`scatter.js`’s `treesIn`, the same rule, cell and tier as the pools draw by) is a crown the broom skims over, as the forest’s roof is, and can’t land under. 4,239 trees on high, 2,586 on low; read a 200 m cell at a time, cached.
- **Placed models**: the boats, the eleven standing stones and the pitch’s six towers stood up to their heights (`placedSolids`).
- **Gates**: each gate’s leaves a thin box up to its height (the greenhouse’s door on the ground under it), out of the way once it is more than 0.6 open, read off the doors each step the broom flies (`gateSolids`).

- **Under a crown**: a crown is a floor only from 40% of its tree’s height up, so getting on the broom at a tree’s foot, or flying in low, does not lift you to the treetop; under the crown the trunk is in the way (the trunks within 30 m of the rider join the broom’s solids as it flies, swapped as it moves).

Tested in `play/air.test.js` (pure: the trees against the scatter’s own placements and the kit’s heights, a boat’s top over the water, a gate shut and open, a rider mounting at a tree’s foot stepped by the flight’s own rule and staying under the crown). No picture: nothing drawn changes. Loaded on `high` with the broom up: no page error.

### The viaduct’s far end (`claude/hogwarts-outside-9-d`)

`outside9-viaduct-end.webp`, main on the left, at dusk and by day, `high`. The viaduct ran out a metre over the grass at its far end, its parapets cut off square and its end open: a box set down on the lawn. It now lands: a newel pier closes each parapet, a ramp runs the way down to the grass between walls that step down with it, a stepped abutment under the end. The far castle (which is what is drawn there, 300 m from the castle’s middle, and on low everywhere) takes the newels and the ramp only, 38 triangles, and holds to its count (`far.test.js`: 12,258 of 12,268). Near: about 130 triangles more, no draw.

### The stone under the castle’s floor, and the forest’s lantern posts (`claude/hogwarts-outside-9-e`)

Main on the left, `high`, 15:00.

- **The boathouse stair, the bastions and the boathouse** (`outside9-stair.webp`) were one damp moss green top to bottom: the stone’s damp foot and its moss were measured from the castle’s floor, so every wall standing below the floor was its foot all the way up. The floor now counts only within a few metres under it (and the lake’s edge as before), so the stair’s rubble reads as stone with moss where moss would be.
- **The forest path’s lantern posts** (`outside9-lantern-post.webp`) were the house’s darkest oak, a flat black in the trees’ shade at arm’s length; they are the great doors’ weathered oak now, so the timber’s grain and joints show.

- **The crag under the castle** (`outside9-crag.webp`: under the boathouse stair, and from the lake) wore the ground map’s paint drawn down its faces in green and brown streaks: the map is painted from above. Where the ground is steep the paint now gives way to the rock’s own tone (`ground.js`), and the rock’s scan, read from three sides, carries the face; from the lake the crag is one rock. Close under the stair some streaking stays, where the slope is not quite steep enough to be all rock and the grass’s and the ways’ scans, read from above, still show.

No draw, triangle or byte added.

### The kit’s crowns lit as volumes, the pitch’s turf (`claude/hogwarts-outside-9-f`)

Main on the left. `outside9-crowns-lawn.webp`: under the lone pine where you start, 15:00 and 19:12, `high`. `outside9-crowns-far.webp`: an oak across the lawn by the east wall, and Hagrid’s hut with the forest’s edge and the lakeside trees at 20 m and more, `high`. `outside9-crowns-mid.webp`: the lawn and the hut on `mid`. `outside9-pitch.webp`: the pitch’s turf, `high`.

The kit’s trees and bushes are shaded as volumes, in the shader and at load, with no new model or byte (`lib/three/kitNodes`’ `crowns` option, off by default; Hogwarts passes it on mid and up, so low is as it was):

- **The crown as one volume**: each leaf part’s cards have their normals pointed out from its crown’s middle (the library’s own `spherifyNormals`, a third of the card’s own kept), so a crown has a lit side and a shaded side, not each card flashing on its own; the light wraps round it and comes through from behind.
- **Seen from under a tree**, the cards’ undersides sat in the crown’s own shadow, where the house look’s shade multiplies the albedo down and no lighter albedo lifts it: the whole crown was one near-black roof. A share of the day’s full light (`houseNodes`’ `uLookRef`) now comes through the undersides, gone at night with the day. The first try darkened the undersides as ambient occlusion and made it worse; it was dropped.
- **Top and drift**: a crown’s top a little lighter and warmer; a slow wave of hue and value over the ground, so a stand is not one green and no crown is split by it (not per instance: the pools re-sort their instances, and a colour keyed to the instance would jump).
- **Bark**: a darker foot, from the trunk’s own metres.
- **The far crowns** (the pools’ puffs past their models) took the manifest’s colours and ignored the tint, so a bush the tint made green stood the kit’s red on the hills at a distance (the orange blob right of the hut on `mid`). With `crowns` a puff takes its leaves’ recolour.
- **The pitch’s turf** wears the lawns’ own grass scan over its mown stripes (mid and up; the scan the ground already fetched).

Not done in code: the trees are still the kit’s low-poly models; the cards’ silhouettes and the trunks’ shapes are the GPU desktop’s (the pine and oak `gen3d` commands are in #1517’s body). At dusk the crowns stay dark against the sky, as they should. Draws and triangles: nothing drawn is added (no mesh, no texture); the counts in this run’s rows move by the walking crowd and the streaming between runs (high lawn 151 → 122, hut 96 → 92; mid hut 71 → 81, lawn 106 → 106).

### A door to Professor Sprout’s office (`claude/hogwarts-outside-9-j`)

`outside9-sprout-door.webp`, `high`, 15:00, from inside greenhouse three. A plain single door (no stone portal) in the glasshouse’s far gable, beside the Venomous Tentacula and out of its reach, faced from inside: “E Go in · Professor Sprout’s office” once the rooms lane registers the room `sprout-office`, “Locked” until then (`doors.js`’s own rule). The door is `castle/plan.js`’s `sprout-office`, its place in `rules/places.js`; tested in `doors.test.js` (in the gable, out of reach, its prompt from inside only, locked until the room is in).

### The crag’s faces, read by their own facing (`claude/hogwarts-outside-9-k`)

`outside9-crag-faces.webp`: main (`70aeb7cf`) on the left; the cliff under the boathouse stair from above, and the crag from the lake, `high`, 15:00. The streaks down the crag came from the normals, not from any one scan: the ground cells’ normals are their vertices’, averaged over a two-metre grid, so down a near-vertical face they still leaned up toward the flat above and below it, the read laid from above won there, and the triplanar rock and the paint were drawn out down the face. (Switching the top-down reads to triplanar on slopes, tried first, changed nothing for +3 % frame time, and was dropped.) On high and ultra the face’s own normal, from the position’s change across the pixel, now steers which side each scan is read from and how steep the ground counts as; the light still takes the smooth normal. The face reads as broken rock in facets. No texture read added (two derivatives the reads already take and a cross product); mid and low unchanged.

### Night on mid and low; mid’s trees where high’s are (`claude/hogwarts-outside-9-m`)

`outside9-night-mid-low.webp`, main on the left, `mid` unless said: the lawn at 23:54, 19:00 and noon; the forest’s edge at 23:54; the arrival’s path beat; and the last row `low` at 23:54 (this branch’s first try on the left, the shipped one on the right).

- **Mid at night was a daylight green lawn under a dark castle**: mid’s chain had no grade, and the grade is what turns night’s lifted exposure into moonlight. Mid now runs it (`hooks.js`’s chain: render, bloom, grade, SMAA, output), one full-screen pass. Dusk and noon do not jump.
- **Low** had the same green midnight lawn and no grade either; a pass would make low dearer, so on low the ground’s own material takes a softer moonlight by the night (`ground.js`’s `night`, an ALU mix).
- **A tree on mid that high did not have** (the arrival’s path, mid-frame before the lake): the scatter thinned mid’s grass by halving its count, which shifted every later row’s random numbers, trees included. Every tier now walks high’s numbers and keeps a share (`scatter.js`), so mid and low are subsets of high and mid’s trees are high’s (tested).
- `scripts/hogwarts-outside-shots.mjs`: the extra wait for the ground’s scans is gone, as `at=` visits load them at once again since #1538.

### Greenhouse three inside (`claude/hogwarts-outside-9-l`)

`outside9-greenhouse.webp`: main on the left; from the door, and the bench at arm’s length, `high`, 15:00. Mid and up, no draw or byte added; low as it was:

- **The pots**: terracotta each a shade of its own by where it stands, a paler rim, the body darker and greener toward its damp foot, a fine grain to the clay (they were one flat orange).
- **The plants**: each blade a pale midrib and a darker edge, two greens down the bench, the light through them from behind.
- **The benches**: the great doors’ weathered oak, so the castle timber’s grain and joints read (they were the house’s darkest, one brown).
- **The glasshouse**: its iron a painted green that takes a highlight and rusts a hand up from the ground; its glass grimy toward the sills and in soft patches, glossy where clean (`placed.js`’s `glazed`, `fine`).
- **The floor and the far doorway** (`outside9-greenhouse-floor.webp`, main on the left): the lawn’s grass blades grew up through the floor, a spiky turf between the benches; under the glass (`ground.js`’s `underGlass`, tested) the ground map now paints no grass and a packed gravel floor, darker and damp under the benches, so neither the blades nor the lawn’s scans stand there. The glasshouse model’s doorways were painted pure black, a flat hole at the gable’s middle: they are an oak door of boards now (`glazed`). Professor Sprout’s door stands beside it, and offers “Professor Sprout’s office” from inside since the rooms lane registered the room.

## Rooms, round nine (2026-12-05)

### Cloth, limewash, stone grain, worked timber (#1507)

Every pair is before (main at `70aeb7cf`) on the left, after on the right, 16:00, shot with each room's named views once the draw count held still. Console errors on entry: none, before or after.

**Cloth.** Upholstery, hangings, quilts, sheets and the high table's cloth wore the plaster scan as a nap and read as one colour; now a weave at arm's length, a crushed nap, a few creases, the pile bright at the rim (`rooms/parts/surfaces.js`).
![](rooms9-gryffindor-hearth-high.webp)
![](rooms9-gryffindor-fender-high.webp)
![](rooms9-closeups-high.webp)

**Limewash.** Plastered walls and ceilings take coats of wash, sweeps, the odd crack, smoke and scuffs.
![](rooms9-hufflepuff-helga-high.webp)
![](rooms9-hufflepuff-doors-high.webp)
![](rooms9-broomsticks-fire-high.webp)
![](rooms9-broomsticks-tables-high.webp)
![](rooms9-honeydukes-counter-high.webp)

**Stone and timber.** The staircase's dressed stone grained and its landings paved; wooden boxes chamfered.
![](rooms9-staircase-fourth-high.webp)
![](rooms9-staircase-ladies-high.webp)
![](rooms9-greathall-aisle-high.webp)

**The Great Hall's window light** brightens the flags instead of covering them.
![](rooms9-greathall-windowlight-high.webp)

**Divination**: lamps and tuffets. **Slytherin** and the **Gryffindor dormitory**: a room's lamps, not one wash. **The Ravenclaw dormitory**: pictures over the beds.
![](rooms9-divination-room-high.webp)
![](rooms9-divination-balls-high.webp)
![](rooms9-slytherin-length-high.webp)
![](rooms9-slytherin-hearth-high.webp)
![](rooms9-gryffindor-dorm-high.webp)
![](rooms9-ravenclaw-dorm-high.webp)

**Low** is as it was (every room equal or cheaper in draws and triangles):
![](rooms9-gryffindor-hearth-low.webp)
![](rooms9-divination-room-low.webp)
![](rooms9-greathall-doors-low.webp)
![](rooms9-broomsticks-tables-low.webp)

**Staff rooms**, walked after the first pass: the staff limewash carries the wash at 0.4 (the hospital wing came out blotchy at full weight); Mr Filch's ceiling on beams (mid and up); Professor Snape's lamp toned like Slytherin's; the Room of Requirement's runner in cloth; the Owlery's openings show the hour's sky (they were night's at noon).
![](rooms9-staff-hospital-ward.webp)
![](rooms9-staff-filch-office-desk.webp)
![](rooms9-staff-snape-office-desk.webp)
![](rooms9-staff-requirement-corridor.webp)
![](rooms9-staff-owlery-hedwig.webp)

Not done here: portraits' eyes (#1523), Professor Flitwick's office (#1525), Professor Sprout's office, sharper painted faces.

### The staircase's sitters watch you (#1523)

Before, Violet was the only sitter on the Grand Staircase whose eyes followed you. Now every named sitter painted with a face to you (busts, half-lengths, standing figures, the pair), the Fat Lady and three of the Entrance Hall's portraits at eye height turn their eyes toward whichever side of the frame you stand, and look ahead again once you are more than 16 m off. Hesper Quill on the first floor's east landing, from either side, before and after (high, 16:00):
![](rooms9b-eyes-quill-close.webp)
![](rooms9b-eyes-quill-wide.webp)

Cost: the named frames take two atlases instead of one (a frame shows only its own sitter, the wanderer or nobody); the hall's watchers sit in the Fat Lady's atlas, which had room. The staircase's pictures draw 8 on high and mid (6 before); low is as it was (1 draw, Violet's eyes alone). `stairPictures.test.js` turns every watcher and checks each face it shows is painted in its frame's atlas.

### Professor Flitwick's office (#1525)

Every professor was to have a room; Professor Flitwick had none. A little door at the front of the Charms classroom's west wall, in an oak frame (the panelling stops either side), opens on his office: a tall narrow room furnished for both sizes of visitor, a desk with a stack of books on his chair and library steps by shelves to the ceiling, a glass-fronted cabinet of things that misbehaved in lessons and were kept (its labels read, one a look), a shelf of small duelling cups over the door, a music stand by the window and a fire. His day keeps him there between lessons (`rules/people.js`), and the Map has it (`rules/paths.js`). Charms before and after, then the office on high and on low:
![](rooms9c-charms-door.webp)
![](rooms9c-flitwick-office.webp)
![](rooms9c-flitwick-office-tiers.webp)

The office draws 38 on high, 33 on low, 11k triangles; the Charms classroom keeps its draws (27 high, 16 low) and gains the door's few dozen triangles. Console errors on entry: none.

### Rooms 9d: the follow-up (`claude/hogwarts-rooms-9-d`)

Before is main as it stood after #1507 and #1523 (Muggle Studies: before #1507), after is this branch; high unless marked.

- **Limewash** with half the broad patches (they read as damp stains beside the Three Broomsticks' chimney and Hufflepuff's round window); sweeps, cracks and smoke kept.
![](rooms9d-limewash-broomsticks.webp)
![](rooms9d-limewash-hufflepuff.webp)
![](rooms9d-muggles.webp)
- **Ceilings:** Divination's lamp under the drape lowered (it blew a hole of light in it); the Ravenclaw dormitory's dome a canopy of midnight-blue cloth; the Gryffindor dormitory's cone boarded.
![](rooms9d-ceiling-divination.webp)
![](rooms9d-gryffindor-dorm.webp)
- **The round dormitories' pictures** hung on the wall's very face, so the stone hid their canvases and only frames showed; they hang 7 cm off it now, as every room's do.
![](rooms9d-ravenclaw-dorm.webp)
- **Ravenclaw's marble** darker and veined (it was a white block in the firelight), and a view of the hearth to shoot it from.
![](rooms9d-ravenclaw-hearth.webp)
- **Low:** a room on low, which lights no lamps, has at least 1.1 of fill (the Gryffindor common room was all but black); no lights, no draws.
![](rooms9d-low-gryffindor.webp)
![](rooms9d-low-hufflepuff.webp)
![](rooms9d-flitwick-low.webp)
- **Charms:** the office door in boards of two oaks with iron straps and a ring; the wainscot's broken caps were the panelling's second row of panels given a negative height in a wainscot under 2.2 m (most of the staff rooms): a low wainscot has one row now.
![](rooms9d-charms-door.webp)
- **Professor Flitwick's cabinet:** a teapot with its blue band, a furled umbrella, a mantel clock and a feather on its stand, each legible through the glass.
![](rooms9d-flitwick-cabinet.webp)

Low is equal or cheaper in every room; high inside its budgets.

### Rooms 9e: Professor Sprout's office (`claude/hogwarts-rooms-9-e`)

Through the door the outside lane puts in greenhouse three's far gable (room `sprout-office`): a low warm room of earthen plaster and flags, a potting bench under a glazed opening into the glasshouse, pots and seed trays, a chest of seed drawers whose labels can be read, pressed specimens framed, herbs drying from the beams, an iron stove with a copper kettle, a patched hat on a peg, muddy boots and footprints from the door. Her evenings are spent there (`rules/people.js`); the Map has it (`rules/paths.js`). 38 draws on high, 35 on low, 9k triangles; no console errors.
![](rooms9e-sprout-office.webp)
![](rooms9e-sprout-details.webp)

### Rooms 9f: the door's cover for shader links (`claude/hogwarts-rooms-9-f`)

Going through a door linked a room's shader programs in the frames you then saw (the hitch at every door): three links a program the first time a mesh is drawn, and the runtime cannot link them ahead in this version. `rooms/host.js` now holds a black veil over the eye while the room is drawn for real and the eye turns through it a quarter at a time (and, for a room that brings things in late, the Great Hall, waits for them to a cap and turns again); the veil lifts when two frames running come in inside budget, or at a cap (1.5 s and ten frames), and fades. Measured with a copy of the figures lane's `links` probe that also counts the links inside a visible frame after the veil lifts (software GL in this container, so the frame times compare only with each other):

| room | tier | links in all, main → this | linked in a visible frame after the room shows, main → this | longest frame after, ms, main → this |
| --- | --- | --- | --- | --- |
| Great Hall | high | 46 → 60 | 36 → 14 | 2,533 → 2,731 |
| Gryffindor common room | high | 50 → 47 | 36 → 2 | 2,546 → 1,384 |
| Professor McGonagall's office | high | 29 → 31 | 17 → 0 | 904 → 779 |
| Great Hall | low | 53 → 54 | 50 → 14 | 698 → 418 |
| Gryffindor common room | low | 24 → 25 | 21 → 0 | 676 → 95 |
| Professor McGonagall's office | low | 16 → 19 | 13 → 0 | 312 → 68 |

What is left in the Great Hall links over the six seconds after the veil, one or two at a time, mostly not the figures': small programs in pairs that recur, a material put on again (the look's once-a-second adoption of what arrives, likely) or a variant switching. Not chased here.

### Rooms 9g: the Great Hall's plates on mid (`claude/hogwarts-rooms-9-g`)

At a seat's height on mid every place's plate was a flat disc of mirror gold showing the night through the windows: a dark blue oval. Now a dish with a rim and a well, in a burnished gold lit by the candles (mid and up; low keeps its disc). The near benches and tables hold at this distance. +35k triangles on mid (the hall at about 700k of 800k), no draws. Before and after, mid, 19:00, from a seat:
![](rooms9g-feast-plates-mid.webp)

## Rooms, round ten

### Portrait faces at arm's length (`claude/hogwarts-rooms-10`)

The painted sitters' faces (`rooms/paintings/heads.js`) were broad dabs that went soft at arm's length: an iris one ellipse, a brow one stroke, the hair a few sweeps. They take finer strokes now in the same cells: fibres in the iris and a darker ring round it, a second small catchlight, lashes along the upper lid, the brow in short hairs, a glaze of shadow under each brow and along the jaw, a light on the cheekbone, the mouth's corners and the groove above the lip, and fine strands through the hair. The canvas keeps its weave, and its varnish is glossier in patches (`paintings/index.js`, a roughness that varies over the picture), so the highlight on a portrait moves as you walk past it. No atlas is larger.

Hesper Quill (first floor's east landing) and the Fat Lady, before (main at `486495d4f`) on the left, after on the right, high above mid, 16:00, at 1.5 m and 4 m; then each face cropped from the 1.5 m shots (before, after on high; before, after on mid):
![](rooms10-faces-quill-15m.webp)
![](rooms10-faces-quill-4m.webp)
![](rooms10-faces-quill-close.webp)
![](rooms10-faces-fatlady-15m.webp)
![](rooms10-faces-fatlady-4m.webp)
![](rooms10-faces-fatlady-close.webp)

Cost: painting eight portraits takes 1,065 ms in the worker instead of 992 ms (512 px cells), off the main thread. Draws and triangles unchanged (staircase 61 draws, 228k triangles, high and mid). Low as it was. Console errors: none.

The Fat Lady's corridor is dim at 16:00, so her face reads less at 1.5 m than Quill's; her lighting is not changed here.

### The shops' window panes and the Fat Lady's light (`claude/hogwarts-rooms-10-b`)

**The panes.** The short list of rooms whose glass was one flat colour or a flat painting: the Hogsmeade shops (Honeydukes, the Three Broomsticks, the Hog's Head, the Shrieking Shack: one flat glow colour), Professor Sprout's office (a painting of green clouds) and Hufflepuff's round windows (a painting of grass). On mid and up the shops' panes now draw the street beyond along the ray from your eye (`rooms/parts/pane.js`, new), so it moves against the frame as you walk past: across the street, roofs of different heights with a darker band of slates, their walls, lit windows at dusk and after, the setts below, through old glass that wavers a little, with the room's warm light caught where you see the pane slantwise; the Hog's Head's grime dims and browns it. Low keeps the old glass. Before (main) on the left, after on the right, high, 16:00:
![](rooms10-panes-honeydukes-window.webp)
![](rooms10-panes-broomsticks-door.webp)
![](rooms10-panes-hogshead-window.webp)

Draws and triangles unchanged in every shop, high and low. Console errors: none.

Professor Sprout's office and Hufflepuff's round windows were tried the same way (a glasshouse's leaves under its glazing bars; a lawn at the glass) and read worse than their paintings: soft green blobs that were no glasshouse, and grass paler than the painting's with its dandelions gone. They are as they were.

**The Fat Lady's light.** She hangs at the top of the staircase where no landing's lamp reached her, only the cressets' painted wash, so she was barely visible at 1.5 m on high and close to black on mid. Mid and up, a warm lamp now lights her from high and out from the wall (toned as the landings' lamps, flickering with them; placed so the varnish's shine falls below the eye). Low lights no lamps: her canvas glows a little of its own instead (a picture's `glow` in `paintings/index.js`, carried only by an atlas that holds one). Before on the left, high, mid, low from the top, at 1.5 m and 4 m:
![](rooms10-fatlady-15m.webp)
![](rooms10-fatlady-4m.webp)

Draws unchanged (staircase 61 high and mid, 47 low). The other house doors were looked at on all three tiers: the Slytherin wall and Hufflepuff's barrels read on high and mid; the eagle knocker's door reads on high and is dimmer but legible on mid; on low each is as dim as the rest of low. Not changed.

### Rooms 10c: a room's programs linked before it is shown (`claude/hogwarts-rooms-10-c`)

The runtime can now link ahead where the frame draws (`gfx.compile`, #1604). `rooms/host.js` uses it behind the door's veil: once the veil is up and before any frame of the room is turned through, the room is compiled from where you stand, four quarters of the eye at a wide 100° each, with the world's own camera and the whole scene as the root. Three keys a program by the scene's lights and the camera, so a clone or the room's group alone would link other programs. The eye is put back before each wait, so the frames drawn meanwhile draw from the real eye. With that, the veil is a short safety net for what arrives late: one frame a quarter, and a 600 ms cap instead of 1,500. A room with a `ready` (the Great Hall's figures) is compiled again once it settles. Without `gfx.compile` the cover is as it was. The stuck-hold tests are kept; two tests are new (the four compiles, the camera handed in and given back, the veil up; a compile that fails still lifts the veil).

Measured with `LINKS=room:<id> node scripts/hogwarts-figure-shots.mjs links` (20 s settle), programs linked inside a frame's drawing, before → after:

| room | tier | in a frame, before → after | links in all |
| --- | --- | --- | --- |
| Great Hall | high | 56 → 17 | 64 → 78 |
| Gryffindor common room | high | 40 → 8 | 52 → 55 |
| Professor McGonagall's office | high | 22 → 6 | 31 → 32 |
| Great Hall | low | 59 → 24 | 59 → 68 |
| Gryffindor common room | low | 25 → 8 | 25 → 26 |
| Professor McGonagall's office | low | 19 → 3 | 19 → 19 |

None wasted on high (a link made twice); 2 → 4 on the Great Hall's low. Where the Great Hall's 17 fall (`WHERE=1`): most in a single-target pass that is not the scene's (`rt:1x4`, no MRT), a few in figures that arrive after the room is shown. The compile on the scene pass does not reach those; they are the figures lane's. Measured in this container's software renderer while other work ran, so the times (the room shown 0.1–0.3 s later on low, the longest frame) are rough; the owner's machine will say more.

### Rooms 10d: the Great Hall's colours (`claude/hogwarts-rooms-10-d`)

At the feast the hall was one warm amber: the stone, the flags, the tables and the faces all the same orange-brown, the banners the only other colour. The warm is meant to be the candles' light, not the stone's paint. Now, mid and up (`rooms/greatHall.js`):

- The hall's stone its own grey: the ashlar, the dressed stone and the flags' beige cooled in this room's kit alone (`kit.tune(name, fn)`, new: a material and its square twin after the build).
- The candles' fill from above paler and less orange, and the bounce off the flags a cool grey instead of brown.
- The look's shade in the hall a cool dark instead of the rooms' warm brown.
- By night a little cool moonlight from the east windows' side; the sun by day, as before.

The cressets' wash, the fires and the candles stay as warm as they were, so the warmth is where the light is. Low keeps its own fill, the flags' bounce greyed a little. Before on the left, high above mid, 20:00 at the feast, from the doors and from a seat at Gryffindor's table:
![](rooms10-hall-colour-doors.webp)
![](rooms10-hall-colour-seat.webp)

Draws and triangles unchanged (from the doors 106 high, 104 mid, 88 low). Console errors: none. The common rooms are next only if their pictures show the same monotone.

### Rooms 10e: the owls and the busts are models (`claude/hogwarts-rooms-10-e`)

The outside lane's two models (#1629, `world/heroes.js`'s `owl` and `bust`) in place of the shapes drawn in code:

- **The Owlery** (`rooms/owlery.js`): one owl stood on every perch at once, a draw for the lot (`rooms/parts/model.js`, new: a model instanced at many places, a colour a place), recoloured per owl, tawny darker and redder, barn paler; a little over life size so they read from the floor. Hedwig is the same owl drawn white (the plumage's brightness as white, its darker flecks a soft grey). Each owl turns to keep you in sight, a snap at a time, one owl a frame. The drawn owls stand in until the model is in, and where it fails to load; the door's cover waits for it (the room's `ready`).
- **The library's busts** (`rooms/dressing/bust.js`'s `busts`): the long-bearded scholar in marble on his fluted pedestal, both either side of the way in, one draw. Low has none, as before.

Before on the left, the white owl at arm's length and the ledges from the floor (high above low), then a bust at arm's length and the two across the library (high), 14:00:
![](rooms10-owl-close.webp)
![](rooms10-owlery.webp)
![](rooms10-bust-close.webp)
![](rooms10-bust-room.webp)

Cost: the Owlery draws 26 on high instead of 27, and 237k triangles instead of 55k (47 owls of 4,000); on low 25 draws instead of 26, and 53k triangles instead of 32k (the light cut, 1,400 an owl). The library draws 29 instead of 32 on high, 243k triangles instead of 235k; low as it was. Within a room's 300 draws and 800k triangles. Console errors: none.

### Rooms 10f: two common rooms' warm as light (`claude/hogwarts-rooms-10-f`)

The four common rooms at 20:00 on high: Ravenclaw (blue chairs, a starry dome) and Slytherin (green lamps and lake light) have colours of their own; Hufflepuff read as one amber, plaster and stone and floor, and Gryffindor's stone leaned orange behind its reds. In those two the lights are now toned toward white (Hufflepuff half way, from none; Gryffindor 0.45, from 0.35: `warmToward`, the room's `light.tone`), Hufflepuff's hearth lamp a little lower, and the bounce and the look's shade an earthen grey instead of brown. Hufflepuff stays warm and earthy where its lamps and hearth are. Before on the left, high above mid:
![](rooms10-colour-gryffindor.webp)
![](rooms10-colour-hufflepuff-room.webp)
![](rooms10-colour-hufflepuff-hearth.webp)

Draws and triangles unchanged (Gryffindor 62 and 62k, Hufflepuff 52 and 56k, high and mid). Console errors: none.

### The forest path’s lanterns (`claude/hogwarts-outside-9-i`)

`outside9-lantern-head.webp`: main on the left, a lantern at arm’s length at noon and at 19:36, and the path from 10 m, `high`. The lanterns’ panes took the castle windows’ glass, whose quarries one window in three stain jewel-coloured by its threshold, so lanterns stood in pastel pink and blue; and the head was two plates with glass between, a box. Now an iron post at each corner makes the head a cage, the panes sit on thresholds the glass never stains (`plainLit`, tested) in a smoky tone (amber and dull by day, the candle’s warmth at dusk unchanged), and the post’s foot is a shade darker where it stands in the wet. Eight boxes a lantern more (a few hundred triangles over the path), no draw.


## Outside, round ten (`claude/hogwarts-outside-10`, `-b`, `-d` … `-g`, 2026-12-05)

### The forest's lantern posts, and a broom under the forest's crowns

![The first lantern post past the forest's edge, before (left) and after (right): at arm's length, its foot, at dusk, and from six metres](outside10-lantern-post.webp)

At arm's length a lantern post was a flat red-brown slab. Each post is now squared oak with its four arrises chamfered: the chamfers are worn paler, so a highlight runs down each edge, and a low pyramid cap sheds the rain. The oak is a weathered dull brown rather than the house's indoor red, and its wet foot is darker (`world/grounds/forest.js`, `post`). A plain grey came out lavender under the forest's blue light, so the brown is kept warm. Each post (with its foot) is 28 triangles more than the two boxes it was. The frame at arm's length draws 560 more triangles (of 1.24 M), with the same 92 draws.

Mounting a broom deep in the forest used to lift the rider to the top of the canopy, because the forest's crowns counted as a floor at any height. They now follow the lone trees' rule (`play/air.js`): they are a floor only to a rider up in them or over them, and under them the trunks are the solids. A mount, which gives no height, reads from where the walker stands. The flight now asks whether the crowns are no place to land at the rider's own height (`rules/flight.js` passes it), so the forest floor under the crowns is a place to land. Tested in `play/air.test.js` (it fails without the fix).

### The stone circle's stones (Meshy)

![The circle on high (top) and mid (bottom), before (left) and after (right)](outside10-stones.webp)

The circle's stones were a scan of a real stone, drawn bare and painted with the cliff's rock. They are now a weathered granite stone of the grounds' own, made with Meshy from words (the prompt is in `scripts/meshy-hogwarts.mjs`). It wears its own paint, lichen and moss on its shaded side, and its foot is rounded where it meets the turf (`world/heroes.js`): 4,000 / 1,200 triangles, as before, 0.3 MB. The scan's credit is gone, and the stone is credited as the other Meshy models are. On high the circle is 85–108 draws and 0.99–1.06 M triangles, from 88 and 0.99 M.

Meshy credits this round: 90 from MESHY_API_KEY (191 → 101), 30 each for the stone, a Scots pine and a broad old oak. MESHY_API_KEY_ACC_2 is on Meshy's free plan, which no longer creates tasks, so the owl and the bust were not made. The two trees are not on the grounds: at arm's length the oak's leaf clumps were large flat polygons, worse than the kit's cards, and on the open lawn the pine's tall bare trunk stood a pole in the view of the castle. They wait in the draft #1609 (their cut, `scripts/hogwarts-trees.mjs`, and the pictures), for a tree the owner's GPU job makes.

### The ground's cover drawn to a stone's throw (the moor view over budget)

![Before (left) and after (right): the moor towards the forest on high and mid, the lawn and the forest's edge on high](outside10-cover-reach.webp)

Looking over the moor towards the forest from [76, -546] was 1.81 M triangles on high, over the outdoor budget of 1.4 M. A count by pool put the weight on the knee-high cover: the moor's heather (`Bush_Common`, about 390 k over its three levels), the lawn's tussocks' far stand-ins (132 k), the moor's wispy grass (about 100 k) and the ferns (about 120 k). All of it was drawn by the pools' own bands, the whole model to 70 m on high, the LOD1 to 220 and the far stand-ins to 440. The cover (every `grass` kind and the moor's heather, `cover: true`) now has a reach and bands of its own (`REACH.cover`, `BANDS.cover` in `world/scatter.js`). On high that is the whole model to 30 m, the LOD1 to 90 and nothing past 140, shrinking away toward the reach as the forest's pines do; mid and low are nearer still. Past the reach, the ground's own colour carries it, and the pictures show no change.

| pose | tier | draws before → after | triangles before → after |
|---|---|---|---|
| the moor towards the forest | high | 85 → 79 | 1.81 M → 1.04 M |
| the moor towards the forest | mid | 79 → 71 | 1.04 M → 0.70 M |
| the lawn | high | 121 → 108 | 1.18 M → 0.89 M |
| the lawn | mid | 115 → 113 | 0.65 M → 0.61 M |
| the forest's edge | high | 102 → 94 | 1.31 M → 0.87 M |
| the forest's edge | mid | 73 → 69 | 0.60 M → 0.49 M |

### An owl and a marble bust for the rooms lane (Meshy)

![The owl and the bust as Meshy made them (its own previews)](outside10-owl-bust.webp)

Two models made with Meshy from words for the rooms lane, which places them: a perched owl (`public/models/hogwarts/props/owl.glb`, 4,000 triangles, and `owl.lo.glb`, 1,400; 0.42 m tall, one model the owlery recolours per owl) and a white marble bust of an invented elderly scholar on a fluted pedestal (`public/models/hogwarts/props/bust.glb`, 6,000 triangles, and `bust.lo.glb`, 2,000; 1.75 m). They are listed in `world/heroes.js`, cut by `scripts/hogwarts-models.mjs` and credited in `public/games/credits.json`. Each is an original design; neither was remade. 30 credits each, from MESHY_API_KEY (101 → 41): this round's Meshy spend came to 150 in all.

### The grounds' colours: the lake at night, the lawn by day, Hogsmeade's street

From the owner's ask to improve the world's colours (the cast session's audit). The arrival's grade and the station are the cast session's, and are untouched.

![High, before (left) and after (right): the lake under the castle at night, the castle across the water at night, the lawn, the lawn wide, Hogsmeade's street](outside10-colours-high.webp)

![The same on mid](outside10-colours-mid.webp)

- **The lake** (`world/lake.js`): the deep is now a dark green-blue rather than black, and at night it is lit at no less than the dark's own lift, so the boats do not float on a hole. The mirror gives a light back whole and in its own colour, so a lit window or a lantern is a warm streak down the water.
- **The lawn by day** (`world/ground.js`): drier patches gone to straw and wetter, darker, bluer ones, by a noise some sixty metres across; the turf along a worn way trodden paler. A first pass swung the whole lawn olive, like a drought; the straw is now only an accent in the driest patches, and a castle's kept lawn is green again (the pair below, high then mid, the lawn, wide, and at dusk).

![The lawn, before (left) and after (right): high (top three) and mid (bottom three), by day, wide and at dusk](outside10-lawn-pair.webp)
- **The castle and the sky:** the castle's stone is a shade warmer, a sandstone-tinted grey (`castle/materials.js`). The day's sky is a deeper blue, and the zenith comes down nearer the horizon (`world/sky.js`). The haze is the clock's (`rules/clock.js`, shared with the arrival), so it is left as it was.
- **Hogsmeade's street** (`hogsmeade/light.js`, `hogsmeade/materials.js`): the night is warmer low down (the horizon, the glow, the fog and the street's bounce light), the setts warmer and wet under the lamps, the slates a grey-brown, the plaster a touch less pale.

The lawn and the street changed the most. The lake at night changed the least: a little greener and its lights a little stronger, but still a dark lake under a dark sky. On mid it has no mirror, so it shows no lights at all, and giving it one is a larger job. The draws and triangles are unchanged within the streaming's own swing (on high, the lawn 117–128 draws and 1.13–1.16 M triangles; the lake 113–120 and 0.78–0.98 M).
