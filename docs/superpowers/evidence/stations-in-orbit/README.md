# The stations in orbit: the numbers

`scripts/stations-orbit-check.mjs`, headless Chromium drawing in software (SwiftShader) at about 3.4 frames a second, quality high, the Falcon, 1280 × 720. `before` is `STATIONS_ORBIT` off (the stations held, as on `main`); `after` is it on. Frame times are slow here and relative; draw calls and triangles are one frame’s, with the traffic passing.

| step | before (held) | after (going round) |
| --- | --- | --- |
| parked at Projects by a link | 29.2 off; 55 calls, 523,489 triangles | 29.2 off; 64 and 68 calls, 531,115 and 556,527 triangles (two runs) |
| 17 s by itself | — | the station went 17.6, the ship stayed with it to under 0.0001 |
| a quarter year on (`worldsBy`) | — | the station 212 from where it was, the ship to under 0.0001 of its place beside it, still at Projects |
| H at Projects (the Hangar, the pause menu’s page) | open in 0.34 s; shut, the ship beside the station | open in 0.18 s; the map frozen under it; shut, the ship beside the station to under 0.0001 |
| the autopilot, Projects to Contact (cruise) | ended in 63 s, 27.51 off Contact; 54 calls | ended in 63 s, 27.52 off Contact; 53 calls |
| flown in by hand to Contact | — | from 47.5 ahead of it on its ring: at it in 10 s, then 25.0 off |
| on foot | — | a station cannot be landed at (as before) |
| the flat map (3D off), a quarter year apart | — | all six stations’ dots moved; a ship saved beside Projects 1.7 px from its dot, then 1.8 px |

A hand approach from behind a station did not close here: the flight steps by the frame, about a third of a second each, and the stations go round by the wall clock, so the ship made about a twentieth of its speed against the station’s full unit a second (the commit log has the traces). On a device drawing at speed it closes at 3.3 against 1.

Pictures: `before-parked`, `after-parked` and `after-parked-quarter` (the station a quarter of a year round, the ship with it); `before-yard`, `after-yard`; `before-trip-end`, `after-trip-end` (a trip to Contact ended); `after-hand`; `after-flat-0` and `after-flat-quarter` (the hexagon at two times).
