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

## Projects, in the dock, at true scale (2026-12-15)

The hangar rebuilt for ships their true length ([the decision](../../../decisions/2026-12-14-a-ship-in-a-hangar-is-its-true-size.md)): 72 by 104 m under 24 m, a door 50 by 16 m, pad 01 of 21 m and two fighter pads of 9 m, nothing scaled up; with the contact shade on every level, the station’s own glare (0.08 of the map’s), the cones that a crash throws and no blink between landing and stepping out. The pictures of the old 44 by 60 m hangar, with a 10 m ship, are removed. Software GL (SwiftShader) at 1,600 by 900, the whole frame counted, every pass: nothing here was drawn on a graphics chip, and no frame time is given.

| picture | how | the whole frame |
| --- | --- | --- |
| `projects-freighter-pad01-after.jpg` | the freighter (34.75 m) on pad 01, whoever walks stood by it for scale, High: `--ship falcon --third --at "freighter-pad01:16,90,0.6"` | 1,598 draw calls, 4,372,405 triangles, 478 textures |
| `projects-freighter-pad01-low-after.jpg` | the same at Low, beside it: the same picture, its mirror and its shade cheaper | 1,127 draw calls, 684,929 triangles, 279 textures |
| `projects-fighter-pad02-after.jpg` | a fighter (13.4 m) on pad 02, High: `--ship xwing --third --at "fighter-pad02:-5,38,0.55"` | 621 draw calls, 551,599 triangles |
| `projects-freighter-pad01-near-after.jpg` | the freighter nearer, from the first true-scale run (2026-12-14) | |
| `projects-promenade-after.jpg` | the promenade, untouched by the rebuild (2026-12-14) | 692 draw calls, 609,012 triangles |

The figure that walks is the dock’s stand-in in both runs: the check draws it before the crew’s own figure has come.

## The landing (2026-12-15)

Filmed at 800 by 450, a picture every frame, from the press to the walk (`node scripts/home-stations-shots.mjs --tag gentle --station projects --quality high --views "" --film --every 1`; the crash `--tag crash --speed 12 --third --at "after:16,90,0.6"`).

- Gentle: `projects-landing-gentle-1-after.jpg`, the freighter coming in through the door’s field; `-2-`, over the deck, its shadow on it; `-3-`, settling on pad 01.
- Crashed: `projects-landing-crash-after.jpg`, where it stopped, past the pad toward the back wall, slewed, smoke coming off it, from beside the pad once out on foot. Software GL draws so few frames a second that the hit and the slide fall between two pictures; the dock’s own test holds them (`places/dockHangarScene.test.js`).

What these runs found and this pull request fixed: a black blink between landing and stepping out, and between boarding and lifting off (`dockScene.js`’s `placeNow`); the hangar dimmed for a moment as you stepped out (the pool faded as for a door: a cut now lights the room at once). What is still to see: the frames from the field to the door are drawn from the doorstep camera, which looks at the hull in shade; the sun’s patch through the door is bright on the deck; the launch is not filmed in the larger hangar.
