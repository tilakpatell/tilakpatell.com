# Doors and first frames: the measures (2026-12-13)

Lane C of [the render performance design](../../specs/2026-12-13-universe-render-performance.md). Measured in the cloud container on 2026-12-13, headless Chromium 1243 on SwiftShader (software GL, four cores, the `low` level): absolute frame times mean little here (a frame on Hogwarts’ lawn is about 110 ms); the counts and their order are what is read. “Before” is `main` at `85047d9b`, “after” the lane’s branch, both served by Vite.

## Hogwarts, the lawn to the Great Hall

`BASE=<server> VIEW=1280x800@1 CAP=on node scripts/perf-probe.mjs hogwarts`. The journey now splits the door (`door`: from the press to the veil whole black, the lawn still showing) from the hall (`hall`: from black on); the page notes when `rooms:cover` first stands at full black.

| | `door`: links | sent to the chip | worst frame | press to black | `hall`: links |
| --- | --- | --- | --- | --- | --- |
| before | 3 | 3 pictures, 12 MB | 197 ms (the build: `import.then@rooms/index.js` 186 ms) | 797 ms | 58 |
| after | 0 | 0 | 113 ms (a software frame) | 899 ms | 61 |

Press to black is seven frames on both: the veil’s six-frame fade and one frame drawn black (about 117 ms at 60 Hz), after the room’s code is in hand.

The canvas read every frame through the door (a small `drawImage` of the runtime’s canvas, as `middleearth/nodes/stage.js`’s `hasPicture` does): before, the Great Hall showed for about two seconds in the middle of the cover, at full veil opacity, while the pipeline guard held 32, 24, 20 then 7 draws a frame back (the veil’s among them: the room’s lights going in changed its build key). After, every drawn frame of the cover reads black, and the fade over the lawn steps down 102, 90, 77, 37, 0.

Filmed with Playwright’s video at 1280 × 800 and at 1024 × 768 with touch, mean brightness at ten frames a second. Before, both views: lawn 120, black at once as the build ends (18), the hall 48 to 57 mid-cover, black, the lift. After, both views: lawn 118, the fade (108, 97, 85, 70, 49), black (16) until the lift (22 to 56). Nothing else differs: the same hall at the lift, the same HUD.

## Middle-earth, Bree’s inn the first time in

`#/middle-earth/bree`, twelve seconds after the runtime is on, then `__BREE__.sim.mode = 'inside'`; `WebGL2RenderingContext.linkProgram` counted, the pipeline guard’s `held()` summed over the frames of the next eight seconds.

| | the inn’s links | draws held back (frames, most in one) |
| --- | --- | --- |
| before (no town has a `prepare`) | 12 | 484 (31, 137) |
| after, the page not calling `prepare` (as today: its pages are #1962’s) | 12 | 707 (31, 136) |
| after, `__BREE__.api.prepare()` first, once (21 s in software: the 20 s wait) | 5 | 98 (30, 19) |
| after, `prepare()` twice (27 s in software: past the wait) | 0 | 0 (32, 0) |

## The probe’s two journeys

`landing` stopped on `main` at once (`d.planets.find is not a function`: `__universeDebug.planets` is the planet powers’ now); it runs through both planets after (247 s). `descent` stopped at its second leg (“E:1,0 never loaded”, after 600 s): the map stays mounted under the world the dive went into, and the change of hash back to it found it held, drawing nothing (the `reload` phase, 0 draws at 60 frames a second). After, the second leg loads a fresh page (`h.fresh`, the first leg’s frames kept by `joinTakes`) and the journey runs through its thirteen phases (125 s).

## Lane E: a first frame with its shaders (Mario 64, the Death Star’s inside)

Lane E, task 5, of the same design, 2026-12-13; “before” is `main` at `d0edc47b`, “after” the branch `claude/lane-e-first-frame-shaders`, the same container and browser. Two measures. `BASE=<a dev server> node docs/superpowers/evidence/perf/tools/first-frame.mjs mario64 deathstar saber` counts `linkProgram` from the frame the runtime first says `on` (the first a visitor sees) and the frames on which a frame guard still held a draw back (`__tpGuardPending`), for twelve seconds, then presses Start (Mario) or fires once (the Death Star). `VIEW=1280x800@1 CAP=on node scripts/perf-probe.mjs mario64 deathstarInside` is the probe’s own table; its `settle` is the four seconds after the world is on (after Start, for Mario).

| | programs after the first frame (in its first second) | frames with a draw held back (most at once) | then: the first bolt, programs / frames held | the probe: `settle` links, late pipelines |
| --- | --- | --- | --- | --- |
| the Death Star (Luke, the bay), before | 11 (9) | 6 (24) | 2 / 1 | 11, 3 |
| after | 0 (0) | 0 (0) | 0 / 0 | 0, 0 |
| the Death Star (Obi-Wan), before | 14 (10) | 6 (26) | the first swing: 0 / 0 | |
| after | 0 (0) | 0 (0) | 0 / 0 | |
| Mario 64, the title, before | 0 (0) | 0 | Start: 2 programs | 0, 0 |
| after | 0 (0) | 0 | Start: 0 | 0, 0 |

What the Death Star’s eleven were: the rooms the stream built in the frames after the first (a room a frame), and the figures and the bay’s freighter landing just after it. Mario’s two at Start were his blob shadow and himself, hidden behind the title: a warm that draws through the world’s own `draw` syncs first, and the sync hid them again, so the warm draws without it. The trade is a later first frame, behind the page’s cover: the probe’s `ready` for the Death Star 14.3 → 21.4 s in software (rooms built a frame at a time at seven frames a second; a chip’s frames are sixty). At play the counts are as they were: Mario 70 draws and 357 thousand triangles a drawn frame before and after, the same level and canvas over 45 seconds; the Death Star’s bay, twelve seconds in, shows the same 59 meshes in 49 draws and 95,925 triangles on both.

Not measured here: WebGPU (SwiftShader’s device is lost in the container), where Mario’s warm goes through the same pipeline guard.

## Lane E: the planet flight’s first frame, and its menu

Lane E, tasks 5 and 2, 2026-12-13; “before” is `main` at `5f2719d2`, “after” the branch `claude/lane-e-fly-still`. `first-frame.mjs fly` as above; `node scripts/world-census.mjs /fly/hoth` on the built site (and `--view tablet`), which presses Esc and reads the draws under the menu.

| | before | after |
| --- | --- | --- |
| programs linked after the first frame | 2 (`flight-ground` at 0.26 s, the clutter’s at 0.82 s) | 0 |
| frames with a draw held back | 3 | 0 |
| draws a frame under Esc, offline, desktop | 94 | 0 |
| the same, the tablet view | not read | 0 |
| draws a frame flying (the census’s second visit) | 95 | 98 desktop, 95 tablet |

Driven by hand in the page (`?software=on`): 3,976 draws in three seconds flying; 0 in three seconds under the menu, `wants()` false and the ship’s `z` unchanged (1789.4); 762 draws in the 600 ms after the menu shut, the ship flying on from where it was. The census’s live contexts read one more than on the day before only because the hyperspace jump now keeps its 1 × 1 renderer (#2101, on `main`).

