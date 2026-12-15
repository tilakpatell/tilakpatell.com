# `proofs/Proofs/Pacing.lean`

how Dickansh’s world keeps to the clock (`src/components/dickansh/pacing.js`). An ease `follow` stepped for `a` seconds then `b` lands where one step of `a + b` does, so every frame rate eases the same path (`follow_add`); it stays between where it was and where it goes (`follow_between`, `follow_between'`), and `share` is its step’s part of the way, in [0, 1]; a frame’s time read off the clock (`frameTime`) is above zero and never past its cap or its fallback; a long frame’s equal `slices` add up to it, each no longer than the step.
