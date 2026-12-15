# `proofs/Proofs/Night.lean`

a world’s night side, lit by the sky (`src/lib/three/nightSide.js`). `nightOf`, one less GLSL’s `smoothstep` between `deep` and `day`, lies in [0, 1], is nought by day and all of it in the deep night, and never rises as a point turns to its star; `backlitOf`, `max(c, 0)` to a whole power, lies in [0, 1] for a cosine at most one, is nought with the star ahead and only grows as the star comes round behind. `nightSide.test.js` holds what the theorems ask of `NIGHT`’s numbers. It keeps its own `clamp01` and smoothstep cubic.
