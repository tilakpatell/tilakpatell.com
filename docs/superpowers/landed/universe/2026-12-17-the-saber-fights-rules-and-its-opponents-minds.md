# The saber fight’s rules and its opponents’ minds

**The saber fight’s rules and its opponents’ minds** (2026-12-17, `claude/saber-rules-and-minds-60591d`; the lane “saber combat and character rigging”, part 3; [the design](../../specs/2026-12-16-saber-combat-system-design.md)). Its part of the map: [the saber fight](../../../architecture/saber-fight.md).

- **The rules** (`src/lib/combat/sevenForms*.js`, pure, a test before each). They cover:
  - stances with their own reach, and a loadout of stances;
  - a parry that cannot be mashed, and a guard meter that breaks and comes back;
  - a dodge spread over its time;
  - the Force on a meter of its own (push, pull, slow, hold);
  - finishers that are earned and can be broken off;
  - a tell no shorter than a floor by level;
  - one clock of 1/120 s with a hit-stop.

  Nobody is held out of control past 1.6 s, and the walls are a room’s bounds.
- **Its opponents’ minds** (`sevenFormsMind.js`, `sevenFormsRead.js`, `sevenFormsSquad.js`, `sevenFormsCast.js`).
  - A mind sees the player as they were a human reaction ago, and is sometimes wrong.
  - It learns the player’s habits and chooses an option by a score. It can press, delay, feint, bait, punish, track a dodge, recover, switch form, use the Force or finish.
  - Several opponents take turns through the living cast’s hit budget.
  - Who each one is comes from the cast’s personas and levels; the adapter keeps no table of its own.
- **What the screen reads** (`sevenFormsHud.js`, read-only).
  - `hudOf` gives the meters, the stance, the parry still open with the player’s own window, each opponent, the strike coming soonest with its bearing, and the lock’s order.
  - `tellLook` is the one look of a tell, its `late` cue a share of the player’s own window.
  - The fight’s blows carry `weight`, a parry how `early` it was and a death `how`. A press never used is a `refused` event with its reason.
- **One sense of a side.** `sevenFormsMotion.js`’s `rightOf` puts a fighter facing +z with its right at −x, as three.js draws it. A dodge, a bearing and a read of the side a player breaks all take it from there.
- **Measured** ([the evidence](../../evidence/saber-combat/README.md), 4400 seeded fights). Taken before the grace fix and the two fixes of the same day; the figures are run again after the three meters.
  - A reader holds the early parrier to 9.6 parries a minute against 13.6.
  - It beats the dodger 54 % to 39 %, and the heavy hitter 53 % to 33 %.
  - The player is hurt more at each harder level: 28, 54, 58 and 62 % of its health, easy to outlaw.
- **Proved** in `proofs/Proofs/SaberMeters.lean`, `SaberParry.lean`, `SaberTell.lean` and `SaberTurns.lean`, with their notes under `docs/stack/lean/`.
