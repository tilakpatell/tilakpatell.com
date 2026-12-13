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

## Lane A’s leftovers (2026-12-13, `claude/universe-perf-leaks-2`)

Before on `main` at `b1f55eb4`, after on the branch; `npm run build`, then `node scripts/world-census.mjs` (and `--view tablet`), both builds served side by side. Rows are nodes and listeners on the Classic page after the 1st / 2nd leaving; every world draws again on its second entry on both.

**The DFG table, in the shared stages.** `src/lib/stage3d.js`’s `createStage` and `src/lib/three/renderer.js`’s `createRenderer` now let go of three’s lookup table after their renderer. The census reads the same before and after for every world that draws through them: Albuquerque (3,271 / 3,271 nodes, 0 live contexts), the music room (3,234 / 3,234), Scranton (3,270 / 3,270), Dot Matrix (3,231 / 3,231), the Caribbean (did not enter in the census). Nothing there leaked through the table: the worlds on the runtime keep its one context, and Albuquerque’s toon materials never take the table. The fix is for the stages’ other users (the Classic page’s scenes, the Avengers’ games) and the next physical material drawn off the runtime.

**The Shire’s 800 nodes a visit: not the table.** A heap snapshot after two visits (the detached nodes’ shortest strong path to a root, WeakMap entries followed only from a live key) found two retainers in the runtime singleton: `rt.host`, the box of the last mount (Middle-earth’s map, `me-atlas`), and the kept canvas, still a child of the box it was last in. Each held a whole detached page; after one visit one page, after two and three, two. `rt.unmount()` now clears `rt.host` and takes the canvas out of a box no longer on the page. The same pair held every runtime world’s page:

| route, view | nodes before | nodes after | listeners before | listeners after |
| --- | --- | --- | --- | --- |
| `/middle-earth/shire` desktop | 4,158 / 4,983 | 3,385 / 3,417 | 575 / 623 | 527 / 527 |
| `/middle-earth/shire` tablet | 4,120 / 4,925 | 3,348 / 3,380 | 569 / 617 | 521 / 521 |
| `/avengers` desktop | 4,085 / 4,120 | 3,333 / 3,368 | 586 / 586 | 518 / 518 |
| `/avengers` tablet | 4,074 / 4,109 | 3,311 / 3,346 | 580 / 580 | 512 / 512 |
| `/c-137` desktop | 4,330 / 4,330 | 3,445 / 3,445 | 625 / 625 | 538 / 538 |
| `/c-137` tablet | 4,277 / 4,277 | 3,423 / 3,423 | 619 / 619 | 532 / 532 |
| `/cybertron` desktop | 4,889 / 4,889 | 3,298 / 3,298 | 588 / 588 | 519 / 519 |
| `/cybertron` tablet | 4,774 / 4,774 | 3,276 / 3,276 | 581 / 581 | 513 / 513 |
| `/hogwarts` desktop | 3,498 / 3,588 | 3,325 / 3,386 | 520 / 522 | 519 / 519 |
| `/hogwarts` tablet | 3,538 / 3,817 | 3,308 / 3,355 | 516 / 519 | 513 / 513 |
| `/earth` desktop | 3,684 / 3,687 | 3,231 / 3,234 | 602 / 602 | 511 / 511 |
| `/earth` tablet | 4,747 / 4,749 | 3,211 / 3,214 | 661 / 661 | 505 / 505 |
| `/universe` desktop | 4,246 / 4,260 | 3,589 / 3,589 | 594 / 594 | 555 / 555 |
| `/universe` tablet | 4,243 / 4,263 | 3,568 / 3,567 | 588 / 588 | 549 / 549 |

Live contexts after leaving are unchanged everywhere (the runtime’s own, and the universe map’s kept 1 × 1 jump shader).

**The Shire’s heap.** With the pages gone, the snapshot’s growth was the node renderer the runtime keeps: render objects for every mesh three drew (each holding its scene), a shader build per material (`nodeBuilderCache`), every geometry uploaded (`_geometryDisposeListeners`), none let go because what the page-life caches share is never disposed; and the render lists, holding the last frame. `src/runtime/webgpu.js`’s `leftBehind` lets go of them at the next world’s first frame. Heap snapshots after one and three visits: 79.8 and 156.2 MB on `main`, 78.2 and 130.0 MB after. The census, both builds run at once: heap after the 1st / 2nd leaving 40 / 58 MB on `main`, 40 / 48 MB after (another run 38 / 52; it moves with the machine’s load). What still grows is three’s own: `NodeBuilder.js`’s module-level `_bindingGroupsCache` and the shared model nodes, each holding a mesh and its scene (the hand-off has the fix).

**The fire drill’s runners made ahead** (`npm run dev`, `/scranton`, `sim.fire` set once the cast is in; long-animation-frame entries from that moment). On `main` none of the eight standing copies exist before the drill and its first frame runs 197 ms of script in the frame loop (`stand`, for eight); after, all eight exist before the drill and that frame’s loop runs 16 ms. In software every frame here is about 500 ms of drawing, so the script’s share is the count to read.

**Not built.** Task 4 (the landing ship warmed, the Falcon parsed once): no script drives a fresh flight from the map onto a Classic page, which its check needs.

Screenshots on the second visit, before (left) and after (right): [desktop](leftovers-desktop.jpg) (the Avengers, Hogwarts, the Shire, Scranton) and [tablet](leftovers-tablet.jpg) match but for what moves with time; on the tablet Hogwarts and the Shire were still compiling at the shot's five minutes on both builds (software, two browsers at once), and an earlier tablet run caught the Shire's second visit drawn on the branch. The music room matched in a first run.
