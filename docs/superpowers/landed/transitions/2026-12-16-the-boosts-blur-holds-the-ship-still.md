# The boost's blur holds the ship still

**The boost's blur holds the ship still** (2026-12-16, `claude/transitions-stern-still`). The owner: “The acceleration effect is making the back of the ships weird as its the effect or something.”

- The flight's motion blur (`universe/rush.js`, Low and Full, off by default) held still only round a point between the ship and where it heads. A chase view's hull reaches past that, so its stern and wings were drawn back toward the vanishing point, and their reads bled the hull out over the sky. Now the disc the ship's bounding sphere covers on the screen (`lib/three/speedFx.js`'s `shipDisc`, through `post.rush`'s new radius, the shader's `uShip`) takes none of the smear, easing to all of it between 0.85 and 1.1 of its radius (`SHIP_EDGE`), and the smear's reads that land in it are left out. Outside the disc the blur is unchanged. From the pilot's seat there is no disc.
- The heat haze behind the engines, which shows whatever the blur setting, is the engines lane's: its #2949 starts it past the nozzle mouth.
- Tested: `speedFx.test.js` (the disc's size, halved at twice the distance, none behind the camera or from the seat), `rushShip.test.js` (the shader's ramp and its twin).
