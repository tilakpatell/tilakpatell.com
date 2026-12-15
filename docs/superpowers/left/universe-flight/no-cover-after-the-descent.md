# No cover after the descent, what's left

2026-12-15, [the decision](../../../decisions/2026-12-15-no-cover-after-the-descent.md). Seen only in software GL, and touch only as an emulated tablet:

- Measure a real tablet holding the map and the flight's world at once (the way down and the way up both make the next world behind the one drawing now).
- Run `node scripts/fly-entry-check.mjs --quality high` on a real chip: the dive held only as long as the ground is still coming.
- The hosted Astra ground keeps `src/lib/land/flight/readiness.js`'s contract when it lands (its lane was sent it, through the orchestrator).
