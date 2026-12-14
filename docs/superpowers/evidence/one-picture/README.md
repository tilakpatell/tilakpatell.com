# One picture, scaled by the machine: before and after

The pictures behind the scaling lane’s pull requests, a pair a view: `<view>-before.jpg` from `main` ahead of the change, `<view>-after.jpg` on the branch, the same pose, hour and level. All were drawn in a cloud container on software WebGL (SwiftShader), 1280 × 720 at 1×, so they show what is drawn and say nothing of speed. Remade with a dev server on each checkout and a Playwright page left 45 s on the route.

## Low’s row has every feature (2026-12-14, `claude/photoreal-low-rows`)

`src/lib/device.js`’s Low row gained its shadows (a 512 map), its bloom (a quarter) and its smoothed edges (two samples); `src/lib/budgets.js` gave Low 64 falling leaves. High is not touched, so the pairs are Low’s: `?quality=low&software=on&calibrate=off`.

| pair | route | what to look at |
| --- | --- | --- |
| `music-low-before.jpg`, `music-low-after.jpg` | `#/music` | the lamps, the pool’s candles and the string of lights now glow; the courtyard’s floor loses its dark banding. Measured: 4.9 % of pixels differ by more than 16 of 255 |
| `universe-low-before.jpg`, `universe-low-after.jpg` | `#/universe` | almost nothing, and that is the finding: the map’s own gates (`small`, `tier !== 'low'`) still decide its picture on Low, not the row. 1.7 % of pixels differ, the stars’ twinkle among them |
| `flight-low-before.jpg`, `flight-low-after.jpg` | `#/fly/hoth` | the flight’s light rig is still off under High (`src/components/expanse/flight/lightRules.js`), so no shadow appears; the difference (20.6 % of pixels) is the ship having moved between two shots of a moving flight, not the row |

Nothing got worse in these three views. What a real weak chip does with shadows and bloom on Low is not measured.
