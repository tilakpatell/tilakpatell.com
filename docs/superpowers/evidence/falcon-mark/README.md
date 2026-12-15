# The flight's mark, where the guns hit

The Falcon flown on the universe map, the mark (`.universe-reticle`) against where its bolts go, after [the decision](../../../decisions/2026-12-14-the-mark-is-where-the-guns-meet.md). Software GL (SwiftShader), Low, 2026-12-15, `node scripts/flight-mark-check.mjs --shot <dir>` against `npx vite --port 5188`. Each bolt fired was followed frame by frame on the screen; the nearest any came to the mark's middle:

| window | behind the ship | from the seat |
| --- | --- | --- |
| 1280 × 720 | 1.0 px | 0.0 px |
| 1920 × 1080 | 1.5 px | 0.1 px |
| 1024 × 768, a tablet by touch | 1.1 px | 0.0 px |

Before the change (the previous session's numbers, in the decision): 50 px under a bolt's end from behind; from the seat the mark was on the canopy's frame, 133 px left of the front port.

- `mark-cockpit-2026-12-15.webp`: from the seat at 1280 × 720, the frame held as a bolt passed 2.5 px from the mark: the bolt and the mark in the middle of the front port.
- `mark-chase-2026-12-15.webp`: from behind, held with a bolt 4.5 px from the mark, the bolt's glow on it, high over the hull, 40 units out where the guns meet.
