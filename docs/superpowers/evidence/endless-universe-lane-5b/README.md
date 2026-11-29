# Endless universe, lane 5b: landing and walking

The lane’s numbers, task by task. Plan: `docs/superpowers/plans/2026-10-18-endless-universe-lane-5b-landing.md`. Spec: `docs/superpowers/specs/2026-10-18-endless-universe-design.md`.

## Where the lane starts

Read on `eu/lane-5b` at `04b317d0a` (main’s `0e6bad63d` with the lanes’ plans), before any code of this lane. Every “as before” in the plan’s health and island steps is measured from these.

```
$ node scripts/flight-island.mjs --check
ok   169 files on the island, 39 marked rows, 62 references

$ node scripts/health.mjs --only glsl-sites,boundary-breaks,cycles,loops
metric           value  unit     budget
glsl-sites       610    sites    613     ok
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
loops            55     files    58      ok
```

(The health table’s worst-offenders column is left out.) Lane 4b hadn’t merged: the numbers are main’s, as the plan has them.

## Task 2: the orbit map’s relief, and a bake from a row

An orbit map now carries its relief beside its colour: the same heights’ slope as a normal map’s tilt (`RELIEF_GAIN` 6), baked in the same pass. The worker takes a planet’s row and makes the spec itself, and `createOrbitMaps(…).forRow(row, tier)` asks for it, sharing `get`’s cache. The size table is its own file (`orbitMapSize.js`), so the page that asks carries none of the bake.

The island after: `ok   170 files on the island, 39 marked rows, 62 references` (one more file, `orbitMapSize.js`; the same marked rows; no `crossWorld` row).

Where it differs from the plan:
- A plane window’s east slope is one-sided at its first and last columns, not wrapped: the window’s edges don’t meet, so a wrapped slope would draw a ridge down the seam (`'reads a plane’s window one-sided at its edges, where it does not wrap'`).
- `'lays its texels where the skin reads them'` compares within 1e−8, not 1e−12: the shader writes 2π and π to eight digits, so its copied line is about 1e−9 off `uvOfDir`.
- `'lights a ridge as a ridge'` checks two texels, the most tilted east–west and the most tilted north–south, each on its own axis too: on one texel the dot product still passed with north’s sign turned round.
- The worker answers `{ key, width, height, rgba: null }`, with nothing transferred, for a row that makes no spec or makes `planetSpecOf` throw (`seed: {}`), so a row of another shape never kills it.
- The lava test reads `randomSystems(80, 6)`: the tests’ `randomSystems(40, 6)` holds one lava planet, not three.

### The bake

A 256 × 128 bake of a rocky round planet (`e:-39,-36:10:0`, radius 40,962 m, from the tests’ `randomSystems(40, 6)`), in Node, five times a run, on the shared machine:

| run | times (ms) | median |
| --- | --- | --: |
| with the relief | 667, 659, 804, 541, 535 | 659 |
| with the relief, again | 695, 591, 772, 985, 878 | 772 |
| with the relief, a third time | 775, 658, 561, 554, 547 | 561 |
| without it (the file at `04b317d0a`), the same session | 708, 591, 538, 537, 746 | 591 |

Under 1,000 ms, so not finding 5. The relief is a second pass of arithmetic over heights already sampled: the spread between runs is the machine’s, not the relief’s. Making the spec from the row, as the worker now does, is 3 to 7 ms.
