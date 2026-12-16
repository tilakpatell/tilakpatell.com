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

A first try made the count continuous (a part of a step, the last one shorter). It took the spikes away and put the flicker on every frame between: the steps’ spacing changed a little each frame, and the samples at a ray’s far end moved by most of a step each time. In the near window, the 95th percentile frame went from 7,797 reversals to 19,452. A march re-slices the gas whenever its count changes, however it changes.

So the count does not change. A cloud with a slot (from 12 radii in, `rules.js`’s `MID_OUT`) is marched at its near steps all the way to its heart (`index.js`), and its slot’s share of the frame is the one those steps give (`rules.js`’s `slotShare`), so the slot is never resized as the eye comes in either. It costs no more than being inside the cloud: a march costs its steps over the pixels the cloud covers, and a cloud far off covers few. The count changes once, where a cloud is first given its slot, 12 radii out, where it is small and the landmarks’ painting is all of it (`paintAt`, from 3 radii out).

What is left changing the count is the pace (`lib/three/pace.js`, a level at a time, an eighth of the near steps each: `budget.js`’s `nebulaAtStep`). It moves rarely, and never back and forth (it waits twice as long after a climb the late frames follow), so a change is one frame, as before.

Tested: `nebula/index.test.js`, “keeps a slotted cloud’s steps and its slot’s size as the eye comes in from 12 radii to its heart” (every level), and the slot’s target the same size at four radii as at one.

## After
