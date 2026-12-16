# Deep space: the flicker as a ship comes in to a nebula (2026-12-16)

The owner, on the Veil’s sheet: the nebulae “flicker as your ship gets close”. The orchestrator: find what flickers, and why, before fixing anything.

## How it was measured

`scripts/nebula-approach.mjs` carries the eye in a straight line toward a nebula’s middle, a frame at each small step, the scene’s clock held (reduced motion), and counts at each frame the pixels that changed by more than 12 of 255 into it and as much the other way out of it (`scripts/lib/flicker.mjs`’s reversal, put at its frame by `scripts/lib/nebula-approach.mjs`). A smooth approach changes a pixel one way for many frames; only a flicker turns straight back. Beside each frame it writes what the renderer was told there (`nebula/rules.js`: the detail, the march’s steps, the slot’s share, the painting’s share, the eye’s gain) and the quality step read back from the page (`level()` on the nebulae group).

The eye’s steps are small (about half a per cent nearer a frame), so the gas’s own filaments move under a pixel a frame and the count is the flicker’s, not the motion’s. Low, 480 × 270, software GL, the quality step held at 0, the Veil, from the side the veil-side pose looks from.

## The cause

The march took a whole number of steps, and divided the chord by it. The count grows as the eye comes in (the mid-range’s steps from 4 radii to 12, then the near ones across the detail fade), and every time it went up by one, every sample along every ray moved at once: the gas’s fine grain was sliced anew in a single frame. On `main` (`6e350a12`), each such frame had three to eight times the reversals of the frames round it:

| window | frames | reversals a frame, between changes | at a step change |
| --- | --- | --- | --- |
| 6 to 4 radii (the mid steps, 21 to 24) | 80 | 120 to 350 | 846 (4.76 r), 781 (5.36 r), 504 (5.76 r) |
| 1.5 to 0.9 radii (the detail fade, 24 to 36 steps) | 80 | about 2,200; about 4,500 through the fade, where the count changes every second frame | 18,726 (1.12 r), 17,827 (1.10 r), 16,436 (1.02 r), 7,797 (0.99 r), 7,062 (1.14 r) |

Over the whole approach (12 radii to 0.3, 100 frames, 3.6 % a frame) the step count changed at 24 frames; 90 % of the frame’s pixels reversed at least once, most of them in the fade (1.4 to 0.95 radii).

The other thing that changes the count is the pace: `lib/three/pace.js` moves the quality step a level at a time, and each level took an eighth of the near steps away in one frame (`budget.js`’s `nebulaAtStep`), the same re-slicing. On High and Ultra the pace keeps its sharpness but still walks the levels, so this one is on every tier.

Not yet ruled out: the painting’s crossfade (1.5 to 3 radii, `rules.js`’s `paintAt`). The coarse run went through it at 3.6 % a frame, where the filaments’ own motion swamps the count; its own window is measured below. The gain is smooth by its formula (`adaptGain`); the slot’s share follows the count, so it stepped with it and is smooth with it now.

## The fix

- The march takes a part of a step (`rules.js`’s `stepsAt` unrounded, `index.js` passes it as it is, `shaders.js`’s `nebMarch` takes `ceil(steps)` steps of the chord over `steps`, the last only what is left): a count grown by a hair adds a step a hair long and moves every other sample a hair. The cost is the same (a part of a step costs a whole one, as a rounded count up did).
- The pace’s step is eased (`index.js`’s `EASE`, a step a frame): High’s 146 near steps to 128 over 18 frames, never at once.

Tested: `nebula/index.test.js`, “takes a part of a step as the eye comes in” (no two neighbouring frames’ counts a whole step apart, the shader has no rounding) and “marches fewer steps near at the pace’s softer steps” (eased, never more than `EASE` a frame).

## After
