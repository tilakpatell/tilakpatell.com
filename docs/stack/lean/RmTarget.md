# `proofs/Proofs/RmTarget.lean`

what E picks (`src/components/rickmorty/world/rules.js`’s `targetScore`). A score lies in `[0, 1 + FACING]` (`score_bounds`); of two equally faced the nearer share of its reach comes first (`nearer_wins`), of two equally near the one more in front (`faced_wins`), and one straight ahead beats one right behind unless more than `FACING` further off (`ahead_beats_behind`).
