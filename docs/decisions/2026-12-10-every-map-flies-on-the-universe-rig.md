# Every map the ship flies on flies on the universe map’s rig

## Context

The owner, 2026-12-10: the Star Wars galaxy “should use the same fundamental universe stuff like how the ship moves and acceleration effect etc. It’s currently not and I want it shared”; then, “match the universe everywhere besides the changes in theme/characters and space battles locations etc”.

The universe map’s pocket universes (`/universe?seed=`) already ran the map’s own scene. The galaxy (`src/components/galaxy/scene.js`) and the Curve (`src/components/curve/scene.js`) shared the map’s `ship.js` step, but each had its own copy of the rest, and the copies had drifted. Read side by side on 2026-12-10:

- **The camera.** The galaxy sat 1.6 to 2.4 times further back (`1.7 + pace × 0.045 + streak × 0.7` against the map’s `chaseDist`), never read the Engine burn’s surge, and eased its turn with a plain slerp, not the map’s arc follow (`chaseFollow.js`). The Curve had no follow at all.
- **The speed.** The galaxy felt the speed along the nose alone, its streaks always poured straight ahead, and its drive declared no pulse, so `ship.js` scaled its run-up and its drop to the map’s drive, not its own. The Curve had no speed feel, no lens and no streaks.
- **The ship.** The galaxy took no tiers from the wallet, took the plain video look (`fromVideo`) rather than the four Universe settings, bounced off a capital’s hull where the map glances, and had no scrape. Neither caught up with the wall clock on a slow device. The Curve read neither the visitor’s flight settings nor a controller.

## Decision

What a map shares with the universe map is one module, `src/components/universe/flightRig.js`, with `controls.js`’s `steerInput` for the hands on the stick, lent through the face `universe/shared/rig.js`. The universe map, the galaxy and the Curve all fly on it. A map keeps its own places and scale, its own drive’s top speed (the galaxy’s `PULSE`, now declared as its space’s `pulse`), its own look (the galaxy’s ungrained grade, the Curve’s flat show colour with no post), its own jump and its own characters.

## Consequences

- One change to the chase camera, the speed’s feel, the model’s pose or the steering reaches every map at once, and the face’s test (`shared/shared.test.js`) holds its names.
- The galaxy’s camera now sits where the map’s does: closer than it did. Its drive now ramps on its own top speed, its knocks shake as the map’s (`mapFeel.js` re-exports the rig’s numbers), and its own drag stick’s dead zone is gone for the map’s per-axis one.
- The Curve flies the cruiser at the crew’s tiers for it, on the visitor’s settings, with the map’s exhaust and engine sound.
- They load as the map does too, the same ask’s next pull request: the universe map’s loading screen (`worlds/LoadingVeil.jsx` with `worlds/loadingSteps.js`’s `flightStages` and the ship’s brief, `universe/shared/loading.js`), up till the ship’s own model is in, ten seconds at most, so no map shows its stand-in hull. A map keeps its own title and keys on it, and its skin.

## Revisit when

A map needs a flight of its own on purpose (a vehicle that isn’t a ship, a mode whose camera is the point), or the face grows past what a map flying the ship needs.
