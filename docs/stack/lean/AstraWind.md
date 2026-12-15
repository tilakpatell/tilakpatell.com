# `proofs/Proofs/AstraWind.lean`

the wind aloft on a generated world (`src/lib/space/jet.js`, read by `src/lib/space/world.js`’s `jetOf` and `windOf`). The jet, the thermal wind held to the speed a contrast can drive, is never negative and never past that bound (`jet_nonneg`, `jet_le_bound`); a faster turn gives a weaker thermal wind (`thermal_anti`); the smoothstep lies in [0, 1] and only rises there (`ease_mem`, `ease_mono`); so the wind at a height lies between the surface wind and the jet (`wind_mem`) and only rises with height (`wind_mono`).
