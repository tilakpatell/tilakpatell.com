# Capital-ship rules proved in Lean

2026-12-15, `src/lib/capital/`. The owner’s rule is that maths is proved in Lean (`docs/health/RULES.md`); the session that wrote these rules could not fetch the toolchain (the proxy refused GitHub’s release downloads), so their bounds are held by the tests alone. State and prove, in a new proof file, proofs/Proofs/Capital.lean, with its note beside the others in docs/stack/lean/:

- `stepHelm`: a turn rate never passes `turnMax`, the speed never passes `speedMax`, and from rest full speed takes at least `timeToFull` (the speed rises at `accel` at most).
- Each later rule of `src/lib/capital/` that is maths (a bolt’s lead, a battery’s heat and its lockout, a system’s repair), as it lands.
