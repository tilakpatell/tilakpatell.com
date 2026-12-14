# Evidence: the home stations’ insides, before the owner’s station and after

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

## Projects, in the dock (2026-12-14)

The converted station in the dock in the foundry’s place, at High, through your own eyes, 1,600 by 900 (`node scripts/home-stations-shots.mjs --tag dock --station projects --quality high --views "" --at "hangar:-12,12.5,-2.6;board:4,14,0;prom:-30,18,1.5708"`). Software GL: nothing here was drawn on a graphics chip, and no frame time is given.

| picture | the whole frame, every pass | beside it |
| --- | --- | --- |
| `projects-hangar-after.jpg` | 291 draw calls, 3,217,885 triangles, 463 textures | `reference-hangar.jpg`; before, `projects-bay-before.jpg` |
| `projects-board-after.jpg` | 246 draw calls, 2,615,510 triangles | before, `projects-door-before.jpg` |
| `projects-promenade-after.jpg` | 692 draw calls, 609,012 triangles | `reference-promenade.jpg`; before, `projects-middle-before.jpg` |
| `projects-deck-after.jpg` | 538 draw calls, 955,175 triangles | the observation deck’s consoles, their words from `src/data/roles.js` |

What is still worse than the reference’s own pictures: the sun’s patch on the hangar floor blooms into a white pool (the map’s glare is about twelve times the reference’s bloom; the station’s own pixels are clamped at 14 as his clamp pass did, which does not cure it); the visitor’s pale ship stands in that patch and reads near white, where the reference’s darker ship held its detail; there is no ambient occlusion, so the corners and the undersides are lighter than his; the promenade’s floor mirrors the bays’ signs more brightly than his. On the deck, the RTX console’s text, longer in the site’s data than the reference typed, runs under its small roadmap chart. Low and Mid are not shot yet. (`projects-board-after.jpg` is from the first run in the dock, before the clamp.)

## The landing (2026-12-14)

A ship lands in the hangar you walk ([the decision](../../../decisions/2026-12-14-a-station-lands-its-ships-in-its-own-hangar.md)). Filmed at 800 by 450, a picture every few frames, from the press to the walk and from boarding to the map (`node scripts/home-stations-shots.mjs --tag slow --station projects --quality high --views "" --film`, and `--tag hot --film --launch --every 3 --speed 12` for the crash and the way out).

- The approach, drawn in the station’s own space from the door’s field on: `projects-landing-approach-after.jpg`, the dock’s doorstep camera on the reference’s hull, the ship going in through the door.
- Gentle (parked, then E): `projects-landing-gentle-1-after.jpg`, over the pad’s edge on its way down; `projects-landing-gentle-2-after.jpg`, down on pad 01. The dock’s deck camera, a long lens opening as the ship comes.
- Crashed (pressed at 12 units a second): `projects-landing-crash-1-after.jpg` and `-2-`, the hit’s camera low on the deck, the ship bouncing with its shadow under it and smoke off it; `projects-landing-crash-3-after.jpg`, where it stopped, past the pad, slewed and listing.
- The way out: `projects-launch-1-after.jpg`, lifting off where it lay; `projects-launch-2-after.jpg`, out through the door’s field.

What is wrong in them: the ship waits at the field while the inside builds, about a quarter of a minute here in software; the frames between the field and the pad are few at this pace, so the approach through the door itself is not in a picture yet; the crashed ship’s nose came within a ship’s width of a work light’s stand (the berth’s slide across was five metres, and is four since).

