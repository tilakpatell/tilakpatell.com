# A map jump's tunnel lasts seconds, never a blink

**A map jump's tunnel lasts seconds, never a blink** (2026-12-16, `claude/transitions-jump-length`). From the owner's GPU run (main 76efe0a052, Ultra): the jump's tunnel was caught in exactly one frame of a strip drawn every 400 ms, then a hard cut to the arrival.

- `lib/flight/jump.js`'s `LENGTH`: the tunnel held past its own 650 ms was 0 s for a hop and 2.4 s at the map's far side; it is now 1.4 s and 3.4 s. So every jump on the map shows its tunnel for 2 s at least, and the place it comes out at has that long to load under it. Only the universe map reads it (`universe/scene.js`'s `jumpSaid`).
- Tested: `jump.test.js`, a hop's hold never under 1.4 s.
- Left: the drop out at the far end has no flash or settle of its own (the gate's crossing has `reversion.js`'s). That and the arrival's ships sliding in from the edge are in `left/transitions/`.
