# The Star Destroyer gathers and loses way smoothly

2026-12-16, `claude/capital-hop-fix`. The owner, 16 Dec: “the spawned star destroyer doesn't actually go forward and stuff and backwards it's like hopping”.

- Why: out in the open a capital ship slowed on the pulse drive’s brakes and coasting (`brakeAt`, `coastAt`: 15.5 and 19.5 times the home’s), scaled only by `CAPITAL.stop`. Its push stayed its own, ten seconds to its cruise, so it gathered way slowly and stopped in one frame: on `main`, one second of coasting from cruise left a speed of exactly 0.
- `ship.js`’s `step`: flown by hand at or under its own boost, a capital ship takes its own retros (`CAPITAL.stopIn`, boost to a stop in 3 s) and its own coasting (`CAPITAL.coastIn`, 14 s at full assist, longer with less), wherever it is. Coming down from past its own speed, the drive’s retros carry on until it reaches what it asked for or passes through zero (the ship’s `retro`), so a stop from pulse speed still takes under six seconds. The autopilot keeps the map’s stopping power.
- `capitalFlight.test.js`: ahead, coast, astern, ahead, coast at 60 Hz, no frame’s change of speed past the retros’ boost / 3 a second; from boost under the retros, still moving at 2 s and stopped by 6 s, and coasting keeps more way than braking. Both fail on `main`.
