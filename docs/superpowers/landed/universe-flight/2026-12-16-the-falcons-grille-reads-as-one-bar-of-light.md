# The Falcon’s grille reads as one bar of light

2026-12-16, `claude/engines-falcon-bar`. From the owner’s RTX 5090 frames of `claude/engines-flight` (Ultra 3840 × 2160 and Low): the Falcon’s grille was a row of thirteen separate blue rectangles with dark gaps, nearly black at idle, its centre 0.03 at cruise.

- Cause: a slot’s glow (`nozzleGlow.js`) was multiplied outright by the picture the file paints on its `Drive` strip, so each of the file’s bars cut the light to black. Now the light fills behind the bars and shows between and through them, and the bars stay drawn over it (`GLOW.bars`, 0.4). Round nozzles are unchanged. The file’s strip, its picture and its colour are as the owner made them.
- Looked at on software drawing only, for a check: brighter and more even along the strip. Dark gaps remain where the frame in front of the strip (the file’s own geometry) crosses it.
- Not done: idle is still dim, and white past the lip at boost ([what is left](../../left/universe-flight/every-engine-onto-one-system.md)).
