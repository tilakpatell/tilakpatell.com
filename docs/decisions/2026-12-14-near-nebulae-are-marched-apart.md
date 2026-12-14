# A near nebula is marched in a target of its own

## Context

The owner asked for the nebulae to match Astra and go past it (2026-12-14: “fix all of those gaps so it matches astra and goes beyond”), on every level (“Give low everything too just make it work ... just increase performance or lower draw distance”). Astra marches a nursery in up to 146 steps, packed about the cloud’s heart (`nebula.js` in `tilakpatell/astra-universe`). The map marched 12, 20 and 32 even steps (Low, Mid, High; Ultra read High’s row), in the frame’s own pixels, and Low drew a plainer gas with no ionisation fronts.

The map’s dearest pose was already the nebulae’s: in software GL, hiding them saved 740 of about 1,150 ms a frame ([the hand-off](../superpowers/HANDOFF-universe-space.md), “Nebulae, what’s left”). Raising 32 steps to 146 in the frame’s pixels would cost four and a half times that, and High and Ultra no longer lower anything under load (`docs/health/RULES.md`, “Every scene starts from `lib/device`’s tier”). No GPU was at hand to time it on.

Three ways were open: march in the frame and trust the chip; march fewer steps a frame and gather them over frames; or march the near clouds at a share of the frame’s pixels.

## Decision

The clouds nearest (the row’s `nearMax`) are each marched into a target of their own, a slot, at a share of the frame each way: the row’s `scale` with the camera in the cloud (0.36 on Low, 0.45 on Mid and High, 0.6 on Ultra) and its `scaleOut` from outside (0.36, 0.55, 0.65 and 0.8), and the clouds’ draw reads the slot back where that cloud’s square is. The steps are Astra’s, packed as Astra packs them, and each sample takes a few more toward the star that lights it for the shadows the dust casts. Every level marches the same gas; a lower one takes fewer steps. The far clouds, a few steps each and small on the screen, are marched in the frame as before.

## Consequences

- From inside a cloud, where it fills the frame, its steps times the share of the pixels they cover is under what it was on every level but Ultra: 12 × 0.13 = 1.6 against 12 on Low, 48 × 0.2 = 9.7 against 20 on Mid, 96 × 0.2 = 19.4 against 32 on High (`proofs/Proofs/Nebula.lean`, `cost_low`, `cost_mid`, `cost_high`). Ultra’s 146 at 0.36 of the pixels is 53, for the chips Ultra is for. A step is dearer than it was, though: a sample of Astra’s gas is four reads of the volume and more arithmetic than the plain gas Low drew, and each takes its steps toward the star. So Low’s margin is wide on purpose; what software GL measured is in [the record](../superpowers/landed/universe.md).
- Inside a cloud the gas is soft, so a half-size picture of it loses nothing seen: a shot with the slot at the frame’s full size was the same picture at twice the time (3,630 ms a frame against 1,726, software GL). From outside, a cloud’s edge and the holes in a shell are hard, and a half-size slot shows its steps there; the march is cheap from outside (the cloud covers less of the frame), so the slot is larger there on every level but Low, which has no time to spare. It is read back through a Catmull-Rom filter, as a plain linear read facets the gas’s edges. The young stars are still drawn in the frame, at its pixels: they are points, and would not survive it.
- A slot is one more draw and one half-float target a near cloud: two at most.
- The slot is drawn from the clouds’ `onBeforeRender`, as three’s `Reflector` draws its mirror, so `post.js` and `scene.js` know nothing of it. The frame’s target, clear colour and counts are put back after.
- Steps enough to resolve Astra’s fronts blur them, and too few slice them: the fine threads `main` drew inside a cloud were the 32 steps’ slices, and a weave lay over all the gas. So the bright fronts are drawn twice as thin and counted by their mean across each step, in closed form (`nursery.js`’s `nebFront`, `proofs/Proofs/Nebula.lean`’s `front_le_sharp`): crisp where the eye looks along one, with no slices. Three times as thin was tried and showed the volume’s own grid through the sheets (a 64-cubed texture whose finest octave has a cell a texel); smoothing the volume’s interpolation hid that at the cost of plateaus in its broadest octave, which made a shell a mosaic, so it was taken out.
- The march still does not read the scene’s depth: a solid thing inside a cloud is fogged by the whole chord, as before.
- Nothing here was timed on a real GPU. The numbers in the record are software GL’s, which compare only with each other.

## Revisit when

A real GPU says the slots’ scale is wrong either way; or the march gathers over frames (a jittered history), which would let every level take fewer steps a frame for the same picture.
