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

## Task 3: `buildBody` wears an orbit map

`buildBody(look, { …, orbit: { map, glow } })` wears a baked orbit map through the painted skins’ chunk: `SKIN`, `SKIN_SEAS` and `SKIN_NORMAL` from the build, the map’s colour (sRGB) and relief (linear) as its own mipmapped `DataTexture`s once it lands, fading in over `ORBIT_SKIN.fade` (0.6 s) and never giving way with distance. With `glow`, the wet part glows 3.5 times its colour, so a bake’s lava (0.672 red) glows at 2.35, over the bloom’s 1.7. The look’s clouds and air are untouched, and no mesh is added. Without `orbit`, every look compiles what it did: `bodies.fixture.json` holds the defines, the fragment’s hash and the uniforms’ names for eight looks, written before the change.

The island after: `ok   170 files on the island, 39 marked rows, 62 references` (as before). `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55: as before. `scene.js` is untouched (6,538 lines).

Where it differs from the plan:
- The node renderer’s twin, `galaxy/nodes/bodies.js` and `nodes/bodyShaders.js`, wears the map too: its test holds it to `bodies.js`’s keys, so `orbitIn` and the `orbit` path are ported line for line, the lava’s glow built into its colour node (checked by building the fragment program from the node graph in Node).
- “No `DataTexture` is made” after `dispose()` is read from three’s texture count (a texture made after is one more than one made before), not a spy on the constructor: three’s module namespace can’t be spied on.
- “1 after six” updates is 1 within 1e−6: six steps of 0.1 s in floating point sum to just under 0.6.

## Task 4: the flight’s face for the universe

The universe reaches the planet flight through one face, `src/components/expanse/shared/flight.js`: `createFlightLink({ workers, tier, maps })` with `rowFor`, `landable`, `orbit` (`{ map, glow }`, none for a giant), `cover`, `route` (`/fly/<id>?at=<lat>,<lon>,<bearing>` and a plain `state`) and `dispose`. It is light: a test walks its static imports and finds exactly `rows.js`, `spot.js`, `sphere.js`, `orbitMaps.js`, `orbitMapSize.js`, `lib/seeded.js` and five files of `lib/space/`, so none of the flight’s planets, generator, bake, field, noise or tables reaches the universe’s chunk. It makes no spec on the calling thread (a counting mock of `planetSpecOf` stays at 0). The rows moved out of `expanse/flight/planets.js` into a light `rows.js`, and the spot’s query is its own `lib/land/flight/spot.js`; both import nothing.

The island after: `ok   176 files on the island, 39 marked rows, 62 references` (six more files: the face, `rows.js`, `spot.js` and their tests; the same marked rows, since nothing outside imports the face yet). `NAMES` gains the face’s path, and `ISLAND_PATH` doesn’t, so an import of it from outside is a reference to mark, never an import into the island. `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55: as before. `scene.js` is untouched (6,538 lines).

Where it differs from the plan:
- Junk never throws: `rowFor`, `cover` and `route` give null, `landable` false and `orbit` null for a context with no row, an id that isn’t a string, or a moon whose id names no moon. `route` without a `dir` is null; a track straight up or down reads as north.
- After `dispose()`, `orbit` is null, and a map still baking answers null.
- The link keeps each body’s variety beside its row, so `orbit` and `cover` draw it once.
- `readSpot` also finds `at=` among other words, with its commas encoded, and with no `?`; a bearing that isn’t a number reads as null (“anything else gives null”).
