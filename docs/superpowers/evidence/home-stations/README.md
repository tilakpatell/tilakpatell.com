# Evidence: the home stations’ insides, before they are rebuilt

What the six home stations’ insides looked like on `main` at `af4f52e4`, 2026-12-14, before the owner’s reference station replaces them ([the hand-off](../../HANDOFF-home-insides.md)). The owner, of the reference against these: “Look at the quality and how good it is compared to our current hangar”; and, as these were being taken, “Inside is getting replaced anyways”, so the set stops at what was shot by then.

## How

`node scripts/home-stations-shots.mjs --tag before --station <id> --quality <level>`: through your own eyes, the HUD out of the picture, resolution scaling held Fixed, 1,600 by 900, from three fixed cameras a station: the hall from its south door (`door`), the hall’s middle looking north-west (`middle`), the landing bay from beside the lobby’s door across the pad to its mouth (`bay`). Headless Chromium, software GL (SwiftShader): nothing here was drawn on a real graphics chip, and no frame time is given.

## The pictures

| station | Low | High |
| --- | --- | --- |
| Projects | `projects-door-low-before.jpg`, `projects-middle-low-before.jpg`, `projects-bay-low-before.jpg` | `projects-door-before.jpg`, `projects-middle-before.jpg`, `projects-bay-before.jpg` |
| Home | `home-door-low-before.jpg`, `home-middle-low-before.jpg`, `home-bay-low-before.jpg` | not shot |
| Experience | `experience-door-low-before.jpg`, `experience-middle-low-before.jpg`, `experience-bay-low-before.jpg` | not shot |
| Contact | `contact-door-low-before.jpg`, `contact-middle-low-before.jpg`, `contact-bay-low-before.jpg` | not shot |
| The Terminal | `terminal-door-low-before.jpg`, `terminal-middle-low-before.jpg`, `terminal-bay-low-before.jpg` | not shot |
| Résumé | not shot | not shot |

`shots-before.json` has a row a picture: the frame’s draw calls and triangles (every pass) and the renderer’s textures and geometries. The first High runs failed here (four browsers at once ran a page out of memory; the run in at the picture’s size outlasted its wait), which is why the script now lands at a small size and one station is shot at a time.

## The bar

Three of the owner’s reference station’s own renders, beside these: `reference-hangar.jpg`, `reference-promenade.jpg`, `reference-bay.jpg` (its hangar, its promenade and a project bay, at its High preset; from branch `claude/hangar-source`, `hangar-source/projects/shots/`).

## What is wrong in the before pictures

Flat, even light with no source you can see and no shadow under anything; walls that are one flat colour above the first row of kit pieces; a pad whose markings are a blur; no reflection in any floor; nothing that glows lights anything.

## The conversion, first picture (2026-12-14)

`port-hangar-reference-left-site-right.jpg`: the reference’s hangar stop at its High preset. Left, the reference itself on three r170 (its own code, rendered here); right, the site’s conversion of it on three r186, classic renderer, staged alone (not yet in the dock), under the reference’s own post chain. Mean light 59.5 against 60.4 of 255; 18.5% of pixels differ by more than 16 in 255 (the film grain, the shadows’ filter, which r186 changed from PCF soft to PCF, and a painted height blurred in code where the reference used the canvas’s filter). Two things r186 changed that the conversion answers: its bloom no longer multiplies the glow by its own alpha, so the reference’s strength of 0.22 is its square here; and its occlusion pass’s hook for leaving things out was renamed. Software rendering only.
