# The dogfight’s maths, stated and proved in Lean

The owner’s rule is that a rule which is maths is proved (`docs/health/RULES.md`, “Maths is proved in Lean”). Three of `src/lib/combat/flight/targeting.js`’s landed on 2026-12-15 with tests and no proof, because `lake` was not on the session’s machine and nothing it could run builds `proofs/`. To state over the reals in a new module of `proofs/Proofs/`, with its note under `docs/stack/lean/`:

1. `helpCone`: for every hand, size and distance, `floor ≤ assist < edge`, and `assist` does not fall as the distance does.
2. `leadQuality`: within 0 and 1 for every input, not rising in the wobble or in the time of flight, not falling in the size.
3. `solve`’s `turnAhead`: the point it gives is at the target’s speed times the time along a circle of radius speed over turn rate from where it was, and it tends to the straight line’s point as the turn rate goes to nought.
