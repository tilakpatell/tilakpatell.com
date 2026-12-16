# `proofs/Proofs/CityLots.lean`

a block’s frontage cut into lots (`src/astra/city/lots.js`’s `frontage`). For `n ≥ 1` lots whose weights lie in `[1 − J, 1 + J]` with `JITTER = J < 1`, each lot `L · wt i / Σ wt` wide: the widths sum to the frontage exactly (`sum_width`); every lot has a width (`width_pos`); none is narrower than `frontage`’s `least`, `L (1 − J) / (n (1 + J))` (`width_least`), nor wider than `L (1 + J) / (n (1 − J))` (`width_most`). <!-- astra -->
