# No cover after the descent, what is left

2026-12-15, [the decision](../../../decisions/2026-12-15-no-cover-after-the-descent.md). Not seen in a browser on this change: its rules are tested, and a software renderer takes minutes over one descent.

- Run `node scripts/fly-entry-check.mjs --quality high` on a graphics chip, and again with `--reduced` and `--tablet`: it samples every 100 ms from the dive to the controls and fails on any card or cover, a step with no world drawing, or a ship not drawn.
- A touch device under 4 GB still takes the route and its cover. Measure a real tablet holding the map and the flight’s world at once, then let it take the dive’s way or write down why not.
- With less motion the view holds still and no progress is shown but the page’s line: look at it on a slow machine, where the hold is long.
