# Auto follows what the map measured, and the panel says what is drawn

## Context

[Auto follows the chip’s grade](2026-12-14-auto-follows-the-chips-grade.md) made Auto’s level the grade of the chip’s name, and High where the name gave no score. The owner, the same day, on a laptop with built-in graphics: the panel says High and “2×”, the picture looks bad, and at High it should not run at all.

Both halves were true. Reproduced with the chip named “AMD Radeon(TM) Graphics” over software WebGL (1366 × 768, a 1× screen): the panel read “Auto picks High on this machine” and “up to High’s 2× limit”, while the map’s own calibration (`src/lib/three/calibrate.js`) had walked the picture to its last step as it loaded, half its pixels a side with the blasts, the rocks’ relief and the planets’ air shed (`src/components/universe/qualityStep.js`). The name was a guess that a measure had already answered, and the panel showed the guess.

A name with no model was also read as no name: “AMD Radeon(TM) Graphics” (every Ryzen’s own chip), Iris and Iris Plus as macOS writes them, Mesa’s “Intel(R) Xe Graphics” and the old Intel chipsets all had no score, so each was High.

## Decision

- **A built-in chip is graded by its kind** where its name gives no model (`src/lib/gpuGrade.js`’s `BUILT_IN`): a Ryzen’s own chip, any Intel name that is not an Arc, a Windows laptop’s Adreno. Each is under High’s line, so Auto gives it Low.
- **Auto is held by what the map measured** (`src/lib/device.js`’s `measuredAuto` and `holdMeasured`, called by the map once its calibration ends): at High, a picture that needed step 2 or 3 is Medium and one at the last step is Low; Ultra goes to High. Kept for that chip for thirty days (`MEASURED_DAYS`), then measured again. Only where Auto read the level off a name: a laptop or desktop with nothing picked.
- **The panel says what is drawn.** The Quality row says why Auto is under the level the name earns; the Render resolution row says what 100% is, where the level stops, and what the world that is up draws now; a world made before Auto moved is offered its reload (`src/components/settings/drawn.js`).

## Consequences

- The level the panel names is the one drawn from the next load; on the load that measured it, the panel says the level, that the world was made at another, and the percentage it is drawing.
- A weak chip with a strong-sounding or unknown name spends one load at High softened to its floor, once a month. A chip held at Low is not measured there (the map does not calibrate on the low tier), so it is High again for one load when the hold ends.
- A good built-in chip named without its model (a Radeon 680M as “AMD Radeon(TM) Graphics”) starts at Low and on the renderer tier’s T0. The visitor’s pick is never held down.
- Only the map measures: a heavy world’s calibration says how heavy that world is, not how weak the chip is.
- The runtime’s quality takes a held level before the next world is made (`src/runtime/quality.js`’s `follow`), never under the world that is up.

## Revisit when

A measure can raise Auto as well as lower it (the renderer tier’s probe on a chip held at Low, a calibration on the low tier), or the map stops being the first thing most visits draw.
