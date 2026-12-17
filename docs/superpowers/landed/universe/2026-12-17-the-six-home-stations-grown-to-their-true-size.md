# The six home stations grown to their true size

**The six home stations grown to their true size** (2026-12-17, `claude/home-stations-grown`, #3389; [the map](../../../architecture/universe.md), [the decision](../../../decisions/2026-12-17-the-home-ring-is-laid-by-what-the-eye-reads.md)). The owner: “The big thing I saw was scale these are not in scale at all they are so small”; “Grow stations now”.

- **The stations.** Each is drawn at its true size on the one ruler, 4,281 to 4,940 m across (`universes.js`'s `HOME_GROWTH`, held to `src/data/stationSizes.js`'s `HOME`).
- **The ring.** It is 1,600, laid by the sky's rule (`layout.js`'s `SKY_MOST`, `RING_LEAST`, `RING`): from where a ship parks, no body of the sky is wider than 10°. `homeRing.test.js` holds it, and `proofs/Proofs/HomeRing.lean` proves `moon_past`, `sky_far`, `ring_numbers`, `belt_clear` and `hill_light`. `HOME_RADIUS` is 3,013 and the belt's band 1,950 to 2,535, each as far from the ring as before in the stations' widths.
- **The park.** A ship parks 800 m clear of the body, level with the mouth, nose straight in at it (`ship.js`'s `homeParkAt`; `stationSizes.js`'s `STAND_OFF` and `HOME_BODY`).
- **The first frame.** The start and the arrival are Home's: Home a quarter of the frame's height, Earth beside it and clear of it (`ship.js`'s `HOME_START`, `homeStart`; `arrival/parks.js`).
- **The hop.** `HOME_PULSE` is 330: the Falcon reaches the next station in 18.9 to 19.5 s and three along in 47.8 to 49.0 s, by the flight's own step.
- **What moved with the system.** The Vault went out to 5,937, keeping its gap. The far stars draw the stations out to 21,000. The four home beacons went out to 3,253, with the three ramps that face them, ids kept. The fixtures were taken again for the expanse's sector 0,0, the level lanes laid about the stations and the core's traffic.
- **Stretched, not mended here.** These parts were built as shares of the size: [the home bodies' true parts](../../left/space-exteriors/the-home-bodies-true-parts.md).
