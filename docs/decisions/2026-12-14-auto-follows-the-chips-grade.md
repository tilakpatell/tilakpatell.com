# Auto follows the chip’s grade

## Context

Auto gave Ultra to every laptop or desktop with a graphics chip whose score was 50 or over, and to every chip whose name gave no score at all ([the quality modes design](../superpowers/specs/2026-10-07-quality-modes-design.md), [every chip plays](../superpowers/specs/2026-10-13-every-chip-plays-design.md)). The settings panel’s readout graded the same chip Good or Not graded, while the Quality row beside it said “Auto · Ultra”. The owner, 2026-12-14: the panel says Ultra on a weak work computer, and that is not accurate. A bare “Intel(R) Graphics”, the built-in chip of a late Core, had no score and so drew at Ultra.

## Decision

Auto’s level is the grade’s (`src/lib/device.js`’s `AUTO_BY_SCORE`, on `src/lib/gpuGrade.js`’s `GRADE_AT`): a score under 50 is Low, as the owner ruled on 2026-10-13; under 280 is High; 280 and over (about an RTX 3060 Ti, an M1 Max) is Ultra. A chip whose name gives no score is High, never Ultra on a guess. A bare “Intel(R) Graphics” scores 40, about an Iris Xe.

## Consequences

- The Quality row, the readout’s grade and what is drawn agree: Strong is Ultra, Good is High, Modest is Low.
- Safari’s “Apple GPU” and Firefox’s rounded names start at High, a strong Mac included; Ultra there is the visitor’s pick, which is never capped.
- A mid-range card (an RTX 3060, a GTX 1060, a Radeon 780M) starts at High and no longer has to struggle at Ultra to be capped there.
- A level picked by hand, `?quality=`, the renderer tier’s hold and the cap are as they were.

## Revisit when

A measured signal (the renderer tier’s probe, the GPU clock) can raise an ungraded chip to Ultra, or the score table’s lines move.
