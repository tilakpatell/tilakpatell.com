# The stations go round the home sun

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/universe/{systems,trips,traffic,worldCarry,scene}.js`, `src/components/universe/arrival/where.js`, `src/components/universe/npcs/brains/merchant.js`, `src/components/expanse/gen/keepOuts.js`, `src/components/universe/worldsFollow.fixture.js`, `scripts/stations-orbit-check.mjs`

## Context

[Worlds turn, and light goes by distance](2026-12-05-worlds-turn-and-light-goes-by-distance.md) set six of the fandoms’ worlds going round their stars and held the six stations of the site’s own pages still, by a ruling made for that first landing. The owner’s later “stars and planets and everything have orbits” reopened it, and another session measured the job and stopped before writing (`HANDOFF-universe.md`, “The six stations”).

Asked “Should the six home stations orbit the home sun? They share one ring, so they would turn together as a rigid hexagon every 14 minutes on the first screen visitors see”, the owner answered, on 2026-12-05: “Yes they should orbit the world”. Read as: yes, the stations go round the home sun.

What was measured on `main` at `486495d4`:

- All six are on one ring, 140 out. By `lib/space/year.js`’s law that is one year for all six: 4,887 turns of the worlds’ cycle, 14.3 minutes, 1.03 units a second. A fandom’s world goes 0.13 to 0.19.
- With the hold lifted and nothing else changed, nine tests failed, and the guard that finds a place left behind (`worldsFollow`) reported every three numbers a module exports that are small: the home sun is the map’s origin, so a colour and a turret’s offset both lie “near a station”.
- Four things no guard could see, found by reading and in a browser: a trip’s park was worked out once and never followed its world; a merchant’s park off a station was kept from when it came; a lane round the whole home system shared the Home station’s id; and a ship placed beside a station as the scene was made was not carried until its first frame, which software GL draws 47 seconds later.

## Decision

- **The six go round, behind their own switch** (`systems.js`’s `STATIONS_ORBIT`). One ring, one year, so they turn as one and the hexagon keeps its shape. The law is not bent for them. A station keeps its face as it goes (it does not spin). The gate has no star and stands still; Aurelia and Glacia stay held, since nothing carries a wonder.
- **A trip’s park goes with its world** (`trips.js`, by `worldsNow.js`’s `worldMoved`). The trip keeps the park it was planned with and the worlds’ time then; each frame the park is that one moved as far as the world has gone, keeping its side of the world on the map, just as the carry moves a parked ship, so the autopilot settles at it. A jump comes out there too. This is for every world that goes round, not only a station.
- **The ship is carried from the moment it is placed** (`worldCarry.js`’s `since`), not from its first frame.
- **A save says whether its place was going round** (`arrival/where.js`: `round: true`, there only on such a save). The guess it replaces, the nearer of the laid place and the place at the save’s time, would be wrong for about one save in fifteen beside a station; it stays for a save with no mark.
- **The home system’s traffic turns with the stations** (`traffic.js`’s `laneRiders`): each point of a lane inside the system goes round the sun with them, so a lane laid clear of the stations stays clear and its dock stays at its station’s door. A point past the system stands still.
- **A merchant’s park is read beside its station each time** (`npcs/brains/merchant.js`).
- **The guards were widened by name, not by place** (`worldsFollow.fixture.js`). `LOCAL` lists what is no place by the table it is in (a hull’s offsets, a formation’s slots, a colour, a direction, a sector’s address); `STILL` lists the places meant to stand still by table and row (the home sun, the home system’s four beacons, the chart’s parts of space, the phone, a pose, `LAID`), each with its why. Nothing is excused for lying near the origin, and a test plants a station’s ramp, park, label and copied place and sees all four caught. `worldRings.test.js` lets worlds share a ring only when they turn as one, and holds that two with different years or on rings a little apart still fail. The keep-outs count the stations’ ring as one row.
- **With motion reduced** the stations stand where the visit found them, as the worlds do.

## Consequences

- The home system on the first screen turns: a sixth of the way round in two and a half minutes. A first visit’s ship sits 920 off the sun and is carried by nothing.
- Arriving is as easy as it was: an autopilot trip across the home system took 118.7 s against 115.5 with the stations held, and parks as near. Docking by hand works from every side and a ship let go stays put; from behind a station it is a chase and takes 23.5 s flown against 16 when held, from ahead 12.1, from outside 17.6 (`evidence/stations-in-orbit/`).
- Under 20 frames a second the scene steps the ship by at most 0.05 s a frame (`runtime/runtime.js`’s `MAX_DT`) while the worlds keep the shared clock, so on a device that slow a station is that much harder to catch by hand. The autopilot is not troubled: its park follows the station.
- The generator’s fingerprint and the links’ digests did not move: the stations’ ring is whole inside the home sphere.
- Draw calls and triangles are what they were at the same pose.
- A save made beside a station before this, with no mark, resumes by the old guess: right unless the station happened to be near where it was laid at the save’s time, about one in fifteen. Then the ship comes back in open space off the ring, beside where the station was, or at the station’s park if that spot is in something.
- Another pilot’s parked ship is drawn from poses sent ten times a second, so it sits up to a tenth of a unit behind its park. A merchant parked off a station flies to keep its place.
- A ship left beside a station keeps its side of it on the map (the carry moves it as far as the station goes), so half a year on it is between its station and the sun. From the autopilot’s park that is 111 from the sun’s middle: 6 clear of the sun’s solid and 13.5 clear of its heat (1.3 of its radius, `starHeat.js`). A ship left at the very edge of being at a station, 39 off it, would come 4 inside the sun’s solid and be nudged out by the step, at a unit a second, never burned.

## Revisit when

- The first screen should be still for a visitor who has not asked for less motion: `STATIONS_ORBIT` off holds them, and every reader made ready here stays right.
- A wonder is to be carried (Aurelia, Glacia, Rick and Morty’s portal).
- The home sphere of the keep-outs is made smaller: the stations’ ring row is then the generator’s only word on the band.
