# Evidence: the Star Destroyer tour’s decks, their air and their light

What was looked at and measured for the tour’s walked rooms (`src/runtime/imperial/`, reached by the galaxy’s “Board a Star Destroyer”, `/deathstar/inside?ship=destroyer`), 2026-12-15, when they took one post chain (`picture.js`): the corners shaded (GTAO), the air under their lamps (`src/lib/three/light/lampAir.js`: shafts, haze and dust), the house bloom and the one picture’s film. Every picture is 1,280 × 720, from this container’s Chromium drawing in software (SwiftShader, no GPU): the light and the shapes are the site’s, the frame times are not a real chip’s.

## The sheets

Each sheet is one group, titled, every view of the three rooms (the foot buttons: four a room) in a grid, never two groups on one sheet.

| sheet | what it is |
| --- | --- |
| `sheet-reference.jpg` | the reference the bar was set against: the home station’s hangar lit (`../home-landing-bays/14-the-hangar-lit.jpg`) |
| `sheet-old-high.jpg` | before: `main` at `0292f566`, High |
| `sheet-old-low.jpg` | before, Low |
| `sheet-new-ultra.jpg` | after, Ultra |
| `sheet-new-high.jpg` | after, High |
| `sheet-new-low.jpg` | after, Low |

What to look at: the shafts under the lamps (the corridor’s bays, the bridge’s six overhead lanes falling into the crew pits, the hangar’s two banks of strips nearly 20 m up), the haze that grows down the long views (the hangar’s launch aperture, the end of the passage) while the near walls stay clear, the dust in the beams, the corners and the foot of every console darker than the open wall, and the lamps and screens haloed rather than flat. Low is the same picture with fewer steps through the air, a smaller picture of it, fewer motes and a smaller occlusion pass.

## How they were made

```
node scripts/imperial-tour-check.mjs --quality high --tag old --root <a worktree of main>
node scripts/imperial-tour-check.mjs --quality high --tag new
node scripts/imperial-tour-check.mjs --quality ultra --tag new
node scripts/imperial-tour-check.mjs --quality low --tag new
node scripts/imperial-tour-check.mjs --quality low --tag old --root <a worktree of main>
node scripts/imperial-tour-sheets.mjs --out docs/superpowers/evidence/destroyer-decks-picture \
  --reference docs/superpowers/evidence/home-landing-bays/14-the-hangar-lit.jpg --reference-title "Reference · the home station’s hangar, lit"
```

The check starts its own dev server, opens each room by its address and shoots every view; the counts come from the tour’s dev hook (`window.__imperialTour`), which `main` has not, so the before rows carry none.

## The exposure

The rooms were lit for three’s ACES drawn straight to the screen. Through the chain, with its three new passes off (the hook), the same lamps measured brighter, so the walked rooms take `DECK_EXPOSURE` (0.45) of the one exposure: the mean of the frame below the HUD, at each room’s first view on High, out of 255.

| room | before (`main`) | the chain, passes off, at 0.45 | the chain, all on, at 0.45 |
| --- | ---: | ---: | ---: |
| bridge | 36.8 | 35.3 | 49.6 |
| corridor | 56.2 | 53.3 | 64.6 |
| hangar | 43.1 | 41.4 | 65.1 |

The hangar’s air was then lowered from 0.75 to 0.55 of its strength: seen end on, its two beams run 65 m, and at 0.75 the far half of the room read as a veil.

## What it measured

Each view’s whole frame, every pass in it: draw calls, triangles, and a frame in software GL (`report-<level>-new.json`’s rows; the times are a processor’s, not a graphics chip’s, and say only how the levels stand against each other).

| view | Ultra | High | Low |
| --- | ---: | ---: | ---: |
| bridge · Command walk | 420, 1,609k, 2.1 s | 420, 1,609k, 1.2 s | 420, 1,609k, 0.5 s |
| bridge · Observation deck | 320, 1,515k, 1.5 s | 320, 1,515k, 0.8 s | 320, 1,515k, 0.3 s |
| bridge · Crew pits | 358, 1,554k, 1.9 s | 358, 1,554k, 1.0 s | 358, 1,554k, 0.5 s |
| bridge · Aft stations | 336, 1,534k, 1.8 s | 336, 1,534k, 1.0 s | 336, 1,534k, 0.4 s |
| corridor · Main passage | 154, 316k, 2.0 s | 154, 316k, 1.0 s | 154, 316k, 0.3 s |
| corridor · Bridge lift | 124, 316k, 1.6 s | 124, 316k, 0.7 s | 124, 316k, 0.3 s |
| corridor · Access panel | 120, 316k, 1.7 s | 120, 316k, 0.8 s | 120, 316k, 0.3 s |
| corridor · Hangar lift | 124, 316k, 1.4 s | 124, 316k, 0.7 s | 124, 316k, 0.2 s |
| hangar · Flight line | 888, 3,175k, 5.5 s | 888, 3,175k, 3.0 s | 888, 3,175k, 0.8 s |
| hangar · Fighter berth | 540, 3,150k, 4.9 s | 540, 3,150k, 2.7 s | 540, 3,150k, 0.6 s |
| hangar · Launch aperture | 362, 3,138k, 2.2 s | 362, 3,138k, 1.1 s | 362, 3,138k, 0.4 s |
| hangar · Canopy inspection | 482, 3,149k, 4.3 s | 482, 3,149k, 2.5 s | 482, 3,149k, 1.0 s |

- Every level draws the same rooms, so the calls and triangles are the same at each; a lower level is cheaper by its resolution, its occlusion’s share and samples, its steps through the air and its motes (`PICTURE`, `AIR`), as the times fall.
- What the chain’s three passes cost, on High, against the same views with them off (`--bare`, `report-high-bare.json`): the bridge’s command walk 260 calls and 1,074k triangles to 420 and 1,609k, the corridor’s main passage 68 and 298k to 154 and 316k, the hangar’s flight line 704 and 2,129k to 888 and 3,175k. Almost all of it is the occlusion’s second draw of the room for its normals; the air is a box a beam and two full-frame quads, the motes one draw.
- The hangar is the heaviest room by far (its rows of fighters and its 3.1 million triangles before any pass), and the one to cut first if a real chip finds it slow: instance the fighters, and hand the occlusion fewer of them.
- The Ultra and High runs timed out clicking the hangar’s views at first (a frame in software took several seconds); the check now waits up to four minutes for a click, and the hangar was shot again at both levels.

## Left

- The panels’ bounce. The walls are lit by the rooms’ own point lights and their environment, not by the emissive panels themselves: a baked bounce (a lightmap, or a probe grid) from the panels onto the walls, the floor and whoever stands there is the next step for the light.
- Shadows. Nothing in the tour casts a real-time shadow yet: the rooms have no one in them. When someone walks (the on-foot pull request), the key panels over them take a soft shadow.
- The command deck (`deck`, opened by #2697 the same day, after these pictures) draws straight under ACES, as the hull outside does: it takes the chain once its lamps are listed as beams (a `DECK_AIR` beside the others).
- The key shadow #2697 gave the bridge and the hangar (`deckLight.js`) came after these pictures; the chain draws it (its scene pass uses the renderer’s shadow maps), but the sheets were not shot again with it.
- A real chip’s frame times, and a tablet’s, are not measured here.
