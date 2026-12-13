# The boost comes and goes from still, and darkens the edges far less

## Context

The owner, 2026-12-09, of the boost’s look ([the decision](2026-12-09-the-boost-look.md)): “Make the acceleration and decelleration effect more smooth when flying the shop and the vignette less”.

Four parts of it turned a corner in a frame, on both maps that fly a ship (the universe’s and the galaxy’s, which share `lib/flight/speedFeel.js`):

- The lens kicked: the boost lighting set the scene’s `kick` to 1, 2° wider at once (1.5° going into super speed), let go over half a second.
- The bloom flared to 2.2 times its strength in a frame (1.3 into super speed, 1.25 dropping out), and the drop-out’s jolt shook at once.
- The levels (the rush, super speed’s warp) each followed the speed on one exponential ease, which sets off at its whole rate the frame the speed turns. `ship.js` gains and loses speed at a steady rate, so its speed turns a corner as the boost lights, as it reaches the boost, as it is let go and as it gets back to the cruise.
- The chase camera backed off by the ship’s own speed (`flight.js`’s `chaseDist`, the galaxy’s `chaseView`), so it moved with those same corners; and the surge, `4s(1 − s)`, set off at its fastest, its most 0.2 s in. The lurch out of super speed, `sin`, did too.

The Edge rush darkened the picture’s sides to 0.85 at a full boost (`RUSH.vignette` 0.75 over the pass’s own 0.3), a fifth as bright as at the cruise. The hand-off had it as the next to go if the owner read it as the background changing.

## Decision

Every part sets off from still and settles still. A level is two exponential eases one after the other (`follow`: a critically damped follow), each a little under twice the one it was (up 7 and 4.5, down 3.5 and 2.8), so it gets as far in about the time it did. The boost lighting and going into super speed are each one curve, `bump` = `(4s(1 − s))²`, `s` dying at 2.5 a second: the surge, the flare and a swell of the lens (2° and 1.5°, in place of the kick) come in from nothing, are all there 0.28 s in and go. The lurch out of super speed is `sin²`, and its flash and jolt ride on it. The chase camera reads the speed eased the same way (`pace`, at 6 a second, held to 2.5 boosts), not the ship’s.

The Edge rush darkens the sides by 0.15 at a full boost, to 0.45 at most, and draws the dark in 0.03 where it drew it 0.06: the sides four fifths as bright as at the cruise. The pass’s own vignette (0.3) is as it was.

## Consequences

- Measured on a boost as `ship.js` steps it (the cruise, the boost gaining 6.48 a second held three seconds, let go braking at 10), frame by frame at 60 a second: the most the lens moved in a frame went from 2.0° to 0.21°, and the most that changed from one frame to the next from 2.0° to 0.075°; the chase camera’s from 0.019 of a unit to 0.0034. `speedFeel.test.js` holds them under 0.1° and 0.05 (the eased speed), and the blur’s under 0.0004.
- In a browser (software GL, the Falcon at high, `scripts/boost-shots.mjs`’s held boost), the picture’s outer tenths read 11 of 255 on `main` and 45 here, its middle fifth 102 and 114 (the two runs flew to different places, so it is a rough measure).
- The look trails the speed a little more at its start (the rush 63% of the way in 0.31 s, where it was 0.25 s) and lets go about as it did (90% in 1.1 s). The boost still lights at once for the scene’s sound and crew (`lit`).
- The galaxy’s camera, which backs off further at speed than the map’s (up to 1.35 at 30), moves without its corners too.
- `speedFeel.js`’s look loses `kick`: the scene’s `kick` is for crashes and hits alone. A flash is asked for every frame its curve runs, not the moment’s frame alone; the scene’s flare takes the larger of it and its own decay as before.
- `proofs/Proofs/Boost.lean` states the new curves and proves them: the surge’s and the lurch’s are nothing at their start and under the square of the time since, a level never passes where it is going and from still moves a frame by no more than `(k dt)²` of a leap, where one ease moved `k dt`. `lake build` ends “Build completed successfully” with no warning.
- Seen in software GL only, as the boost was: feel it on a real chip and a tablet.

## Revisit when

- The owner finds the boost slow to take hold, or wants the lens’s kick back as a punch.
- The owner wants the pass’s own vignette lighter too, or the darkening at a boost gone.
- `ship.js`’s speed itself is to ease onto the boost and the cruise rather than gain at a steady rate.
