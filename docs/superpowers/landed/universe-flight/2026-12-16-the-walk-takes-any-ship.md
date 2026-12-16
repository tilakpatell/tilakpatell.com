# The walk takes any ship

2026-12-16, `claude/walk-any-ship`. The walk aboard was the Falcon’s alone: its plan, its build, its ladder and its words were written into `falconWalk.js`.

- `aboard/walks.js` (tested) holds a row for each walked ship: its name, plan, lazily loaded build, reach, ladder and words. `walks.test.js` holds it to `insideOf.js`’s `INSIDE`: every walked ship has a row, and no other ship does.
- `falconWalk.js`’s `createAboard` walks the row `start({ kind })` names, keeping each kind’s layout, build and lit picture once made. `want(kind)` and `ready(kind)` ask by kind.
- `scene.js` asks by the kind you fly: the stand-up from the seat, V’s walk in, and the build behind the seat all go by `insideOf(kind) === 'walk'`, not by the Falcon’s name.
- Checked: `scripts/falcon-tour-shots.mjs --quality low`, 14 ok and 0 FAIL, the same as before.
- Not done: the RV’s row, which waits for the rooms lane’s `aboard/rooms/rv.js` to be on `main` (`claude/ship-rooms`).
