# A ship come to a great portal parks out past its pull, and is drawn in as it goes forward

## Context

The owner, 2026-12-09: “Fix the jump spawn for the portals to Rick and Morty and Star Wars. The animation is really good but improve it and make it seamless with the jump and when we go forward and the portal is pulling you in”; and before it, 2026-12-10, “spawn the ships further away when we jump to the portals”.

Filmed on the dev server first: a jump to the Curve Rift came out at its middle (`nav.js`’s `parkFor` sent a trip to any portal there), inside its goo, the screen a flat green, and went straight through, the Citadel flashing past. A jump to the Star Wars gate came out 3,000 out at a standstill ([the gate’s pull](2026-12-10-the-gate-pulls-unseen.md)), and the pilot flew the last 600 into the pull by hand: three minutes at cruise (3.3 units a second), or a boost. The hand-off left the reach and the park one number apart (`BEAM.reach`), the owner’s to move.

## Decision

- **Out past the pull, facing it.** A trip or a jump to either great portal stops `GATE_OUT` (1.25) of its pull’s reach from it, nose on it: the gate 3,000 out as before, the Rift 2,000 (its grab reaches 1,600). A trip on through one, flown, still parks at its middle and the pull takes it on the way (a galaxy system’s through the gate; a place past the Rift).
- **Drawn in, not reached further.** Neither pull reaches any further. The portal the ship came to draws it in as it goes forward (`pull.js`’s `DRAW`): W held, its way within 45° of the portal, anywhere out to 1.6 of the pull’s reach. Slow at first, taking hold over 1.5 s, quicker the nearer, it comes to the pull’s own speed at its reach (the gate’s 150 units a second, the Rift’s glide, 420), and the pull goes on from that speed. The HUD says “The gate’s drawing you in” or “The portal’s drawing you in”; the crew and the Rift’s sound wait for the pull.
- **Only a ship come to it, once.** The draw is for a trip’s end there (the scene’s `state.arrived`, a new object each time). Turned away, backing off or sent somewhere else, it lets go, and doesn’t draw that ship again till it comes to the portal again. A ship flown there by hand is left to the pulls’ own rules (the owner’s “if you get too close”).
- **A jump on through it is drawn in by itself.** A jump to a place past the Rift comes out 2,000 out too, and the portal draws it in with no key held (the trip on, `state.then`), on through the Curve to the place.

## Consequences

- From the push: about 5 s drawn in to the gate’s pull and 11 s to through; 1.8 s to the Rift’s grab and 6 s to through. The speed in never steps, under 14 units a second between frames at 60 a second (`pull.test.js`), and what the draw keeps is proved in `proofs/Proofs/Draw.lean`.
- Filmed in software GL at 960 × 540: the jump to each portal, parked, W, drawn in, the pull, and the crossing; and a jump to Squanch, drawn in with no key held, out in the Curve on its way.
- An autopilot trip to the Rift now stops in front of it, as one to the gate did; only one on through it flies into its middle (`trips.js`’s `travel`, `through`).
- Under reduced motion a jump records no trip’s end (`trips.js`’s `planetStop`), so nothing draws the ship: it is flown into the pull by hand, or boosted.

## Revisit when

- The owner wants the ship drawn in from the jump’s end without the push, or out further than 1.25 of the reach.
- On a real chip the gate’s draw feels too slow or the Rift’s too quick (`DRAW.least`, `DRAW.wind`, the speed it comes to at the reach).
