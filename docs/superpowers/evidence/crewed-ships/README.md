# The gunner’s ride: how smooth a crewmate’s ship feels from its guns

2026-12-09, for [the design](../../specs/2026-12-09-ship-interiors-and-crewed-ships-design.md). The gunner sits in the pilot’s ship on another machine, so the ship they see is drawn from the poses the pilot sends ten times a second. The map draws other players with `protocol.js`’s `sample`, a straight line between two poses 140 ms back. That is fine for a ship seen from outside. From inside it, every pose is a corner the gunner feels.

`src/lib/flight/ride.js` draws the ride instead:

- **On the pilot’s clock.** Each pose is stamped by how long the pilot took to fly from the last one (distance over mean speed, lengthened for the arc a turn flies against the chord), not by when it arrived. A pose that comes late or early no longer bends time.
- **A Hermite cubic between poses,** through each pose’s own velocity (heading, pitch, speed and climb), so the path and its speed run on across every pose (proved: `proofs/Proofs/Crew.lean`).
- **Drawn back far enough** that a pose is nearly always in hand: the mean gap and lag between poses, plus twice the lag’s spread, held to [110, 320] ms. When that changes, the draw-back eases by no more than 5% of real time, so a change never steps.
- **The camera’s own correction** (`follow`): a jump in the ridden pose is held as an offset and faded with a 40 ms time constant, so the gunner’s view never jumps, and a jump too big to be a correction (a jump, a respawn) is taken whole.

## The numbers

A pilot flying a steady circle, poses sent every 100 ms, each one arriving up to `jitter` ms late at random. Over seven seconds at 120 frames a second, the worst acceleration each way of drawing the ship gives the camera (the second difference of position, units per second²). The true one is the circle’s, speed × turn rate.

| speed (u/s), turn (rad/s), jitter | true | `sample` (the map’s line) | `rideAt` (the ride) | the camera (`follow`) | frames past the newest pose |
| --- | --- | --- | --- | --- | --- |
| 300, 1.2, none | 360 | 3,452 | 360 | 388 | 0% |
| 300, 1.2, 40 ms | 360 | 22,672 | 3,618 | 778 | 0.2% |
| 600, 1.5, 40 ms | 900 | 45,708 | 7,256 | 1,771 | 0.2% |
| 2,000, 0.6, 60 ms | 1,200 | 233,841 | 24,030 | 4,688 | 0.4% |

With poses on time the ride is the true circle. With them late at random, what the camera feels is two to four times the true turn, against sixty to two hundred times by the map’s line. Past the newest pose the ride runs on for at most a quarter of a second along its velocity, then holds.

`ride.test.js`’s “what the gunner feels” keeps the camera under three times the true turn at 600 u/s, 1.5 rad/s and 40 ms.

## How to run it

```
npx jiti docs/superpowers/evidence/crewed-ships/measure.mjs
```

[measure.mjs](measure.mjs) prints the four rows above. Its jitter is seeded, so a run gives the same numbers.
