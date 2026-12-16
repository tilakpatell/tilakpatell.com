# A ram meets, and a TIE met head on is destroyed

**A ram meets, and a TIE met head on is destroyed** (2026-12-16, `claude/combat-ram`). On the owner's GPU run of `ram(9, 'tie')`, he saw a red vignette for one frame, the shields fall from 100 to 40, and nothing else: no flash or sparks where they met, no damage after, and the TIE flying on with the hunter count still 1. In the browser that was two faults.

The hook never rammed. `pose()` holds the ship still (`state.held`), and `shipsHit` is off while the ship is held, so nothing can be met. The TIE came at a still X-wing, swerved round it and fired. The shields fell from its bolts, not from a ram.

A ram would not have killed it either. `contact.js` gave a ram 1 to 4 hits on the other ship, so a regular TIE (4 hits) met at the hook's speed took 2 and flew on.

Now:
- The hook lets go of the hold, holds the throttle open on the game's clock, and holds the TIE to its line onto the meeting point with the magnet's `pull`.
- From 6 units a second of closing speed, a ram into a fighter no longer than 0.6 wrecks it outright (`wreck`), through the same path as a shot's kill.
- A ram flashes real light and throws sparks at the contact (`hitFx.strike`), and leaves a scorch on your own plating there.

In software GL at Low, the hook's ram now reads "Hit a TIE fighter: shields −16", the hunter count goes to 0 and the kill is counted.
