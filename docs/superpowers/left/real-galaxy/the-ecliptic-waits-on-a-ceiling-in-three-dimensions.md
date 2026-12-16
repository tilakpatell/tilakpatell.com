# The ecliptic waits on a ceiling in three dimensions

The ship-light lead, 2026-12-16: the home system lies in the map’s plane, so the Sun meets every level ship edge-on, and that is the largest single cause of the owner’s dark and grey ships. Measured on `main`:

- the flown Star Destroyer: 87% of its lit area meets the key at a cosine under 0.2, and turning the key off moves the hull’s 90th centile only from 0.231 to 0.224;
- the X-wing at far-rim, High: 28 to 34% of it is under 40 of 255 with its star behind the eye.

[The decision of 15 December](../../../decisions/2026-12-15-the-key-meets-a-level-ship-edge-on-till-systems-are-inclined.md) gives the cure to this lane: each system laid at its true inclination. The ecliptic stands 60.2° to the galactic plane. A level deck then takes 0.87 of the key.

Tried 2026-12-16 on `claude/ecliptic-inclined` (`9b19f38f6`, pushed, parked). `lib/space/milkyway.js`’s `eclipticToMap` turns the ecliptic’s frame about the map’s z by 60.2°. `layout.js`’s `SUN.at`, `solarSystem.js`’s frame and `mainBelt.js`’s `onMap` and density field read it. The ephemeris tests are restated in the tilted frame and pass: JPL’s heliocentric vectors, the IAU poles, the Sun over Greenwich at noon, the Moon’s near side. So do the main belt’s and the lighting’s.

What stops it is not the bodies but the map. It is a flyable slab: `ship.js`’s `ceilingAt` is 100 at home and `deep.js`’s `DEEP.ceiling` is 1,400 out in deep space. At 60.2° the Sun stands 130,000 above the plane, and the planets stand up to several hundred thousand. Every pose and view that flies to the Sun or a planet fails, as do the arrival’s parks and overview, the chart’s labels and the mini-map. The generator’s guards move too, because the Sun’s keep-out moves. Any inclination the slab allows (1,400 against an orbit of 150,000) is under a degree, and that buys a deck nothing.

So the inclination lands with a ceiling in three dimensions, around each system rather than one for the whole disc. That is part of the real-scale relayout ([its left file](the-real-scale-relayout-waits-on-the-flip.md)), whose systems are islands the size of their heliopause. The parked branch is the frame’s half of it, kept for then.
