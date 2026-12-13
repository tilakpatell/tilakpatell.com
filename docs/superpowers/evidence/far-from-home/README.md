# Far from home: what a long jump costs, and what the ship and sky look like out there

2026-12-09, `claude/serene-clarke-f0027p`, measured on `main` at `b0feace2`, before the sharp sky (#1826) landed ([the design](../../specs/2026-12-09-docks-stations-and-far-space-design.md), part A). The owner: “When i juped really far from home the game got really laggy and background got weird etc.”

## How it was measured

Five probes, each a Playwright script against the dev server (`vite` from the repository root), Chromium from `scripts/lib/chromium.mjs` with its frame cap on, 1280 × 800 at device scale 1, `?quality=mid#/universe`, the X-wing, the intro skipped. Each one teleported the parked ship along x with `__universeDebug.teleport(x, 0, 0)` to 61,000, a million, ten million, thirty million and a hundred million units, and read the page at home, in the first seconds after the drop (“arrival”) and once settled. The scripts were one-offs and are not kept: lane 1 folds them into `scripts/far-check.mjs`.

This container has no GPU. It draws with SwiftShader, about a quarter of a second a frame, so **its frame times say nothing about a real chip**. What it does show is what the page does each frame (the main thread’s share, timed per `requestAnimationFrame` callback, from `scripts/lib/perf-recorder.mjs`), what is sent to the GPU (buffer and texture uploads, wrapped calls), what the workers send back, and what the picture looks like.

| probe | what it read |
| --- | --- |
| 1 | frame times, long tasks, worker messages, the renderer’s calls and triangles, heap, scene objects; a screenshot at each place |
| 2 | per frame: the page’s own ms, GL calls, program links, texture and buffer uploads, draws; the worst frames and the long animation frames’ scripts; at home at rest, home boosting, the 1e7 and 3e7 arrivals, rest and boosting |
| 3 | buffer uploads by call site; the ship’s meshes, their materials and world matrices, and which renderer draws them |
| 4 | the camera’s near and far planes, depth bits, log and reversed depth; which attributes are marked changed between frames, by mesh |
| 5 | the runtime’s quality level, scale and pixel ratio, the canvas and drawing-buffer size, at home and at 1e7, then again after `__RUNTIME__.quality.reset()` and `hold()` |

## The jump: probe 1

| where | frames | worst frame (ms) | long tasks (worst, ms) | worker messages | calls | heap (MB) | programs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home | 42 | 583 | 390 | 16 | 101 | 257 | 212 |
| 61,000, arrival | 68 | 550 | 389 | 16 | 38 | 266 | 212 |
| 1e6, arrival | 84 | 1,867 | 1,486 | 31 | 38 | 249 | 212 |
| 1e6, settled | 103 | 500 | 258 | 1 | 38 | 227 | 212 |
| 1e7, arrival | 128 | 1,817 | 1,544 | 32 | 26 | 237 | 213 |
| 1e7, settled | 161 | 400 | 179 | 0 | 26 | 250 | 213 |
| 3e7, arrival | 146 | 533 | 434 | 32 | 26 | 288 | 214 |
| 3e7, settled | 165 | 517 | 155 | 1 | 26 | 321 | 214 |
| 1e8, arrival | 128 | 1,383 | 1,394 | 44 | 25 | 356 | 220 |
| 1e8, settled | 153 | 683 | 171 | 0 | 25 | 382 | 220 |

Every long jump lands with one frame of 1.4 to 1.9 s. Programs go on being compiled after the drop (212 at home, 220 a hundred million out), and the heap rose from 257 to 382 MB over the five jumps (the run on today’s `main`, below, went from 229 to 247 MB, so that is not a leak this shows).

## The arrival, frame by frame: probe 2

The page’s own work (median, 95th, worst) and the worst frames:

| | page ms p50 / p95 / max | worker answers (n, ms) | worst frames: page ms, buffers MB, texture MB, draws |
| --- | --- | --- | --- |
| home, at rest | 18 / 22 / 25 | 14, 0 | 22 ms, 2.6 MB, 0.3 MB, 103 |
| home, boosting | 18 / 25 / 30 | 1, 0 | 30 ms, 2.6 MB, 0.3 MB, 102 |
| 1e7, arrival | 15 / 45 / 108 | 33, 77 | 45 ms, 1.4 MB, **3 MB** (a GPU-only frame of 1.5 s, the old sky and the new both drawn); then **108 ms, 26.3 MB**, 8 textures, a program linked; then 35 and 23 ms |
| 1e7, at rest | 8 / 17 / 22 | 0, 0 | 22 ms, 2.6 MB, 37 draws |
| 1e7, boosting | 0 / 18 / 21 | 0, 0 | one frame of 0.8 s with a 3.3 MB texture (the sky’s band made again where the ship now is) |
| 3e7, arrival | 8 / 23 / 76 | 33, 99 | 39 ms with **47.3 MB**; 76 ms with **26.2 MB** and two programs linked; one worker answer of 23 ms (`key, sector, stars`) |
| 3e7, boosting | 8 / 17 / 22 | 0, 0 | nothing over 22 ms |

Once there it is no slower than home; the cost is all in the first seconds.

## What is re-sent every frame: probes 3 and 4

Probe 3, buffer uploads at rest, all from `renderer.render`: 55 MB over 21 frames at home (2.6 MB a frame, 13 calls), 105 MB over 79 frames at 1e7 (1.3 MB a frame). Probe 4 named them, in the frames between two reads at home (10 frames):

| attribute | KB | times marked changed |
| --- | --- | --- |
| `far-stars.position`, `.aColor`, `.aLight` | 314 each | 20 |
| `far-stars.aK`, `.aBright` | 105 each | 20 |
| `far-stars.aSize`, `.aFocus`, `.aR` | 105 each | 10 |
| `engines.instanceMatrix`, `exhausts.instanceMatrix` | 16 each | 10 |
| `nebula-clouds<nebulae.aSeed` | 6 | 10 |
| `glow.color` | 8 | 7 |

The far stars (`src/components/universe/farStars.js`, its `range()` near line 441) are nearly all of it, home or far.

## The ship and the planes: probes 3, 4 and 5

- **The ship** is nine meshes, `MeshStandardMaterial`, on the classic WebGL renderer, no `onBeforeCompile`. Outside the draw their world matrices hold the far position (1e7); in the draw `relative.js` moves the map round the camera, and the classic renderer multiplies the matrices in doubles.
- **The planes** are the same at every distance: near 0.06, far 45,000 (a ratio of 750,000), 24-bit depth, no log or reversed depth.
- **The quality level** in this container is at its floor from the first frame, home included: level 4, scale 0.5, ratio 0.5, pixel ratio 1, canvas and buffer 1280 × 800. After `reset()` and `hold()` ten million out it went to level 0, scale 1, and the ship looked as it had.

`ship-by-distance.jpg`: the ship close up at a million, ten million and a hundred million. Its outline, panels and stripes are the same in all three. The stair-steps are the half-size drawing, and they are there at home too. What changes is its colour: at ten million the canopy is pale and the hull green-grey, at a hundred million the edges are peach. Its light is the nearest star’s, leaning to the colour of the space round it (`lighting.js`’s `lightAt`, `sky/place.js`’s `spaceLightAt`).

`sky-by-distance.jpg`: home, a million, ten million and a hundred million. At home the star, the planets and the band; at a million the band and the near stars; at ten million, out between galaxies, a few smudged galaxies, a grey rock and a green-blue cloud of gas, and the HUD offering only “Jump”; at a hundred million another galaxy, a world (Aiveeqi) and a station (the Krokirkxa Exchange) in view and stars round them, but no band.

## Again on today’s `main`

The same day the sky was made sharp at the pixel (#1826, `sky/fine.js`, `shaders.js`), so probes 1 and 2 were run again on this branch with it merged (`541aa18e`). The same picture:

| | then (`b0feace2`) | today (`541aa18e`) |
| --- | --- | --- |
| worst frame of each arrival: 1e6, 1e7, 1e8 (ms) | 1,867, 1,817, 1,383 | 683, 1,750, 1,417 (1e6’s long task still 1,495) |
| 1e7 arrival: the GPU-only frame | 1.5 s, 3 MB texture, 76 draws | 1.7 s, 3 MB texture, 76 draws |
| 1e7 arrival: the burst after it | 108 ms page work, 26.3 MB | 91 ms page work, 26.3 MB |
| 3e7 arrival: the bursts | 47.3 and 26.2 MB | 46.6, 26.9 and 22.9 MB |
| worker answers over an arrival (1e7, 3e7) | 33, 33 | 33, 32 |
| uploaded each idle frame, home and 1e7 | 2.6 MB | 2.6 MB |
| programs, home to 1e8 | 212 to 220 | 212 to 220 |

The sky out there looks as it did: at ten million the smudged galaxies, the rock and the green-blue gas; at a hundred million another galaxy’s stars and Aiveeqi.

## What this does not show

- Frame times on a real chip. The hitch’s share between GPU and page is read from the uploads and the page’s own ms, not timed on a GPU.
- Whether a real chip’s pace watchdog steps the quality down after the arrival’s long frames. Here it was at the floor already, so a step down could not be seen. Lane 1 reads it on a laptop and a supported tablet first.
- Touch: the probes drove the page with the dev hooks, not with the stick.
