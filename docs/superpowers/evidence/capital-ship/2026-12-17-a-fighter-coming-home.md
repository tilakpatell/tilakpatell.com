# A fighter coming home: 400 m out on the Destroyer's mouth

2026-12-17, the capital engagement builder, for the combat UX and UI lane's three rings on the bay (#3001, 7800429716; the manager's answer, 7800468359). Software GL, Low, 1,280 × 720: this frame shows what draws, not how it looks.

![The TIE Advanced 400 m under the Destroyer's mouth, nose up, the prompt to land shown](2026-12-17-a-fighter-coming-home-400m-low.jpg)

**The address:** `#/deathstar/inside?ship=destroyer&station=hangar`, at `?quality=low`. Enter takes the hangar station and launches. After 6 s the fighter is put at the pose below through the tour's dev hook (`window.__imperialTour.watch.fighter`), with the throttle held back.

**The pose.** All in metres in space, the ship at yaw 0 and pitch 0:

| | place | heading |
| --- | --- | --- |
| the ship | `[0, 0, −94.6]` | yaw 0, pitch 0, the bow −z |
| the fighter | `[0, −455, −212.6]`, 400 m down the mouth's axis | yaw 0, pitch 1.5 (nose up into the bay), 40 m/s |

The prompt shows “Land in the bay”.

**The mouth** (`src/runtime/imperial/capital/sortieRules.js`'s `MOUTH`, in the ship's frame):

| | value |
| --- | --- |
| place | `[0, −55, −118]`: 118 m forward of the middle, 55 m under it |
| axis | `[0, −1, 0]` (out of the bay, down) |
| size | 150 × 150 m |

**The landing's three limits** (`src/lib/capital/hangar.js`'s `BAY`):

| test | limit |
| --- | --- |
| speed | under `BAY.slow`, 60 m/s |
| the angle off the axis | within `BAY.cone`, 0.35 rad (20°) |
| off the axis | within the mouth's half size, 75 m, widened by `BAY.flare` (0.25) for each width out: at 400 m along the axis, 75 × (1 + 0.25 × 400 / 150) = 125 m |
| reach | the funnel begins `BAY.reach`, 600 m, out along the axis |

The reading gives all three as meters: `src/lib/capital/reading.js`'s `bay.landing`, #3330.

**How it was made:** a copy of `scripts/capital-check.mjs` with this one step, run once and not committed.
