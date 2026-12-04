# The gate and the portal, drawn again. Evidence

The Star Wars hyperspace gate and the Rick and Morty portal on the universe map, before and after their redesign on 3 December 2026. The owner’s words, in order: “redesign the Star Wars gate and Rick and Morty’s, much better”; “make the Star Wars gate more Star Wars”; then, of the ring station that answered that, “the weird disc doesn’t look good, rather have Star Destroyers; I like the portal look but make it look amazing”, “have objects and ships and on-theme stuff coming out” and “if you go near that sector weird stuff and dialogue happens”. The after shots are of that last round. What was built is in `docs/superpowers/HANDOFF-universe.md`, “The gate and the portal, drawn again”.

## How

- The dev server (`npx vite --port 5199 --host 127.0.0.1`), headless Chromium in software GL, 1280 × 720 at one pixel a pixel, the `high` tier, the Falcon.
- Each view puts the camera a number of radii from the thing, so far round it and so far up, holds the map still with a pose, turns the grain off and draws nine frames. The gate’s views are taken from the home side, which its front faces; “side” is 72° round from square on. The before shots are `main` at `e510dc35` at the same views.
- The two “what comes out” pictures are Rick’s cruiser held nine radii off the portal for fifty seconds, a frame kept every few.
- Every picture was a PNG, made a JPEG at 80 (`convert <png> -quality 80 <jpg>`). Every one is under 1 MB.
- The numbers are the renderer’s own for the whole frame (`renderer.info.render`), so they count everything in view, the traffic included, which differs from run to run.

## The gate

| view | before | after |
| --- | --- | --- |
| far, 6 radii | ![](before/gate-far.jpg) | ![](after/gate-far.jpg) |
| mid, 2.5 radii | ![](before/gate-mid.jpg) | ![](after/gate-mid.jpg) |
| near, 1.3 radii | ![](before/gate-near.jpg) | ![](after/gate-near.jpg) |
| side, 2.8 radii | ![](before/gate-side.jpg) | ![](after/gate-side.jpg) |

The far shot caught the picket’s hail on the comms (the Falcon’s).

| view | draw calls before | after | triangles before | after |
| --- | --: | --: | --: | --: |
| far | 48 | 39 | 49,763 | 59,729 |
| mid | 69 | 50 | 82,264 | 115,091 |
| near | 60 | 52 | 81,462 | 125,106 |
| side | 73 | 67 | 94,400 | 148,919 |

Draw calls fall at every view; triangles rise, and that is the fleet. Counted from its own meshes: the gate (stars, systems’ marks, gas, mouth, light) is 5 draws and 100 triangles (52 on a small device). The fleet is 11 draws however many ships: 10 for the Star Destroyer’s parts, instanced, and 1 for the light a ship comes out as. Its triangles are 9,211 a ship: 46,055 for the five on station (27,633 for the three a small device keeps), and 9,211 more for each ship out of the mouth while it is there (up to three; one on a small device). Before, the place had two Star Destroyers of the same model (18,422 triangles) in 20 draws.

## The portal

| view | before | after |
| --- | --- | --- |
| the Curve Rift, far, 9 radii | ![](before/rift-far.jpg) | ![](after/rift-far.jpg) |
| mid, 3.6 radii | ![](before/rift-mid.jpg) | ![](after/rift-mid.jpg) |
| near, 1.6 radii | ![](before/rift-near.jpg) | ![](after/rift-near.jpg) |
| its far end, 5 radii | ![](before/back-mid.jpg) | ![](after/back-mid.jpg) |

What comes out of it, from Rick’s cruiser (9 radii off; 50 and 51 draw calls, 249,614 and 251,026 triangles, the Rick and Morty sector’s standing ships among them):

| | |
| --- | --- |
| ![](after/rift-spill.jpg) | ![](after/rift-spill-2.jpg) |

| view | draw calls before | after |
| --- | --: | --: |
| far | 39 | 45 |
| mid | 38 | 42 |
| near | 36 | 38 |
| its far end | 61 | 61 |

A portal is three draws, as it was: its haze, its gobs of goo (one instanced mesh, 46 of them, 18 on a small device) and its face. The Curve Rift’s extra calls are what is coming out of it: a draw a thing (six at once at most, three on a small device, and three more in a rush that an oddity asks for) and one ship of the fleet’s at a time (four draws or fewer). A thing is 108 to 532 triangles, its outline included. None of it is built or drawn till the camera is within 9,000 units of the portal, and nothing comes out of the far end.

The “after” pictures and numbers are the second taking (2026-12-03, later the same day): the owner had the war’s front and the first-flight hint taken off the map, and the first taking showed both (the hint in every view, the front’s amber glow and name over the portal from Rick’s cruiser, where its battle was 15 to 19 more draw calls). The “before” pictures still show the hint, as the map then did. The numbers move a little with the moment a view is taken at: the side view caught a ship coming out of the gate’s mouth (its light, and what was in sight behind it), where the first taking’s 54 did not.

## Near the gates

Flown in the real scene with Rick’s cruiser: at the hyperspace gate the picket hailed and Rick and Morty answered (“My business is none of yours. That’s my business.” “Rick, they’ve got, like, five of those things.”); at the portal the rush of things came out a second in. The rest of the oddities are held by `sectorOddities.test.js`, `oddityScene.test.js` and `oddityLines.test.js`: software GL draws a frame or two a second, too slow to sit through a nine-to-fifteen-second gap eight times.

## Checks

`npm run lint`, `npm test`, `npm run build` and `node scripts/health.mjs --check --skip build` all pass; `glsl-sites` is 608 (610 on `main`).
