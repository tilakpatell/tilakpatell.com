# `proofs/Proofs/GroundFields.lean`

what lies on Astra's ground by its shape (`src/astra/groundfields.js`: `crestOf`, `rockShare`, `snowDepth`). The crest lies in [−1, 1] whatever the curvature (`crest_mem`); the share of bare rock lies in [0, 1], never falls as the ground steepens and never falls from a hollow to a crest (`rock_mem`, `rock_mono_steep`, `rock_mono_crest`); the snow's drift factor lies between `1 − k` and `1 + k` (`drift_mem`); and the snow lying is in [0, 1] and never more than `1 + k` times what fell (`snow_mem`, `snow_le_fall`). <!-- astra -->
