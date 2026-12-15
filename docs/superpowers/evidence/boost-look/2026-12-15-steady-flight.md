# Ship framing through a change of speed

Measured on 2026-12-15 on `e5853c9a` and `codex/steady-ship-flight`. This is the projection of a 0.26-unit reference ship on a 16∶9 screen, as in `src/components/universe/flight.test.js`. The percentages compare the ship’s apparent width with its own cruise width on each version. They describe camera movement, not a comfort score.

| Flight | Earlier lens | New lens | Earlier width | New width |
| --- | ---: | ---: | ---: | ---: |
| Cruise | 34° | 34° | 100% | 100% |
| Boost | 43° | 34° | 60.5% | 97.1% |
| Super speed at the limit | 49° | 34° | 48.0% | 97.1% |
| Boost with reduced motion | 34° | 34° | 85.7% | 100% |
| Super speed with reduced motion | 34° | 34° | 78.0% | 100% |

## Repeat the measurement

Run this in each checkout. Hold each speed for six seconds at 60 frames per second to measure the settled view.

```sh
node --input-type=module <<'JS'
import { createServer } from 'vite'
import { createSpeedFeel } from './src/lib/flight/speedFeel.js'
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null, ws: false } })
try {
  const { chaseDist, chaseDepth, shipWidthOf, FOV } = await server.ssrLoadModule('/src/components/universe/flight.js')
  for (const reduced of [false, true]) {
    const feel = createSpeedFeel()
    let cruiseWidth
    for (const speed of [0, 3.3, 12, 900, 3.3, 0]) {
      for (let i = 0; i < 360; i++) feel.step({ speed, cruise: 3.3, boost: 12, top: 900, pressing: speed >= 12, dt: 1/60, reduced })
      const { pace, rush, surge, fov = 0 } = feel.look
      const dist = chaseDist({ speed: pace, boost: 12, streak: rush, surge })
      const width = shipWidthOf({ length: 0.26, fov: FOV + fov, dist: chaseDepth(dist), aspect: 16/9 })
      if (speed === 3.3) cruiseWidth ??= width
      if (cruiseWidth) console.log({ reduced, speed, lens: FOV + fov, percent: 100 * width / cruiseWidth })
    }
  }
} finally {
  await server.close()
}
JS
```

The drive measurements are separate. Run `node scripts/map-flight-feel.mjs` for the time to cruise, boost and stop. The tests in `src/lib/flight/speedFeel.test.js` cover quick taps, release from super speed and frame rate changes.

## Viewport and planet checks

At 960 × 600 the speed panel overlapped the lower engines during boost. The camera now aims 0.04 above the reference hull, down from 0.10. Run `npm test -- src/components/universe/flightRig.test.js` for the projected clearance at rest, cruise, boost and top speed. For the rendered view, run `PORT=3000 W=960 H=600 node scripts/boost-shots.mjs xwing /tmp/flight low` with the dev server on port 3000.

Over Hoth, Chromium with software WebGL at 1024 × 768 held a 62° lens and 26.98 m chase distance through 383 m of travel. In `/#/fly/hoth`, place the ship 3,500 m above terrain using `window.__FLIGHT__.ship`. With pitch and roll at zero, set speed in turn to 0, 45, 320, 560, 560, 320, 45 and 0 m/s. Read `window.__FLIGHT__.sight()` after two rendered frames at each speed. The ship stayed at the same screen position with clear sight at every sample. These checks used software rendering and emulated touch, so they give no measure of frame pacing on a physical tablet.

## Free flight in Chromium

With the dev server on port 3000, use Low quality and turn on software rendering if needed. On each animation frame read `camera.fov` and `state.ship.speed` from the route’s debug object. Wait for the opening jump to finish in the galaxy. These are samples during free flight, excluding scripted travel.

| Route and object on `window` | Input | Frames | Peak speed in map units per second | Lens |
| --- | --- | ---: | ---: | ---: |
| `/#/universe`, `__universeDebug` | W, Shift, release both, S | 29 | 161.00 | 34° throughout |
| `/#/galaxy/tatooine`, `__galaxyDebug` | Drag a thumb up 120 px on a 1024 × 768 tablet, then release | 24 | 3.63 | 34° throughout |
| `/#/curve`, `__CURVE__` | W, Shift, release both, S with reduced motion | 28 | 58.82 | 34° throughout |

All four X-wing engines cleared the panel in the universe boost shot. The galaxy run started and ended at rest. The Curve’s streak level stayed at zero.

## Hull-specific checks

The hulls below use stock engines on the universe map. Local cruise and boost exclude pulse travel, overdrive and approach assistance. A pilot’s core multiplies the hull table’s speeds. Run `npm test -- src/components/universe/shipSpeed.test.js src/components/universe/capitalFlight.test.js` to check the shared speed cues, camera, controls and station approach. The test reads `cruiseOf` and `boostOf` with each crew’s `hullFlight` and `coreStats`.

| Ship | Length (m) | Local cruise (map units/s) | Local boost (map units/s) |
| --- | ---: | ---: | ---: |
| Cruiser | 6 | 8.991 | 24.030 |
| RV | 8.2 | 4.396 | 8.791 |
| X-wing | 13.4 | 8.791 | 20.790 |
| Falcon | 34.75 | 7.020 | 14.040 |
| Star Destroyer | 1,600 | 1.134 | 2.079 |

At 30 Hz, from rest in open space, the stock Destroyer reaches 13.37 map units/s after two seconds of boost, down from 216.41. Its maximum without overdrive is 109.25, down from 270. From local boost, coasting takes about 5.8 seconds and braking takes about 1.0 second. The 0.62 chase reach limits the added distance to 0.0248 map units, or 0.92 m, and the view stays centred on the hull. For direct planet flight `npm test -- src/components/expanse/flight/flightRules.test.js src/components/expanse/flight/scene.test.js` covers the ship’s own 60 m/s cruise, 110 m/s burn and smooth turning with the long camera boom.

At 960 × 600, the Destroyer’s shorter boom left the bottom of the engines behind the speed panel. Scaling the forward aim by the same 0.62 lifts all seven engines clear. In Chromium, choose the Destroyer on `/#/universe`, move to open space with `window.__universeDebug.teleport(4e6, 3e5, -4e6, 0, 0)`, hold W, then add Shift, release both and brake with S. Across 22 frames the lens held at 34° and the chase distance ranged from 113.317 to 113.339 map units. The portal crossing’s reference camera also matches the new cruise aim, checked in `src/components/hyperspace3d/crossing.test.js`.
