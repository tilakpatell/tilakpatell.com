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

## The stations from the seat

![The four gun stations from the gunner’s seat, three aims each](stations.jpg)

Rows: the Falcon’s quad-laser well (Chewie), Artoo’s dome on the X-wing, Morty’s bubble under the cruiser, Jesse’s ring mount on the RV’s roof; each at three aims round the ship, the gunner’s HUD over it. Shot on high in software GL (SwiftShader) with `node scripts/crew-shots.mjs <out> high`, the station seated through the dev preview (`window.__universeDebug.gunner(kind, aim)`): no errors in 12 shots. A whole frame there, the map and the station together, came to 49 to 156 draws and 36,000 to 254,000 triangles (the most with a ringed planet in view); the station alone is held under 150 draws and 150,000 triangles by `stations.test.js`.

## The cockpits’ light

![The four cockpits in flight: as seated, the star behind, the shields low](cockpits.jpg)

Rows: the cruiser, the Falcon, the RV, the X-wing, each in flight from the pilot’s seat. Left, the ship as it sat, the star ahead through the glass; middle, the ship turned about, the star behind the hull, the cabin darker and lit by its lamps; right, the shields knocked under 35, the lamps pulsing red. Each cockpit hands its own lights to the rig (`cockpit/rigLights.js`’s `bindRig`), which turns its key toward the map’s star, colours it the star’s colour and scales it by the glass that faces it and the cabin’s exposure; the cruiser’s flat hemisphere is taken to 0.45 of what it was, so its shapes turn from the light. A first run drew the Falcon and the cruiser black: their fill’s colour had gone NaN. `rigLights.test.js` now holds every light a real number.

## The seat in flight

2026-12-11. The owner: “First person mode in the ships is super laggy.” From the pilot’s seat the map was shaded whole behind the cockpit, then the cockpit drawn over it. The universe’s `post.js` now lays the cockpit’s solid parts into the depth buffer at the near plane first (`src/lib/three/depthMask.js`), so the map behind the dash and the frame fails the depth test, and masks the cockpit’s own hidden faces before it is drawn.

Software GL (SwiftShader), 960×540, high, the middle frame of three seconds, three rounds a mode, after 25 s of warming:

| cockpit | cover on (ms) | cover off (ms) | draws on / off | parts in the cover |
| --- | --- | --- | --- | --- |
| Falcon | 120, 122 (34) | 158, 160 (31) | 248 / 162 | 51 |
| X-wing | 66, 70, 34 | 85, 83, 87 | 171 / 143 | |
| RV | 210, 153, 153 | 239, 181, 185 | 242 / 192 | |
| cruiser | 72, 28, 80 | 49, 99, 46 | 323 / 257 | |

A round in brackets is one where the map idled and drew little; the cruiser’s rounds are too scattered to call either way. The cover costs 28 to 86 draws a frame; in software GL, where a pixel’s shading is dear and a draw is cheap, it pays. On a GPU it may not: that is left (the hand-off). The Falcon’s row was taken again with `seat.mjs` once the arms were rigged; the others are from the same measure run by hand before it was a file.

The cruiser’s arms were twelve rigid pieces, each with its ink; they are one skinned rig: Rick’s arms 6 draws with their ink where they were 24, Morty’s 4. A frame of the cruiser’s seat with a crew of two aboard, looking ahead, came to 304 draws and 479,845 triangles at 1280×720 on high (`__universeDebug.crewAs` seating each crew in turn).

```
node docs/superpowers/evidence/crewed-ships/seat.mjs falcon high
```

[seat.mjs](seat.mjs) needs the dev server up (`npx vite --port 5173`).
## Falcon canopy and console, 2026-12-11

![The Falcon from Han’s seat on a landscape tablet, before on the left and after on the right](falcon-glazing.webp)

Both frames use the launch at 1024 × 768 in Chromium with SwiftShader and touch emulation. The daylight now catches the bevels between each hoop and glazing seal. The dark strip below the glass resolves into recessed vents, and the instrument lamps sit inside their bezels. The seated scene used 30 shader programs and 42 textures in both captures.

![The updated launch cockpits from the four pilot seats](cockpits-2026-12.webp)

The Falcon was captured with a touch viewport. The X-wing, cruiser and RV were captured at 1100 × 680. These frames show the instruments and window sightlines from the seat. Boarding fade and idle animation mean they should not be used to measure exposure.

![Galaxy cockpit comparison for the Falcon and X-wing](galaxy-cabins.webp)

The two imported Galaxy cockpits were also rendered against a fixed background at 720 × 440. Each row compares the previous material, the new material facing the sun and the new material with the sun behind the hull. The Falcon used 3 draws and 22,353 triangles in all three views. The X-wing used 3 draws and 15,366 triangles. In the Falcon, one amber lamp stayed at RGB (245, 152, 56) across both new light angles, while the switch beside it went from (78, 71, 72) to (36, 25, 35).
