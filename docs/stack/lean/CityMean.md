# `proofs/Proofs/CityMean.lean`

a far tower keeps its light (`src/astra/city/lights.js`’s `filtered`). The blend `p + (m − p) · min(1, max(0, w))` of a window pattern towards its mean, over any nonempty set of samples whose mean is `m`, has mean `m` at every weight (`mean_kept`); a weight of nought or less gives the pattern and one or more the mean (`filtered_zero`, `filtered_one`); every blend lies between the pattern and its mean (`filtered_between`). It keeps its own `clamp01`. <!-- astra -->
