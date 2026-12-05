# The stations go round the home sun, as one

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/universe/{systems,trips,lanes,traffic,worldCarry,scene,nav}.js`, `src/components/universe/npcs/brains/merchant.js`, `src/components/universe/arrival/where.js`, `scripts/stations-orbit-check.mjs`

## Context

The owner said yes to the six home stations (the portfolio’s pages, on one ring 140 from the home sun) going round it on the shared clock, by the machinery the hand-made worlds already use ([worlds turn, and light goes by distance](2026-12-05-worlds-turn-and-light-goes-by-distance.md): `systems.js`’s `worldAt`, `worldsNow.js` moving `layout.js`’s `POSITIONS` in place, `worldCarry.js`). A station was held still by its kind; the Star Wars gate stays still.

A first lane did most of this and lost it before it was pushed; its findings were redone here. Turning the stations on failed nine tests, and five things no test caught were wrong for any world that goes round, a station only the fastest of them:

- a trip’s park was worked out once and left where the world was, so a ship carried beside the world never reached it and the trip never ended;
- a merchant parked off a station kept the park from when it came;
- a traffic lane round the whole home system rode with the Home station, whose id it shares;
- a ship put down before the first frame was not carried until that frame;
- a save beside a world that goes round was told from an old one by a guess.

## Decision

- **The stations turn as one.** All six are on the one ring, so the generated worlds’ law gives each the same whole turns of the worlds’ cycle (4,887 in 2^22 s): a rigid hexagon, a year of about 14.3 minutes, about 1.025 units a second. `STATIONS_ORBIT` in `systems.js` is the switch. A station’s card says its system: “Say hello. In the home sun’s system, 140 out from its star, a year of 14 minutes.”
- **A trip’s park moves with its world** by the step the carry moves the ship by (`trips.js`’s `worldPark`, from `worldsNow.js`’s `worldMoved`), and a jump comes out where the world is at its flash.
- **A merchant keeps its offset from its station**, the station’s live place.
- **A lane round the home system rides nothing** (`lanes.js`’s `laneRiders`): it is laid outside the system, past every station.
- **A spawned ship is carried from the time it was placed** (`worldCarry.js`’s `since`).
- **A save made beside a world going round says so** (`round: true`), and the resume trusts it; an unmarked one is told by the old guess.
- **The generator is untouched.** The stations’ ring, three reaches wide, lies inside the home keep-out of 8,000, so it needs no row of its own (`keepOuts.test.js` proves it lies inside).
- **The guard looks round a station as far as a station’s own things go** (`worldsFollow.fixture.js`’s `nearOf`: four of its reaches, not the fandoms’ 3,000). Widened to seven reaches it found only ship-hull offsets and things at the sun; a planted ramp, park, label and copied place are caught.

## Consequences

Measured in headless Chromium, software GL, at about 3.4 frames a second (`evidence/stations-in-orbit/`):

- Parked at Projects 29.2 off: in 17 s by itself the station went 17.6 and the ship stayed with it to under 0.0001; a quarter year on (212 gone), the same.
- H at Projects opens the Hangar (the pause menu’s page) in 0.18 s; with it open the map is frozen; shut, the ship is beside the station to under 0.0001.
- The autopilot from Projects to Contact ended in 63 s, 27.5 off Contact, as it does with the stations held (63 s, 54 draw calls held, 53 going round).
- Flown in by hand from ahead of Contact on its ring: at it in 10 s. Docked by hand at Projects from 80 off, with the worlds’ clock held to the flight’s (the flight steps by at most 0.05 s a frame, so at the frames drawn here the ship flew a fraction of its speed against the stations on the wall clock): 16.1 s flown from outside, 11.0 from ahead and 22.3 from behind, against 15.0 from each held; let go, the ship stays beside it. On a device under 20 frames a second a chase from behind is harder than that.
- The flat map a quarter year apart: all six stations’ dots turned; a ship saved beside Projects 1.7 px from its dot, then 1.8 px.
- A station cannot be landed at on foot; nothing changed there.
- A ship parked on the sun’s side of a station stays out of its heat all year, about 13 clear of its hot edge (`worldCarry.test.js`, `worldRings.test.js`).

The mini-map on the home page shows the fandoms alone and no station, so the stations’ going round is not seen there. The guide’s universe tour passes and flies to no station; the player tour’s stop 8 fails on `main` from before the stations.

## Revisit when

- A station is to stand still again: `STATIONS_ORBIT` off, every test reads it.
- Another station is added off the ring: it would turn at its own year, and `worldRings.test.js` says whether its ring fits.
