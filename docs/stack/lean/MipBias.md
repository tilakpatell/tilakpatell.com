# `proofs/Proofs/MipBias.lean`

the classic map’s mip bias under its spatial upscaler (`src/lib/three/mipBias.js`’s `spatialBias`). A footprint drawn at render scale `s`, its mip plus `log₂ s`, is the screen’s mip again (`footprint_restored`); below native the bias is `max floor (log₂ s)` (`bias_below_native`), only ever sharpens and never past the floor (`bias_nonpos`, `bias_ge_floor`), is none at native or above (`bias_native`) and is sharper the further down the picture is drawn (`bias_mono`).
