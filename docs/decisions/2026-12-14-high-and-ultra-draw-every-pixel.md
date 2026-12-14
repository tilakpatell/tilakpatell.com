# High and Ultra draw every pixel

## Context

The owner, 2026-12-14: “get rid of budgets … and dropping res under load unless the … laptop is shit” ([the photoreal decision](2026-12-14-the-universe-is-photoreal.md)). That decision held the pace and the shared renderer’s watchdog still on a device drawn at High or Ultra (`src/lib/device.js`’s `holdsSharp`) and named what it left: `src/runtime/quality.js` still scaled the picture inside a world’s post chain there. A drawing buffer of 4K or more started under the screen, at 0.77 on Ultra and 0.67 on High (lane U’s `UHD_START`, which had rows for those two levels alone), and on WebGPU the GPU clock’s controller (`src/runtime/dynres.js`) stepped the chain down to 0.67 when the chip’s time ran over. More paths softened on their own: a calibrated step (`pace.set`, and the raw step the runtime and the universe map hand a world from `src/lib/three/calibrate.js`), the classic stage’s ladder (`src/lib/three/stageLadder.js`, four sharpness rungs), the hyperspace crossing’s pace (`src/components/hyperspace3d/pace.js`), and five scenes with a watch of their own: the Death Star’s two stages and its 2D trench run, Metherria, Cybertron’s backdrop and the dot-matrix room.

## Decision

A device that holds sharp draws the screen’s own pixels inside its chain as on its canvas, whatever the size of the buffer and whatever the frames do.

- `stepsAt` gives High and Ultra one step, 1 (`HELD_STEPS`); `UHD_START` is gone. `headroomAt` there sheds a pass at every level past 0 and never scales.
- The GPU-clock controller is not made for them: it has no scale to move, and the pace judges.
- `pace.set` does nothing under `steady`, so a slow measure behind a loading screen is not a softer visit.
- `stageRungs({ steady })` leaves out the sharpness rungs; the stage sheds occlusion, bloom, shadows, then multisampling for SMAA.
- The hyperspace crossing keeps its ratio.
- The universe map and the galaxy read a level that holds sharp as a fixed resolution (`src/lib/videoLook.js`’s `fixedResolution`, the settings panel’s Resolution scaling at Fixed), so neither takes a calibrated step nor a softer post.
- The five scenes keep their ratio and go to the next thing they shed: the Death Star’s stages and Cybertron’s backdrop their bloom, Metherria and the dot-matrix room their shadows; the 2D trench run sheds nothing.

Low and Mid keep every step they had: the 0.77, 0.67 and 0.5 of a chain, the controller, the calibrated step, the ladder’s rungs.

## Consequences

- What a capable machine does when it runs late, plainly: it sheds effects where the scene has a ladder of them (a classic stage’s rungs, a shared-renderer scene’s `shed()`, the flight’s shadows), and then it loses frames. It is never drawn softer.
- A runtime world’s level does not move on High or Ultra, so its `lowerQuality` is not called there and it sheds nothing of its own yet: late, it loses frames at once. One shedding order for every ladder, read by the runtime too, is owed (the runtime’s hand-off, “Left”).
- A 4K monitor at 1× on Ultra draws 1.5 pixels a side for each of the screen’s, 5760 × 3240, through its whole chain; it started at 0.77 of that. Dearer by 1.7 times in pixels on Ultra and 2.2 on High.
- A visitor who wants frames over pixels picks a lower level or a lower Sharpness in the settings panel; both are theirs and neither is capped.
- Not measured on a graphics chip: these containers have none. Frame times at 4K on an Apple M-series Mac and an RTX card are owed.

## Revisit when

A frame time measured on a real chip shows High cannot hold a 4K buffer at a rate worth playing, or the owner asks for an upscaler by name (a temporal one from under the screen is a different picture from a blurred one).
