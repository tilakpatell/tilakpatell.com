# The big landmarks are drawn at their true size: no sun or black hole is held on the sky

## Context

The owner, 2026-12-14, for the second time that day: “I still don't like how we can see the stars/planets glow for our custom planets anywhere it makes it look bad.” The scale study (`docs/superpowers/evidence/scale-study/` on its branch) found the cause in two layers that enforce least sizes. One is `src/components/universe/farStars.js` (the far worlds, the stars’ lane’s change). The other is `src/components/universe/landmarks.js`: the Maw and every big star were drawn no smaller than 4 degrees across from anywhere, and the Lantern 2.5, each a disc in a glare with rays. Through the map’s 34 degree lens at 1080 pixels 4 degrees is some 123 pixels; a far sun’s true disc from home is one to three.

## Decision

`landmarks.js` holds none of them at a least size (`LEAST` is nought for a star, the Maw and the Lantern). Each is drawn at its true angle from where the camera is. While that is a few pixels (under `SHOWN.plain`, 8) a star is a plain disc of its own light, with no glare and no rays; its near picture, the disc in its glare, comes in between 8 and 40 pixels across, which is where the real thing takes over anyway. One under a pixel across (`SHOWN.least`) is not drawn. This reverses the least sizes of the map’s spread (2026-10-08, “so they read from anywhere on the map”), on the Photoreal rule (`docs/health/RULES.md`).

## Consequences

- From home, the far suns are points a pixel or two wide or nothing, and the Maw is its true disk. Nothing glows on the sky that is not there at that size.
- A far place is no longer found by its glare. Finding one is the nav map’s and the route markers’ job.
- The Maw’s hand-over keeps its bound (`HOLE_REAL_MOST`); with no least size the other bound is gone.
- The glare of a star close to (the near picture, the lens’s flare, the corona) is not this change’s: `sun.js`, `flare.js` and the deep-space stars’ own glow quads are as they were, and are the next step of the study’s plan.
- Every level draws the same: the rule has no tier.

## Revisit when

The stars’ lane’s `src/lib/space/apparent.js` is on `main`: the landmarks then take their point’s size and light from that one law, in place of the plain disc here.
