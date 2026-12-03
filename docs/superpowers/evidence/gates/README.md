# The gate and the portal, drawn again. Evidence

The Star Wars hyperspace gate and the Rick and Morty portal on the universe map, before and after their redesign on 3 December 2026 (the owner’s “redesign the Star Wars gate and Rick and Morty’s, much better”, then “make the Star Wars gate more Star Wars”, then “the Star Wars one looks weird, make it better; improve Rick and Morty’s even more”: the after shots are of that last round). What was built is in `docs/superpowers/HANDOFF-universe.md`, “The gate and the portal, drawn again”.

## How

- The dev server (`npx vite --port 5199 --host 127.0.0.1`), headless Chromium in software GL, 1280 × 720 at one pixel a pixel, the `high` tier, the Falcon.
- Each view puts the camera a number of radii from the thing, so far round it and so far up, holds the map still with a pose, turns the grain off and draws nine frames. The gate’s views are taken from the home side, which its front faces; “side” is 72° round from square on. The before shots are `main` at `e510dc35` at the same views.
- Every picture was a PNG, made a JPEG at 80 (`convert <png> -quality 80 <jpg>`). Every one is under 1 MB.
- The numbers are the renderer’s own for the whole frame (`renderer.info.render`), so they count everything in view, the traffic included, which differs from run to run.

## The gate

| view | before | after |
| --- | --- | --- |
| far, 6 radii | ![](before/gate-far.jpg) | ![](after/gate-far.jpg) |
| mid, 2.5 radii | ![](before/gate-mid.jpg) | ![](after/gate-mid.jpg) |
| near, 1.3 radii | ![](before/gate-near.jpg) | ![](after/gate-near.jpg) |
| side, 2.8 radii | ![](before/gate-side.jpg) | ![](after/gate-side.jpg) |

| view | draw calls before | after | triangles before | after |
| --- | --: | --: | --: | --: |
| far | 48 | 54 | 49,763 | 98,140 |
| mid | 69 | 74 | 82,264 | 116,570 |
| near | 60 | 51 | 81,462 | 83,725 |
| side | 73 | 82 | 94,400 | 120,320 |

The gate itself is 19 draws and 24,432 triangles (12,764 on a small device), 14 and 24,332 of them the station (12,712 small), counted from its own meshes.

## The portal

| view | before | after |
| --- | --- | --- |
| the Curve Rift, far, 9 radii | ![](before/rift-far.jpg) | ![](after/rift-far.jpg) |
| mid, 3.6 radii | ![](before/rift-mid.jpg) | ![](after/rift-mid.jpg) |
| near, 1.6 radii | ![](before/rift-near.jpg) | ![](after/rift-near.jpg) |
| its far end, 5 radii | ![](before/back-mid.jpg) | ![](after/back-mid.jpg) |

| view | draw calls before | after |
| --- | --: | --: |
| far | 39 | 39 |
| mid | 38 | 38 |
| near | 36 | 37 |
| its far end | 61 | 75 |

A portal is three draws, as it was: its haze, its gobs of goo (one instanced mesh, 46 of them, 18 on a small device) and its face. The far end’s fourteen more, and the near view’s one, are the traffic in view.

## Checks

`npm run lint`, `npm test`, `npm run build` and `node scripts/health.mjs --check --skip build` all pass; `glsl-sites` fell from 610 to 608.
