# One capital engagement a place, the tour's fight its view

**One capital engagement a place, the tour's fight its view** (2026-12-17, `claude/capital-fight-one-battle`; the engagement’s design, piece 4).

- **`src/lib/capital/engagement.js`** (new, tested): one engagement for each place, holding its battle, its own time and its events.
  - It is stepped once a frame on the frame’s own timestamp, whoever calls it: a stale stamp does nothing, and a gap is clamped to `DT_MAX`, 0.1 s.
  - Each view reads every event once through a reader of its own, up to `KEEP`, shaped to `events.js`’s table.
- **`battle.js` and `space.js`** move from `src/runtime/imperial/capital/` into `src/lib/capital/` as plain moves, with barrels at the old paths, so no caller changes. Their tests (`flak.test.js`, `space.test.js`) move with them.
- **`runtime/imperial/capital/fight.js`** is the tour’s view of the place’s engagement:
  - `fight.engagement` and its battle;
  - `fight.tick(stamp)`, which steps it once a frame;
  - its events through a reader of its own;
  - a fight made again is a new engagement of its place;
  - `fight.reading()` gives the engagement’s one reading (`lib/capital/reading.js`’s `read` of this fight), so every screen and the decks’ boards read it and none works it out again (the lane manager’s ruling, #3001 7800605465);
  - the tour’s loop ticks it with the frame’s own timestamp: the one line `fight.step(ms / 1000)` became `fight.tick(now)` in `src/runtime/imperial/tour.js`, on the manager’s ruling and said first on #3001 (7800006802). Nothing else in that file changed.
- **Carried by a merge:** #3330’s branch, since `events.js` is built on here.

What is left is in `docs/superpowers/left/universe/capital-one-battle-the-rest.md`.
