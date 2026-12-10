# The Star Wars gate’s pull is unseen, and takes you only close in

## Context

The owner, 2026-12-10, after [the gate’s beam and gravity](2026-12-10-the-gate-pulls-with-its-beam-then-its-gravity.md): “I also don’t like the beam animation and I think we can make it much better for Star Wars galaxy”. A beam that struck out from the gate and held the ship in a column of light was made and filmed. Before it shipped: “Get rid of the beam I don’t like it”, and “Make it suck you in invisible or something if you get too close”.

The beam caught a ship 4,500 units out, more than three times the gate’s lock (1,400), and drew a cone, rings and 480 motes from the gate to the ship the whole way in.

## Decision

- **No beam.** Nothing is drawn while the gate’s pull has the ship (`universe/gravityWell.js` draws only the well, once gravity has it). You feel it: the camera shakes a little (`shake`, a tenth at most), the ship is hauled toward the gate and turned for it against your hands, and the HUD says “The gate’s pulling you in! Hold boost to break free”. Breaking free says “Broke free of the gate’s pull”.
- **Only close in.** It catches a ship at `BEAM.reach` 2,400, a thousand short of the lock, where the gate fills nearly a third of the view’s height. The haul is as it was: from 150 units a second at the reach up to 900 at the lock, about 2.7 s of it.
- **Gravity, then, as before**: the swirl into the eye, its streaks and ripple, the riding camera.
- **A trip to the gate stops out past the pull**, `GATE_OUT` (1.25) of its reach: 3,000 out, where it was 5,625.
- The names stay (`BEAM`, the kind `'beam'`, the `'beam'` event): they’re the pull’s, kept from the beam that drew it once.

## Consequences

- The first you know of the pull is the shake, the ship turning and the HUD’s words; flown in by hand you have 600 units to fly from the park, not 1,125.
- Nothing is drawn in the caught phase: the cone, the rings and the motes are gone from the frame, and `tractorBeam.js` was never merged.
- A trip parks 3,000 out, nearer than the 5,625 the owner’s “spawn the ships further away” gave; still well out past the old 222, the whole gate ahead.

## Revisit when

- The owner wants the pull seen after all, or felt more (a sound, a stronger shake), or reaching further.
