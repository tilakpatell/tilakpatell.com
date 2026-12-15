# `proofs/Proofs/RmFeel.lean`

C-137’s feedback (`src/components/rickmorty/world/feedback.js`). The footsteps and what’s carried make up the whole distance, what’s carried lies in `[0, stride)` (`steps_split`, `carried_bounds`), under 4 steps a second walking and 5 running (`cadence_walk`, `cadence_run`); the frames a hitstop slows fit in it, one frame over at most (`slowed_le`).
