# `proofs/Proofs/CrashSmoke.lean`

a crash’s smoke and its sparks (`src/components/universe/crashSmoke.js`). A puff’s alpha `m · min 1 (age / f) · left²` lies in [0, m] and only thins past its middle (`alpha_nonneg`, `alpha_le`, `left_anti`); its wrapped light `((1 + c) / 2)²` is a share and grows toward the light (`wrap_nonneg`, `wrap_le_one`, `wrap_mono`); a spark or a plate skipping off the ground (`fallOn`) goes back up and never comes off faster than it met it (`skip_out`, `skip_slower`).
