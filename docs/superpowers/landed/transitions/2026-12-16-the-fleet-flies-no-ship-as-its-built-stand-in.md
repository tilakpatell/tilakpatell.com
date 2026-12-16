# The fleet flies no ship as its built stand-in

**The fleet flies no ship as its built stand-in** (2026-12-16, `claude/transitions-fleet-no-stand-ins`). The owner: “the underlying ship loads before the actual ship loads”; the first thing a player sees of a ship is the ship.

- `universe/glbFleet.js`: the X-wing, the corvette, the Council of Ricks' saucer, the Y-wing and the A-wing flew a ship built in code (`trafficModels.js`) until their file came, then swapped. Now every kind with a file waits as the Imperial hulls and Slave I already did: an unseen holder of its size, the model in its place when it comes (`waits`, no longer the Imperial kinds' alone). Only a file that never comes (`lost`) leaves the built one to fly. The traffic, the hunters and the director's set pieces share this fleet.
- Tested: `glbFleet.test.js`, no kind with a file is flown built while it comes.
