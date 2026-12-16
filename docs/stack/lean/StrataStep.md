# `proofs/Proofs/StrataStep.lean`

one bed of a dry world's layered rock (`src/astra/strata.js`'s `bedStep` and the shader's `trBedStep`, part of the `landforms` switch): a cliff over an apron of the bed's own waste. A step lies between nothing and the bed's height (`step_mem`); it never falls as the ground passes the bed's contour, so a bed is never undercut (`step_mono`); and steps stacked stand no higher than their heights together, which is the bound a ray's march is given and the depth a canyon reaches (`two_le`, `stack_le`; `strataBound`, `strataDepth`). <!-- astra -->
