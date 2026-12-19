# `proofs/Proofs/SaberMeters.lean`

the saber fight’s meters (`src/lib/combat/sevenForms.js`, `sevenFormsForce.js`): health, stamina, posture (the guard) and the Force each stay between nought and their greatest under a spend or a wear (`wear_mem`), a regeneration or a gain (`fill_mem`) and a broken guard’s return (`restore_mem`), and a restored guard is never under the refill (`restore_ge`, the site’s 50 of 100: `refill_in_bounds`).
