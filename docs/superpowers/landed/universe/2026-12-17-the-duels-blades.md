# The duel’s blades

**The duel’s blades** (2026-12-17, `claude/saber-fight-drawn-d0f908`; after [Vader fights the duelist in the training room](2026-12-17-vader-fights-the-duelist-in-the-training-room.md)). Each fighter in the training room’s duel holds a lightsaber, and the guard meets the blow.

- **The saber** (`src/lib/three/saberBlade.js`, tested). It is the owner’s game’s saber, on the game’s numbers:
  - a hilt lathed in code;
  - a white-hot core and a glow turned to the eye;
  - a trail of where the blade truly was over the last 0.07 s, laid between its real frames (`TRAIL_ROWS` by level);
  - two lights.

  The hand closes on the hilt by its finger bones (`saberGrip.js`).
- **The guard** (`src/components/universe/duel/duelGuard.js`, tested).
  - The sword arm reaches to the form’s guard at rest, and lays the blade across an incoming blow (`meetPoint`). A two-handed form takes the hilt in both hands.
  - It keeps the way it held the blade unless the other way is 0.2 m nearer the shoulder, so a hand never flips round in a frame. A hand let off the hilt eases back with the turn it had.
- **The meeting** (`roomDuel.js`).
  - An attacker is drawn toward its foe over its wind-up, a lunge that meets at 1.75 m so the arms stay out of the other’s chest.
  - While the other’s guard is up, its sword hand turns its blade into the guarding one through the live edge.
  - The camera frames where the two are drawn.
- **Contact.** Sparks, clash flashes and floor scorch on the fight’s blows (`saberSparks.js`, tested).
- **Sound and light.** Each blade hums and swings by its tip’s speed (`duelSound.js`, synthesised, tested). The deck plate’s own shader takes the blades as line lights, and the room dims while a bout is on (`src/runtime/imperial/training.js`). The room’s hemisphere light is gone.
- **Measured** by `scripts/duel-shots.mjs` (seed 7):
  - the gap between the drawn blades at a parry or a block is 0.12 m at the median (0.63 m before the lunge and the bent swing), against a pass of 0.03 m;
  - the script also names the bones that turn most in a frame.

  What is still open is in [the duel’s blades, left](../../left/universe/the-duels-blades.md).
