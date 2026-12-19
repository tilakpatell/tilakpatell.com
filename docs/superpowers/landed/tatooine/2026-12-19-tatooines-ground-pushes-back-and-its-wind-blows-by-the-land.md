# Tatooine's ground pushes back, and its wind blows by the land

**Tatooine's ground pushes back, and its wind blows by the land** (2026-12-19, `claude/tatooine-rapier-wind-physics`). `/tatooine` had a walker that glided at one pace over any ground and a wind that was a number. Now `src/tatooine/physics/` gives the ground and the air a say, live.

- **The ground, by class** (`surfacePhysics.js`). Each of the land's seven classes has its own values: friction (static and sliding), rolling drag, sinkage, restitution, angle of repose and threshold wind. The classes are sand, dune sand, gravel, hardpan, salt crust, mud and rock. Loose ground slides at its repose (dune sand 32°, gravel 35°) and firm ground at its friction (rock holds to 42°). The walker's pace follows Tobler's hiking function, slowed by the give of the ground, and the walker slips down a face steeper than the class holds. Space jumps at 9.81 m/s².
- **The wind, by the land** (`windField.js`). The regional wind comes from 250° toward 70°: 8 m/s typical, gusts to 14, and sand moves past 5 m/s. Gusts travel downwind, and `sky/weather.js`'s storm and haboob add to it, the haboob's gust front at 1.3× the wall's speed. The land then steers it:
  - over ridges it speeds up by 1.6 H/L, measured along the wind (Jackson and Hunt);
  - in a canyon, the terrain's Hessian gives the axis it is turned along, funnelled where it runs with the canyon and choked across it;
  - behind a cliff or a boulder it drops into shelter, recovering by distance over height (2.5 to 14 H).
  
  A log profile with each class's roughness gives u\*, and the sand's flux follows Owen and Bagnold. The field is a 48 × 48 grid of 4 m cells, rebuilt a slice a frame.
- **Bodies** (`tatooinePhysicsWorld.js`, `rapierBackend.js`, `analyticBodies.js`). Rapier 0.21 runs:
  - heightfield chunks of 64 m, given each chunk's ground friction and restitution;
  - the ecology's 3,699 rocks as colliders;
  - boulders as convex hulls, crates as cylinders.
  
  Each step adds what Rapier leaves out: rolling resistance with the stone's angularity, and the bed's drag. Wind drag (½ρC<sub>d</sub>A|u−v|(u−v)) wakes a body only when it beats the ground's hold. V gives a Force push. A body whose land is not loaded is held still until its chunk comes in: live, the loose stones are planned wider than the chunks round the walker, and at first they fell through the world. Where WebAssembly does not come up (Node, Vitest), an analytic backend stands in: spheres on the land with the same contacts, friction, restitution and sleep. `src/pages/Tatooine.jsx` hands in `lib/physics/engine.js`'s `loadEngine`, because the import fence keeps the package out of `src/tatooine`.
- **The wind, seen and felt.**
  - The cloth solver (`cast/clothSim.js`) now passes each point's velocity, so a cloth takes aerodynamic pressure on its own motion. Cloths on vaporator masts billow downwind and hang slack in a lee (`windCloths.js`).
  - Saltation ribbons, pure TSL, run along the local wind where the flux is (`saltationRibbons.js`).
  - `air/dust.js`, `air/devils.js` and `air/haboobWall.js` take the local wind: dust devils drift with it and their strength goes with its shear.
  - P shows the telemetry panel (`physicsOverlay.js`): backend, ground values, slope against repose, wind and land factors, sand and storm.

| Measured | |
| --- | --- |
| Tests | `physics.test.js` 36 and `src/pages/Tatooine.physics.test.js` 5, the latter on the real Rapier. `src/tatooine/` with the page test: 69 files, 504 tests |
| Live, production build, 1600 × 900 Ultra, WebGPU through `take_place` | Rapier 0.21.0 came up on the page, with 9 to 14 heightfield chunks loaded. Physics took 1.5 to 2.3 ms a frame: wind 0.02, solver 0.14 to 0.64, ribbons 1.1 to 1.4, cloths 0.17 to 0.30. GPU took 2.0 to 2.5 ms. The page ran at 54 to 125 fps, with other jobs on the card |
| The views | a 17 m/s wind: u\* 0.68 m/s, flux 0.62. A 19 m/s gale: flux 1.5. A Force push down a 24° rock slope: 12 bodies, 10 rolling at +0.45 s |

The frames are on the gallery's sheet `gal_110_tatooine_physics_wind_patterns.png`.

Left:
- the drawn cliff relief (`land/cliffRelief.js`'s lift in `world/standInGround.js`) is not in the physics heightfield, so on a stepped face a stone sits on the land's height, not the drawn step;
- the ecology's rocks collide as spheres (centre and radius); hulls are used only for statics given planes;
- `speeder()` (slope traction, sand drag) is built and tested, but no live vehicle drives it yet;
- the live light (`nodeLight.js`) draws no dust devils or haboob wall (the legacy `light.js` did). Their wind coupling is tested but not seen live, and the live weather's wind is 0, so the field's regional wind stands in;
- the cloths are a coarse 12 × 10 grid, and a slack cloth in a lee reads as broken in a still frame.
