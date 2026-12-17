# The Solar System at the ecliptic's real tilt

**The Solar System at the ecliptic's real tilt** (2026-12-16, `claude/ecliptic-lands`, #3121). The orchestrator's ruling on the owner's dark ships: the key met every level ship edge-on because the Solar System lay in the map's plane ([the decision of 15 December](../../../decisions/2026-12-15-the-key-meets-a-level-ship-edge-on-till-systems-are-inclined.md)).

- **The tilt.** The ecliptic stands 60.2° to the galactic plane (`lib/space/milkyway.js`'s `eclipticToMap`), so the Sun is one orbit off and 60.2° over a level deck at home. `solarSystem.js`'s frame and `mainBelt.js`'s `onMap` and density field turn with it.
- **A band to fly in.** Ships reach the Sun along the Solar System's own band (`ship.js`'s `ECLIPTIC_BAND`, on): the three-dimensional ceiling, steps 1 and 2 (#3073, #3098). The home system keeps its level ceiling.
- **The opening shot.** The opening shot and the overview keep their framing. The Sun lights them from above, out of shot (the orchestrator's ruling, 16 Dec).
- **What it bought, measured by the ship light lead** (`scripts/ship-light-measure.mjs`, High, software GL, fixed poses): the Falcon at the station went from 68.6% of its pixels in deep shade to 30.2% (mean 37 → 94 of 255); the X-wing at the station from 43.6% to 20.8%. A level deck takes 0.87 of the key, where it took about 0.03.
- **Shared links.** The Sun crowds no system of E:-1,0 now. E:-1,0:0 stands where the generator lays it, and 22 things and 3 field rows are made again: E:-1,0's digests are retaken with why (`links.test.js`).
