# `proofs/Proofs/Load.lean`

Dickansh’s world’s loading bar (`src/components/dickansh/loadplan.js`). A stage’s `place` stays in its own stretch of the bar, starts at its start, ends where the next begins and never falls as it goes on; `rise` never lets the bar go back and keeps it in [0, 1]; each of the kolam’s strokes (`kolamFills`) lies in [0, 1], fills as the bar does, and is never more drawn than the stroke before it.
