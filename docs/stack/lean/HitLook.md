# `proofs/Proofs/HitLook.lean`

a hit’s flash (`src/lib/three/fx/hitLook.js`). Past its rise, the flash’s share of its peak, `(1 − (a − r)/(L − r))²`, is a share (`fall_nonneg`, `fall_le_one`), only fades (`fall_anti`) and is out at the end of its life (`fall_end`).
