# The fight's events for the screen

**The fight's events for the screen** (2026-12-17, `claude/ship-fight-events`). `src/lib/combat/flight/fightEvents.js` (pure, tested) gives the flown ship's fight as the events the combat UX and UI lane asked for and the ships' detail and destruction lane agreed (#3001, 7800882614), in the shape of 7797711278 §0 and the capital fight's `src/lib/capital/events.js` (#3330): `type`, `t`, `at`, `by`, `to`, `weight`, then a type's own fields. There are nine types: `struck`, `system-hurt`, `system-out`, `system-back`, `part-lost`, `ship-lost`, `hit`, `kill` and `blast`. The six #3330 already has keep its names. Each `weight` is 0 to 1, from the rules' own numbers:
- a blow's share of the hull, halved on a shield (`struck`, `hit`, raised on a weak spot);
- what a system has left;
- a lost part's mass share;
- a kill's length on a log scale;
- a blast's radius against its distance.

`fightEvents.test.js` holds the names, the fields and the weights. It is not wired into a scene yet: its table was posted on #3001 first.
