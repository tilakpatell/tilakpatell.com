# `proofs/Proofs/Pressure.lean`

the hit budget (`src/lib/npc/pressure.js`’s `waitFor`). For a base of nought or more the wait before the next hit is never negative (`wait_nonneg`) and lies between the base times the two halving factors and the base times the two doubling ones (`wait_lower`, `wait_upper`: `FACTORS.least` and `FACTORS.most`); a level’s tokens are at least one (`tokens_pos`).
