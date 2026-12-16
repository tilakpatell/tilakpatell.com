# `proofs/Proofs/AstraHaze.lean`

Astra's haze (`src/astra/aerosol.js`'s `aerosolHere` and `visibilityKm`, and `airHazeTint` in `src/astra/air.js`, behind the `air` switch). These are proved:
- **Where the eye is.** For snow and damp each in `[0, 1]`, the column lies between `(1 − s) c` and `(1 + h) c`, and is never negative (`here_bounds`).
- **Its colour.** The haze's tint on a channel lies between grey and the spectrum's own factor (`tint_between`).
- **What it lets one see.** Koschmieder's visibility falls as the column rises: more haze never lets one see further (`visibility_antitone`).

<!-- astra air -->
