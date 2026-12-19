# The duel's blades

The training room's duel (`src/components/universe/duel/`) draws both blades: the owner's game's saber in each hand, its guard and the lunge bringing them together, sparks, flashes, scorch, the hum and the blades' light on the deck (`landed/universe/2026-12-17-the-duels-blades.md`). Left:

- Blades that touch every time the fight says they met. The gap between the drawn blades at a parry or a block, measured by `scripts/duel-shots.mjs`, is 0.12 m at the median (from 0.63 m before the lunge and the bent swing); the pass is under 0.03 m, the blades' own width, at the 95th in a hundred. The next step is to find the contact in the frame from the swept segments (`lib/combat/blade.js`'s `clash`) and hold both arms there for the clash, rather than aim at last frame's blade.
- The lunge can bring the attacker's arms into the defender's chest at the closest (1.45 m between the bodies): a collision of the arms with the other's body, or a wider `LUNGE.meet` traded against the gap.
- The trail at a fast swing reads as a flat coloured sheet; it wants the blade's motion blur (a smear that is brightest at the blade and thins with age across its width), not a fan.
- The sound is synthesised and wired, but not heard: the checks' fight is silent. To be listened to on the owner's speakers, the hum against the room's own sound.
- The light on the faces: the blades are lit on Vader's glove and the duelist's hands at 100%, but no crop yet shows a face lit by a blade, and none compares one with a film still.
