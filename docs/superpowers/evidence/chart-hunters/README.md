# Evidence: the hunters after you on the nav map

What the nav map shows of a bounty hunter after the ship, 2026-12-14, for [the hand-off](../../HANDOFF-universe.md)’s “The nav map” (its nice-to-have, hunters on the chart). Software GL (SwiftShader in headless Chromium) at 1440 × 900 on the dev server, the Falcon at home.

## How

- A bounty hunter was sent in (`window.__universeDebug.director.soon('bounty')`, as `scripts/events-check.mjs` does), and the check waited till it was after the ship (`hunters.targets`).
- The map was then put up with M. The game is frozen under it, so the hunter stays where it was: 30 units off the ship.
- The chart was taken in with + to a range of 243.

## What it showed

- [hunter-close.jpg](hunter-close.jpg): a red chevron beside the ship, pointing down at where the hunter is, with no name or button.
- At the opening zoom (a range of about 1,250), the hunter 30 units off was drawn under the ship’s own model, the 3D ship over the chart, so it can’t be seen there. A hunter that far off or further in shows at that zoom too.

Not seen: a real GPU; a pack of several hunters; the neighbourhood level, where a hunter so near the ship shares its point.
