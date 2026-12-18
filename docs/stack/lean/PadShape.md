# `proofs/Proofs/PadShape.lean`

a controller’s stick as `shapeAxis` in `src/lib/input/padShape.js` shapes it: nought inside the dead zone (`shape_dead`), never outside −1 to 1 (`shape_bounds`), further pushed never less (`shape_mono`), the left the right turned over (`shape_odd`). The dead zone and the curve are the visitor’s settings, so they are variables, under what `LIMITS` allows (a dead zone under 1, a curve not below nought), which `padShape.test.js` holds `LIMITS` to.
