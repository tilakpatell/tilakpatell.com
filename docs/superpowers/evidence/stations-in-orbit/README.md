# The stations in orbit: the home system at two times, and the numbers

The pictures and numbers for [the stations go round the home sun](../../../decisions/2026-12-05-the-stations-go-round-the-home-sun.md). Software GL (SwiftShader), high, 1280 × 720, 2026-12-05. The after is this branch; the before is the same branch with `systems.js`’s `STATIONS_ORBIT` off, so the stations stand where they were laid and everything else is alike. Each picture is two shots side by side, half size.

Made by `node scripts/stations-orbit-check.mjs` (its header says what each step does), run as `--label after` and, in a second checkout with the switch off, `--label before`. The worlds’ clock is moved on a quarter of the stations’ year (215 s) by the scene’s development hook, `__universe().worldsBy`. A station is `projects` unless said.

## The year

All six share one ring, 140 round the home sun, so they share one year by `lib/space/year.js`’s law: 4,887 turns of the worlds’ cycle of 2^22 s, 858.3 s (14.3 minutes), 1.03 units a second. A quarter of a year is a chord of 198 on the ring; measured, a station went 224 between two reads a quarter apart (the quarter, plus the seconds between the reads).

## The home system at two times

![the home system on a first visit with the stations held, and with them a quarter of a year on](home-system-two-times.webp)

Left: a first visit with the stations held. Right: a first visit, a quarter of a year on. The six names have gone a quarter of the way round the sun; the ship, the sun, the giant behind and the belt are where they were.

## A first visit

![a first visit, held and going round](first-visit.webp)
![a first visit’s first minute](first-minute.webp)

| | before | after |
| --- | --- | --- |
| the start | `arrival` | `arrival` |
| the ship moved in its first minute, no hand on it | 0 | 0 |
| each station went in that minute | 0 | 64.06 |
| at a place | none | none |

The arrival parks 920 off the sun and is beside no station, so nothing carries it and nothing should.

## Parked, a save and a link

![parked beside Projects, and a quarter of a year on](parked.webp)
![a save resumed a quarter of a year on, and a link to Contact a quarter of a year on](save-and-link.webp)

| | before | after |
| --- | --- | --- |
| `/universe/projects`: the park, off the station’s middle | 29.2 | 29.2 |
| in 13 s by itself, the station went / the ship drifted from its park | 0 / 0 | 13.5 / 0 |
| a quarter of a year on, the station went / the ship drifted | 0 / 0 | 224 / 0 |
| each station drawn where the map has it | | 0 off |

The save the scene wrote beside Projects, opened in a browser whose clock runs a quarter of a year ahead: a `resume` at `projects`, [11.18, 0.3, 26.98] from the station against [11.17, 0.3, 26.98] when saved (0.009 apart, the save’s hundredths). `/universe/contact`, opened a quarter of a year on: at `contact`, 27.5 off it.

## The maps

![the nav map at two times](nav-map.webp)
![a station’s card on the nav map](nav-map-card.webp)
![the flat map at two times](flat-map.webp)

The nav map is drawn from the ship, which is carried with its station: Projects stays put on it and the other five go round (183 to 465 px in a quarter of a year, at the home system’s scale). A station’s card: “Say hello. In the home sun’s system, 140 out from its star, a year of 14 minutes.” The flat map (3D off, which draws `MiniMap.jsx`, as the home page’s mini map does) at two times a quarter apart: each station’s dot went 13 to 27 px round the sun’s.

## An autopilot trip

![the trip’s end, held and going round](trip.webp)

From the home system’s edge to the station furthest from the ship, on the far side of the sun.

| | before | after |
| --- | --- | --- |
| the station, how far | `projects`, 1,002 | `contact`, 1,000 |
| on the clock | 115.5 s | 118.7 s |
| the station went meanwhile | 0 | 117.9 |
| parked off its middle | 29.2 | 27.5 |
| drift from the park ten seconds later | 0 | 0 |

Before this pull request’s mend, a trip planned its park once: the autopilot came in to where the station had been, and once the park was turned about the sun with it, the park slid past the carried ship and the autopilot never settled. The park now moves as far as its station has gone.

## Docking by hand

![docked by hand, and let go](docked-by-hand.webp)

W held, an arrow held toward the station whenever the nose is more than 3.4° off it, from 80 off the station; then let go for ten seconds. The scene steps the ship by at most 0.05 s a frame, and software GL draws two or three frames a second, so the ship flies an eighth of its speed by the wall while the worlds keep the wall clock: here the station would outrun it. So the step holds the worlds’ clock to the scene’s own (`state.clock`, the time the ship has flown), as a device at 20 frames a second or more has it, and the seconds below are flown seconds.

| from | before | after | let go, off its middle | slid against it in 8 s |
| --- | --- | --- | --- | --- |
| outside (the station crossing the nose) | 16.1 s | 17.6 s | 30.7 | 0 |
| ahead (it comes to you) | 16.0 s | 12.1 s | 30.6 | 0 |
| behind (a chase, 3.3 against 1.03) | 16.1 s | 23.5 s | 30.7 | 0 |

Without the clock held (the first runs), from ahead the ship still docked, in 93 s on the clock; from outside and behind it did not within four minutes of wall.

No crew walks on a station (`footScene.js`: a station is nowhere to walk), so there is no on-foot picture; a ship docked is the station’s whole case.

## Draw calls and triangles

At the first visit’s pose (the home system, the ship at its arrival park), the moment it is drawn, a minute on, and a quarter of a year on:

| | the moment | a minute on | a quarter on |
| --- | --- | --- | --- |
| before: calls | 98 | 114 | 117 |
| after: calls | 97 | 106 | 105 |
| before: triangles | 584,339 | 602,453 | 614,615 |
| after: triangles | 584,259 | 600,565 | 600,485 |

The first frame is the same to a call; what follows is traffic passing, which differs run to run. Parked at Projects: 55 and 56 calls before, 56 and 69 to 76 after, as a quarter of a year on brings other stations and the sun into the view behind it.

## Not measured

- A real device: every number here is software GL.
- Another pilot online beside a station (their ship is drawn from the poses they send).
- The guide’s tour: its stops pick a station as the nav map does (`select` → `travel`), which the trip above covers; it was not walked through here.
