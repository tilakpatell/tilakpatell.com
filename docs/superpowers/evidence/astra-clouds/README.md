# Astra's `clouds` switch, against its baseline and photographs

Taken 2026-12-15 (the day and low-sun pictures after the orchestrator's review: flat bases, rounded tops, powder, sharp edges, ground shadows; haze in the march) with Astra's own capture rig (`authoring/capture/elevate.cjs` and `three-up.cjs` in Astra's repository, branch `claude/elevate-clouds`, the same shader text as `src/astra/` here), software GL (SwiftShader), 959 × 540 at quality 1, Earth's world `s3` unless named. A leg is one world, place, clock and camera; the elevated leg carries the air switch's twilight exposure gain (1.19 at sun 35°), the baseline none.

| picture | what | photograph |
| --- | --- | --- |
| `day-three-up.jpg` | 12° E, 42° N, 0.5 km up, sun 35° to the right (90° from the camera), looking 3° up, clouds on. Baseline: thin streaks. Switched on: separate cumulus with lit sides and greyer flat bases, smaller ones stacking toward the horizon, and a cloud's shadow on the ground. | "Big Cumulus Mediocris 1", Rollcloud, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Big_Cumulus_Mediocris_1.jpg), CC BY 3.0 |
| `low-sun.jpg` | The plains, 98° W, 36° N (desert there), 0.5 km up, sun 10°, looking 60° from it. Baseline: a flat warm veil, the ground fading within a few km. Switched on: cumulus lit warm from the side over a blue sky, the ground to the horizon. | none found under a licence that allows it (Wikimedia refused further downloads that day) |
| `turn-strip.jpg` | 12° E, 42° N, looking 150° from the sun and 6° up (an earlier tuning), the view turned 30° in six frames (5° a frame). No double image or smear; the strip just turned into view is a little softer for a frame or two, filled from the coarse marches until its own come round. | none |
| `orbit.jpg` | 9,000 km up over the same place. Cloud systems, fronts and cyclones read on the day side. Shot before the puffs and edges below were tuned. | "The Earth seen from Apollo 17", NASA, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg), public domain |
| `pelara-haze.jpg` | Pelara (`u1:mw:0:2`), 66° W, 20° N, 1.5 km up, clouds off, sun 35°: the ground lane's finding. The place is desert (desert 1, humidity .16). Baseline: every ray, the sky too, blended up to .48 toward a dust colour about five times the sunlit ground. `air`: dust is aerosol in the march (0.07 to 0.2 per km by wind, 1.6 km deep), lit by the sun and sky. Pelara's own air is Earth-like and clean. | none |

## Numbers

- **Density evaluations a pixel a frame at Ultra** (the switch's number): baseline about 135 (about 45 cloud samples a ray, 3 evaluations each); switched on about 100 (about 179 steps, 9 evaluations each: the sample, 6 sun taps, two reads of the tower above, for 1 pixel in 16). Four times the steps and three times the sun taps, for three quarters of the work. Counted from the code, not measured.
- **Frame time** at the day view, software GL: 2,405 ms switched on, 4,405 ms baseline, the mean of six frames each. Both were taken while the site's test suite shared the four cores: they are not a real chip's and the ratio is only indicative.
- Visibility at the ground under `air` (from the march's coefficients, tested in `src/astra/tests/air-tables.mjs`): over 100 km on a clear day, 46 km in calm dust, 19 km in blowing dust, 22 km in the heaviest rain.
- Cloud cores: about 20 per km at the peak on Earth (cumulus run 20 to 100 per km), against about 3.75 before.

## Commands

```
node build.cjs --serve 8080      # in Astra's checkout
SOFTWARE_GL=1 CHROMIUM_PATH=/opt/pw-browsers/chromium FRAMES=24 \
  node authoring/capture/elevate.cjs air,clouds out/e- s3 12 42 0.5 1 day:35:150:6:70
FRAMES=24 node authoring/capture/elevate.cjs none out/b- s3 12 42 0.5 1 day:35:150:6:70
TURN=30 TURNFRAMES=6 COST=1 ...   # the strip and the frame time
```
