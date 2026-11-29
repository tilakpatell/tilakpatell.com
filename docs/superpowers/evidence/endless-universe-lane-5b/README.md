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

## Task 5: generated planets and moons wear their orbit maps

Every generated planet and moon near enough to be built wears the map baked from the ground you’d walk on: lane 2’s `near.js` hands each body’s build, with its context (`of`: the generator’s own rows), through a `dress` the scene gives it, and the new `src/components/universe/landing/sceneLanding.js` dresses it with the flight’s face’s `orbit(of)`. A giant gets no map and keeps the bands the owner chose. The landing keeps each body it built by id (`bodies()`), counts the maps still baking (`pending()`), and frees the link’s maps and their asks when the scene goes (`landing.dispose()` after `expanse.dispose()`). `diveAt` moved into it word for word, as `debug.diveAt`; `SHIP_NAMES` moved to `words.js`.

At `expanse-system`, once the maps were in (32 s after the pose, in software GL), every landable body wore its own 256 × 128 map, fully in, and the gas giant none (a probe of the built bodies’ materials):

| body | type | wears |
| --- | --- | --- |
| `E:1,0:0:0` | gas giant | no map (its `planetLook` bands) |
| `E:1,0:0:1`, `:2`, `:3`, `:4`, `:5`, `:6` | forest, lava, ice, rock, ice, desert | its map, `uSkinMix` 1 |
| its seven moons | icy and rocky | its map, `uSkinMix` 1 |

### Before and after, `--quality mid --frames 3 --draws`

The before is the branch at `3e7e7c856` (Task 4), run from a copy of it so this task’s edits never reached its dev server. Its four poses are the endless baselines too (below).

| pose | before: calls, triangles | after: calls, triangles | without the ships, both |
| --- | --: | --: | --: |
| `expanse-system` | 48, 180,286 | 46, 177,308 | 50, 187,460 |
| `expanse-station` | 40, 51,258 | 48, 55,006 | 44, 61,420 |

Every difference is traffic and hunters: set aside the draws of their ships and engines (`--draws`’ lists), the two lists are the same, draw for draw. A map is a define and two textures, not a draw, and the look’s clouds and air are untouched. No page errors at either pose. The colour, edge and contrast metrics are within 0.01 bits, 0.001 and 1.

| | before | after |
| --- | --- | --- |
| `expanse-system` | ![before](before-5b/expanse-system.jpg) | ![after](after-5b/expanse-system.jpg) |
| `expanse-station` | ![before](before-5b/expanse-station.jpg) | ![after](after-5b/expanse-station.jpg) |

Close up, before on the left:
- The ice world in front (`:3` or `:5`, both ice): its clouds, which are the look’s, still cover most of it, so its own ground shows faintly through them, a little darker in places. ![ice](after-5b/expanse-system-ice.jpg)
- The lava world (`E:1,0:0:2`), seen from its night side: its whole face glowed with the procedural look’s cracks; now it is dark but for its lava seas, which glow (the bake’s lava × 3.5, over the bloom). ![lava](after-5b/expanse-system-lava.jpg)

The look changes on purpose, from the look the owner chose on 2026-11-20 to the map of each planet’s own ground (finding 46): the pairs are for the owner’s eye. The station pose’s one planet in view is a giant, so it doesn’t change.

### The endless baselines

No lane committed them, so they are recorded here, at `mid`, before this lane changes a picture: `before-5b/endless-mid.json` (`old-rim` 37 calls, 52,552 triangles; `above-core` 32, 13,252; `expanse-system` 48, 180,286; `expanse-station` 40, 51,258). Task 16 compares `mid` against it and records `high` and `low` as new. Lane 4a’s `at-gargantuan` and `in-field` poses were never made.

### The rest

The island after: `ok   176 files on the island, 41 marked rows, 63 references` (two more marked rows, `sceneLanding.js`’s import of the face and the line that makes the link; one more reference, the import). `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55: as before. `scene.js` is 6,538 lines before and 6,525 after: +3 (the import, the landing’s line, `landing.dispose()`), −16 (`diveAt`, its comment and the blank line above it, 15; `SHIP_NAMES`, 1).

`BASE=http://localhost:5192 node scripts/entry-check.mjs`, through the moved `diveAt`: 11 of 11 ok, no errors (Middle-earth and Birdworld flown into at cruise, Breaking Bad crashed into at the boost). Its first run passed the same 11 and exited 1 on 27 console errors, each a 403 for a font or the basis transcoder: this checkout’s `node_modules` is a link to another checkout’s, outside the dev server’s allow list. Served by the project’s config with that folder allowed (a config outside the tree), it was clean.

Where it differs from the plan:
- **The orbit clock stands still at a held pose and with reduced motion** (`scene.js`: `nowMs` is 0 under `state.held || reduced`), and near.js updated each body on that clock, so a map faded in on `update(t)` alone never came in: the first after run waited its 120 s at both poses and drew the procedural look. So `buildBody`’s `update(t, camera, step)` fades on the frame’s own step where it’s given (held to 0.1 s, as the clock’s is), `near.js`’s `update` takes the frame’s `dt` and the expanse hands it its own. Without a step, the fade is the clock’s, as before, and the node twin does the same.
- The check waits for `debug.settled()` beside `pending()`: nothing baking, and every map that came in worn whole, so a shot is never of a fade halfway.
- Step 1 was one run of the four endless poses, not two runs: its `expanse-system` and `expanse-station` are the task’s before. Both sides ran with `--draws`, so the ships could be set aside.
- `dress` hands no `orbit` key at all when there is none (a giant, a body with no context, no link), rather than `orbit: undefined`; and `near.js` hands `of` to the build with or without a `dress` (`buildBody` reads none), as the plan’s `make` has it.
- `SHIP_NAMES` moved into `words.js`, which the retired-words test (`src/lib/words.test.js`) doesn’t read: it fails that test today on a word of its own (“hyperdrive”, in `HOPS`). Its four names passed it in `scene.js`.
