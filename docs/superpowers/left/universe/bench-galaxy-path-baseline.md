# The light bench's galaxy path, measured by the galaxy's own shadow

`scripts/preview/light-bench.html` now draws the galaxy path's `&shadow=hero` cases through `galaxy/hullShadow.js` (`claude/bench-galaxy-hull-shadow`). The galaxy's shadow edge, against the reference: edgeWidth 1.10 → 0.07.

One gate row drifts. In `xwing-shade/deep`, the universe and galaxy pictures are 0.575 apart, against a 0.491 baseline. That is the stand-in's number, and the bench no longer measures the stand-in. The galaxy's shaded side is 20 to 25 times the reference's light either way, because of its ambient and fill: the ship-light lane's.

The light ground-truth lane decides whether that row's baseline is re-recorded for the measure's change (`node scripts/light/bench.mjs --ci --rebase` lowers only) or the case keeps the stand-in until the galaxy's shade is fixed. The space-flight shadow lane, 2026-12-16.
