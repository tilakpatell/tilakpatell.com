# The towns’ gauges through refs, and their pages awaiting prepare: the measures (2026-12-13)

Lane E, tasks 5 (the towns’ half) and 6, of [the render performance design](../../specs/2026-12-13-universe-render-performance.md). Measured in the cloud container on 2026-12-13, headless Chromium on SwiftShader (software GL, four cores, the `low` level, 1280 × 800): a frame is about 50 ms here, so the counts are what is read, never the times. “Before” is `main` at `d0edc47b`, “after” the lane’s branch (pull request #2126), both served by Vite’s dev server (the towns’ DEV hooks are read).

## React commits while a gauge moves

`node scripts/town-hud-commits.mjs --url <server>`: each town put into one of its games through its DEV hook, the game’s gauges moved for 120 frames (or the game left to run, where the last column says so), React’s commits counted on its own commit hook. What is left after is the game’s own events: a phase, a hit, a line said.

| town, game | what moved | commits in 120 frames, before | after |
| --- | --- | --- | --- |
| Bree, the Ring on | the Eye’s meter | 17 | 0 |
| Bree, the pints | the ale and its head | 30 | 0 |
| Bree’s kitchen (`rush/Rush.jsx`), a round alone | the clock, the orders’ bars (the round running) | 5 | 0 |
| Cirith Ungol, the stairs | how far up, the legs | 26 | 2 |
| Mount Doom, the Crack | his grip, your reach | 20 | 5 |
| Amon Hen, the Seat | the Ring coming off | 12 | 4 |
| Lothlórien, the Mirror | the pull, your strength | 23 | 5 |
| The Dead Marshes, the rope | how far down | 16 | 0 |
| Minas Tirith, the siege | the engine’s range, the towers | 105 | 2 |
| Moria, the flight | the stair, the Balrog behind (the game running) | 26 | 6 |
| Orthanc, the palantír | the vision | 17 | 5 |
| Rivendell, the Ring on | the Eye’s meter | 17 | 0 |
| Weathertop, the ride | the Ford, the Nine (the game running) | 34 | 2 |

Edoras has no gauge that runs: its key held counts and states only, and is as it was.

## The same HUD

- Each game’s panel photographed before and after with its gauges pinned (desktop, and Bree and Weathertop at 1024 × 768 by touch): the same panel, bars and words. The meters’ DOM read at the same pinned values: `aria-valuenow` and the bar’s `scaleX` the same string for Lothlórien, the Marshes, Moria, Orthanc, Rivendell and Weathertop; where they differ (Cirith Ungol’s legs 0.606 before and 0.6 after, pinned at 0.6; Mount Doom’s reach 0.32 and 0.35, pinned at 0.35; Amon Hen’s Seat 0 and 0.32, pinned at 0.4 of the 1.25 it takes) the old state was a step behind the rules.
- Minas Tirith’s range against its rules, six samples a run: the needle’s `left` is `rangeOf(aim)` to the digit on every sample after; before, one sample of six was a step behind.
- A gauge is written when a step of its own moves (the same steps the old key held), and after every render before the paint. Where a title turned on a number (Cirith Ungol’s “You’re looking at it”, Mount Doom’s “Too far ahead”, Orthanc’s “It’s settling”, Moria’s broken stair, the Marshes’ lights, Lothlórien’s breeze word), the key holds the threshold itself, so it turns at the threshold and not at the next step.

## An inner set the first time in

Twelve seconds after the town is on, its rules are put into the other set; `WebGL2RenderingContext.linkProgram` is counted and the pipeline guard’s `held()` summed over the next eight seconds (`node scripts/town-hud-commits.mjs --inner`), one browser at a time.

| | shown after | programs linked | draws held back |
| --- | --- | --- | --- |
| Bree, into the inn: before | 5.6 s | 0 | 53 |
| after (the page awaits `prepare`) | 32.6 s | 1 | 0 |
| Rivendell, out of the bedroom into the valley: before | 4.6 s | 41 | 93 |
| after | 42.0 s | 24 | 69 |

Not none in software: a town’s warm-up stops at `lib/three/warmNodes.js`’s 20 s wait with shaders still linking (lane C’s evidence read the same: one `prepare` 5 links, a second 0). The seconds are SwiftShader’s; what the wait costs and whether it is reached on a graphics chip is the owner’s machines’ to read, and is in the runtime’s hand-off.
