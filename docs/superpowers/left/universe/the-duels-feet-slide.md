# The duel's feet slide

In the training room's duel (`src/components/universe/duel/`) a planted foot still moves over the floor. `scripts/duel-shots.mjs` measured it on the seeded fight (seed 7, 600 frames at 1/60 s): the lower foot, on the floor in two frames running, moved at a median 1.1 m/s and 4.4 m/s at the 95th in a hundred, where a planted foot should be under 0.05. Nearly all of it is in the walk blend (`feet`: the fighter's root at 0.85 m/s while its lower foot moved 3 to 5 m/s, early in the stride's phase), so the walks' own speeds (`lib/three/duelGait.js`'s `STRIDE`, the owner's game's numbers) are not the ground speed these clips give on this figure, or the blend's phase puts a swinging foot lowest.

To do, in order:

1. Measure each walk clip's own foot speed on the figure (the stance foot's speed in the clip, per second at rate 1) and put those numbers in `STRIDE`, with a test that reads them off `vader.anim`.
2. Lock a planted foot: a foot is planted when the clip says so (its toe low and still in the clip), its place on the floor is held while it is, and the leg is reached to it by two-bone IK (hip, knee, ankle, the knee's pole kept forward), let go over a few frames as the clip lifts it. Off for a strike that travels, whose root is the clip's own.
3. The pass is a planted foot under 0.05 m/s median on the same seeded fight, at Ultra and Low, with a strip of a walk's frames beside it.
