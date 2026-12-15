# `proofs/Proofs/Pay.lean`

Schmeckles’ pay (`src/components/rickmorty/adventure/pay.js`). A win again pays the whole part of its share of a first win and never below nought (`repeat_le`); a visit’s repeats pay no more than its cap of them (`visit_le_cap`) and one more never pays less (`visit_mono`); with the cap times the share under one, they pay less than one first win in all (`visit_lt_first`); Encore’s day of contracts (`encore.js`’s `CONTRACT`) pays no more than all of them done (`day_le`).
