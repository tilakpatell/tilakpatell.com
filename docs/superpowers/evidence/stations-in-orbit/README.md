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
| docked by hand at Projects from 80 outside it (the worlds’ clock held to the flight’s, below) | at it in 14.95 s flown; let go, 30.2 off, slid 0 | at it in 16.1 s flown; let go, 30.6 off, slid 0.09 in 8 s |
| the same from 80 ahead of it on its ring | 15.05 s; 29.8 off, slid 0 | 11.0 s; 29.1 off, slid 0.05 |
| the same from 80 behind it (a chase, 3.3 against 1.03) | 14.95 s; 30.2 off, slid 0 | 22.3 s; 31.1 off, slid 0.06 |
| the home page’s mini-map (Interests’ teaser, the `home` step), a quarter of the stations’ year apart | — | 13 dots and no station among them: it is drawn for the fandoms alone (`MiniMap kind="fandom"`), so the stations’ going round is not seen there; the six fandom worlds that go round moved 0.03 to 0.05 px in those 215 s, as their years of days say |
| the nav map (M) a quarter year apart, from Projects | — | the other stations’ marks moved 258 to 401 px round the sun’s; Projects, where the ship is, 0; Contact’s card: “Say hello. In the home sun’s system, 140 out from its star, a year of 14 minutes.” |
| on foot | — | a station cannot be landed at (as before) |
| the flat map (3D off), a quarter year apart | — | all six stations’ dots moved; a ship saved beside Projects 1.7 px from its dot, then 1.8 px |

Docking by hand from three sides (the `dock` step) closes from every one. The flight steps by at most 0.05 s a frame (`runtime/runtime.js`’s `MAX_DT`), so at the three or so frames a second drawn here the ship flies about a sixth of its speed by the wall clock while the stations keep the wall clock, and a first try from behind never closed. So the step holds the worlds’ clock to the flight’s own (`state.clock`, the seconds the ship has flown), as a device at 20 frames a second or more has it, and its seconds are flown seconds. Going round, docking from behind takes 7 s longer than held (a chase at 3.3 against the station’s 1.03), from ahead 4 s less, from outside 1 s more; let go, the ship stays beside the station. A device drawing under 20 frames a second has the ship slowed against the stations in the same way, and would find a chase from behind harder than this.

The guide’s tours (`scripts/tour-check.mjs --tour universe,player`, on a build): the universe tour passes, and none of its stops flies to a station. The player tour fails at stop 8 of 9 (“A checklist, and over 310 achievements”: “it asks for ? but ? opened nothing”), and fails the same way on a build of `main` before the stations went round (`d1eb0eb6`): it is not the stations’, and is not mended here.

The first lane’s own before and after, from a check of its own on the same day (the stations held by the same switch): at a first visit’s pose 98 draw calls and 584,339 triangles held, 97 and 584,259 going round, a minute in 114 and 106 calls; the autopilot from the home system’s edge to the station furthest round the sun, 1,000 off, 115.5 s held and 118.7 s going round, parked 29.2 and 27.5 off; a save made beside Projects, opened with the clock a quarter year on, came back 0.009 from its offset to the station.

Pictures: `before-parked`, `after-parked` and `after-parked-quarter` (the station a quarter of a year round, the ship with it); `before-yard`, `after-yard`; `before-trip-end`, `after-trip-end` (a trip to Contact ended); `after-hand`; `after-dock` (let go beside Projects after docking from outside); `after-chart-0`, `after-chart-quarter` and `after-chart-card`; `after-home-minimap-0` and `after-home-minimap-quarter` (the home page’s mini-map at the two times) (the nav map a quarter year apart, and Contact’s card); `after-flat-0` and `after-flat-quarter` (the hexagon at two times).
