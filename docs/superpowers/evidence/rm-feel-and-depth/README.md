# Rick and Morty, feel and depth: the frame and the load in numbers

Lane R2 of [the plan](../../plans/2026-12-09-rm-feel-and-depth.md) ([the design](../../specs/2026-12-09-rm-feel-and-depth-design.md)): C-137’s boot and its doors, and the Citadel, measured before any change, so each change after says what it saved. Taken on 2026-12-09 from `main` at `2bea5a64`, in this container: headless Chromium drawing in software (SwiftShader), four cores, on the dev server. Software GL is far slower than any tablet’s graphics chip, so its frame times say which way a change moved, not what a tablet will see. The calls and triangles are the renderer’s own (`renderer.info`, every pass of the frame).

## The commands

```bash
npx vite --port 5197 --strictPort --host 127.0.0.1
CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome INFO=1 QUALITY=low OUT=<dir> node scripts/c137-shots.mjs street garage squanch
CHROME=… INFO=1 QUALITY=mid OUT=<dir> node scripts/c137-shots.mjs street garage squanch
CHROME=… BASE=http://127.0.0.1:5197 QUALITY=low node scripts/perf-probe.mjs c137 citadel
CHROME=… BASE=http://127.0.0.1:5197 QUALITY=mid node scripts/perf-probe.mjs c137 citadel
npm run build && CHROME=… node scripts/devices-check.mjs --devices tablet-portrait,tablet-landscape,phone --routes /c-137,/c-137/citadel
```

Each shot run was made twice after one run to warm the dev server; the boot is the second run’s and the first’s.

## C-137 before: the boot

`c137-shots.mjs`’s boot line: seconds from the address to the first frame (the dev hook is there once the street can be drawn), and what was fetched by then. The code’s megabytes are the dev server’s, unminified; the assets (models, pictures, fonts) are what a visitor fetches too.

| quality | boot, s | fetched, MB | of it assets, MB |
| --- | --- | --- | --- |
| low | 17.2, 18.9 | 64.1 | 14.2 |
| mid | 24.0, 17.1 | 64.1 | 14.2 |

Before the first frame: the seven street models, Morty, the saucer and Morty’s look; then all ten rooms of `AREA_BUILDERS` built with every room’s cast; then ten rounds of shader compiles, a room at a time (`world/scene.js`).

## C-137 before: three views

`readyS` is seconds from Morty sent there to the place ready (`__C137__.ready()`); the garage is built at the boot, Squanch is a place through the portal, built when it’s first entered.

| view | quality | readyS | calls | triangles | geometries | textures |
| --- | --- | --- | --- | --- | --- | --- |
| street | low | 1 | 63 | 282,835 | 246 | 136 |
| garage | low | 2, 3 | 27 | 282,162 | 247 | 138 |
| squanch | low | 5 | 57 | 654,510 | 269 | 156 |
| street | mid | 1 | 76 | 338,468 | 246 | 147 |
| garage | mid | 5, 4 | 40 | 282,175 | 247 | 149 |
| squanch | mid | 10, 8 | 71 | 716,488 | 270 | 168 |

## C-137 and the Citadel before: perf-probe

`perf-probe.mjs`’s rows (its `load`, from the address to the canvas on, then 4 s settling, 6 s at rest and walking). Frame times in ms; `links` are shader programs linked, `ktris` thousands of triangles a frame.

| world | quality | ready, s | load links | load texMB | idle p50 | idle draws | idle ktris | move p50 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C-137 | low | 13.3 | 69 | 176.5 | 216.6 | 70 | 479 | 166.5 |
| C-137 | mid | 16.8 | 78 | 383.3 | 1,097.7 | 437 | 1,972 | 884.8 |
| Citadel | low | 5.0 | 34 | 144.4 | 267.3 | 85 | 621 | 271.0 |
| Citadel | mid | 5.4 | 45 | 266.7 | 1,434.6 | 736 | 3,045 | 1,186.4 |

C-137’s load had 13 shaders compiled mid-frame at low (the arcade’s toon material, the street’s depth materials, the bolts), the stalls a frame drawn in the middle of a compile. At mid, C-137’s idle draws 437 calls and the Citadel’s 736, against 70 and 85 at low.

## The devices check

`/c-137` and `/c-137/citadel` are now 3D routes in `scripts/lib/devices.mjs`. Twelve visits, 395 s:

- **The phone:** both stop at the Classic site’s message, light and dark. Nothing found.
- **The tablets, both ways up:** `no canvas: the 3D never started` on both routes. This is the software browser, not the tablet: with no graphics chip the site asks before the 3D downloads (“Install · 176 MB”, “Open without installing”, “Keep it light”), and the check presses none of them, so C-137 stays on its cards. On a tablet’s graphics chip the ask isn’t made. Left: the check could answer the ask the way the shot scripts do (`tp-worlds` and `tp-software` set before the page opens).
- **C-137’s cards on the tablets:** Portal panic’s steps (`.rm-pf-step`, “Start with a dinglebop”) are 339 × 37 to the touch, under the 44 px floor (`docs/health/RULES.md`, rule 2). Not lane R2’s files (`rickmorty.css`); left in the hand-off.

## Boot on the street (task 2)

The first frame waits for the street, its five models (`boot.js`’s `STREET_MODELS`; the arcade’s and Roy’s cabinet follow) and Morty; the nine rooms of `AREA_BUILDERS` are built the first time they’re wanted, as `LAZY`’s places were, with their casts; one compile round, the street’s. Measured the same way as above, on the branch’s own dev server (2026-12-09, after `main` at `41bfbc4d`).

| quality | boot, s (before) | boot, s (after) | assets before the first frame, MB | street’s geometries | street’s textures |
| --- | --- | --- | --- | --- | --- |
| low | 17.2, 18.9 | 14.0, 11.1 | 14.2 → 11.3 | 246 → 99 | 136 → 64 |
| mid | 24.0, 17.1 | 11.6, 13.9 | 14.2 → 11.3 | 246 → 99 | 147 → 75 |

The frame is the same (the street 63 calls and 282,835 triangles at low, 76 and 338,468 at mid; the garage 27 and 40; Squanch 57 and 71), and the pictures are the same scene, Morty’s pose and the clock aside. The garage is now built on the way in: sent there by the hook (which teleports, so the walk-up fetch isn’t tried) it was ready in 2 s at low and 4 and 10 s at mid, against 2 to 5 s when it was built at the boot; walking up, its room is fetched and made from 8 m out, at least 1.4 s before the fade ends (`proofs/Proofs/Doors.lean`), and only its shaders are left for the fade. Squanch, lazy before and after, was ready in 2 to 3 s at low and 7 to 9 at mid, against 5 and 8 to 10.

## The Citadel’s load and lamps (task 3)

The rooms, the people (once the rooms are up), the crowd’s copies and the saucer are fetched beside the font wait (`citadel/boot.js`); only the concourse, whose Central Finite Curve is painted in Orbitron, waits for it, and the people and crowd are made into groups of their own, put on the concourse once it’s built. Mid lends two lamps round Rick, not four (`POOL`). Measured 2026-12-09 on `main` (5197) and the branch (5199), dev servers side by side, with a scratch script that times the address to the dev hook (`window.__CITADEL__.api`) and counts the bytes, the same as `c137-shots.mjs`’s boot line, then the renderer’s counts 8 s later.

| quality | boot, s (before) | boot, s (after) | assets, MB | calls | triangles |
| --- | --- | --- | --- | --- | --- |
| low | 6.0, 7.3 | 6.2, 6.8 | 10.6 | 86 | 662,205 |
| mid | 8.8, 7.7 | 6.9, 6.5 | 11.2 | 137 | 1,364,359 |

Low’s boot is the same within the noise: there the font comes before the models anyway. Mid’s is one to two seconds shorter. The frame is the same scene (`citadel-shots.mjs lift club` at mid: 58 and 76 calls before and after, 3.3 % and 1.7 % of pixels moved, the crowd’s and Rick’s poses). Two lamps fewer is per-pixel work, which software GL doesn’t show: perf-probe’s idle at mid was 1,700 ms a frame before and 1,784 after, its triangles the cost there. It wants reading on a tablet’s chip.

## Passes that pay (task 4)

Three changes, measured with `INFO=1 c137-shots.mjs garage living street` (20 frames each) on one dev server, started fresh with the change stashed for the before (Vite kept serving its cached modules across a stash otherwise), 2026-12-09.

- **No grade pass while the grade is `PLAIN`** (`rickmorty/stage.js`’s `isPlain`): the output pass draws to the screen, and both ways round are compiled before the first frame, so the Citadel’s red alert, which turns the grade on, compiles nothing mid-frame. The pixel gate drew the same frame twice in one task, the grade pass on and then off, and read the screen back (street, garage and living room at mid, 1280 × 718): every pixel opaque both ways, and no channel apart by more than 1 of 255, in 3 to 10 % of the pixels, the rounding of one quantisation fewer (the output pass now writes the screen directly, where it wrote a half-float buffer the grade then rounded).
- **The ink hull left out past a pixel** (`lib/three/ink.js`’s `inkReach`, proved in `proofs/Proofs/Ink.lean`; `world/scene.js`’s `hideFarInk`): C-137’s 1 cm line through its 55° lens is a pixel wide 6.9 m off on a 720-pixel picture, 10.4 m on 1080. The walker by the Smiths’ mailbox, about 10 m off, loses its line at 720; the near cast keeps theirs.
- **One pace**: the scene’s own `createPace`, which scaled the stage’s buffers on the same late frames the runtime’s governor walks its ladder on, is gone; the module asks the runtime’s pace to hold 60 frames a second (`pace: { target: 1000 / 60, strikes: 2, climb: true }`, the universe’s).

| view | quality | calls before | calls after | triangles before | triangles after |
| --- | --- | --- | --- | --- | --- |
| garage | low | 27 | 25 | 282,162 | 241,086 |
| living room | low | 44 | 41 | 297,553 | 284,784 |
| street | low | 86 | 79 | 507,023 | 444,854 |
| garage | mid | 40 | 38 | 282,175 | 241,099 |
| living room | mid | 57 | 55 | 297,566 | 285,149 |
| street | mid | 99 | 91 | 570,411 | 499,886 |

At low the stage draws straight to the canvas with no grade, so the calls saved there are the ink’s; at mid one of each view’s is the grade’s full-screen pass. The pace’s effect is frames that don’t step down twice; it wants reading on a tablet.

## Prefetch and free (task 5)

The dial’s place is fetched and made when the dial is set (RmWorld’s `pickDial` calls the scene’s `setDial`), and near the garage portal the scene fetches where the dial points, not the portal’s fixed annex. On a tablet or a low device (`boot.js`’s `keepPlaces`: three) the least recently seen place is let go as another is made, never the street, the place Morty is in or the dial’s (`toFree`, proved in `proofs/Proofs/Keep.lean`); of it, only what nothing else in the scene still uses is freed. Measured 2026-12-10 on the branch’s dev server, software GL at low, with scratch probes through the dev hook:

- **The dial.** Squanch sent to cold was ready in 6.5 s; with the dial set to it first (5.0 s of fetching and building, while Morty is elsewhere), in 1.0 s.
- **Freeing at low.** Squanch, Pluto, the Purge, Fantasy World, Customs and Squanch again: the area groups in the scene stop growing at 9, and Squanch is built anew when he goes back (4.1 s), with no page error. Textures still rose from 84 to 156 over the walk: what the places share, the figures above all, stays.
- **The arcade’s board.** Since the boot stopped building the rooms (task 2), the visitor’s best as Roy sent at the start went nowhere, and the board showed none until Roy was played again. The scene now keeps a setting asked of a room not built yet (`KEPT_ACTS`): with `tp-c137-roy` at 77, the board reads the same as `setBoard(77)` once the arcade is built.

