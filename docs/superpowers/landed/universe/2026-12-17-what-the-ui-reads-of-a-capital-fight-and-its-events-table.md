# What the UI reads of a capital fight, and its events table

**What the UI reads of a capital fight, and its events table** (2026-12-17, `claude/capital-fight-reading`; the engagement’s design, piece 3; the combat UX and UI lane’s shape, #3001 7797711278 §0 and §1).

- **`src/lib/capital/reading.js`** (new, 13 tests). `read(...)` is the one read-only face the UX lane draws from. It covers the ship, what is coming at her, the batteries, the targets, the bay, the heavy attacks, the engagement and the held station’s orders, which are the lane’s seven asks.
  - A meter is `{ value, max }`, and a state is one name from `STATES`.
  - It changes nothing it reads (a test holds this).
  - The systems’ own alarm is `systemsAlarm`, on the decks’ thresholds, so the map reads the same rule.
- **`src/lib/capital/events.js`** (new, 4 tests). Every event of a capital fight is in one table that is only ever added to: each type’s own fields, plus the common `t`, `at`, `by`, `to` and `weight` (0 to 1) filled in one place (`shape`). `missing` holds an event to the table, and the test keeps every name the table has ever held.
- **`runtime/imperial/capital/fight.js`**:
  - every drained event is shaped; a fight test holds every event of a 30 s battle whole, its weight between 0 and 1;
  - a heavy attack gives `attack-begin` and `attack-end`, with which attack and on what (a squadrons’ launch begins and ends in one step);
  - a launch from the bay gives `launch`: which ship and which mouth (its place and axis in space), how many (`count`, with the fighters’ ids) and at whom (`to`), as the UX lane asked (#3001, 7798623827), so the fighters are seen coming out;
  - every bolt carries `born` and `muzzle` (`battle.js`’s `spawnBolt`, and the fight for bolts pushed elsewhere), so a shot needs no event.

Nothing is drawn, and no picture changes.
