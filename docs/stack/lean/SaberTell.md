# `proofs/Proofs/SaberTell.lean`

the tell (`src/lib/combat/sevenFormsTell.js`’s `holdFor` and `tellOf`): an opponent’s strike, its own wind-up plus the hold, never comes sooner than the floor (`tell_ge_floor`), a delay only lengthens it (`tell_mono`), a move whose own wind-up is long enough is not held (`no_hold`), and a chain’s link, counted from the end of the last live edge, keeps the floor too (`chain_ge_floor`).
