# Lane A: nothing leaked, nothing made twice

The numbers behind lane A of [the 3D side’s performance design](../../specs/2026-12-13-universe-render-performance.md), taken on 2026-12-13 in the cloud container (headless Chromium on SwiftShader, so counts, not frame times), before on `main` at `85047d9b` and after on `claude/universe-perf-leaks`.

## The census (`scripts/world-census.mjs`, desktop 1280 × 800, `low`)

`npm run build`, then `node scripts/world-census.mjs /scranton /albuquerque /music /hogwarts`. “After leaving” is on the Classic page, seven seconds after the world was left, after a forced collection; the Classic page alone is 0 contexts, 3,018 nodes, 468 listeners.

| route | live contexts after 1st / 2nd leaving | nodes | listeners | heap MB | rAF a frame after |
| --- | --- | --- | --- | --- | --- |
| `/scranton` before | 2 / 4 | 9,961 / 16,767 | 632 / 750 | 27 / 32 | 0 |
| `/scranton` after | 0 / 0 | 3,159 / 3,159 | 513 / 513 | 24 / 25 | 0 |
| `/albuquerque` before | 1 / 2 | 3,899 / 4,636 | 567 / 633 | 22 / 25 | 0 |
| `/albuquerque` after | 0 / 0 | 3,163 / 3,163 | 501 / 501 | 19 / 20 | 0 |
| `/music` before | 0 / 0 | 6,574 / 10,027 | 804 / 1,107 | 18 / 20 | 0 |
| `/music` after | 0 / 0 | 3,122 / 3,122 | 501 / 501 | 17 / 17 | 0 |
| `/hogwarts` before | 1 / 1 (the runtime’s own) | 3,403 / 3,466 | 521 / 523 | 31 / 35 | 1 |
| `/hogwarts` after | 1 / 1 (the runtime’s own) | 3,355 / 3,462 | 521 / 523 | 31 / 35 | 0 |

The retainer, found with a heap snapshot after the first leaving (the detached nodes’ shortest strong path to a root): three’s `renderer.dispose()` leaves the renderer’s `onTextureDispose` on every texture that outlives it. Three’s own DFG lookup table (`getDFGLUT`, one a page) held every disposed office stage and the music room’s stage, each with its context, its canvas and, through the canvas, its whole detached page; in Albuquerque the toon’s shared light steps on Jesse’s gear (`rickmorty/portal/toonCore.js`’s `gradient()`) did too, after the table was let go. After the change the snapshot finds no detached node for any of the three routes. Hogwarts’ small climb is not lane A’s.

## The Hangar (a Playwright run on the built site)

`/universe`, H, then Shipyard and Crew in turn, five Shipyards and four Crews, five seconds each; contexts made and `linkProgram` calls counted in the page (getContext and linkProgram wrapped). With the X-wing the Crew tab has no turntable; with the cruiser it has the wardrobe’s.

| ship | contexts made, map → last Shipyard | programs linked, map → last Shipyard |
| --- | --- | --- |
| X-wing before | 3 → 8 | 216 → 241 |
| X-wing after | 3 → 4 | 216 → 221 |
| cruiser before | 3 → 12 | 217 → 284 |
| cruiser after | 3 → 5 | 217 → 231 |

The same at 1024 × 768, touch, a pixel ratio of 2 (X-wing): 8 and 241 before, 4 and 221 after. The screenshots of the Shipyard and the Crew, before and after, at both sizes, match but for the turntable’s angle, which turns with time.

## The music room’s sun map

Task 7 asked for the courtyard’s sun map to be drawn only when something moved. Measured at `high` (draws counted by the viewport they were made in, five seconds at a time, `/music` entered on the built site), the 2,048 × 2,048 draws stop on `main` as on the branch once the floor light is baked: the room’s `groundWorld` (`src/lib/three/groundwork.js`) turns the renderer’s shadow pass off when it bakes, and the square draws before that are the bake’s own passes. At rest both read 546 draws a frame and none into a shadow map, so the task measures no better and was dropped.

## Not measured here

The WebGPU and real-chip rows are the owner’s machines’. Task 4 (the landing ship warmed), task 6 (the fire drill’s runners made ahead) and task 7 (above) were not built: the hand-off’s “Left” says why.
