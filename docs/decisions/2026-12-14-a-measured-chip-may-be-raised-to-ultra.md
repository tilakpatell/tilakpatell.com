# A measured chip may be raised to Ultra

## Context

Auto gives a chip the level its name earns and High where the name says nothing, “never Ultra on a guess” ([the decision](2026-12-14-auto-follows-the-chips-grade.md), which asked to be revisited once “a measured signal … can raise an ungraded chip to Ultra”). Safari calls every Mac’s chip “Apple GPU”, so an M1 and an M3 Max both start at High there; Firefox rounds names off the same way. The owner, 2026-12-14: “it should aim to work for apple m chip macs but also 5090 rtx and scale it properly”.

What could tell them apart without the name was looked at:

- The renderer tier’s probe (`src/lib/gpuProbe.js`) times a fixed scene with WebGPU’s `timestamp-query`, and gives T0 where that feature is missing before it looks at any time. It has one line, 8 ms, which parts a built-in chip from the rest; no chip’s time on it is recorded anywhere in the repository to set a second line by.
- The GPU clock (`src/lib/three/gpuTime.js`) needs the same feature.
- `maxTextureSize` and the adapter’s limits are the same across the M series. Safari caps the cores it reports.
- The calibration (`src/lib/three/calibrate.js`) times the real picture, but is skipped on the universe map where the resolution is fixed, which it now is on High.

## Decision

The signal is the chip’s own time on High’s own picture: `src/lib/headroom.js`. On Auto’s High, on a laptop or desktop whose chip has no score, eight frames of the universe map or the planet flight are each timed from the start of the frame’s work to the chip having caught up with it (`src/lib/three/caughtUp.js`: the queue’s `onSubmittedWorkDone` on WebGPU, a one-pixel read on WebGL), so the display’s beat is not in the number and no browser feature is needed. The median is a run, kept for the chip and the screen as `tp-headroom`. Two runs in a row under 5 ms, three tenths of a 60 Hz frame, and the next visit’s Auto is Ultra.

## Consequences

- A strong Mac in Safari reaches Ultra after two visits to the map or a flight, without the visitor finding the setting.
- The owner’s rule holds: a weak chip is Low by its name or the renderer tier’s hold, and a raise gives way to both. A chip raised that then struggles at Ultra earns the cap (`capDetail`), which is kept for it and is not raised again.
- A graded chip is never timed or raised: an M1 named in Chrome stays where its score puts it.
- The 5 ms line is reasoned from Ultra’s rows against High’s (1.44 times the pixels on a 1× screen, eight samples for four, a shadow map of four times the texels, twice the grass), not measured: these containers have no graphics chip. The owner’s readout shows a chip’s runs; the line moves when an M1’s and an M3 Max’s are in.
- A timed frame waits on the chip: eight frames a world, twenty apart, after its first eight seconds, on ungraded chips only.
- The score table was checked against public 3DMark figures on 2026-12-14 and left as it is: the RTX 5090 (47,760 Time Spy graphics, 1,165 on the table’s scale against its 1,170) and 5080 (32,333; 789 against 800) agree; the 5070 Ti (27,518; 671 against 730) and the 5060 (13,790; 336 against 300) are within a tenth and on the same side of every line; an M4 Max at 3,621 in Steel Nomad against a laptop RTX 5070’s 3,030 to 3,166 agrees with its 460. One forum reading of an M1 Max (1,754 in Steel Nomad) would put it near 220, under the Ultra line its 290 is over; one reading is not enough to move it.
- Found and left: where Safari’s WebGPU has no `timestamp-query`, the renderer tier is T0 for every Mac there whatever its chip, which keeps a strong one off the T1 paths. Since High and Ultra no longer use the GPU clock’s controller, that feature need not decide the tier; changing it wants a Mac to check the T1 passes on.

## Revisit when

Runs from real chips are in (the line is set by them), or the renderer tier stops asking for `timestamp-query`.
