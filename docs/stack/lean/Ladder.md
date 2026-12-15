# `proofs/Proofs/Ladder.lean`

the classic stage’s ladder (`src/lib/three/stageLadder.js`). A sharpness rung, `max (min full floor) (full · k)`, never draws sharper than the stage’s ratio nor softer than the floor, or the start where that is lower (`rung_le_full`, `rung_ge_floor`), is softer for a smaller share and never sharper (`rung_mono`), and a share of one is the ratio itself (`rung_one`); a climb’s wait, `min (2w) L`, only grows from one within the longest and never passes it (`wait_ge`, `wait_le`, `wait_fixed`).
