# `proofs/Proofs/HurtLook.lean`

a hurt ship’s smoke (`src/lib/three/fx/hurtLook.js`). How far a system’s health is under a threshold is a share that only grows as health falls (`share_nonneg`, `share_le_one`, `share_anti`), so each of the smoke’s numbers, an interpolation from its least to its most by that share, only grows as health falls (`lerp_mono`); a puff is never smaller than it was born and only widens over its life (`grow_ge_one`, `grow_mono`), and its density is a share of its most (`thin_nonneg`, `thin_le_one`).
