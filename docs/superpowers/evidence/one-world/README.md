# One world per seed: the evidence

What was measured for [the decision](../../../decisions/2026-12-16-one-world-per-seed.md) that every player stands on, and sees, the same ground. Measured 16 Dec 2026 on `main` 7b1a1ae0d, in this repository's container (Node 22, Chromium's software GL).

## The same place, by each profile

![The same 40 km of u1:mw:0:2, as each profile draws it](2026-12-16-same-place.webp)

`node scripts/astra-same-place.mjs` (`--gpu` on a machine with a graphics chip, to add its own filter's picture). The base ground of the wet world `u1:mw:0:2` over 40 km round the highest of 4,000 points (8.7 km), 320 × 320 samples. Off collision (the CPU's `terrainHeight`):

| profile | median | worst |
| --- | --- | --- |
| a real GPU today (the shader's filtered reads with 8-bit weights) | 5.7 m | 103 m |
| software GL today (filters exactly) | 0.4 m | 6 m |
| `exact-taps`, any GPU | 0.0 m | 1 m |

A real GPU today against software GL: median 5.8 m, worst 106 m.

## Picture against collision, sixteen worlds

`node src/astra/tests/height-gpu.mjs`: 200 directions on each of 16 worlds, four of each kind. In metres, median, 99th percentile and worst:

| profile | kind 0 | kind 1 | kind 2 | kind 6 |
| --- | --- | --- | --- | --- |
| software GL, as built | 0.02 / 0.77 / 2.4 | 0.00 / 3.1 / 8.4 | 0.07 / 1.9 / 7.0 | 0.08 / 1.1 / 1.8 |
| 8-bit weights, as built | 1.3 / 7.5 / 12.5 | 0.00 / 46 / 122 | 2.9 / 20 / 39 | 1.9 / 9.9 / 12.3 |
| `exact-taps`, either | 0.002 / 0.02 / 0.05 | 0.00 / 0.16 / 0.62 | 0.005 / 0.05 / 0.07 | 0.01 / 0.94 / 1.5 |

## The order the ground is asked for in

With every switch on, `u1:mw:0:2`, 400 points clustered as a walker's chunks are: 17 points moved when asked backwards (up to 40.1 m), 3 when shuffled (7.2 m); the first point asked, by a lake, 123 m. Bisected to `streams` with `drainage`. After the fix, none. Held by `src/astra/tests/sameworld.mjs`.

## Another engine's maths

Each `Math.*` result 1 ulp off, as another engine's library can be (3.8 M calls a run):

- the visitors' ground on 24 worlds of kinds 0, 1, 2 and 6: the noise texture byte-identical, heights within 1e-8 m, no basin or world parameter changed;
- `drainage`'s network on `u1:mw:0:2`, with `plates`: 9,802 of 1,572,864 nodes changed in their receiver and area channel;
- through `streams`, 2 of 1,350 points moved by up to 13.5 m.

The ground's heaviest maths, in calls over 360 samples on six worlds with every switch on: `tan` 52 M, `hypot` 47 M, `atan` 46 M, `asin` 3.5 M, `log10` 2.8 M, `exp` 2.4 M, `sin` 2.0 M, `log2` 1.8 M, `cos` 0.5 M, `atan2` 0.5 M. `Math.random`: three.js's object ids as it loads, never the ground.

## Chromium against Node

The same code bundled and run in Chromium 158 and in Node 22 (V8 12.4), each on its own `Math`:
- 200,000 inputs each: `sin`, `cos`, `tan`, `exp`, `log`, `pow`, `atan2`, `asin`, `log10`, `log2` and `cbrt` differ in at least one result; `hypot` agrees;
- the ground at 300 directions on six worlds: 201 of 1,800 points differ, by at most 2e-9 m (1.8e-9 with `plates`, `drainage`, `streams` and `landforms` on, 180 points); none by a centimetre;
- `worldPrint`: every height print differs, every map print (8-bit) is the same.

## The exact maths, in two engines

`node scripts/astra-exactmath-engines.mjs`, 16 Dec: each function's results on 20,000 pinned inputs (`src/astra/tests/exactmath-prints.mjs`), hashed.
- `src/astra/exactmath.js` gives the pinned hash for all eleven functions in Chromium 158 and in Node 22.
- `Math` differs between the two in ten of them; only `hypot` agrees.
- Against Node's `Math` on 400,000 inputs each, the module is bit for bit equal for `atan`, `atan2`, `tan` (below 2^20·π/2), `asin`, `exp`, `log`, `log2`, `log10` and `hypot`. So where Node's V8 runs fdlibm, routing through the module moves nothing. It is within 1 ulp for `sin` and `cos`, whose V8 is not fdlibm, and for huge arguments.
- Cost: 2 M `tan` + `atan` in 37 ms against 14 ms for `Math`. The module loads in 3 ms (2/π to 1,200 bits).
