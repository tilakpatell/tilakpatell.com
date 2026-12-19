# The Destroyer's helm and auto-fire: before and after

Proof for `claude/destroyer-helm-autofire` (the entry `docs/superpowers/landed/combat-ui/2026-12-17-destroyer-helm-and-auto-fire.md`). Measured 2026-12-17 in the build container (software GL).

## The flown Destroyer, before and after

Run from the repository root; `numbers.mjs` (kept beside this note) loads the real modules through vite's `ssrLoadModule`, builds the Destroyer's map profile as it is now ("after") and as it was ("before": `drive` 1 and the unflown `helmFor`), and flies each from rest in open space with the pulse drive's `deep` space, 30 steps a second:

```
node docs/superpowers/evidence/combat-ui/2026-12-17-destroyer-helm-autofire/numbers.mjs
```

| | before | after |
| --- | --- | --- |
| turnMax | 3 °/s | 9 °/s |
| time to build the turn | 8 s | 2.667 s |
| turnAccel | 0.375 °/s² | 3.375 °/s² |
| accel / brake, the hull table's row | 6 / 8 m/s² | 6 / 8 m/s² (the table is not changed) |
| accel / brake, map units | 0.162 / 0.216 | 0.162 / 0.216 |
| `drive` (the forward throttle's and the brake's share; strafe and the pulse build are not scaled) | 1 | 4 |
| cruise | 1.134 map u/s | 1.134 map u/s |
| boost | 2.079 map u/s | 2.079 map u/s |
| rest to cruise (98 %) | 9.8 s | 2.43 s |
| rest to boost (98 %) | 0.3 s | 0.27 s |

Boost in open space is the pulse drive's own, which this change does not touch, so its time is the same. The cruise and boost speeds are the same: only how fast she gets there, and how fast she turns, changed.

The camera is unchanged: `CAMERA_FOLLOW` `{"chase":6.5,"seat":20}`, `CHASE` `{"ahead":0.15,"up":0.04,"dist":1.1,"speed":0.04,"tilt":0.21}`.

## The shooting prompts and the Auto button

- `desktop-caps-auto-lit.png`: the flight cluster at 1440 × 900 on the galaxy map. The line reads `F fire · R weapon · N auto-fire` and the AUTO lamp is lit after pressing N (`state.autoFire` true).
- `ipad-pro-11-auto-button.png`: the iPad Pro 11 in landscape on the galaxy map. The Auto button sits at the corner of Fire's cell (44 px tall, clear of the slide rocker); a tap set `aria-pressed` true, lit the AUTO lamp and set `state.autoFire`. A finger has no caps line, so none shows.

## `scripts/touch-flight-check.mjs` (`ONLY=galaxy`, dev server on :5173)

19 ok and 1 FAIL at galaxy-1024. The one failure, "no page errors at Strafe", is a `hurt-smoke` shader that does not compile under this container's software GL (`'lightProbe' : undeclared identifier`); it is not in the diff. The check that the rocker lies over nothing in the grid, which the Auto button first failed by 2 px, now passes.

The universe map's two sizes (1024 and 744 upright) cannot find the thumbs grid in this container: a clean `origin/main` checkout fails them in the same way (20 ok each), so there is no touch run of the universe map here. The thumbs rule (`thumbs.css`) puts the button in Fire's grid area in every layout, so that run is the owner's or a desktop job's.
