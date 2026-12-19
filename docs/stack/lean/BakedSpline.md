# `proofs/Proofs/BakedSpline.lean`

the baked world's reader (`src/astra/bake/baked.js`'s `sampler`). The cubic B-spline's four weights sum to one for any place between texel centres, and each is at least zero there, so a read is a weighted mean of its taps and lies between the lowest and the highest of them: the reader never overshoots, no spike past a peak and no hole under a valley floor (`weights_sum`, `weights_nonneg`, `read_between`). <!-- astra -->
