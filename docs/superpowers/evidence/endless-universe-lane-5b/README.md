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
| Task 6, with the biomes’ tints | 631, 610, 594, 700, 581 | 610 |
| Task 6, with the tints, again | 628, 610, 612, 643, 582 | 612 |
| Task 6, with the tints, a third time | 641, 617, 646, 585, 626 | 626 |
| Task 6, without them (the files at `ed66a387d`), run in turn with the three above | 756, 547, 620, 617, 557; 779, 570, 542, 535, 532; 619, 599, 607, 543, 539 | 617, 542, 599 |

Under 1,000 ms, so not finding 5. The relief is a second pass of arithmetic over heights already sampled: the spread between runs is the machine’s, not the relief’s. Making the spec from the row, as the worker now does, is 3 to 7 ms.

With the biomes’ tints (Task 6) each texel also reads its climate and the biomes’ weights once more: 610 to 626 ms, against 542 to 617 ms for the same bake without them, run in turn, and Task 2’s 561 to 772. At most 1.12 times Task 2’s lowest median, under the plan’s 1.5, so the climate is read afresh rather than kept from the sample.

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

## PR 5b.1’s gate: orbit (Tasks 2 to 5)

Run on `eu/lane-5b` at `2032cab94`, on the shared machine, with lane 4b’s suite and lint running beside it.

| command | outcome |
| --- | --- |
| `npm run lint` | clean, exit 0 |
| `npm test` | 1,983 files passed, 1 skipped; 21,564 tests passed, 8 skipped; none failed (525 s) |
| `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` | built, exit 0 (the dist removed after, `public/github.json` put back) |
| `node scripts/health.mjs --check --skip build` | within budget: `glsl-sites` 610 (613), `boundary-breaks` 473 (475), `cycles` 5 (5), `loops` 55 (58), `big-files` 22 (22) |
| `node scripts/flight-island.mjs --check` | `ok   176 files on the island, 41 marked rows, 63 references` |

In the build’s manifest, the universe scene’s chunk and every chunk it imports statically hold no FastNoiseLite and no `planetSpecOf`: the face is light, and the bake is its own worker chunk, named by its URL.

`scene.js` is 6,538 lines at `0e6bad63d` and 6,525 after (`wc -l`; health’s `big-files` reads 6,526, counting the last newline as a line).

### The roster and the galaxy keep their look

**The galaxy.** `QUALITY=mid node scripts/galaxy-check.mjs space tatooine,hoth,endor,naboo,bespin`, main (`0e6bad63d`, a scratch worktree) and the lane at the same time, each through its own dev server. The check holds the clock and seeds the randomness. Every planet’s disc is the same, pixel for pixel. The pixels that differ (0.9 to 4.8% of a shot) are the player’s X-wing, the comms panel’s line and a passing bolt, and two runs of main differ there as much (0.2 to 5.7%). Calls are the same (Tatooine read 47 once on the lane, and 46 the next time). Triangles differ by a bolt’s few, inside main’s own spread between two of its runs: Tatooine 36,979 to 37,097, Hoth 101,753 to 101,823, Naboo 32,480 to 32,552.

**The universe.** `universe-check` doesn’t hold the clock. The planets turn and the traffic moves on the wall clock, so two runs of the same code never give the same picture. At `rickmorty` the planet had turned a quarter of the way round between the two runs. At `landing-middleearth` the crew came down in the Shire on main and among crags and pines on the lane, because `startFoot` reads the biome off the planet’s map under the ship as the planet is turned at that moment (`footScene.js`’s `bodyTurn(planet)`). So the pictures were taken again with the page in reduced motion, which holds the scene’s clock at 0 (`scene.js`: `t = reduced ? 0 : …`), and with `Math.random` seeded as `galaxy-check` seeds it. That run used a copy of the script kept out of the tree. At the fourteen baseline poses:
- 11 are the same, pixel for pixel.
- `overview` differs in 0.023% of its pixels: a clock face on a planet, showing the time (03:55 on main, 03:56 on the lane).
- `landing-middleearth` differs in 0.024%: the edges of a crew figure, whose animation runs on the frame’s own step.
- `station` differs in 0.080%, with no channel off by more than 18: flecks in its lit windows.

Calls and triangles are the same at 13 of the 14, draw for draw. At `middleearth-limb` the lane drew one draw fewer: the deep-space nebula’s cloud quad (2 triangles), which main drew and which changes no pixel. With the clock held, the landing reads 71 calls and 50,560 triangles on both sides: the two come down on the same spot.

Lane 5a’s `ROSTER_LOCK` and `GROUND` hash pass in the suite (`planetSpec.test.js`), and `bodies.fixture.json` holds what a body without `orbit` compiles (Task 3).

### A generated planet from orbit

Task 5’s numbers stand: nothing has changed since it ran them (its commit is this gate’s `HEAD`). At `expanse-system`, at `mid`, every landable planet and moon wore its own 256 × 128 map, fully in, and the gas giant none. Its before and after draw lists are the same once ships and engines are set aside (50 calls and 187,460 triangles; at `expanse-station`, 44 and 61,420), checked again here from its two JSON files.

### Calls and triangles at the baseline poses, at `mid`

`node scripts/universe-check.mjs --quality mid --frames 3 --draws` at the fourteen baseline poses, with `old-rim` and `above-core`, main and the lane side by side. `overview` and `falcon-sun` are from a second pair of runs through warm dev servers. In the first pair, the lane’s run timed out at both, waiting 300 s for the scene. That was its first page off a cold dev server while four Chromiums and lane 4b’s suite shared the four cores (a load of 20). The third pose came up in 295 s, and the second pair in 165 s or less. “Ships set aside” is the `--draws` list summed without traffic, hunters and engines, as in Task 5. The frame times are the mean of three, in ms, measured while the machine was shared at a load of 7 to 20, so they compare only loosely.

| pose | main: calls, triangles | lane: calls, triangles | ships set aside (main / lane) | frame ms, main / lane |
| --- | --: | --: | --: | --: |
| `overview` | 94, 488,926 | 96, 493,411 | 98, 499,794 / 97, 499,527 | 1,273.8 / 1,304.2 |
| `falcon-sun` | 77, 473,998 | 77, 473,998 | 81, 484,852 | 1,737.6 / 1,484.6 |
| `middleearth-limb` | 40, 39,581 | 37, 35,102 | 41, 45,274 | 1,630.7 / 1,606.9 |
| `rickmorty` | 38, 36,286 | 38, 36,286 | 42, 46,400 | 2,021.3 / 1,815.1 |
| `gaming` | 41, 45,462 | 41, 45,462 | 45, 55,626 | 1,159.3 / 1,360 |
| `caribbean` | 37, 27,156 | 37, 27,156 | 41, 37,334 | 1,410.6 / 1,576.6 |
| `middleearth` | 37, 35,096 | 37, 35,096 | 41, 45,274 | 1,563.4 / 1,296.4 |
| `breakingbad` | 63, 29,296 | 63, 29,296 | 67, 39,714 | 1,083.5 / 1,294.9 |
| `office` | 38, 20,600 | 38, 20,600 | 42, 30,778 | 898.2 / 779.7 |
| `belt` | 44, 421,294 | 44, 421,306 | 48, 431,508 | 1,553.3 / 1,064.8 |
| `maw` | 42, 74,258 | 42, 74,258 | 46, 84,410 | 812.5 / 534.8 |
| `landing-middleearth` | 117, 133,006 | 73, 52,282 | 121, 142,333 / 77, 62,241 | 1,830.7 / 975 |
| `station` | 75, 473,278 | 75, 473,282 | 79, 484,146 | 1,269.7 / 977.8 |
| `far-rim` | 39, 40,580 | 39, 40,582 | 43, 50,806 | 670.3 / 590.7 |
| `old-rim` | 37, 52,552 | 37, 52,556 | 41, 62,726 | 546.6 / 301.1 |
| `above-core` | 32, 13,258 | 32, 13,254 | 36, 23,424 | 496.5 / 542.4 |
| `expanse-system` (Task 5) | 48, 180,286 | 46, 177,308 | 50, 187,460 | 657.1 / 928.9 |
| `expanse-station` (Task 5) | 40, 51,258 | 48, 55,006 | 44, 61,420 | 940.9 / 675.3 |

Set aside the ships, the lists are the same at every pose but two, and neither difference is the lane’s:
- `overview`: a TIE bomber was in view on the lane’s run (3 calls, 4,473 triangles and its engines). With it on the map, the far fights’ flicker (`farFights.js`, a `Points` draw of 267, re-picked from the game’s state four times a second) wasn’t drawn. With the clock held and the randomness seeded, both read 93 calls and 488,926 triangles, draw for draw.
- `landing-middleearth`: the landing spot, as above. Main’s run came down by Bag End (its hobbit hole, oaks and flowers), the lane’s among crags and pines. Held, the two are the same.

The rises of a few triangles (`belt` +12, `old-rim` +4, `station` +4, `far-rim` +2) are the engines’ quads. No pose had a page error, on either side, in any run.

The measured numbers, per pose, are in `gate-5b1/numbers.json`, written from the four runs’ reports (the full reports, with every draw, are 300 KB, so they stay in `lab/`).

## PR 5b.1’s gate again, after the review (`daba13f66`)

The review of orbit found six things, and `daba13f66` fixed them: a bake is let go when its body goes before its map comes, and a map that comes in at rest asks for frames till its fade is whole. So the gate ran again on `eu/lane-5b` at `daba13f66`, on the shared machine with lane 4b at work beside it (a load of 7 to 12).

| command | outcome |
| --- | --- |
| `npm run lint` | clean, exit 0 |
| `npm test` | 1,983 files passed, 1 skipped; 21,574 tests passed, 8 skipped; none failed (660 s) |
| `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` | built, exit 0 (the dist removed after, `public/github.json` put back) |
| `node scripts/health.mjs --check --skip build` | within budget: `glsl-sites` 610 (613), `boundary-breaks` 473 (475), `cycles` 5 (5), `loops` 55 (58), `big-files` 22 (22), the rest as before |
| `node scripts/flight-island.mjs --check` | `ok   176 files on the island, 41 marked rows, 63 references` |

In the build’s manifest, the universe scene’s chunk and the 178 chunks it imports statically hold no FastNoiseLite, which the orbit map’s worker chunk does. (`planetSpecOf` is minified away in every chunk, so FastNoiseLite is the mark that can be read.)

`scene.js` is 6,525 lines (`wc -l`), as at the first gate: the fix changed one line, the draw-on test’s `landing.fading()`.

### The roster and the galaxy keep their look

**The galaxy.** Nothing it draws has changed since the first gate. `daba13f66` touches the universe’s scene, its landing, the flight’s face and the orbit maps; only the face makes the maps, only the landing imports the face, and no galaxy file imports any of them. The first gate’s pictures stand.

**The universe.** The held run again (reduced motion, `Math.random` seeded, the first gate’s copy of the script made afresh from today’s), at the fourteen baseline poses, set against main’s held shots from the first gate:
- 11 are the same, pixel for pixel.
- `overview`: 326 pixels (0.035%) off by more than 8, all in a box of 50 × 80: a clock face on a planet, showing 03:55 on main and 05:26 now.
- `landing-middleearth`: 486 (0.053%), the edges of a crew figure.
- `station`: 1,657 (0.18%), none off by more than 19: flecks in its lit windows.

They are the first gate’s three, and the lane’s two held runs differ from each other there as much as from main (350, 589 and 1,517 pixels).

Calls and triangles, held, are main’s draw for draw at 13 of the 14. At `maw` the lane drew the deep-space nebula’s cloud quad (1 call, 2 triangles) and main’s held run didn’t. It changes no pixel, main’s unheld run drew it there, and at the first gate it went the other way at `middleearth-limb` (main drew it and the lane didn’t; now both do). It comes and goes between runs of the same code.

### A generated planet from orbit

The fix changes how maps come and go, so the maps were read again: a copy of the check that, once nothing is baking and every map is worn whole, reads each generated body’s surface off the scene graph (its `planet:` or `moon:` group; `__universeDebug.landing` is the landing’s debug, with no `bodies()`).

| pose | wears no map | wears its 256 × 128 map and relief, `uSkinMix` 1 |
| --- | --- | --- |
| `expanse-system` | the gas giant `E:1,0:0:0` | its six other planets and seven moons |
| `expanse-station` | the giants `E:1,0:4:3` and `E:1,0:4:4` | its four other planets and thirteen moons |
| `expanse-system`, in reduced motion | the gas giant | every other planet and moon, whole |

The last row is the fix’s own case: with reduced motion the scene draws only when asked, and before it a map that came in at rest could stop part way. The held run of every pose had no “still coming” warning either.

Calls and triangles, unheld: `expanse-system` 46, 177,320 (Task 5’s after: 46, 177,308), `expanse-station` 40, 51,260 (48, 55,006). With ships and engines set aside, both are 50, 187,460 and 44, 61,420: Task 5’s before and after, draw for draw. What differs is the engines’ quads, and traffic TIEs at the station in Task 5’s run (8 calls).

### Calls and triangles at the baseline poses, at `mid`

Main’s side is the first gate’s: main hasn’t changed. Held, mean frame of three in ms:

| pose | main: calls, triangles | lane: calls, triangles | frame ms, main / lane |
| --- | --: | --: | --: |
| `overview` | 93, 488,926 | 93, 488,926 | 1,265.5 / 1,908.8 |
| `falcon-sun` | 75, 473,918 | 75, 473,918 | 1,696.3 / 1,495.8 |
| `middleearth-limb` | 36, 35,096 | 36, 35,096 | 1,019.5 / 990.4 |
| `rickmorty` | 37, 36,286 | 37, 36,286 | 1,237.1 / 884.1 |
| `gaming` | 40, 45,462 | 40, 45,462 | 891.9 / 943.4 |
| `caribbean` | 36, 27,156 | 36, 27,156 | 1,070.3 / 1,232.7 |
| `middleearth` | 36, 35,096 | 36, 35,096 | 925.7 / 900.1 |
| `breakingbad` | 62, 29,296 | 62, 29,296 | 1,008.7 / 1,083.4 |
| `office` | 37, 20,600 | 37, 20,600 | 772.2 / 697.8 |
| `belt` | 43, 421,294 | 43, 421,294 | 1,429.9 / 890.2 |
| `maw` | 40, 74,244 | 41, 74,246 | 936 / 556.5 |
| `landing-middleearth` | 71, 50,560 | 71, 50,560 | 1,500.7 / 1,040.2 |
| `station` | 73, 473,198 | 73, 473,198 | 1,657.5 / 1,043 |
| `far-rim` | 38, 40,578 | 38, 40,578 | 484.9 / 585.5 |

The endless poses, unheld, against main’s run at the first gate:
- `old-rim`: main 37, 52,552. The lane read 39, 55,546 once, a hunter’s TIE interceptor in view (2 calls, 2,994 triangles; main’s run had a hunter’s bomber at `middleearth-limb`), and 37, 52,580 the next time (the engines’ quads, +28). Set aside the ships, all three are 41, 62,726.
- `above-core`: 32, 13,258 on both, and 36, 23,424 without the ships.

Held, the lane read 35, 49,488 at `old-rim` and 31, 13,246 at `above-core`. No pose had a page error in any run. The frame times were measured on a shared machine and compare only loosely.

The numbers per pose, with the maps each body wore, are in `gate-5b1b/numbers.json`; the reports, with every draw, stay in `lab/`.

## Task 6: a biome’s tint, the same on the ground and from orbit

Each biome of a generated planet now leans its ground toward one colour of the planet’s own palette, by one pure rule, `src/lib/land/flight/biomeTint.js`, that both the flight’s ground and the orbit map read:
- `BIOME_TINT[family][biome] → [slot, k]`, the plan’s table, every round family’s every biome (the test reads `roundBiomes` for the ids).
- `biomeTints(spec) → [[r, g, b, k] …] | null`, one a biome: sRGB bytes and a pull of 0 to 1, from the palette the ground wears. Null for a spec with no round ground, so the fifty have none.
- `tintAt(spec, dir) → [r, g, b, k]`: the biomes’ tints weighted by `weightsAt` over the sphere’s climate, the colour mixed in linear light, the pull held to a byte (`k × 255` whole) so a leaf’s vertex bytes (Task 7) carry exactly what the bake used. `[0, 0, 0, 0]` on a plane planet. Each spec’s table is kept in a `WeakMap`; the field is `sphereField`’s, cached already.
- `planetField(spec).tintAt(x, z)` on a round planet, through the chart (`undefined` on a plane one), and `groundColour(spec, { h, slope, tint })`: right after the low–high mix, the colour leans `k` toward the tint, in linear light. With no tint it is lane 5a’s, byte for byte. The round bake passes `tintAt(spec, dir)` at each texel.

The fifty don’t move: `'tints nothing on the fifty'` holds every byte of their 16 × 8 bakes (colour, biome and relief) to a hash recorded on the code before this task (`ef4f74fa`), and lane 5a’s `ROSTER_LOCK` and `GROUND` pass.

How far apart the two commonest biomes of ten generated planets a family read on flat ground at the middle of the palette’s heights (the largest byte apart, as `'shows the biomes apart'` measures it for forests; the test holds forests to 12):

| family | the two commonest | bytes apart, ten planets |
| --- | --- | --- |
| forest | redwoods, range | 27, 19, 18, 15, 22, 24, 13, 26, 15, 15 |
| ice | plains, range or glacier | 18, 18, 14, 19, 14, 18, 16, 17, 16, 13 |
| desert | jundland, plateau | 14, 16, 16, 16, 14, 12, 13, 15, 14, 16 |
| ocean | islands, deep | 20, 15, 18, 19, 24, 24, 20, 24, 24, 20 |
| rock | plains, mesas or craters | 15, 9, 7, 19, 13, 8, 13, 8, 10, 9 |
| lava | fields, glass or ash | 6, 8, 4, 6, 21, 21, 7, 6, 5, 16 |

A rock or lava planet’s commonest biomes can sit closer than 12: their plains and fields lean nowhere (k 0, the plan’s), and a lava world’s ground is dark. The plan holds only forests to it, and those biomes read apart by their relief too (mesas, craters, volcanoes).

Before and after, the 256 × 128 maps of one generated planet a family (`randomSystems(200, 6)`: forest `e:2,-40:15:0`, ice `e:-35,-30:17:0`, desert `e:-39,-36:10:1`, ocean `e:-40,10:1:4`, rock `e:-39,-36:10:0`, lava `e:35,0:2:0`), before on the left, baked in Node by the files at `ed66a387d` and after this task:

![orbit maps before and after the tints](tints/orbit-maps.jpg)

The biomes read as soft patches of their own colour: a forest’s redwoods darker, its ranges toward its rock; an ice world’s ranges greyer; a desert’s jundland redder and its plateaus pale. A generated planet in the universe wears these maps from orbit (Task 5), so its look there changes too, on purpose; the flight’s ground takes the same tints in Task 7.

The island after: `ok   178 files on the island, 41 marked rows, 63 references` (two more files, `biomeTint.js` and its test; the same marked rows). `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55: as before. `scene.js` is untouched (6,525 lines).

Where it differs from the plan:
- **A forest’s range leans 0.9 toward its rock, not 0.3.** Its redwoods lean toward the deep, and both are dark: at 0.3 the two commonest biomes of every forest tried (forty, over four seeds) met on the ground 1 to 3 bytes apart. The plan’s remedy is to raise the family’s `k`, never the threshold; 0.7 still left 8, and 0.9 gives 12 or more on all forty and 13 to 27 on the test’s ten. Bare rock above the trees is what a range is.
- **`'shows the biomes apart'` measures the ground each biome gives, not the tints’ own bytes.** Read literally (the colours’ bytes), raising `k` could never mend a failure, and the test’s ten forests passed it (their deep and rock 18 to 30 apart) while their biomes met on the ground 1 to 3 bytes apart. So it compares `groundColour` at the middle of the palette’s heights on flat ground, once with each biome’s tint.
- **The palette is the ground’s** (`spec.ground.palette`, else `spec.palette`, as the flight’s ground shader reads it), not the variety’s `spec.palette`: an ocean’s variety accent is its sea, and a lava world’s its glow, which `generated.js` keeps off the ground. A slot the palette lacks is what the shader puts there (the deep, the rock and the high are the low; the accent is the high), still pulling: the hand-made test spec has no deep.
- **`tintAt` sums the four together** (`Σ w × [r, g, b, k]`, the colour in linear light), as the plan writes it, so a biome that pulls nowhere (`k` 0) still has its colour in the blend: a blend never jumps where a pull falls to 0.
- **The pull is held to a byte**, so the ground’s vertices and the bake lean by the same amount.
- Two tests more than the plan names: `'tints a round planet’s land by its biomes, as the ground is tinted'` (`orbitMap.test.js`: the bake differs from the untinted rule on more than a quarter of the land, since `'shows what the ground shows'` alone would pass with neither side tinted) and `field.test.js`’s `'tints its ground through the chart'`.

## Task 7: the flight’s ground wears the tints

A generated planet’s flight ground now leans, vertex by vertex, toward its biomes’ tints, by the rule the orbit map bakes (Task 6), so its biomes read as patches of their own colour on the ground as they do from orbit:
- `makeLeaf(spec, leaf, opts)` returns `tints`: four bytes a vertex (the colour in sRGB and the pull), the field’s at each grid vertex, a skirt vertex its edge vertex’s; `null` on a plane planet (the fifty).
- The terrain worker hands `tints.buffer` over with the rest, and `wholeAnswer` takes an answer’s tints only as four bytes a vertex.
- `ground.js` wraps them as the leaf’s `aTint` (normalised bytes) and asks `groundMaterial(site, { biome: Boolean(spec.round) })`. A round planet’s trees are in the accent its ground wears, the rest’s in the high as before.
- `groundMaterial`’s `biome` sets `BIOME`, a cache key ending `:biome`, `aTint` and `vTint` in the vertex stage, `vTint` in the fragment stage, and one line that leans the palette’s colour toward the tint in linear light (three’s `sRGBTransferEOTF`). Without it, nothing is spliced: `groundLook.fixture.json` holds the key, the defines and the hash of both stages for the plain, mapped and layered ground, recorded before the change.
- `sphereField(spec).groundAt(dir) → { h, w }` and `planetField(spec).groundAt(x, z) → { h, tint }` read a point’s height and its tint from one read of the climate (`biomeTint.js`’s `tintOf(spec, w)` blends given weights), each equal to what `heightAt` and `tintAt` answer alone (pinned over 300 points and 80 directions).

### The fifty and the galaxy

No roster planet has round ground, so none gets tints, `BIOME` or the line: Hoth’s leaves carry no `aTint` and its material defines no `BIOME` (`ground.test.js`), and the ground’s material compiles byte for byte what it did without `biome` (the fixture). The galaxy’s surfaces never ask for `biome`.

With the wall clock held in the page (the planet’s hour and the director’s rolls read it, so both runs see one sky and no event) and the ship held 350 m over (1,200, 1,200), Hoth before and after differ in 333 pixels of 1,186,560 (0.028%), none by more than 17: specks two pixels across, scattered over the ground in front of the ship, things in the air that moved between the frames.

![Hoth before and after](tints/fly-hoth.jpg)

### A generated planet

`/fly/e:-13,-19:0:1` (Xieequu, a forest: the first forest or ocean of lane 5a’s contact sheet), the ship held 600 m over (−2,800, 1,600), facing north over its redwoods by the coast and its savannah inland, the clock held. Every vertex of its 157 leaves leans (191,069 of 191,069; a mean pull of 0.39).

Before on the left, after on the right:

![Xieequu before and after](tints/fly-generated.jpg)

The same moment with every leaf’s pull set to nothing (left) and as it is (right): the redwoods by the coast darken toward the planet’s deep, the savannah inland keeps its bright green (its tint is the accent). Over the left third of the ground the mean green falls from 152.6 to 135.4; over the right third, from 174.0 to 166.9.

![Xieequu untinted and tinted](tints/fly-generated-tint.jpg)

### Calls and triangles

`perf-probe fly` at `mid` (`QUALITY=mid`, its 1470 × 956 @ 2 view), the draws and thousands of triangles of a frame in its idle, fly, bank and play phases:

| route | before: draws | after: draws | before: ktris | after: ktris |
| --- | --- | --- | --- | --- |
| `/fly/hoth` | 163, 169, 171, 169 | 164, 171, 171, 170 | 480, 492, 499, 492 | 481, 496, 498, 494 |
| `/fly/e:-13,-19:0:1`, in turn: before, after, after, before | 62, 68, 69, 67; 62, 68, 70, 67 | 61, 68, 68, 67; 62, 69, 69, 68 | 218, 249, 267, 248; 218, 249, 271, 250 | 217, 245, 264, 246; 217, 245, 262, 245 |

The first pair of runs on the generated planet read 62 to 69 draws before and 32 to 39 after; four runs in turn, through dev servers on copies of both trees, read the same, so the first after run’s ground was a sparser one of the probe’s flight, not the change (its settle phase ended 20 s sooner and it drew at 2.5 frames a second to the others’ 0.8 or 0.9). Held at one pose with the ground in, the renderer counts 81 calls before and after on the generated planet (351,107 and 349,236 triangles: one of the kits’ models at another level of detail) and 185 and 184 on Hoth (520,536 and 520,320). A tint is an attribute and a line, not a draw.

### The smoke

`autopilot-check --only smoke --skip lint,test,build --quality mid --routes /fly/hoth,/fly/e:-13%2C-19:0:1`, on a build of this task (`/dev/shm`, removed after): both flight routes and the eight flat pages ok, with no page or console error. The front door (`/`) waited its 90 s for a canvas on that run, with lane 4b’s suite beside it, and drew in 99 s on the next, everything green.

### A leaf

`makeLeaf(roundSpec(), leaf, { n: 33, field, tier: 'mid' })`, 1,217 vertices, each on a fresh spec and field (no cache warm), in ms:

| | before | after |
| --- | --- | --- |
| the plan’s measure, the median of five in a fresh process, with the tint’s climate read again | 11, 9, 11 | 23, 14, 18 |
| the same, the two trees in turn in one process (the median of the first five of thirty) | 11.9, 11.0, 6.7 | 17.4, 18.4, 9.7 |
| …warm (the median of the last twenty) | 4.2, 6.2, 3.7 | 5.6, 8.8, 5.6 (1.32, 1.42, 1.52 times) |
| the plan’s measure, with the height and the tint from one read of the climate | 17, 12, 9 | 16, 17, 14 |
| the same, in turn in one process, the first five | 9.4, 8.5, 11.5 | 11.2, 9.5, 15.2 |
| …warm | 4.0, 3.8, 6.7 | 4.5, 4.0, 7.8 (1.12, 1.05, 1.16 times) |

Read afresh, the tint’s climate cost 1.3 to 2.1 times the leaf, over the plan’s 1.5, so a vertex now reads its height and its tint from one read of the climate (`groundAt`), as the plan’s remedy says: 1.05 to 1.32 times in turn. The fresh-process medians of a few milliseconds swing with the machine (shared with lane 4b’s suite and builds, a load of 6 to 10): with one read they come to 0.94, 1.42 and 1.56 times.

### Where it differs from the plan

- **The tint leans the palette’s colour after its accent’s patches and its hollows, not straight after the low–high mix, in the shader and the bake alike.** A forest’s ground lays its accent over most of its land (`accentCover` 0.62: the patches’ noise is over their threshold nearly everywhere), so a tint under them didn’t show: with the plan’s order, the forest above read the same tinted and untinted (a mean green of 150.4 both ways). The bake (`orbitMap.js`’s `colourWith`) moved its tint after its averaged accent too, so orbit still matches ground; the rock on the slopes and the water’s edge go over it, as before. A forest’s two commonest biomes now read 39 to 59 bytes apart on the test’s ten (13 to 27 before), and the forest’s range still needs its 0.9: at the plan’s 0.3 they read 2 to 7 apart. The other families’ two commonest biomes read 0 to 4 bytes further apart than in Task 6’s table, their accents covering less. Task 6’s maps (left) and this task’s (right), the same six planets, the forest’s ranges darker:

  ![orbit maps with the tint under the accent and over it](tints/orbit-maps-over-accent.jpg)
- **The tints are wrapped as they come (`BufferAttribute`, normalised), not as a `Uint8BufferAttribute`**, which copies its array: the test holds the leaf’s attribute to the worker’s own buffer.
- **A leaf of a round planet that comes without tints leans nowhere** (zero bytes), never toward black: a vertex attribute the geometry lacks reads (0, 0, 0, 1) in WebGL.
- **A round planet’s trees take the accent its ground wears** (`spec.ground.palette.accent`), not the variety’s `spec.palette.accent`, as Task 6’s tints do: an ocean’s variety accent is its sea, a lava world’s its glow.
- **`wholeAnswer` checks the tints** (four bytes a vertex, or none), so a malformed answer is asked again rather than drawn.
- **One read of the climate a vertex** (`groundAt`), the plan’s own remedy, since the second read cost over 1.5 times (above).
- **The before and after pictures are this task’s own shots, not `autopilot-check --shots`**: the smoke check’s shot comes 8 s after the page loads, before a software GL has streamed the ground in, and the flight never holds still. A script out of the tree waited on the ground’s own counts (over 100 leaves, none asked or waiting), held the clock and the ship, and shot; `autopilot-check --only smoke` ran after, on a build, for the routes’ errors. `--routes` splits on commas, so the generated planet’s route went as `/fly/e:-13%2C-19:0:1`.

The island after: `ok   178 files on the island, 41 marked rows, 63 references` (as before: `groundLook.test.js` is off the island and names nothing of the flight). `scene.js` is untouched (6,525 lines).

## Task 8: weather, and clouds in a generated planet’s sky

A generated planet’s flight now has its standing weather falling round the camera all the while, and its clouds, rings and moons in its sky, from its own description (`lib/space/variety.js`’s `weather` and `sky`). The fifty have neither field, so they get no weather and keep the dome they had. `src/components/expanse/flight/weather.js` (new, on the island):
- `FALL`, moved out of `eventPlays.js` as it was (an event’s fall reads it from here), and `FALLS`, the fall each kind of a description’s weather is (`rain`, `snow`, `dust` as `sand`, `ash`, `spores` as `motes`).
- `weatherOf(spec) → { kind, box, count, size?, len? } | null`: the fall, its box the event’s 220 × 110 × 220 m, its count `FALL`’s times `0.4 + 0.6 × amount`. Null for `none` and for the fifty.
- `createPlanetWeather(root, spec, { small }) → { update(t, camera, ground, height), dispose() } | null`: the galaxy’s own weather (`galaxy/shared/weather.js`), one draw of points or streaks riding with the camera. `module.js` makes it after the water (`small` on `low`), runs it on its own clock after the scene is placed (and while a crash waits for the ground, so it never freezes), and frees it.
- `skyOf(spec) → null | { clouds: { cover, colour, drift: 0.004 }, rings: { tilt, yaw, colour } | null, moons: [{ dir, size, colour }] }`, seeded by the planet, so pilots together see one sky: up to three moons 15° to 60° up, 0.03 to 0.07 rad across, in the planet’s rock; rings only on a ringed planet, in its high.

`scene.js`’s `skyDome(low, high, look)` is the dome’s one `ShaderMaterial` as before. With a look it defines `SKY_CLOUDS` (four octaves of value noise where the view meets a deck overhead, drifting on the scene’s clock, `cover` deciding how much of it is cloud), `SKY_RINGS` (the rings in the planet’s equator, 1.5 to 2.3 of its radii out, with a gap: an arc across the sky toward the equator, wide overhead and thin at the horizon) and `SKY_MOONS` (`uMoons[3]`, `uMoonColours[3]`, `uMoonCount`), and splices their lines in. Without one, nothing is spliced: `fixtures/skyDome.json`, recorded before the change, holds Hoth’s dome to its defines (none), its uniforms and both stages byte for byte (`'draws the dome as it did, with no look'`). `createFlightScene` hands the dome out as `sky`, and `place` moves its clock.

### Before and after

Each pair held at one pose with the wall clock held, once the ground was in (over 100 leaves, none asked or waiting), the chase camera snapped behind the ship; the branch before this task on the left (a copy of the tree at `f6d56894f`, its own dev server), this task on the right, both at `mid` in software GL.

`/fly/e:-13,-19:0:1` (Xieequu, the first of lane 5a’s contact sheet with weather that isn’t `none` and `sky.clouds` over 0.3: spores at 0.82, clouds 0.49), 600 m over (−2,800, 1,600), facing north: its spores drift as motes round the ship, and broken cloud fills its sky.

![Xieequu before and after](weather/fly-generated.jpg)

`/fly/hoth`, 350 m over (1,200, 1,200): no weather and the same dome. 395 pixels of 1,296,000 differ, none by more than 16, all of them on the ground below the horizon (rows 589 to 861): things in the air that moved between the frames, as in Task 7.

![Hoth before and after](weather/fly-hoth.jpg)

Three more skies: Zheizhi (`e:10,3:16:0`, ice, snow at 0.75, clouds 0.43, one moon, here behind a cloud) looking up toward its moon; Xugry (`e:-6,-5:7:3`, an ice world with rings under an alien sky, snow), looking up toward its equator, its rings an arc across the top with the gap in them, and one of its moons; Gadiz (`e:-22,-6:4:0`, a desert with no weather, thin cloud and two moons).

![Zheizhi before and after](weather/fly-moon.jpg)

![Xugry before and after](weather/fly-rings.jpg)

![Gadiz before and after](weather/fly-moons.jpg)

### Calls and triangles

The renderer’s own count of the held frame above (the runtime at its fourth pace level in each, both sides):

| route | calls before | calls after | triangles before | triangles after | points after |
| --- | --- | --- | --- | --- | --- |
| `/fly/hoth` | 183 | 183 | 518,016 | 518,016 | 0 |
| `/fly/e:-13,-19:0:1` (spores) | 71 | 72 | 312,324 | 312,288 | 1,068 |
| `/fly/e:10,3:16:0` (snow) | 73 | 74 | 268,200 | 268,200 | 3,577 |
| `/fly/e:-6,-5:7:3` (snow, rings) | 53 | 54 | 289,352 | 289,352 | 2,611 |
| `/fly/e:-22,-6:4:0` (no weather) | 63 | 63 | 280,958 | 280,958 | 0 |

One call more where the weather falls (its points), none where it doesn’t; the clouds, rings and moons are the dome’s own draw. Xieequu’s 36 triangles fewer are one of its models at another level of detail, as Task 7 saw.

`perf-probe fly` at `mid` (`QUALITY=mid`, its 1470 × 956 @ 2 view), the draws and thousands of triangles of a frame in its settle, idle, fly and bank phases, run in turn on the two dev servers:

| route | before: draws | after: draws | before: ktris | after: ktris |
| --- | --- | --- | --- | --- |
| `/fly/hoth` | 149, 164, 171, 171 | 149, 162, 169, 171 | 448, 481, 494, 499 | 448, 480, 493, 499 |
| `/fly/e:-13,-19:0:1` | 41, 62, 69, 70 | 43, 63, 70, 70 | 171, 217, 246, 265 | 171, 217, 246, 264 |

The generated planet draws one more a frame and links one more program (the weather’s: 14 to 16 before, 15 to 17 after); Hoth’s are within a draw or two of each other, either way, as two runs of the probe are.

### The smoke

`autopilot-check --only smoke --skip lint,test,build --quality mid --routes /fly/hoth,/fly/e:-13%2C-19:0:1`, on a build of this task (`/dev/shm`, removed after): both flight routes and the eight flat pages ok, with no page or console error. The front door (`/`) waited its 90 s for a canvas on both runs, with lane 4b’s suite beside it (a load of 7 to 8); held longer on the same build, its canvas came at 112 s with no error, as in Task 7. The dome’s new lines are in the flight’s own lazy chunk (`Fly-….js`, the only one holding `SKY_CLOUDS`), which the front door never loads.

### Where it differs from the plan

- **The rings are the planet’s own, seen from its ground, not a band at a tilt.** The plan’s band (a great circle tilted from the horizon) read, in the browser, as a thin streak climbing from the horizon, a beam more than rings. So `SKY_RINGS` finds where the view meets the ring plane round the planet’s equator and draws the annulus there, 1.5 to 2.3 radii out with a gap, which arcs across the sky toward the equator and narrows toward the horizon, as rings do. `rings.tilt` (the plan’s 0.25 to 0.6 rad) is now the latitude they are seen from, and the look gains `rings.yaw`, the way north, seeded with it.
- **A look’s lines are spliced into the dome’s shader in JS, not written into it behind `#ifdef`s alone,** so the fifty’s dome is the very string it was (the plan’s own fixture test asks for that, as Task 7’s ground did). The spliced lines are still behind the three defines.
- **Each moon has its own colour uniform** (`uMoonColours[3]`) beside `uMoons[3]` and `uMoonCount`; all three are the planet’s rock today.
- **The weather runs while a crash waits for the ground as well**, not only after the scene is placed in flight, so it never stands still in the air.
- **`weatherOf` holds `amount` to 0…1**, and a kind it doesn’t know (none of the variety’s today) falls as nothing.
- **`createFlightScene` hands out the dome (`sky`)**, which the tests read.
- **Three files join the island, not two**: the dome’s fixture beside `weather.js` and its test.
- **The shots are this task’s own, held at a pose with the clock held** (Task 7’s way, the chase camera snapped behind the ship first), and three planets more than the plan names show snow, a moon, rings and a clear sky’s moons.

The island after: `ok   181 files on the island, 41 marked rows, 63 references` (three more files, `weather.js`, its test and the dome’s fixture; the same marked rows). `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55: as before (the weather is the galaxy’s material, and the dome’s is the one it had). The universe’s `scene.js` is untouched (6,525 lines).

## PR 5b.2’s gate: the flight’s ground (Tasks 6 to 8)

Run on `eu/lane-5b` at `5865d184e` (Task 8), on the shared machine with lane 4b at work beside it (a load of 7 to 9).

| command | outcome |
| --- | --- |
| `npm run lint` | clean, exit 0 (106 s) |
| `npm test` | 1,986 files passed, 1 skipped; 21,602 tests passed, 8 skipped; none failed (632 s) |
| `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` | built, exit 0 (the dist removed after, `public/github.json` put back) |
| `node scripts/health.mjs --check --skip build` | within budget: `glsl-sites` 610 (613), `boundary-breaks` 473 (475), `cycles` 5 (5), `loops` 55 (58), `big-files` 22 (22), the rest as before |
| `node scripts/flight-island.mjs --check` | `ok   181 files on the island, 41 marked rows, 63 references` |

Nothing was red, so nothing was fixed. The island is the first gate’s 176 files and five more (`biomeTint.js` and its test, `weather.js` and its test, and the dome’s fixture), with the same marked rows and references.

In the build’s manifest, the universe scene’s chunk and the 178 chunks it imports statically still hold no FastNoiseLite, and the orbit map’s worker chunk does: the tints joined the bake in the worker, not the face. The dome’s new lines (`SKY_CLOUDS`) are only in the flight’s own lazy chunk (`Fly-….js`).

`scene.js` is 6,525 lines before and after (`wc -l`; health’s `big-files` reads 6,526): this PR touches nothing under `src/components/universe/`.

### The fifty, byte for byte

In the suite, and again alone: `planetSpec.test.js`’s `'is as it was: the fifty’s fields, ground, life and kits'` (`ROSTER_LOCK` `707fb49f`) and `GROUND` at `TERRAIN_VERSION` 2; `orbitMap.test.js`’s `'tints nothing on the fifty'` (their 16 × 8 bakes against the hash recorded before Task 6); `groundLook.test.js`’s `'compiles the galaxy’s ground as it did'`; `weather.test.js`’s `'gives the fifty no weather and their own sky'` and `'draws the dome as it did, with no look'`; and `ground.test.js`’s `'tints a generated planet’s ground and no roster planet’s'`. None of these tests or their fixtures changed after the task that recorded them.

### A generated planet’s ground at `mid`

Tasks 7 and 8 stand: nothing has changed since they ran (Task 8’s commit is this gate’s `HEAD`). Xieequu (`/fly/e:-13,-19:0:1`) wears its biomes’ tints on every vertex of its 157 leaves (Task 7), its spores fall and its broken cloud fills its sky (Task 8’s pair, held at one pose, the clock held), and Zheizhi, Xugry and Gadiz show snow, a moon, rings and a clear sky’s moons. Held, Hoth draws 183 calls and 518,016 triangles before and after, and the generated planet one call more where its weather falls (Task 8’s table).

### Calls, triangles and frame times in the flight

`QUALITY=mid node scripts/perf-probe.mjs fly`, Hoth and Xieequu, PR 5b.1’s end (`ed66a387d`, a copy of the tree in `/dev/shm`, removed after) and this gate’s `HEAD`, each through its own dev server, run in turn (after, before, before, after). Draws, thousands of triangles and the median frame in ms, in the idle, fly, bank and play phases:

| route | before: draws | after: draws | before: ktris | after: ktris | before: p50 ms | after: p50 ms |
| --- | --- | --- | --- | --- | --- | --- |
| `/fly/hoth` | 162, 169, 173, 169 | 165, 172, 171, 170 | 480, 491, 499, 492 | 484, 498, 497, 495 | 1,572, 1,523, 1,554, 1,554 | 844, 1,350, 1,297, 1,271 |
| `/fly/e:-13,-19:0:1` | 63, 69, 70, 68 | 62, 69, 70, 68 | 219, 249, 268, 250 | 217, 242, 260, 242 | 962, 1,224, 1,365, 1,224 | 897, 1,363, 1,394, 1,342 |

Both draw within a few calls of each other, either way, as two runs of the probe do (Tasks 7 and 8 saw the same spread): a moving flight streams its ground differently each time, so the held frames above are the exact count. Hoth links 24 programs on both sides; the generated planet 16 by the fly phase on both. Its median frames are 0.93 to 1.11 times the before’s, Hoth’s 0.54 to 0.89 times: a frame or so a second in software GL on a shared machine, so they say no more than that nothing got much slower. The worst 1 % of frames: Hoth 1,782 ms before and 1,933 ms after, Xieequu 1,601 and 1,522.

### A generated planet from orbit, with its tints

The tints change what a generated planet’s orbit map shows, so `node scripts/universe-check.mjs --quality mid --frames 3 --draws --poses expanse-system,expanse-station` ran against both dev servers, after the probes:

| pose | before: calls, triangles | after: calls, triangles | without any ship, both | frame ms (median), before / after |
| --- | --: | --: | --: | --: |
| `expanse-system` | 48, 219,079 | 44, 206,955 | 44, 178,354 | 950 (896) / 1,000 (961) |
| `expanse-station` | 38, 80,945 | 46, 84,661 | 38, 52,314 | 815 (691) / 538 (531) |

“Without any ship” is the `--draws` list without the glTF ships drawn outside the scene’s root (one ship model on both sides, four calls, and on the before’s `expanse-system` a second, four calls more), traffic, hunters and engines. Set those aside and the lists are the same, draw for draw, before, after, and at PR 5b.1’s second gate (`lab/universe/gate-5b1b/expanse-head.json`). A tint is in a map’s texels, not a draw. No page error at either pose, on either side.

The after’s first `expanse-system` waited its 300 s for the scene and failed: the dev server’s first universe page, cold, with the load at 9, as at the first gate. The same command on the warm server came up in 168 s and passed.

Before on the left, after on the right (`gate-5b2/expanse-system.jpg`). The planets turn on the wall clock, so the two are a few degrees apart. The ice world in front wears its look’s clouds over its map as before, its ground showing faintly through them as it did, the tints a small change at this distance; the gas giant keeps its bands.

![expanse-system before and after](gate-5b2/expanse-system.jpg)

The numbers, per route and pose, are in `gate-5b2/numbers.json`.

## Task 9: diving into a generated planet, as rules, and the words

`entry.js` gains the dive’s rules, pure and tested in Node: `DIVE` (`{ T: 2.4, hand: 2.1, quick: 1.4, hover: 0.06, giveUp: 4 }`), `diveFx(t)` (the entry show’s numbers 1.4 times as fast, its white-out at its thickest at 2.04 s and 0.79 at the hand-off, under 0.05 by 2.4 s), `diveSpot` (an entry’s spot with no lean to the day), `divePath` (an entry’s glide alone over 2.4 s, levelling at 0.06 of the radius and held over the spot) and `turnBack(ship, body)` (out to `ENTRY.clear` over the air’s top, level and straight out at the speed it had). 300 steps in open space never bring a turned ship back into the air, from six ways in, the poles included. The universe’s `flight.js` gains `landPlan({ reduced })`: 350 ms from the cover to the route, 0 with reduced motion.

The words go into the map’s glossary first: `LAND_WORDS` (`hot`, `gas`, `pocket`, `leaving`, `rough`) and `FOOT_WORDS` (`land`, `out`, `in`, `takeoff`, `back`), beside `SHIP_NAMES`. `words.test.js` reads each of the three alone, as it read `SHIP_NAMES`, and also fails a straight quote in either new one. The scene’s two lines that said these in place now read them (`LAND_WORDS.hot`, `FOOT_WORDS.in`), the same text.

The island after: `ok   181 files on the island, 41 marked rows, 63 references` (as before). Health within budget: `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55, as before. `scene.js` is 6,525 lines before and after (`wc -l`): three lines changed in place.

Where it differs from the plan:
- `turnBack` also zeroes `tipRate` and `rollRate`, so a ship turned back mid-turn doesn’t carry on pitching back in; over a pole, where any way is out, it keeps its heading; right at the middle it goes out the way it came, or up.
- The tests also pin `DIVE`’s numbers, that `diveFx` is `fxAt` 1.4 times as fast, and that a light handed to `diveSpot` changes nothing.

## Task 10: the flight starts low over the spot, on a chart it shares

`lib/land/flight/arrival.js` (new, pure, tested in Node) reads where a link sends the flight. `chartCellOf(lat, lon, radius)` cuts a round planet into bands of about 4 km (12 of 15° on a 15 km planet, 47 of 3.83° on a 60 km one) and twice as many of the same step round; lon 180 and −180 are one cell. `landingOf(spec, spot)` charts a round planet round its cell’s middle (`chartedAt`), so everyone who comes down in one cell flies one chart with its places where everyone else’s are, and starts the ship over the spot itself (within 0.75 of a cell from the chart’s middle), heading the spot’s bearing within half a degree. A plane planet starts at the spot’s point of its orbit map’s window (`windowPoint`), heading `−bearing`, on no chart; a gas giant’s cloud deck flies as it did. `arrivalShip` puts the ship 320 m over the ground there (0 while none is in), nose 0.16 rad down, at 110 m/s.

`flightRoute(planet, { search, state })` (`planets.js`) is the page’s reading of its route: the router’s search and state, never the window’s (the app is under a `HashRouter`). It hands the page one spec, the charted one, which the module, the map and the minimap all read, so the places on the map are where the ground’s are after a dive. A row the universe sends in the history’s state is kept (the last 16, in memory) only when `isRow` takes its shape and it names the same place; then the flight, its life, occurrences and events read it without a sector being made (a counted `placeOf` sees no call). Anything else, a row from before a deploy, hand-edited, a moon’s with a radius of 0 or a type of `plasma`, is dropped for the generator’s, and nothing throws.

The room is named by the chart: `netKeyOf(id, chart)` (`flightProtocol.js`). A named world’s id is its own key, so Hoth’s room is `fly-v1:hoth` and its tags `hoth/cx,cz`, as they were; a generated one’s is written in the letters a tag takes (`e:1,0:0:1` is `e_1c0_0_1`, and on chart `4,7` `e_1c0_0_1_k4c7`). Before, a generated planet’s tag didn’t parse (`cells.js`’s `TAG` takes no `:` or `,`), so every pose over one was dropped, the thirteen’s included (finding 34); `online.test.js` pins the old drop and the fix, and that a pilot on another chart of the planet is never heard. The shared world joins the room `net` names and tags its built hints the same way; what is built stays under the planet’s own id.

The page draws a cover: in from the universe, the cloud you dove through until the world is on; for any other flight nothing (opacity 0), so `/fly/hoth`’s loading picture is as it was. It sits a step under the bar, as the universe’s own fade does, and the loading line reads over it while it is up. A cover in the state that isn’t a `#rrggbb` colour is the sky’s.

The island after: `ok   184 files on the island, 41 marked rows, 63 references` (three more files, `arrival.js`, its test and `Fly.test.jsx`; the same marked rows). Health within budget: `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55, as before. `scene.js` is untouched (6,525 lines).

Where it differs from the plan:
- `rows.js` still imports nothing (Task 4’s test): `isRow` checks the type against `ROW_TYPES`, the variety’s families and the moons’ two by name, and `rows.test.js` holds that set equal to `FAMILIES` and `MOON_FAMILY`.
- `windowPoint` reads u and v straight off the degrees, which is `uvOfDir(dirOfLatLon(lat, lon))` everywhere but the seam and the poles, where the link’s own longitude is kept.
- `netKeyOf` reads either case of a generated id as one place, and the page reads `from` only as `'universe'` and `cover` only as a colour.

## Task 11: the dive and the hand-off in the universe

`universe/landing/sceneLanding.js` takes the scene’s whole air check and gains the dive. Each frame the ship flies, `air(ship)` reads the fandom planets first, exactly as the scene did (flown in at landing speed, into its world; one the NX-5 removed, said so for 3 s; too fast, said so for 2.5 s), then the generated bodies the landing keeps, as entry.js reads a planet: its middle in the map’s frame (a drag turns the map) and its radius, only while it’s drawn there. Too fast, its line, and on into the solid. A giant (gas or ringed, read from the body’s own context, so it holds with the flight gone, a rogue’s `type` included), anything the flight won’t land, or anything in a pocket universe turns the ship back out (`turnBack`) with its line for 4 s and one `{ type: 'land', what: 'turned', why }`, once an entry. With no flight a rocky planet’s air takes nothing and its solid takes the ship, as before. Otherwise the dive: the scene’s `begin` (powers, the set piece and the hunters let go, the autopilot dropped, `state.dive` with `generated: true`), the spot ahead along the track (`diveSpot`), the way down (`divePath`) and the entry show in the cloud the planet wears (`link.cover`).

`ride(dt, t)` runs on the wall clock: the ship down the path from the body’s middle, read again each frame as it goes round its star, nose along the way, at the speed the step makes; its model placed there; the show (`reentry.js`, made once and hidden, its shaders readied from the first air) in a holder at the planet’s middle, handed the path’s own point and the camera from that middle, as footScene does. At 2.1 s the route is said once, `{ what: 'hand', id, colour, to, state }`, with the spot and the way it was going there taken into the body’s own frame. Should the page not go 4 s later, and three frames on (finding below), the ship is put back over the air where it went in, still, nose out, and the scene says `cancel`. With reduced motion the hand-off comes from the air at once, with no show.

The page: `universe/flight.js`’s `landAction(e, { asked })` (pure) and `Universe.jsx`’s `landed`. A hand-off leaves (the fade in the cloud’s colour, white if none, so a generated id never reaches `byId`), and 350 ms on asks for the route with its state; a give-up thaws the page only before the route was asked for. `__universe()` says `diving`; `__universeDebug.landing` gains `nearest('rock' | 'gas')`, `ball(id)` and `state()`, and `diveAt` takes a generated body as it takes a fandom planet.

`scene.js` is 6,525 lines before and 6,506 after (`wc -l`): the air block, 20 lines, is one (−19); `hotSaid`’s line in the state goes (−1); the ride is one more line (+1). The four guards, the two `landing.forget()`s, the creation line’s new deps and `diving` in `__universe()` change lines in place.

### In the browser, `--quality mid`

`node scripts/universe-endless-check.mjs --quality mid --only system,dive,gas`, against a dev server on 5192 that allows the linked `node_modules` (`--url`; the check’s own server answers every font and the basis transcoder with a 403 in this checkout, as Task 5 found):

```
dive      E:0,0:19:1:0: #/fly/e:0,0:19:1:0?at=43.8544,0.0000,0.0000; handed off by 2.32 s in, the route by 5.40 s in; the flight up, its ground under the ship
gas       E:1,0:256:4: turned back, and out of its air for 30 frames (at 1.01 of its air's top at the nearest)
ok
```

The route names the moon dived at, and carries its spot; the flight came up on it (Telseserae I, in a blizzard) at the arrival’s 110 m/s, 207 m up as it comes down (`arrive.jpg`). The hand-off was seen 2.32 s into the dive and the route 5.40 s in: at a frame or two a second, the page’s 350 ms wait got its turn three seconds late (the first finding below). Earlier passing runs dived into the moon Phualu I and the planet Telseserae the same way (`lab/`). The show in the universe, from a probe that slowed the page’s clock eight times so a frame could be shot mid-dive (`lab/`, not committed), diving into Telseserae II: the bow shock and its streaks round the nose 1.2 s in (`dive-burn.jpg`), and the cloud deck coming up round it, in that moon’s own cloud colour, at 1.7 s (`dive-cloud.jpg`). The moon’s face under the ship is its night side.

![arrive](arrive.jpg)

![the burn](dive-burn.jpg) ![the cloud](dive-cloud.jpg)

With the server up on 5192: `BASE=http://127.0.0.1:5192 node scripts/entry-check.mjs`, 11 of 11 ok, no errors (Middle-earth and Birdworld flown into at cruise, Breaking Bad crashed into at the boost), as before. `PORT=5192 node scripts/landing-check.mjs`: Breaking Bad and Rick and Morty land, their title cards up; Middle-earth’s `startFoot()` comes back false (the ship is never “at” it where the check puts it, so it has no landing), and does so the same on the branch before this task: `d4038a02d`, served from a copy of that tree, fails it alike, as does a probe of the scene’s state on both.

### The rest

The island after: `ok   184 files on the island, 43 marked rows, 64 references` (two more marked rows: the endless check’s block and the line that runs its step; one more reference, `__FLIGHT__` in it). Health within budget: `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55, as before.

Where it differs from the plan:
- **The give-up waits three frames past the hand-off as well as 4 s.** At a frame every few seconds (a loaded machine), the frame after the hand-off was already past 6.1 s, so the scene gave up before the page’s 350 ms wait had had its turn between frames, and the page thawed without ever asking for the route: one endless run failed that way, with the full test suite running beside it. The same dive passed once the give-up waited for frames too.
- The endless check flies in under power, W held till the air takes the ship (or turns it): a ship set off at cruise and left to coast slows, and lane 3’s place parks it short of the air (measured at a moon: speed 0 at 1.05 of its air’s top for 70 s).
- `reentry.js`’s white-out is drawn in front of the near plane, whatever it is: twice the near plane, or 0.02 as before. Flying, the universe’s near plane is 0.06 or more, which cut the 0.02 sheet off whole; on foot (0.004) nothing changes.
- The scene’s `note(text, seconds)` takes how long a line is up, so the fandom lines keep their 3 s and 2.5 s; the giants’ and the pocket’s longer lines are up 4 s.
- No show is made with the flight gone or with reduced motion, since nothing would play it.
- `state()` names its seconds `tau`; `debug.ball(id)` is new, for the `gas` step to watch the ship stay out of the air.
- The endless check’s step is run on a marked line of its own beside the block, and `sameSpaceId` and the evidence folder are read inside the block, so the script lints clean with the block gone (checked by removing the marked rows and linting what was left).
- `landed` also shuts the nav map and stops a tour, as `go()` does; it takes a hand-off only while the page isn’t leaving already, and thaws only its own dive. `landAction` gives null for a hand-off with no route.
- `hand` with no route gives up at once.
- Lane 4b hasn’t merged, so `begin` doesn’t call `events.clear()`: whichever of the two merges second adds it.

## Task 12: setting down and lifting off, as rules

`lib/land/flight/touchdown.js` (new, pure, tested in Node) holds the landing’s rules for Task 14. `canLand(ship, groundAt)`: within `LAND.alt` (450 m) of ground that’s in, at `LAND.speed` (160 m/s) or slower. `flatSpot(field, [x, z], { water })`: the nearest point of a grid 25 m apart within 700 m, ties by the angle from +x round toward +z, whose slope over ±9 m is 0.12 or less and which stands 2 m or more over the water; null where there’s none, or where the ground isn’t in. On the test’s ridged planets it found a spot from all eight starts, 0 to 285 m off, in 0 to 42 ms; a ridged field with no flat ground anywhere in reach (2,453 points) took 63 ms to say so, once, on a key press. `landPath(ship, spot, groundAt)`: a 3.5 s glide, eased, to 30 m over the spot, its nose on the spot by halfway and never nearer the ground under it than 30 m, so a 200 m ridge between is flown over; then a 2 s settle straight down to 2.5 m over the ground. `liftPath(ship, groundAt, speedMin)`: 2 s straight up by 60 m, level, then 5 s of climb, the nose easing up to 0.9 rad and the speed to three times the slowest (at the flight’s 40 m/s: 229 m on and 182 m up), kept 30 m over a hill ahead. `leaving(ship, groundAt)`: 4,000 m or more over the ground. Each path’s `at(t)` is a function of the seconds since it began, held at its ends, so the flight runs it on the wall clock.

The island after: `ok   186 files on the island, 43 marked rows, 64 references` (two more files, `touchdown.js` and its test; the same marked rows). Health within budget: `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55, as before. `scene.js` is untouched (6,506 lines).

Where it differs from the plan:
- The ship comes to rest over the ground drawn under the spot (`groundAt`, read as the path runs), and over the field’s height, the spot’s `h`, only until that’s in: the walker stands on the ground that’s drawn (finding 21), and a finer leaf can come in on the way down.
- The glide’s clearance starts from what the ship has (between 2.5 and 30 m) and eases to 30 m, so a ship landing from low doesn’t jump; the climb keeps 30 m over the ground ahead, which is what `liftPath`’s `groundAt` is for.
- Pitch, roll and speed ease to 0 over the glide, so the settle is level and still.
- Three tests more than the plan’s five: a path starts where the ship is, the ship rests on the ground drawn, and the climb clears a hill steeper than itself.

## Task 13: the universe’s walker and camera, for any ground

`universe/foot.js` takes over footScene.js’s camera on foot and its figures’ motion, as plain numbers, so any ground’s walk can use them: `CAM` and `smooth` as they were, the scene’s `FOOT_FOV` (56), `chaseView({ head, n, f, pitch, first, down, metre })`, `easeView(prev, want, dt, rate, reduced)` and `motionOf(w, prevF, dt, { hurt, down })`. `chaseView` is footScene’s three cases on foot word for word (stepping down, up and away; first person; over the right shoulder), in the map’s units, or in metres with `metre: 1`. footScene.js calls it and keeps its kick, its clamp over the sphere and its easing after it, in that order; its party, its guests and its troops read their turn through `motionOf`. The oracle is footScene’s own rules, copied into `foot.test.js` as they were before the move, over three.js’s vectors: across 100 seeded views, a third in each case, `chaseView` equals it to 1e−12, and over 300 walked frames `motionOf` equals its party’s motion exactly. Nudging one coefficient of either (0.45 to 0.46 over the shoulder, the knock 0.5 to 0.4) fails four of its tests.

`universe/crewFigures.js` (new) holds the crew’s figures bound to the classic wardrobe (`loadParty`, `partyUrl`), with `PARTY`, `MESHY` and `crewCast()`. footScene.js imports them and still hands out `loadPartyFigure`, the same function (`crewFigures.test.js`). Two faces lend the walk to the planet flight: `universe/shared/foot.js`, light (the walk, its camera, its motion and the landing’s words), and `universe/shared/crew.js`, for a lazy import (the figures, `SHIP_KEY` and `parseShip`). The crew face’s static imports never reach footScene.js, and the walk’s face reaches no figure and no scene (`shared.test.js`).

`expanse/flight/footing.js` (new, pure, on the island) walks the universe’s walk on the flight’s chart. `createFooting(spec, ground)` gives `stand(x, z, yaw)`, `step(w, input, dt, obstacles)`, `at(w)`, `floor(x, z)`, `yaw(w)`, `frame(w, tall)`, `R` and `chart`. A round planet’s sphere is its own; a plane world’s is 10,000 km round (`PLANE_R`), flat for as far as anyone walks. Ten seconds’ walk goes 17.91 m north on both (the universe’s 1.8 m/s, less the first steps’ speeding up), in 0.05 ms a step on a round planet and 0.01 ms on Hoth. The feet stand on the ground it’s handed (the flight will hand it the ground drawn), or on the last height where that has nothing; it goes round the parked ship; it turns and stands at the shore, 0.3 m over the water; and it is never NaN over 1,000 random steps on ground with holes in it.

`footScene.js` is 3,542 lines before and 3,517 after (−25: the camera’s three cases and its `f`, 19 lines, for a `chaseView` call and its comment, 5; `smooth`, `CAM`, a line each of `turnRate` and the party’s motion, 7; the figure binding with its comment and two imports, 5, for one import). `scene.js` is 6,506 before and 6,505 after (`FOOT_FOV` moved to `foot.js`, taken on the `./foot` import). The island after: `ok   188 files on the island, 43 marked rows, 64 references` (two more files, `footing.js` and its test; the same marked rows; `crewFigures.js`, the two faces and `shared.test.js` name nothing of the flight). Health: `glsl-sites` 610, `boundary-breaks` 474, `cycles` 5, `loops` 55. (This said 473 at first, as before, and was wrong: the wardrobe’s and the cast’s imports moved from footScene.js to crewFigures.js without a break more, but `crewFigures.test.js` imported the Rick and Morty cast to check `MESHY`, one break more. Task 14 found it; the review of 5b.3 took the import out, and it reads 473 again: below, “PR 5b.3’s review”.)


With the server up on 5192 (the project’s config, the linked `node_modules` allowed): `BASE=http://localhost:5192 node scripts/entry-check.mjs`, 11 of 11 ok, no errors, as before. `PORT=5192 node scripts/landing-check.mjs`: Breaking Bad and Rick and Morty land, their crews out, their title cards up, the camera over the walker’s right shoulder; Middle-earth’s `startFoot()` comes back false, as it did before this task (Task 11 above). Warnings only (software GL’s, and shaders compiled mid-frame), no errors.

Where it differs from the plan:
- **footScene.js keeps its own easing**, as the plan’s Files say, rather than calling `easeView` as its Step 3 says: its camera is three.js’s vectors, eased in every phase (the entry and the landing’s too) and read across the scene. `easeView` is the flight walker’s, and its test holds it to three.js’s `lerp`.
- **`turnRate` became `motionFor`**, a closure over `motionOf` that keeps each figure’s last facing: the guests and the troops read their turn through it too, since `turnRate` went. The guests’ motion is the party’s shape already; the troops keep their own and take only its turn.
- **A step into the water is refused only if it goes deeper.** Put in the water (a walker stood out of a ship parked by the shore), it can still climb out; started dry, it never goes under the shore (`'walks out of the water it’s put in, never deeper'`).
- The faces lend no `rotate` or `flat`: `footing.js` carries the flight’s facing onto the sphere with the chart (`toDir` a metre either side), reads it back with `toChart` (a metre ahead and behind), and keeps its facing on the ground with `person`.
- `crewFigures.test.js` is new (`x.js` has `x.test.js`); the plan pinned the move only through `footScene.figures.test.js`, which passes unchanged.
- Three tests more than the plan’s in `footing.test.js` (it stands where it’s put, facing the flight’s way; it walks out of the water; a camera frame), and one in `foot.test.js` (`chaseView` in metres).

## Task 14: landing, walking and taking off in the flight

On a generated planet with ground, the flight now sets the ship down, lets the visitor out to walk the ground with the universe’s walk, takes them back in, and lifts off, to fly on or to climb out to orbit of that same planet:
- `expanse/flight/keys.js` (new, pure, importing nothing): `KEYS`, `AXES` and `inputOf` moved out of `module.js`, `SHARED_KEYS` out of `shared.js`; both hand them out as before (`keys.test.js` holds them to the same objects), so the landing’s rules read them without three.js, the durable world or a cycle.
- `expanse/flight/landing.js` (new, pure): `createFlightLanding({ spec, field, groundAt, footing, walkable, canLeave, climbOut, tell, who, now })` with its phases (`'fly'`, `'land'`, `'down'`, `'walk'`, `'lift'`, `'leave'`), `keys()` by phase (`flyKeys`, `DOWN_KEYS`, `WALK_KEYS`, `WALK_AXES`; on a named world exactly today’s), `step(ship, snap, dt, touch)`, the buttons `land()`, `out()`, `board()`, `takeoff()`, `teleport(x, z)` and `at()` for the checks, and `info()`, told as `'landing'`. Every key acts on its press (`pressed(snap, codes)`); the paths run on the wall clock; `'leave'` tells its toast and `'leave'` once. `LEAVE_FADE` 0.6 s, `BOARD` 14 m, `STEP_OUT` 9 m to the ship’s left and 2 m back.
- `expanse/flight/walker.js` (new): `createWalker(root, { footing, load })`, a capsule 1.8 m tall at once, then the crew’s lead from the universe’s crew face, loaded lazily the first time anyone gets out (a walk of every flight file’s static imports finds no crew face, footScene, crewFigures or footFigures). The camera is the universe’s over the shoulder, eased, both it and its easing lifted to `GROUND_CLEAR` (0.35 m) over the ground under it.
- `module.js`: the keys bound by phase, and again on every change (a button pressed between frames is bound at once); one `respawn`, the turret’s and the checks’, acting only in `'fly'`; the crash rule only in `'fly'`; `down` cleared on every phase change; the ground streamed round the walker on foot and the origin anchored on it; the shared world stepped every phase with nothing pressed off the ship (it reads B and X from the presses); `world.landing` for the HUD and the checks.
- `groundCore.js`, `ground.js`: `depthUnder(x, z)`, the finest leaf’s depth under a point, −1 where none is.
- the flight’s `scene.js`: `look(view)`, the camera at the walker’s view with the universe’s `FOOT_FOV` from the next `place`, the chase and its 62° again with `look(null)`.
- `FlightHud.jsx`: one prompt by phase (L to land beside the shared world’s one action; G out with T beside it; G back in by the ship), the way back as the objective while walking, and the Menu’s Take off.
- `pages/Fly.jsx`: the HUD told only when the landing’s info changes; on `'leave'` the cover comes up (the cloud’s colour, else the sky’s) and the page goes to `universePathFor(pathname)` 0.6 s on (at once with reduced motion), with `{ from: 'fly' }`.
- `lib/view.js`: a marked import and two marked blocks send `/fly/e:…` back to `/universe/E:…` (a planet or a moon; a system, a thing or junk fall through to today’s `/universe/starwars`), and `view.test.js`’s cases are a marked block. Both files join `ISLAND.rows`.
- `guide/pages.js`: L and T in the flying keys, the `Landed` and `On foot` groups, and the touch rows, in the flight’s marked block.

### The crash rule, on real ground

The module test’s pool now answers its leaves in process, as the terrain worker makes them (`makeLeaf` with one field a planet), so the ground comes in and the crash rule has ground to read. `'puts a ship under the clearance back up, once the ground is in'` was written first and passed on the unchanged `module.js`, on Hoth: the rig fires the rule. With everything wired but the guard, `'never sends a landed ship back up'` failed as the ship set down: 200 m between the ship and the ground drawn, the crash rule’s jump. With the guard it passes, through both ways to a respawn (the turret’s, read through a mock that wraps the real `createSharedWorld`, and the checks’), walking and parked, and on a lift-off into flight and a take-off, no step moving the ship more than 50 m.

### In the browser, `--quality mid`

`node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5192 --only system,dive,ground,back`, against a dev server on 5192 with the linked `node_modules` allowed (a config outside the tree, as Tasks 5 and 11):

```
dive      E:0,0:19:1:1: #/fly/e:0,0:19:1:1?at=48.7014,0.0000,0.0000; handed off by 2.61 s in, the route by 3.66 s in; the flight up, its ground under the ship
ground    set down 0 m from where L was pressed, 2.50 m over the ground; walked 2 m and 300 m off (depth 6), the feet on the ground; back in
back      #/universe/E:0,0:19:1:1: parked in E:0,0:19:1:1's orbit, facing it
ok
```

The dive went into the moon Telseserae II, as Task 11’s did. L, pressed as soon as the ground was in, found flat ground where the ship was (its own spot: a dune field), and the ship set down 2.50 m over the ground drawn there (`down.jpg`). Out, W walked the walker 2 m, its feet on the ground drawn to the centimetre (`walk.jpg`; and at 390 × 844, its prompt in the frame, `walk-phone.jpg`). Put 300 m on along its way, the finest leaves (depth 6) came in under it, its feet still on them. Back by the ship, G took it in; T lifted the ship off and, once out of reach of the keys, the page went back to `#/universe/E:0,0:19:1:1`, the ship parked in that moon’s orbit, facing it (`orbit.jpg`). No page or console error. A first run passed the same way with the walker a capsule throughout: the Falcon’s Chewie isn’t in this checkout, which is how the walker came to stand in the universe’s built figure (below). The figure on show is that built one; the crew face was made toon-free after this run (below), and a probe of the same landing with that face had the built figure in 18 s for the Falcon and Walt in his own model in 15 s for the RV, with no error. Nothing here ran on a real GPU or with reduced motion. (The run shoots `arrive.jpg` again too; Task 11’s is kept.)

![set down](down.jpg) ![walking](walk.jpg)

![on a phone](walk-phone.jpg) ![back in orbit](orbit.jpg)

`autopilot-check --only smoke --skip lint,test,build --quality mid --routes /fly/hoth,/fly/e:0%2C0:19:1:1`, on a build of this task (`/dev/shm`, removed after), and the same with `--phone`: both flight routes and the nine flat pages ok, with no page or console error, both times. Hoth flies with exactly its keys, and draws nothing it didn’t: the walker is a hidden group until someone gets out, which a named world never does (`module.test.js` presses L, G and T there and finds it hidden), so its calls and triangles are as they were by construction; they weren’t measured again in the browser.

### The rest

The island after: `ok   196 files on the island, 49 marked rows, 85 references` (from 188, 43 and 64: eight more files, `keys.js`, `landing.js`, `walker.js` and their tests, `scene.test.js` and `FlightHud.test.jsx`; six more marked rows, `view.js`’s import and two blocks, `view.test.js`’s block and the endless check’s two lines that run `ground` and `back`). Health as at the task’s start: `glsl-sites` 610, `boundary-breaks` 474, `cycles` 5, `loops` 55, `big-files` 22, `hud-kit` 0, `art-mix` 7. `module.js` is 332 lines before and 402 after; `footFigures.js` 757 and 765; the universe’s `scene.js` (6,505) and `footScene.js` (3,517) are untouched.

`boundary-breaks` read 474 at this task’s start, where Task 13’s note says 473: Task 13’s `crewFigures.test.js` imports the Rick and Morty cast (`crewFigures.test.js → rickmorty/portal/meshyCast.js`), one break more than its note counts, inside the budget of 475. None of this task’s files is among the 474.

Where it differs from the plan:
- **No `park`.** `look(view)` takes the walker’s view, already less the origin, and `place` goes on putting the parked ship, its sun, the landmarks, the planet’s life and its events round it in every phase, so the planet doesn’t freeze while you walk; the camera alone is the walker’s.
- **The landing tells the ship’s name itself** (`who`), so the name that comes in as the crew face loads is told at once, not with the next change of distance.
- **The crew face lends each figure in its own model, and none the Meshy cast makes**, so the flight keeps to one art. Task 13’s face lent `crewFigures.js`’s `loadParty` and `crewCast`, which reach the cast and the classic wardrobe’s gear, both drawn in a toon ramp (`meshyCast.js`, `toonCore.js`): loaded lazily by the walker, they put the flight, a scanned world, in `art-mix`, 8 against its budget of 7. Raising the budget isn’t this task’s to do. So `footFigures.js` gains `loadPlainFigure(spec)` (its `loadModel` on a wardrobe that dresses nothing; null for a figure the cast makes), the face lends it as `loadPartyFigure` with `footFigures.js`’s `built` as `builtFigure`, and `crewCast` goes; `shared.test.js` pins the face’s new names and that it reaches no toon ramp (it fails with `crewCast` put back). The walker stands a figure built in code wherever the crew’s own can’t be had, as the universe’s landing does (`footScene.js`’s `?? built(…)`): the cruiser’s Rick, whom only the cast makes, and here the Falcon’s Chewie and the X-wing’s Luke, whose 2017 models aren’t in this checkout (they are on the bucket). The RV’s Walt walks in his own model (`lab/`, probed: he came in 15 s after getting out), though not in a look saved in the Hangar, which the wardrobe would put on him. `art-mix` is 7, as before.
- **The camera test’s step behind is 3 m, not 2 m:** the chase camera stands about 2.95 m over the walker’s feet, so a 2 m step never reached it; at 3 m the test failed without the clamp (0.40 m under) and passes with it.
- **The guide’s touch rows have one Stick row** (“Fly: …; on foot, walk”) and + says it lifts off once landed: `pages.test.js` refuses one key twice in a group.
- `'landing'` is told at once on a phase change and otherwise at most four times a second, the way back’s distance compared to a decimetre; `rough` is the last L’s nowhere-flat until the ship has flown 25 m on, and the HUD leaves it to the toast.
- The module’s real-ground tests carry a 30 s timeout and hand a leaf made once to the tests after (a copy): alone they take 0.4 to 1.5 s, and in the full run of the touched folders on the shared machine three timed out at 5 s.
- `keys.test.js`, `scene.test.js` and `FlightHud.test.jsx` are new (`x.js` has `x.test.js`; the HUD’s test reads its elements without a DOM and presses their `onClick`), and `module.test.js` also pins that a named world and a gas giant’s deck don’t land.
- `walker.begin()` takes no walker: it shows the figure, and `update` places it.

## Task 15: rocky rogue planets land

A rogue world is one of lane 2’s lattice things (`expanse/gen/things.js`, kind `'rogue'`), drawn near as a plain ball of its size by `nearThings.js`, its type lane 4a’s traits (`traitsOf(row).type`: rock, ice, desert or gas). It is no body, so nothing dresses it: it lands by the air rule over the things the expanse draws near, and from orbit it stays lane 2’s ball, wearing no map (finding 50).
- `expanse/scene/expanse.js`: `things()` lends the rows `pickNear` handed the near things this frame, the same array, empty while hidden.
- `universe/landing/sceneLanding.js`: its deps gain `things`. Each lent rogue with a row is a ball `{ id, at, r: size }` with its context `{ id, row, rogue: true, type }`, made once a row. A gas rogue is turned back by the giants’ rule with its line, with the flight there or gone; a rocky one is dived into as a rocky planet is. The ride reads the rogue’s place from `things()` each frame (where it last was, once it isn’t lent), and the hand-off’s spot is in the map’s frame, which is the rogue’s own (it wears no map to turn). `debug.nearest('rogue')` names the nearest rogue that lands; `ball` and `diveAt` take a rogue’s id. A legacy wonder’s rogue (no row) and the lattice’s other kinds are never taken for one.
- `universe/scene.js`: the landing’s creation line gains `things: () => expanse.things(),` (6,505 lines before and after).
- `expanse/flight/rows.js`: `rogueRowOf(row, type)` → `{ id (lower case), name, type, seed, radius (its size), moons 0, rings false, system { faction: null, traffic: 0, hazard: null }, rogue: true }`, or null for anything but a rogue of a type the tables read. `isRow` holds `rogue: true` to a wonder’s id, both ways.
- `expanse/flight/planets.js`: `expanseRow` reads a lattice wonder of kind `'rogue'` through `placeOf`, its type its traits’. Any other wonder is null.
- `lib/space/planetIds.js`: `canonicalId` reads `e:…:w<n>` too. `lib/land/flight/planetSpec.js` flies a wonder’s id only from a row with `rogue: true` (and a row with it only for a wonder’s id).
- `lib/space/variety.js`: a rogue has no system and no siblings, so its own id seeds its slot’s shuffle and it takes the first slot (`w4655` read as an index was `NaN`, and `varietyOf` threw).
- `expanse/shared/flight.js`: `rowFor` takes a rogue’s context, `landable` reads its family (a gas rogue’s is a giant’s), `orbit` is null for one.
- `lib/view.js`: `/fly/e:…:w<n>` goes back to `/universe/E:…:w<n>`, inside its marked block.

### In the browser, `--quality mid`

A scratch run in the endless check’s way (`lab/5b-t15/probe-rogue.mjs`, not committed), against a dev server on 5192 with the linked `node_modules` allowed: the lattice’s rogues in the 27 sectors round home, nearest first; the ship put four sizes off the first, till the landing is lent it; `landing.debug.nearest('rogue')`, then `diveAt`, W held till the air takes the ship, and a wait for the hash.

```
 127 up "E:0,0"
 131 tried E:0,0:w4655 size 178.9 lent true nearest rocky rogue E:0,0:w4655
 135 rogue E:0,0:w4655 size 178.9 14026 from home's middle ship 716 off it
 136 diveAt true
 143 taken true {"diving":true,"id":"E:0,0:w4655","tau":0.796,…}
 148 route true #/fly/e:0,0:w4655?at=12.6051,0.0000,0.0000 {"handed":2.90,"route":6.23}
 227 flight {"ground":124.19,"ship":{…,"y":310.38,"pitch":-0.16,"speed":110},"spot":[-1957.0,-1175.1],"phase":"fly"}
 229 errors []
exit 0
```

The rogue was Aselovo (`E:0,0:w4655`), an ice rogue (its traits’), 178.9 in radius, 14,026 from home’s middle, the nearest rogue to home and one that lands. The ship was put 716 off its middle; its air took it, the hand-off came 2.90 s into the dive and the route 6.23 s in, and the flight came up over the spot at the arrival’s 110 m/s, 186 m over its ground, in a snowfall, with L to land (`rogue-arrive.jpg`). Before the dive, the rogue from 716 off, lane 2’s plain ball (`rogue-before.jpg`). No page or console error. A first run went the same way to the route, and then the dev server answered the flight’s page with a 504 (“Outdated Optimize Dep”): this lab config had made Vite optimise its dependencies afresh, and the flight’s were found only as the page asked for them. The run again, on the same server, is the one above.

![a rogue world from 716 off](rogue-before.jpg) ![its flight](rogue-arrive.jpg)

### The rest

The island after: `ok   196 files on the island, 49 marked rows, 87 references` (the same files and marked rows; two more references, the rogue’s way back in `view.test.js`’s marked block). Health as at the task’s start: `glsl-sites` 610, `boundary-breaks` 474, `cycles` 5, `loops` 55. `npm test`: 1,998 files and 21,758 tests passed (8 skipped, as before); `npm run lint` clean; the build (into `/dev/shm`, removed after) passed.

Where it differs from the plan:
- **`rogueRowOf(row, type)` takes its type.** `rows.js` imports nothing (the face’s walk of its imports pins it), so its two callers hand it `traitsOf(row).type`: the flight’s `planets.js` from the catalogue, the face from the context the scene’s landing made.
- **A gas rogue’s link flies its cloud deck**, as a gas giant’s does, rather than being a 404 (the plan’s Files say `expanseRow` takes a rogue “whose traits land”, its Review Focus “a rocky rogue”, and its own test asks for the gas one’s spec to be soft). A typed link to a giant has always flown; nothing in the universe dives into either.
- **A row edited across is dropped.** `isRow` and `planetSpecOf` hold `rogue: true` to a wonder’s id both ways, so a planet’s row with it, or a rogue’s without, is never flown: the generator’s is.
- **The landing’s rogue tests are their own file**, `sceneLanding.rogue.test.js`, beside `sceneLanding.test.js` (790 lines). They run with the flight’s own link and with none. Which the first expects is read from whether `sceneLanding.js` still makes the flight’s link, so with the flight removed they expect what the plan says (the rocky rogue’s air takes nothing) and still pass. They pin the scene’s wiring too.
- **`view.test.js`’s `'/fly/e:1,0:w3'` case went to `/universe/starwars`**; a wonder’s flight now goes back to that wonder. Its place among the other flights’ ways out is taken by junk after the `w` (`'/fly/e:1,0:wx'`), and `'goes back to the rogue in orbit'` is new.
- The pure tables’ tests read two rogue rows from the fixtures (`lib/land/flight/fixtures/generated.js`’s `ROGUES`, sector (1, 0)’s first rocky and first gas), which `rows.test.js` holds to what the lattice makes, so no test under `lib/land/flight/` imports a component.
- `debug.ball(id)` takes a rogue’s id too, for a script to wait on.

## Task 16: the full measure, the island, and the hand-off

Run on `eu/lane-5b` at `ab738cb8d` (Task 15) with this task’s `weigh` step, on the shared machine with lane 4b at work beside it (a load of 4 to 10), through a dev server on 5192 with the linked `node_modules` allowed (the project’s config, as Tasks 5, 11 and 14). The measure is the lane’s one, at `mid`, and at `low` where the plan names the low tier for phones (`perf-probe` and `/fly` weighed on a phone); `high` wasn’t run, so the endless baselines are recorded at `mid` only (below). The befores are the branch’s start: main’s runs from PR 5b.1’s first gate (`0e6bad63d`, the same code as the branch point `04b317d0a`, which adds only plans), `before-5b/endless-mid.json` (Task 5, before any picture changed), and, for the probes and the bundle, a copy of the tree at `04b317d0a` in `/dev/shm` (removed after).

### The fourteen baseline poses at `mid`

`node scripts/universe-check.mjs --url http://127.0.0.1:5192 --quality mid --frames 3 --draws --out lab/universe/after-5b16/mid`, against main’s run at the first gate (`lab/universe/gate-5b1/before-mid.json` and `-2.json`). The JSON is `after-5b/baseline-mid.json`. “Ships set aside” is the `--draws` list without the hero ship’s model (drawn outside the scene’s root), traffic, hunters and engines. Frame times are the mean of three in ms, on a shared machine: they compare only loosely.

| pose | main: calls, triangles | the lane’s end: calls, triangles | ships set aside, main / end | frame ms, main / end |
| --- | --: | --: | --: | --: |
| `overview` | 94, 488,926 | 95, 530,709 | 66, 444,325 / 65, 444,058 | 1,273.8 / 930.8 |
| `falcon-sun` | 77, 473,998 | 74, 503,577 | 52, 434,923 / the same | 1,737.6 / 755.3 |
| `middleearth-limb` | 40, 39,581 | 35, 64,755 | 34, 21,448 / the same | 1,630.7 / 559.1 |
| `rickmorty` | 38, 36,286 | 36, 65,941 | 35, 21,450 / the same | 2,021.3 / 1,085.8 |
| `gaming` | 41, 45,462 | 39, 75,117 | 37, 31,206 / the same | 1,159.3 / 548.2 |
| `caribbean` | 37, 27,156 | 35, 56,811 | 34, 21,448 / the same | 1,410.6 / 771.7 |
| `middleearth` | 37, 35,096 | 35, 64,751 | 34, 21,448 / the same | 1,563.4 / 809.6 |
| `breakingbad` | 63, 29,296 | 61, 58,951 | 60, 22,998 / the same | 1,083.5 / 626.4 |
| `office` | 38, 20,600 | 36, 50,255 | 33, 19,072 / the same | 898.2 / 719.3 |
| `belt` | 44, 421,294 | 42, 450,953 | 40, 420,661 / the same | 1,553.3 / 1,152.8 |
| `maw` | 42, 74,258 | 40, 103,917 | 40, 75,304 / the same | 812.5 / 679.8 |
| `landing-middleearth` | 117, 133,006 | 74, 63,354 | 107, 139,313 / 67, 60,377 | 1,830.7 / 601.8 |
| `station` | 75, 473,278 | 73, 504,371 | 50, 435,937 / the same | 1,269.7 / 889.3 |
| `far-rim` | 39, 40,580 | 37, 70,265 | 35, 39,959 / the same | 670.3 / 331.2 |

Set aside the ships, 12 of the 14 are main’s draw for draw. The two that aren’t are the first gate’s two, and neither is the lane’s: at `overview` the far fights’ flicker (one `Points` draw of 267) wasn’t drawn this time, and `landing-middleearth` came down among crags and pines, not by Bag End (the gate’s lane run came down there too, with the same 67 and 60,377; held, the two sides were the same).

The ships are not the same, and the difference is one ship: **the Falcon you fly drew its own model this time, and the code-built stand-in at the gate.** At every pose the hero ship is the glTF’s `nose` meshes (4 calls, 38,761 triangles) where main’s run drew the stand-in’s cockpit, dish, guns, hull, machinery and windows (6 calls, 9,106 triangles): 2 calls fewer and 29,655 triangles more, the whole of the rise at every pose but `overview` (where traffic adds its own). The model is made ahead and waited for in `prepare` 10 s at most (`shipLoad.js`); at the gate, with the load at 20, it hadn’t come by the first frame, and here, at 4 to 10, it had. This lane touched no ship file (`git diff 04b317d0a -- src/components/universe/` names none). Main’s side (left) and the lane’s end (right) at `middleearth-limb`: the stand-in, and the Falcon’s own model.

![middleearth-limb, main and the lane’s end](after-5b/middleearth-limb-pair.jpg)

Against the committed baseline (`lab/universe/baseline/mid.json`, ten of these poses, taken before the scale changes), every pose draws fewer calls and triangles than it records, the Falcon’s model included (`overview` 148 and 1,060,040 there, `belt` 80 and 968,370, `station` 120 and 1,137,204). No pose had a page error.

### The endless poses at `mid`, and the endless baselines

`node scripts/universe-check.mjs --url http://127.0.0.1:5192 --quality mid --frames 3 --draws --poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/endless/mid`, every pose `before-5b/endless-mid.json` holds, in one run. Its JSON is `endless/mid.json`: **the endless baselines the next lane reads** (`lab/universe/endless/` is ignored, so it was only ever in a checkout).

| pose | the lane’s start: calls, triangles | its end: calls, triangles | ships set aside, both | frame ms, start / end |
| --- | --: | --: | --: | --: |
| `old-rim` | 37, 52,552 | 35, 82,205 | 35, 53,620 | 436.4 / 313.6 |
| `above-core` | 32, 13,252 | 30, 42,909 | 30, 14,318 | 277.4 / 318.2 |
| `expanse-system` | 48, 180,286 | 46, 209,949 | 44, 178,354 | 657.1 / 629.5 |
| `expanse-station` | 40, 51,258 | 38, 80,917 | 38, 52,314 | 940.9 / 393.8 |

Set aside the ships, all four are the lane’s start draw for draw: an orbit map is a define and two textures, a tint is in its texels, the dive’s show is hidden until a dive, and the landing’s rogues are lane 2’s balls as they were. The rest is the Falcon’s own model again (29,653 to 29,663 triangles, with the engines’ quads). The check waits for every map to be in and worn whole (`debug.settled()`). No page error.

The lane’s start (left) and its end (right). At `expanse-system` the ice world in front wears its map, its ground showing through its look’s clouds, and the lava world on the far left is darker, only its map’s seas glowing (Task 5’s close-up shows them); the gas giant keeps its bands. At `expanse-station` the planet in view is a giant, so it doesn’t change.

![expanse-system, start and end](endless/expanse-system-pair.jpg)

![expanse-station, start and end](endless/expanse-station-pair.jpg)

`high` and `low` weren’t recorded (the plan asked for them as new): the coordinator held this task’s measure to `mid`. The next lane that measures them records them as new, as this one did `mid`.

### The contact sheet

`node scripts/planet-contact-sheet.mjs` (lane 5a’s, in Node, 2 m 44 s): 24 generated planets, each its baked orbit map flat and on a lit globe, its sky, and the chart’s middle 3 km of its ground in the same colour rule, `contact-sheet.jpg` (JPEG 80, 2,304 × 2,528). Each orbit map wears its biomes as soft patches of the planet’s own palette, and its ground is in the same colours and pulls: Xieequu’s forest darker by its redwoods and bright in its savannah, the ice worlds’ ranges greyer, the deserts’ jundland redder, Aeaivo’s lava seas glowing in its dark fields, Dukvok’s archipelago in its sea. A 3 km patch is a fraction of a texel’s worth of the 256 × 128 map, so the sheet shows the same colours and kinds of ground, not the same spot; that the bake and the ground give one texel the same biome and tint is pinned in Node (lane 5a’s texel test, Task 6’s `'tints a round planet’s land by its biomes, as the ground is tinted'`).

![the contact sheet](contact-sheet.jpg)

### The island

`node scripts/flight-island.mjs --check`: `ok   198 files on the island, 50 marked rows, 89 references`. From the lane’s start (169, 39, 62): 29 more files on the island (the face, the rows, spot, arrival, touchdown, biome tint, keys, footing, landing, walker and weather, each with its test; `orbitMapSize.js`, pinned in `orbitMap.test.js`; the dome’s fixture; the flight scene’s and HUD’s new tests and `Fly.test.jsx`; and this task’s `scripts/lib/fly-weigh.mjs` and its test), 11 more marked rows and 27 more references.

`node scripts/flight-island.mjs --remove --dry` (the whole is `lab/5b-t16/island-dry.log`):
- **delete 198 files**: the island, among them `src/components/expanse/shared/flight.js` and its test, `scripts/lib/fly-weigh.mjs` and its test, `src/pages/Fly.jsx` and `Fly.test.jsx`. Nothing under `src/components/universe/` or `src/components/galaxy/` (the one `galaxy/` path in the list is the remover’s own fixture tree, `scripts/fixtures/flight-island/…`).
- **drop 370 lines from 25 files**, among them `sceneLanding.js`’s two (the face’s import and the line that makes the link), `lib/view.js`’s 14 and `view.test.js`’s 18 (the way back from a generated planet’s flight, and its cases), and the endless check’s 162 (its marked block of 158, `dive`, `ground`, `back` and `weigh`, and their four run lines). The `gas` step and its run line stay, as does `inSpace`, which it uses. The check with those rows gone lints clean (made from the marked spans and linted, then thrown away).
- **dependencies out of `package.json`**: `fastnoise-lite`; the migration and the decision written; five docs by hand, as before the lane.

`--check`’s `ok` says every file off the island that names the flight is marked and listed, tests included (`view.test.js`’s block, `universes.test.js`’s rows, `perf-routes.test.mjs`’s row), so the removal leaves no test naming it; the dry run lists each such block it drops.

### The endless check, whole, at `mid`

`node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5192`, every step in one run (20.5 min). Every lane’s steps ran: lane 2’s, lane 3’s `travel`, `dock`, `pick`, `link`, `flat` and `terminal`, lane 4a’s `gargantuan`, `kinds` and `act`, and this lane’s `dive`, `ground`, `back` and `gas` (lane 4b hasn’t merged). The measured steps (calls and triangles; places within 9,000 and the nearest; pops; the Expanse’s own ms a frame):

| step | sector | sectors loaded | calls, triangles | places within 9,000 | nearest | pops | Expanse ms |
| --- | --- | --: | --: | --: | --: | --: | --: |
| `start` | E:0,0 | 27 | 83, 513,395 | 6 | 203 | 0 (0 px) | 2.2 |
| `old-rim` | E:0,0 | 27 | 36, 101,335 | 15 | 3,600 | 0 (0 px) | 1.2 |
| `boundary` | E:1,0 | 36 | 33, 78,437 | 10 | 4,618 | 0 (0 px) | 2.2 |
| `system` | E:1,0 | 36 | 41, 165,425 | 15 | 2,060 | 0 (0 px) | 3.4 |
| `climb` | E:0,0 | 36 | 30, 42,913 | 15 | 3,716 | 0 (0 px) | 0.8 |
| `gargantuan` | E:1,0,1 | 45 | 35, 49,473 | 17 | 2,778 | 0 (0 px) | 2.2 |

The rest, as the check printed them:

```
          arc E:1,0,1:w3 built, 121046 off at the start
kind      outpost, beacon, relay, monolith, comet, field, icefield, rig, debris, fleet, shipyard,
          storm, herd, swarm, pulsar, magnetar, protostar, wormhole: drawn (all 18)
act       salvage NOT done
FAIL act: E at debris never salvaged it
act       storm drain ok
travel    E:1,0:0 by super: parked at 131792,416,-4335
travel    E:2,0:0 by hyper: parked at 208458,-333,-47247
FAIL travel: left behind by the planet E:1,0:0:0 within 30 s
dock      docked at Mucli Port (E:1,0:w10124)
pick      Ledex tagged, and a click flies there
link      E:1,0:0:0: started at Lithialsur, its card up
flat      E:1,0:0:0: a plain card with 3D off, no wait
terminal  fly E:9,0:0 at 4× throttling: longest task 262 ms
dive      E:1,0:256:1: #/fly/e:1,0:256:1?at=12.6051,0.0000,0.0000; handed off by 3.92 s in, the route by 9.11 s in; the flight up, its ground under the ship
ground    set down 25 m from where L was pressed, 2.50 m over the ground; walked 2 m and 300 m off (depth 6), the feet on the ground; back in
back      #/universe/E:1,0:256:1: parked in E:1,0:256:1's orbit, facing it
gas       E:1,0:256:4: turned back, and out of its air for 30 frames (at 1.02 of its air's top at the nearest)
2 failed
```

Two steps failed, and neither is the lane’s. `--only act,travel`, run again on the lane’s end and then on the branch’s start (`04b317d0a`, its own dev server on 5193, its own copy of the check):

| | `act`: salvage | `act`: storm | `travel`: two systems | `travel`: the planet carried 30 s |
| --- | --- | --- | --- | --- |
| the lane’s end, in the whole run | NOT done | ok | ok | left behind |
| the lane’s end, alone | NOT done | ok | ok | ok |
| the branch’s start, alone | NOT done | ok | ok | ok |

- **E at debris never salvaged it, at the branch’s start as at its end**: main’s own, since after lane 4a’s run (whose README has every step ok). Left for the lane that owns it (“Left”).
- **The planet’s 30 s** failed once in the whole run and passed alone on both sides: at a frame or two a second, a 30 s carry with the load at 9 is a few dozen frames. The giant it was parked at (`E:1,0:0:0`) is one this lane turns back, but only a ship sinking into its air is turned (`entering`’s `sink`), and a parked ship carried with it isn’t.

The dive went into the planet Sumaenur (`E:1,0:256:1`), the hand-off seen 3.92 s in and the route 9.11 s in (Task 14’s 2.61 and 3.66: at a load of 9 the page’s turns come late, and the dive runs on the wall clock), and the flight came up over the spot. L set it down 25 m from where it was pressed, the walker walked on the ground drawn, the finest leaves followed it 300 m off, and T took it back to that planet’s orbit, facing it. The `dive` step ran after the fresh pages’ steps (`link`, `flat`, `terminal`), which leave the route’s page parked on a blank page: it now brings that page back to space first, as `gas` did (`inSpace`, shared by both; below). The walk at `mid`, the ground pose’s shot (`ground/walk-mid.jpg`), with the Falcon’s crew as the figure built in code (Chewie’s model is on the bucket, not in this checkout):

![walking Sumaenur at mid](ground/walk-mid.jpg)

No page or console error in the run. Every step’s shot went to the evidence folders as the check writes them; the committed ones (lane 3’s, and Task 14’s) were put back, and the run’s are in `lab/5b-t16/whole-shots/`.

### The bundle

`npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` at the branch’s start (`04b317d0a`, its copy in `/dev/shm`) and at the lane’s end, each read from its manifest (a chunk and the chunks it imports statically; gzipped by Node’s zlib), then removed, and `public/github.json` put back:

| chunk | the start: own, gz | its static closure, gz | the end: own, gz | its static closure, gz |
| --- | --: | --: | --: | --: |
| the universe scene (`scene.js`) | 439.6 KB, 167.1 KB | 179 chunks, 1,189.0 KB | 449.8 KB, 171.2 KB | 181 chunks, 1,201.6 KB |
| the flight’s page (`Fly.jsx`) | 476.7 KB, 148.0 KB | 152 chunks, 1,188.5 KB | 496.4 KB, 156.2 KB | 154 chunks, 1,203.2 KB |
| the crew face (`universe/shared/crew.js`, lazy) | none | | 0.2 KB, 0.2 KB | 39 chunks, 321.1 KB |

- The universe scene’s chunk and its 180 chunks hold no FastNoiseLite (the mark minifying keeps); the flight’s page, the orbit map’s worker (`orbitMap.worker-….js`, 116.0 KB) and the terrain worker do. The face is light, as its test walks it.
- The crew face’s closure holds none of `footScene.js` (its own string, `foot-ground-plated`, is in none of the 39), so a walk on the flight fetches the figures, not the universe’s landings.
- The universe’s chunk grew 4.1 KB gzipped (the landing, the dive, the face), its closure 12.6 KB. `WORLD_MB['/universe']` (6, “the planets’ textures, the stations and ships”, 5.7 MB measured) is unchanged: the lane adds no model, texture or sound to the map, and its orbit maps are baked in memory, never downloaded.

### `/fly` weighed, flown and walked on a phone

The endless check’s new `weigh` step (in its marked block; it runs only when `--only` names it): a fresh context at 390 × 844, mobile and touch, the cache off (CDP `Network.setCacheDisabled`), the gate answered “always load” and the RV the ship last flown, so its lead walks in his own model; every response’s `encodedDataLength` added up from the page’s open (CDP `Network.loadingFinished`), the code apart from the files. **fly**: `#/fly/e:-13,-19:0:1` (Xieequu, Task 8’s planet) till its ground is in and nothing has been in flight for 2 s. **walk**: then set down, out, walked 5 m (about 3 s at the universe’s walk), and nothing in flight for 2 s. `node scripts/universe-endless-check.mjs --quality low --url http://127.0.0.1:5192 --only weigh`:

```
weigh     #/fly/e:-13,-19:0:1 at low on a phone: flown 43.6 MB (code 43.5, files 0.1); walked 45.1 MB (code 44.4, files 0.7)
          the walk brought 37 files: /models/albuquerque/walt.glb 0.5, /src/components/universe/footFigures.js 0.1, /src/lib/three/rig.js 0.1, /src/lib/three/animator.js 0.1, /src/lib/three/clipLibrary.js 0.1
ok
```

The dev server sends the site’s modules one by one and unminified (its bf2017 interface’s virtual module alone is 2.2 MB), so the code there says nothing of what a visitor downloads. The same measure through `scripts/lib/fly-weigh.mjs` against a build of this task served by `vite preview` (`lab/5b-t16/weigh-built.mjs`, the build in `/dev/shm`, removed after):

| | all | the code (the built chunks) | the files |
| --- | --: | --: | --: |
| flown | 1.8 MB | 1.5 MB | 0.2 MB |
| walked | 2.4 MB | 1.6 MB | 0.8 MB |

**Walking adds 0.6 MB**: Walt’s model (464 kB), the three clips borrowed from Rick (112 kB) and the crew face’s code (about 0.1 MB, 18 files in all). **Walk is 2.4 MB, under the 22 of `WORLD_MB['/fly']`**, so it, `module.js`’s `mb` and `module.test.js`’s literal stay as they were. A generated planet’s flight downloads almost nothing of its own: its ground, sky and weather are made in code, and its landmarks are 1.5 MB at most (`worlds.js`’s comment); 22 is Naboo’s, whose 16.8 MB of the game’s models are what the row is for. The Falcon’s Chewie and the X-wing’s Luke come from the bucket, which this checkout hasn’t got, so their walks weren’t weighed: by `worlds.js`’s galaxy row a hero’s light cut is under 1 MB and the game’s clip packs a few MB with it, which would still leave the walk far under 22. The walk at low on a phone, the ground pose’s low shot (`ground/walk-low-phone.jpg`):

![walking Xieequu on a phone at low](ground/walk-low-phone.jpg)

The step’s first run failed to set down at all: opened by a link, the flight starts 300 m up at 160 m/s and, at a frame or two a second, flies on a few metres a frame, so L kept finding the same rough forest. It now holds the ship as a dive’s arrival leaves it (320 m over the ground, level, 110 m/s) and, where L finds nowhere flat, puts it 600 m on along its way and asks again, twelve times at most. Its second run never went quiet: a dedicated worker’s own script is asked for on the page and ends in the worker, so the page’s CDP session never hears it end; the meter now lets go of one when Playwright’s own events see it finish (`settle(url)`, tested in Node with the rest of the meter).

### Frame times: `perf-probe`

`perf-probe` at its 1470 × 956 @ 2 view, `BASE` the lane’s end (5192) or the branch’s start (5193, its copy in `/dev/shm`), run in turn. Draws, thousands of triangles and programs are the `play` phase’s (the universe’s fly and play, the flight’s fly, bank and play); p50 and the worst 1 % in ms over the whole journey. Software GL draws a frame or two a second here, on a machine shared with lane 4b (a load of 3 to 9), so the frame times say only that nothing got much slower; the plan’s “p50 no worse than 2 %” can’t be told from this noise, and wants a real chip.

| journey | side | ready s | p50 ms | worst 1 % ms | draws | ktris | programs | late pipelines |
| --- | --- | --: | --: | --: | --: | --: | --: | --: |
| `universe`, `mid` | end | 120.7 | 1,653.1 | 2,676.3 | 87 | 477 | 184 | 0 |
| | start | 215.8 | 2,188.5 | 3,222.4 | 88 | 481 | 180 | 0 |
| `universe`, `low` | end | 16.0 | 1,560.5 | 1,995.2 | 82 | 474 | 176 | 0 |
| | start | 14.4 | 2,033.7 | 2,555.5 | 22 | 422 | 104 | 61 |
| | end, again | 17.5 | 2,624.3 | 3,026.0 | 49 | 460 | 156 | 74 |
| | start, again | 15.0 | 2,234.5 | 2,894.6 | 47 | 460 | 167 | 22 |
| `fly`, Hoth, `mid` | end | 25.2 | 1,929.2 | 2,460.7 | 168 | 490 | 24 | 2 |
| | start | 40.2 | 1,118.2 | 1,997.1 | 169 | 493 | 24 | 2 |

The universe’s first pair at `mid` reads the end faster, its two pairs at `low` one each way (the means 2,092 and 2,134 ms), and Hoth the start faster: two runs of one tree differ by as much (Task 7’s and PR 5b.2’s pairs of Hoth went the other way, 0.54 to 0.89 times). At `low` the probe’s phases are timed on the wall clock while the map is still being made (programs 104 to 176, late pipelines 22 to 74), so its draws are of a map part made: the first `low` start drew 22, the second 47, the end 82 and 49. Hoth draws the same within a draw and links the same 24 programs: on a named world the landing binds no key and draws nothing (Task 14).

### The new baseline: on a generated planet’s ground

Spec H’s new pose. `FLY=e:-13,-19:0:1 node scripts/perf-probe.mjs fly` (Xieequu, Task 8’s planet, on the lane’s end), and the walking shots above (`ground/walk-mid.jpg`, the endless check’s `ground` step on Sumaenur at `mid`; `ground/walk-low-phone.jpg`, the `weigh` step on Xieequu at `low` on a phone):

| quality | ready s | fps | p50 ms | worst 1 % ms | draws | ktris | programs |
| --- | --: | --: | --: | --: | --: | --: | --: |
| `mid` | 20.1 | 0.8 | 1,316.4 | 1,584.4 | 68 | 245 | 16 |
| `low` | 12.5 | 23 | 0.6 | 504.0 | 8 | 27 | 13 |
| `low`, again | 12.7 | 29.4 | 0.5 | 410.2 | 7 | 24 | 13 |

At `mid` its draws and triangles are Tasks 7 and 8’s (62 to 70 draws, 217 to 270 thousand triangles). At `low` the flight draws 7 to 9 calls and 24 to 28 thousand triangles a frame, and most of the probe’s frames draw nothing new, so its p50 is a frame that skips (the worst 1 %, 410 to 504 ms, is the frames that draw). The probe labels every `fly` run `/fly/hoth`, its default; `FLY` named this planet. These are the pose’s first numbers: a later change to the flight’s ground compares against them.

### The repo’s own checks

Each against the lane’s end (the dev server on 5192) and the branch’s start (its copy, on 5193), in turn, the shots to `lab/5b-t16/checks/`:

| check | the branch’s start | the lane’s end |
| --- | --- | --- |
| `BASE=… node scripts/entry-check.mjs` | 11 of 11 ok, no errors | 11 of 11 ok, no errors (Middle-earth and Birdworld flown into at cruise, Breaking Bad crashed into at the boost) |
| `PORT=… node scripts/landing-check.mjs` | Breaking Bad and Rick and Morty land, their cards up, their crews out; Middle-earth’s `startFoot()` false | the same, with `WALK_MS=300000` (below); warnings only |
| `BASE=… node scripts/navmap-check.mjs` | 9 ok, then “it opens at the neighbourhood’s zoom (universe)” fails and the check throws at its drag (`navmap-check.mjs:154`, a point it never found) | the same |
| `links-check.mjs`, through a copy that takes `PORT` | the link to Aurelia starts beside it with its card, then the check throws: “nothing at `.universe-navmap-btn`” | the same |
| `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --quality mid --routes /universe,/fly,/fly/e:-13%2C-19:0:1`, on this task’s build | not run on the start | `/fly`, the generated planet’s flight and the eight flat pages ok; `/` and `/universe` “no canvas” in 90 s, twice (below) |

- **landing-check’s crews.** Run three times at the lane’s end with the check’s default two minutes for the crew to walk out (`WALK_MS`, “software GL in a container wants several minutes”), at a load of 6 to 12: twice Breaking Bad’s and Rick and Morty’s crews were still `out` when it ran out, and once Breaking Bad’s came out and Rick and Morty’s page crashed (`Target crashed`, with 1.1 GB of memory left: the start’s tree and the build were in `/dev/shm`, freed after). Given five minutes, at a load of 8 to 10, both came out, as they did at the start (run at a lower load) and in Task 13. A crew walks out frame by frame, so at a frame every second or two it outlasts the two minutes; nothing of this task’s touches the map’s landings, and the lane’s last change to them is Task 13’s, which this check passed then.
- **navmap-check and links-check fail alike at the branch’s start**, so they are main’s. Lane 6a recorded one failed of 47 for navmap-check (the jump’s overlay); here it stops at its eleventh step on both sides. links-check looks for the nav map’s button once, 2 s after the ship is up, and `UniverseMap.jsx` draws it only while `on && onMap`.
- **The smoke’s front door and map** waited the smoke’s 90 s for a canvas and failed, at a load of 9 to 12 (lane 4b’s checks beside it), as Tasks 7 and 8 saw (`/` drew in 99 s and 112 s then). Held longer on the same build (`lab/5b-t16/probe/canvas-probe.mjs`, the smoke’s own page and storage), `/universe` drew its canvas at 138 s and `/` at 135 s, with no page or console error. Every other route passed with no error.
- `links-check.mjs` hard-codes port 5173, which the other lane may use, so it ran through `lab/5b-t16/links-check-port.mjs`, the same script reading `PORT`.

### The gates

Run on the task’s tree before its commit, on the shared machine with lane 4b at work beside it (a load of 6 to 10).

| command | outcome |
| --- | --- |
| `npm run lint` | clean, exit 0 (2 m 31 s) |
| `npm test` | 1,990 files passed, 1 skipped, 9 timed out at 5 s; 21,759 tests passed, 8 skipped, 9 timed out (891 s). The nine, run again alone (seven together, the two that walk the whole tree one at a time): all pass. They are `flight-island.test.mjs`’s tree check, `imports.test.js`, `art-mix.test.mjs`, `guest-clips.test.mjs`, `gcw.test.js`, Cybertron’s fuzz, Portal panic’s rules, `around.test.js`’s gargantuan and the galaxy’s Blast; none is this task’s but the island’s, whose new file it walks. |
| `npx vitest run scripts/lib scripts/flight-island.test.mjs` (the folders this task touched) | 113 files, 1,156 tests passed |
| `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` | built in 49 s, exit 0 (the dist removed after, `public/github.json` put back) |
| `node scripts/health.mjs --check --skip build` | within budget: `glsl-sites` 610 (613), `boundary-breaks` 474 (475), `cycles` 5 (5), `loops` 55 (58), `big-files` 22 (22), `art-mix` 7 (7), `doc-binaries` 1 (1), the rest as before |
| `node scripts/flight-island.mjs --check` | `ok   198 files on the island, 50 marked rows, 89 references` |

`glsl-sites`, `cycles` and `loops` end the lane where its start left them (610, 5, 55). `boundary-breaks` ends one over, 474 against 473: Task 13’s `crewFigures.test.js` holds `crewFigures.MESHY` to the Rick and Morty cast’s own table, an import across worlds (Task 14 found it). Taking the import out would loosen that test, so it stays, inside the budget, and the hand-off says so. `scene.js` is 6,538 lines at the branch point and 6,505 at the end (`wc -l`): −37 and +4, as the plan counted; this task doesn’t touch it. `footScene.js` is 3,542 and 3,517.

### Where it differs from the plan

- **The measure ran at `mid`, and at `low` for phones**, not at `high`, `mid` and `low`: the coordinator held the lane’s last measure to one tier and the phones’ tier. So the endless baselines are recorded at `mid` only (`endless/mid.json`), and `high` and `low` are left to the next lane that measures them, as new.
- **The fourteen baseline poses’ before is main’s run at PR 5b.1’s first gate** (`0e6bad63d`, the branch point’s code), not a run taken now; their JSON is `after-5b/baseline-mid.json` (Task 5’s `after-5b/mid.json` is kept), and their pictures are one pair, not fourteen: set aside the ships, the draws are main’s, and the one picture that changed everywhere is the Falcon’s own model, which isn’t the lane’s.
- **`weigh` is a module on the island, `scripts/lib/fly-weigh.mjs`**, with the step itself in the endless check’s marked block: the meter is tested in Node, and the check, already over 800 lines (812 at this task’s start), takes 30 lines more (842, `inSpace` among them), the meter and the browser’s half (176 lines) apart. Its name joins `NAMES` beside `fly-check`, and the file and its test `ISLAND.files`.
- **The weighed walk is the RV’s Walt, not the Falcon’s crew**: Chewie’s model is on the bucket, not in this checkout, and a built stand-in downloads nothing. The ship is held as a dive’s arrival leaves it and moved on till L finds flat ground, and the meter lets go of a worker’s script when Playwright sees it end (above).
- **`/fly` was weighed on a build too**: the step, as the plan has it, measures the dev server, whose 43.5 MB of unminified modules aren’t what a visitor downloads; the built 2.4 MB is what is set against `WORLD_MB['/fly']`.
- **The `dive` step brings the route’s page back to space first** (`inSpace`, which `gas` now shares): run whole, the check came to `dive` with that page parked on a blank page by `link`, `flat` and `terminal`. Tasks 11 and 14 ran it with `--only`, which skips those.
- **`links-check.mjs` ran through a copy that takes `PORT`** (`lab/5b-t16/links-check-port.mjs`), on 5192 and 5193, so no server was started on 5173, which the other lane may use.
- **`WORLD_MB['/universe']` wasn’t measured again**: the lane adds no model, texture or sound to the map (above).

## PR 5b.3’s gate: down, out and back (Tasks 9 to 16)

Run on `eu/lane-5b` at `2a01833f9` (Task 16), on the shared machine with lane 4b at work beside it (a load of 7 to 17 on four cores).

| command | outcome |
| --- | --- |
| `npm run lint` | clean, exit 0 (3 m 42 s) |
| `npm test` | 1,984 files passed, 1 skipped, 15 failed; 21,750 tests passed, 8 skipped, 18 failed (1,291 s, at a load of 7 to 17). Seventeen of the 18 timed out (at 5, 20 or 30 s), and one was a stopwatch: Middle-earth’s road builds its stage in 664 ms against 250. Each of the 15 files run again alone, one at a time (a load of 11 to 16): all pass, 503 tests. They are Rick and Morty’s and Albuquerque’s rules, the galaxy’s warfront and Blast, `guest-clips.test.mjs`, `modelCredits.test.js`, `flight-island.test.mjs`’s tree check, the universe’s `traffic.test.js`, `hunterRules.test.js` and `around.test.js`, Cybertron’s fuzz, Rivendell’s layout, `imports.test.js`, `art-mix.test.mjs` and Middle-earth’s road. None is a test this PR added or changed. |
| `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` | built in 45 s, exit 0 (the dist removed after, `public/github.json` put back) |
| `node scripts/health.mjs --check --skip build` | within budget: `glsl-sites` 610 (613), `boundary-breaks` 474 (475), `cycles` 5 (5), `loops` 55 (58), `big-files` 22 (22), `art-mix` 7 (7), `doc-binaries` 1 (1), the rest as before |
| `node scripts/flight-island.mjs --check` | `ok   198 files on the island, 50 marked rows, 89 references` |

Nothing was red, so nothing was fixed. The health table is Task 16’s, number for number: `boundary-breaks` is one over the lane’s start for the reason Task 14 gives (Task 13’s `crewFigures.test.js` and the Rick and Morty cast).

`scene.js` is 6,525 lines at this PR’s start (`ce09c8549`, PR 5b.2’s gate) and 6,505 at its end (`wc -l`; health’s `big-files` reads 6,506): 20 lines fewer (Task 11 took 32 out and put 13 in, Task 13 one fewer, and Tasks 9 and 15 changed lines in place). Over the whole lane it is 6,538 and 6,505. `footScene.js` is 3,542 and 3,517.

### Down, out and back, at `mid`

Task 16’s whole run of the endless check passed `dive`, `ground`, `back` and `gas`, ending at 17:28, and the check was edited after it (the file is 38 s newer than that run’s end): Task 16’s commit has `dive` and `gas` sharing `inSpace`, and the `weigh` step beside them. So they ran again at this gate’s `HEAD`: `node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5192 --only system,dive,ground,back,gas`, against a dev server on 5192 with the linked `node_modules` allowed (`lab/5b-t15/vite.lab.config.mjs`, as Tasks 14 to 16), in 14 min 18 s at a load of 12 to 13:

```
start     {"sector":"E:0,0","loaded":27,"calls":82,"tris":513387,"around":{"count":6,"nearest":219.95},"pops":{"count":0,"px":0}}
system    {"sector":"E:0,0","loaded":27,"built":["E:0,0:19"],"calls":37,"tris":100973,"around":{"count":15,"nearest":1073.02},"pops":{"count":0,"px":0}}
dive      E:0,0:19:1:0: #/fly/e:0,0:19:1:0?at=43.8544,0.0000,0.0000; handed off by 3.38 s in, the route by 7.39 s in; the flight up, its ground under the ship
ground    set down 0 m from where L was pressed, 2.50 m over the ground; walked 2 m and 300 m off (depth 6), the feet on the ground; back in
back      #/universe/E:0,0:19:1:0: parked in E:0,0:19:1:0's orbit, facing it
gas       E:0,0:19:0: turned back, and out of its air for 30 frames (at 1.01 of its air's top at the nearest)
ok
exit 0
```

(The two JSON lines are cut to the fields that compare.) The dive went into the moon Telseserae I, as Task 11’s did: the hand-off 3.38 s in and the route 7.39 s in, between Task 14’s (2.61, 3.66) and Task 16’s whole run (3.92, 9.11), all at a frame or two a second. The flight came up over the spot, in snow; L set the ship down where it was pressed, 2.50 m over the ground drawn; out, the walker walked 2 m and then 300 m on with the finest leaves under it; G took it back in (its cap reads G, cropped and enlarged); T climbed out to `#/universe/E:0,0:19:1:0`, the ship parked in that moon’s orbit and facing it, its card up. The giant Phualu (`E:0,0:19:0`) turned the ship back and held it out of its air. No page or console error. `start` and `system` draw within the spread of the lane’s earlier runs from the same spots (81 to 93 calls at `start`, 37 to 40 at `system`, with traffic and the ship’s model as they come). The run’s shots went into this folder as the check writes them; Task 14’s committed ones were put back, and the gate’s are in `lab/5b-gate3/shots/`.

The `gas` step reads the turn, not the words. A probe (`lab/5b-gate3/probe-gas-line.mjs`, not committed: the check’s own way into the nearest system, `diveAt` the giant, W held till it turns) read `.universe-prompt` as it turned:

```
 209 system E:0,0:19 giant E:0,0:19:0
 219 turned E:0,0:19:0 {"prompt":"Phualu is a gas giant: there’s no ground under its clouds to come down on.","note":"Phualu is a gas giant: there’s no ground under its clouds to come down on.","hash":"#/universe/E:0,0:19:0"}
 219 errors []
```

That is `LAND_WORDS.gas`, curly apostrophes and all, on the screen, and the page stayed the universe’s. Its screenshot came after the line’s 4 s were up (a frame or two a second), so it shows the map’s next prompt and isn’t kept.

### Cited, not run again

Nothing under `src/` has changed since Task 16 ran these (its commit touches only the check, the island’s list, the meter and this folder), so its numbers stand:
- **The fandom planets’ landings, as before**: `PORT=5192 node scripts/landing-check.mjs` with `WALK_MS=300000`: Breaking Bad and Rick and Morty land, their title cards up, their crews out; Middle-earth’s `startFoot()` false, as at the branch’s start (`lab/5b-t16/checks/landing-after4.log` and `landing-before.log`). `entry-check.mjs`: 11 of 11 ok on both sides, no errors.
- **Calls and triangles, before and after**: Task 16’s fourteen baseline poses and four endless ones at `mid` (set aside the ships, 16 of the 18 are the branch point’s draw for draw, and the two that aren’t are the first gate’s known drifts; the rest is the Falcon’s own model, 29,655 triangles and two calls fewer at every pose), and the flight’s Hoth within a draw (168 and 169, 490 and 493 thousand triangles).
- **Frame times**: Task 16’s `perf-probe` table: the universe at `mid` p50 1,653 ms at the end against 2,189 at the start, at `low` 1,561 and 2,625 against 2,034 and 2,235; Hoth 1,929 against 1,118. Software GL on a shared machine, a frame or two a second: they say nothing got much slower, and no more.
- **The island**: `--remove --dry` as Task 16 pasted it (198 files deleted, 370 lines from 25 files, nothing under `universe/` or `galaxy/`); `--check` ran again above, the same.
- The endless check’s `act` (salvage) and the repo’s `navmap-check` and `links-check` fail at the branch point too (Task 16): main’s, left.

The numbers are in `gate-5b3/numbers.json`.

## PR 5b.3’s review

Nine findings on down, out and back, read at `3dfc0267f`. Each was checked against the code first, and all nine held. Where behaviour changed, the test came first and was seen failing for the reason given.

1. **`boundary-breaks` is 473 again.** At `3dfc0267f`, `node scripts/health.mjs --only glsl-sites,boundary-breaks,cycles,loops` read 610, 474, 5 and 55. The extra break was `crewFigures.test.js → rickmorty/portal/meshyCast.js`. The test now stays inside the universe. Every Meshy figure a crew asks for (`PARTY`), and every one a side’s troops ask for (footScene’s `troopLook`), must have a row in `crewFigures.MESHY` naming its asset: `rick`, `morty`, `gromflomite`, `cop`, `gazorpian` and `mortyclone`. That is the table footScene.js loads the cast by. Taking `mortyclone` out of the table fails it (`mortyclone: expected 'undefined' to be 'string'`). Task 13’s line above is corrected.
2. **`HANDOFF-universe.md` is as the lane found it** (`ce09c8549`’s). The lane plan puts the hand-off here, and lane 4b rewrites the same shared bullet. The lane 5b paragraph and the two bullets it rewrote are now drafts in `HANDOFF-NOTES.md`’s last section, for the coordinator to fold in.
3. **The endless check is under 800 lines again**: 842 before, 689 after. Its flight steps (`dive`, `ground`, `back` and `weigh`) moved, line for line, into `scripts/lib/fly-steps.mjs` (178 lines). That file is on the island, named in `ISLAND.files` and `NAMES`, and has a test, `fly-steps.test.mjs`. The steps are handed the check’s `page`, `until`, `fail`, `inSpace` and `findBody`, plus `browser`, `base`, `quality`, `errors`, `park` and `root`. The check keeps a marked import, a four-line marked block that makes the steps, and the four marked lines that run them. The binding is `flightSteps`, not `fly`. The island’s check counts any name bound in a marked block as a reference, so `fly` would have marked every `fly` in the check’s strings (`'fly E:9,0:0'`). `flight-island.mjs --check` reads `ok   200 files on the island, 51 marked rows, 72 references`. `--remove --dry` deletes 200 files and drops 217 lines from 25 files: the check’s share is now 9 lines, not 162. With those 9 lines gone, the check lints clean.
4. **The air makes nothing new each frame.** `sceneLanding.js`’s `gather(s)` drops any body or lent rogue whose air the ship isn’t in before making anything for it (`entering` reads no other). Each body’s or rogue’s record is kept in a `WeakMap` and refilled where it is now, so its `at` array is the same one each frame. The dive copies the middle it starts from. `centreOf` and the new `centreInto` share one walk up the parents; `getWorldPosition` stays, because a body’s matrices aren’t current until the frame is drawn. Test: `sceneLanding.air.test.js` (it failed while the far body and the far rogue were still handed over).
5. **The ground in front of the lens on foot.** The flight’s camera now takes its near plane with its lens: 1 m chasing the ship, 0.1 m on foot. On foot that sits well inside the walker’s `GROUND_CLEAR` of 0.35 m, corners included; the galaxy’s walk draws from 0.12 m. Test: `scene.test.js` (it failed with `expected 1 to be less than 0.175`).
6. **The way out respects the site’s own motion setting.** `Fly.jsx` takes `useReducedMotion()`, which reads `html[data-motion='reduced']` as well as `prefers-reduced-motion`. That is what `Universe.jsx` hands `landPlan`. Test: `Fly.test.jsx` (it failed until the page asked the hook).
7. **What the HUD is told is compared field by field.** `landing.js`’s `report` compares the phase, the buttons (as bits), the way back to a tenth of a metre, `rough` and the ship. It builds `info()` only to tell it, and writes nothing out per frame. The list of things the walker walks round is now one array, kept and moved with the ship. Tests: `landing.test.js`. On a named world and on foot, no `JSON.stringify` runs over 40 steps (it ran 40 times before). The footing is handed the same list frame to frame.
8. **The touch throttle lifts off on its press.** In `'down'`, `+` lifts off only when it goes from off to on. If it is still held as the ship settles, the ship stays down until it is let go and pressed again. Test: `landing.test.js` (it failed with `expected 'lift' to be 'down'`).
9. **The walker is readied before it is seen.** `createWalker(root, { …, warm })` readies the stand-in’s holder as it is made, while hidden. It readies the figure as it arrives, kept hidden with the stand-in walking on until that is done. The module’s `warm` puts the house look on, then calls the runtime’s `gfx.compile` (`compileSlices`, behind the frames). Tests: `walker.test.js` and `module.test.js` (the second fails if the module doesn’t pass `warm`). On WebGL the frame guard (`lib/three/frameGuard.js`) already held an unready material back rather than stalling the frame. So the frame never hitched as the finding feared. Instead, the walker was missing for the frames its shader took to compile, and blinked out as the figure swapped in. Both are gone.

### In the browser, `--quality mid`

`node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5192 --only system,dive,ground,back,weigh,gas`, against a dev server on 5192 (`lab/5b-t15/vite.lab.config.mjs`), took 13 min 12 s, ran its steps from `scripts/lib/fly-steps.mjs`, and exited 0:

```
start     {"sector":"E:0,0","loaded":27,"calls":96,"tris":523059,"around":{"count":6,"nearest":200.74},"pops":{"count":0,"px":0}}
system    {"sector":"E:0,0","loaded":27,"built":["E:0,0:19"],"calls":34,"tris":58545,"around":{"count":15,"nearest":1073.02},"pops":{"count":0,"px":0}}
dive      E:0,0:19:0:5: #/fly/e:0,0:19:0:5?at=14.3644,0.0000,0.0000; handed off by 3.66 s in, the route by 7.69 s in; the flight up, its ground under the ship
ground    set down 0 m from where L was pressed, 2.50 m over the ground; walked 2 m and 300 m off (depth 6), the feet on the ground; back in
back      #/universe/E:0,0:19:0:5: parked in E:0,0:19:0:5's orbit, facing it
weigh     #/fly/e:-13,-19:0:1 at mid on a phone: flown 46.1 MB (code 43.5, files 2.6); walked 47.6 MB (code 44.4, files 3.2)
          the walk brought 37 files: /models/albuquerque/walt.glb 0.5, /src/components/universe/footFigures.js 0.1, /src/lib/three/rig.js 0.1, /src/lib/three/animator.js 0.1, /src/lib/three/clipLibrary.js 0.1
gas       E:1,0:256:0: turned back, and out of its air for 30 frames (at 1.00 of its air's top at the nearest)
ok
```

The JSON lines are cut to the fields that compare. There were no page or console errors. The dive went into Phualu VI, a moon of the giant, where it went into Telseserae I at the gate: the nearest rocky body depends on where the moons are on the clock. `weigh` ran against the dev server, so its code is the unbuilt modules, sent one by one. Its files (2.6 MB flown, 3.2 MB walked, Walt’s model 0.5 of it) are the number that compares. Task 16’s built measure at `low` stands. The shots show the walker drawn on its ground at 1280 × 720 and Walt walking Xieequu on a phone. They are in `lab/5b-review3/shots/`, not committed: the committed shots are Task 14’s.

### The rest

| command | outcome |
| --- | --- |
| `npx vitest run src/components/universe src/components/expanse src/pages scripts/lib scripts/flight-island.test.mjs` | 454 files, 4,676 tests passed, 1 skipped (209 s) |
| `npx vitest run src/lib/words.test.js src/lib/view.test.js` | 2 files, 115 tests passed |
| `npx eslint` on every changed and new file | clean |
| `node scripts/health.mjs --check --skip build` | within budget: `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55, `big-files` 22, `art-mix` 7, the rest as before |
| `node scripts/flight-island.mjs --check` | `ok   200 files on the island, 51 marked rows, 72 references` |
| `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` | built, exit 0 (the dist removed after; `public/github.json` as it was) |

`glsl-sites`, `boundary-breaks`, `cycles` and `loops` now end the lane where the branch point left them: 610, 473, 5 and 55. The universe’s `scene.js` is untouched: 6,505 lines before and after (`wc -l`).

## PR 5b.3’s second review

Six findings on down, out and back, read at `051c26aab`. Each was checked against the code first, and all six held. Where behaviour changed, the test came first and was seen failing for the reason given.

1. **The `dive` step now proves the flight started over the spot** (the plan’s Task 11, Step 5.4, from Task 14 on). After the ground is in, it reads `__FLIGHT__.landing`’s `spot` and `first` and fails unless the spot was read and the ship started within 1 m of it in x and z (`offSpot`, in `fly-steps.mjs`). Before, a page that dropped `?at=` would have flown from `spawnOf` and passed. Tests: `fly-steps.test.mjs` (`offSpot is not a function` first). In the browser, against a page that never read a spot (the same flight opened without `?at=`, `lab/5b-review3b/probe-nospot.mjs`), it says so; with the route’s spot, it passes (below).
2. **The dive comes in at a slant.** `diveAt(id, speed, from, aside)` takes `aside`, a share of the air’s top under 1: the ship’s line passes the middle that far off to its right, so the track isn’t the ground’s normal and the spot ahead has a way along the ground. The step dives with `DIVE_IN` (`from` [3, 0, 4], `aside` 0.5) and fails a route at longitude 0 heading north (`straightIn`), which every straight dive’s was. Left out, `aside` is 0 and `diveAt` is as it was. Tests: `sceneLanding.test.js` (the start, the way in and the hand-off’s spot and track; it failed with the ship 19.2 units off) and `fly-steps.test.mjs`.
   - The first slanted run failed: `dive: E:0,0:19:0:4's air never took the ship`. A probe (`lab/5b-review3b/probe-slant.mjs`) held W on the same moon and logged it each second. The moon goes round its giant on the wall clock at about 0.9 map units a second, near what the ship covers at a frame or two a second. Put at the air’s top plus 0.6 from the middle, a slanted ship is 4.9 units from where its line meets the air, not the 0.6 of a straight one, so the moon can draw its air off the line before the ship gets there (in the probe it got in after 29 s, the air’s top closing from 1.16 to 1.03 of the way). So `diveAt` now puts a slanted ship 0.6 short of where its own line meets the air, as a straight one has always been; straight in, the start is as before (`airTop + 0.6`, the fandom test unchanged).
3. **No walker where nobody gets out.** The module makes the walker, its stand-in and its warm-up only when the world is `walkable` (a generated planet with ground). On a named world or a deck of cloud it uses `noWalker()`, which makes, readies and draws nothing and answers `kind` (null), `begin`, `update`, `view`, `end` and `dispose`. Tests: `module.test.js` (Hoth and Bespin make no `flight-walker` and compile nothing; it failed with Hoth’s holder there). The test that readies the walker now does it on a generated planet. “Lands only where it may” now expects no walker on Hoth, where it expected a hidden one.
4. **`walker.info` is gone**, with its test. How far the ship is, whether it’s near and whose it is are `landing.js`’s `info()`, which the HUD is told, and `landing.test.js` covers all three. `walker.js` no longer imports `BOARD`.
5. **On foot on touch, the stick is “Walk” and the throttle is put away.** `FOOT_WORDS.walk` went into the glossary first (`words.test.js` reads it). The throttle stays while parked, where + lifts off. A button held as you step out lets go as it goes (`TouchButton` releases on unmount). Test: `FlightHud.test.jsx` (it failed on `FOOT_WORDS.walk` being undefined).
6. **The cover comes off a world that won’t come.** In from the universe, the cover is up only while the world is meant to show and isn’t on yet: `useWorld`’s `meant`, which is false once it has failed, gone slow or been lost, and with 3D off or held. Test: `Fly.test.jsx` (up for `idle`, `loading` and `ready`; down for `on`, `failed`, `slow` and `lost`, and with 3D off; it failed at `failed`).

Where it differs from the findings:
- The cover stays up through `ready` too (made, not yet drawn), and comes off with 3D off or held, through `meant`, not a list of statuses.
- The finding’s optional check, that the arrival’s ground is the side of the planet dived at, isn’t added: the unit tests cover the turned map and body, and the run below shows the bearing on the planet map.

### In the browser, `--quality mid`

`node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5192 --only system,dive,ground,back`, against a dev server on 5192 (`lab/5b-t15/vite.lab.config.mjs`), exited 0 with no page or console errors:

```
start     {"sector":"E:0,0","loaded":27,"built":[],"calls":88,"tris":518063,"around":{"count":6,"nearest":200.07},"pops":{"count":0,"px":0}}
system    {"sector":"E:0,0","loaded":27,"built":["E:0,0:19"],"calls":41,"tris":125041,"around":{"count":15,"nearest":1073.02},"pops":{"count":0,"px":0}}
dive      E:0,0:19:0:4: #/fly/e:0,0:19:0:4?at=0.0000,-10.5244,90.0000; handed off by 3.74 s in, the route by 6.18 s in; the flight up over the spot (started 0.00 m from it), its ground under the ship
ground    set down 0 m from where L was pressed, 2.50 m over the ground; walked 2 m and 300 m off (depth 6), the feet on the ground; back in
back      #/universe/E:0,0:19:0:4: parked in E:0,0:19:0:4's orbit, facing it
ok
```

(The JSON lines are cut to the fields that compare.) The dive went into Phualu V, a moon of the giant, at longitude −10.52 and a bearing of 90: the first browser dive whose spot isn’t at longitude 0 heading north. It came in level, so its spot is on the moon’s equator and it heads east. The arrival’s planet map shows the ship’s arrow pointing east. The flight started exactly over the spot. Set down, walked and taken off as before. The shots are in `lab/5b-review3b/shots/`, not committed: the committed shots are Task 14’s.

The step’s new check against a flight that never read a spot. `lab/5b-review3b/probe-nospot.mjs` opens the same moon’s flight as a page that dropped the router’s search would, with no `?at=`, and then with the route’s. It reads `__FLIGHT__.landing` as the step does, once the ground is in:

```
 161 #/fly/e:0,0:19:0:4 up {"spot":null,"first":[0,3400]} → "the flight read no spot from its route (spot null)"
 302 #/fly/e:0,0:19:0:4?at=0.0000,-10.5244,90.0000 up {"spot":[-794.05,1961.67],"first":[-794.05,1961.67]} → null
 302 errors []
```

Without the spot the flight starts where every flight to it starts (`spawnOf`, 3,400 m south of the middle), and the step would now fail it.

### The rest

| command | outcome |
| --- | --- |
| `npx vitest run src/components/universe src/components/expanse src/pages scripts/lib scripts/flight-island.test.mjs src/lib/words.test.js src/lib/view.test.js` | 456 files, 4,798 tests passed, 1 skipped (173 s). An earlier run of the same, while the browser check and lane 4b’s sweeps ran (a load of 10 to 13), had four time-outs and one stopwatch (`flight-island.test.mjs`’s tree check, `guest-clips`, `around`, `scenePlaces` and `bf2017-hulls`’ 50 ms); each passed run again alone. |
| `npx eslint --max-warnings 0` on every changed file | clean |
| `node scripts/flight-island.mjs --check` | `ok   200 files on the island, 51 marked rows, 72 references`, as before: `fly-steps.mjs` now imports `spot.js`, both on the island |
| `node scripts/health.mjs --only glsl-sites,boundary-breaks,cycles,loops` | 610, 473, 5 and 55, as before |

The universe’s `scene.js` is untouched: 6,505 lines before and after (`wc -l`).

## PR 5b.3’s third review

Five findings on down, out and back, read at `3fea0e7e1`. Each was checked against the code first, and all five held. Where behaviour changed, the test came first and was seen failing for the reason given.

1. **The two respawn guards are pinned.** `module.test.js`’s “never sends a landed ship back up” now looks at the ship after every frame of each respawn, walking and parked, not only after the tenth. A new case, “lets a respawn asked for in flight go when the HUD sets the ship down before the next frame”, asks for a respawn in flight, presses Land on the HUD before the next frame, and steps through the landing. With the phase guard taken out (`respawn = () => { down = true; }`) the first fails: `walking, frame 0: expected 251.79… to be 54.29…`. With `down = false` taken out of `sync()` the second fails: the ship jumps 119.7 m in a frame (under 50 wanted). With both guards in, both pass.
2. **`sceneLanding.test.js` is under 800 lines again.** “Down into a generated planet” moved whole to `sceneLanding.dive.test.js`, with the fakes it builds on: 352 and 554 lines, 43 tests before and after the move.
3. **The dive gives up `DIVE.giveUp` seconds after the hand-off itself.** `hand()` sets the give-up from the dive’s seconds as it hands off, so a hand-off that comes late (the tab hidden mid-dive, no frames meanwhile) still gives the page all four. Test: “gives the page its DIVE.giveUp seconds from a hand-off that came late” (ten seconds with no frames, then sixty a second); it failed with a cancel three frames after the hand-off. On time it gives up on the same frame as before, and the frame-count tests are unchanged.
4. **Where the walker is, worked out once a step.** `landing.js` works it out as the walker is put down, steps or is moved (`step(…).place`, `at()`), and reads the way back from it. `walker.js`’s `update` and `view` take it, and work out which way it faces once for the figure and the camera (`footing.frame(w, tall, p, yaw)`). The module hands it on. Tests, each seen failing first: `landing.test.js` (one `footing.at` a step, for the step, the way back and what’s told), `walker.test.js` (an update and a view handed the place read the chart twice, for the facing; nine times before) and `module.test.js` (ten places and ten facings in ten walking frames with the origin anchored each frame; fifty places before).
5. **`rough` is gone from the landing’s info.** The HUD never read it, and it lasted under a second: the ship flies at 40 m/s at the least, and it cleared 25 m on. Nowhere flat is still said in its line (`LAND_WORDS.rough`), and L stays offered. Test: “says when there’s nowhere flat, in its line alone”: no `rough` in `info()`, and no `'landing'` told for the refusal or as it clears. It failed on `rough` being there. Its asserts of `rough` true and false went with it.

Where it differs from the findings:
- 3: The give-up is kept in the dive’s own seconds (`giveAt`, set to `tau + DIVE.giveUp` at the hand-off), not as `clock() - handAt`. It is the same rule, and on time it falls on the same frame as before.
- 4: Worked out inside the landing’s step, the place came before the frame’s `ground.update`, so a leaf that came in under the walker left the figure, the camera and the checks’ `walker.at()` a frame behind the ground drawn. So the ground now streams round the walker where the last step left it, before the step, and the step’s place stands on the ground drawn that frame. `module.test.js` puts the walker 4 km off and checks, every frame as the leaves come in under it, that its feet are within 1e-6 m of the ground drawn. With the place before the ground’s update they were 0.15 m off; the code before this review, and this one, keep them on.
- 5: Dropped, not shown: hiding L while `rough` would only have flickered it off for a moment.

### In the browser, `--quality mid`

`node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5192 --only system,dive,ground`, against a dev server on 5192 (`lab/5b-t15/vite.lab.config.mjs`), on the shared machine with lane 4b’s checks beside it, exited 0 with no page or console errors:

```
start     {"sector":"E:0,0","loaded":27,"built":[],"calls":88,"tris":518057,"around":{"count":6,"nearest":211.15},"pops":{"count":0,"px":0}}
system    {"sector":"E:0,0","loaded":27,"built":["E:0,0:19"],"calls":41,"tris":149415,"around":{"count":15,"nearest":1075.33},"pops":{"count":0,"px":0}}
dive      E:0,0:19:0:0: #/fly/e:0,0:19:0:0?at=0.0099,-8.6131,89.9900; handed off by 2.97 s in, the route by 7.25 s in; the flight up over the spot (started 0.00 m from it), its ground under the ship
ground    set down 25 m from where L was pressed, 2.50 m over the ground; walked 2 m and 300 m off (depth 6), the feet on the ground; back in
ok
```

(The JSON lines are cut to the fields that compare.) The walk is the step these changes touch: walked, put 300 m off till the finest ground followed, the feet on the ground drawn both times (`fly-steps.mjs`’s 0.01 m), and back in. `back` and `gas` weren’t run again: taking off and the giants’ air are as they were. The shots are in `lab/5b-review3c/shots/`, not committed (the walk on Phualu I, the figure on the ground and the way back at 9 m): the committed shots are Task 14’s.

### The rest

| command | outcome |
| --- | --- |
| `npx vitest run src/components/expanse/flight/ src/components/universe/landing/` | 39 files, 405 tests passed |
| `npx vitest run scripts/flight-island.test.mjs src/pages/Fly.test.jsx scripts/lib/fly-steps.test.mjs src/components/universe/flight.test.js` | 4 files, 35 tests passed |
| `npx eslint` on every changed file | clean |
| `node scripts/health.mjs --check --skip build` | within budget; the island `ok   200 files on the island, 51 marked rows, 72 references`, as before |

The universe’s `scene.js` is untouched: 6,505 lines before and after (`wc -l`).

## PR 5b.3’s gate again, after its three reviews

Run on `eu/lane-5b` at `b74b86e95` (the third review), on the shared machine with lane 4b at work beside it (a load of 6 to 10 on four cores). The three reviews changed code under `src/` since the first gate (the flight’s landing, walker, footing, scene, HUD and module, `Fly.jsx`, and the universe’s `sceneLanding.js` and `words.js`), so nothing the first gate cited from Task 16 is cited again where those files could move it: the steps, the fandom landings, the flight’s frame times and three of the universe’s poses ran again.

| command | outcome |
| --- | --- |
| `npm run lint` | clean, exit 0 (2 m 24 s) |
| `npm test` | 1,997 files passed, 1 skipped, 5 failed; 21,786 tests passed, 8 skipped, 5 failed (633 s). Four timed out at 5 s (`art-mix.test.mjs`’s fixture tree, `guest-clips.test.mjs`’s rolling Rick, Portal panic’s whole game on every level, the galaxy’s Blast) and one was a stopwatch (`bf2017-hulls.test.mjs`: 10,000 segment tests against the X-wing in 52.1 ms against 50). Each of the five files run again alone, one at a time: all pass, 137 tests. None is a test this PR added or changed. |
| `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` | built in 47 s, exit 0 (the dist removed after, `public/github.json` put back) |
| `node scripts/health.mjs --check --skip build` | within budget: `glsl-sites` 610 (613), `boundary-breaks` 473 (475), `cycles` 5 (5), `loops` 55 (58), `big-files` 22 (22), `art-mix` 7 (7), `doc-binaries` 1 (1), the rest as before |
| `node scripts/flight-island.mjs --check` | `ok   200 files on the island, 51 marked rows, 72 references` |
| `node scripts/flight-island.mjs --remove --dry` | delete 200 files, nothing under `universe/` or `galaxy/` (the one `galaxy/` path is the remover’s fixture); drop 217 lines from 25 files, the endless check’s 9 and `sceneLanding.js`’s import among them; `fastnoise-lite` out of `package.json` |

Nothing was red, so nothing was fixed. `glsl-sites`, `boundary-breaks`, `cycles` and `loops` end the lane where the branch point left them: 610, 473, 5 and 55. `scene.js` is 6,525 lines at this PR’s start (`ce09c8549`) and 6,505 at its end (`wc -l`; health’s `big-files` reads 6,506): no review touched it. `footScene.js` is 3,517.

### Down, out and back, at `mid`

`node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5192 --only system,dive,ground,back,gas`, against a dev server on 5192 (`lab/5b-t15/vite.lab.config.mjs`), in 9 min 28 s at a load of 8 to 9, exited 0 with no page or console errors:

```
start     {"sector":"E:0,0","loaded":27,"built":[],"calls":110,"tris":529193,"around":{"count":6,"nearest":197.29},"pops":{"count":0,"px":0}}
system    {"sector":"E:0,0","loaded":27,"built":["E:0,0:19"],"calls":37,"tris":100997,"around":{"count":15,"nearest":1073.02},"pops":{"count":0,"px":0}}
dive      E:0,0:19:0:5: #/fly/e:0,0:19:0:5?at=0.0000,-8.7648,90.0000; handed off by 2.42 s in, the route by 4.54 s in; the flight up over the spot (started 0.00 m from it), its ground under the ship
ground    set down 35 m from where L was pressed, 2.50 m over the ground; walked 2 m and 300 m off (depth 6), the feet on the ground; back in
back      #/universe/E:0,0:19:0:5: parked in E:0,0:19:0:5's orbit, facing it
gas       E:0,0:19:0: turned back, and out of its air for 30 frames (at 1.01 of its air's top at the nearest)
ok
exit 0
```

(The JSON lines are cut to the fields that compare.) The dive went into Phualu VI, an icy moon of the giant, at a slant: longitude −8.76 heading east, and the flight started exactly over that spot. L found its nearest flat ground 35 m off (within `LAND.reach`’s 700 m, on its 25 m grid) and set the ship down there, 2.50 m over the ground drawn; out, the walker walked 2 m and then 300 m on with the finest leaves under it, its feet on the ground drawn; G took it back in. T climbed out to `#/universe/E:0,0:19:0:5`, the ship parked in that moon’s orbit and facing it, its card up. The giant Phualu turned the ship back and held it out of its air. The shots (the arrival heading east in snow, the set-down, the walk with the way back at 9 m, the phone, the orbit) are in `lab/5b-gate3b/shots/`; the committed shots are Task 14’s, put back after the run.

`start` drew 110 calls, over the lane’s earlier readings there (81 to 96). It is drawn before any dive, and nothing the reviews changed in the universe draws: `sceneLanding.js` now gathers fewer balls of air, and `diveAt` and the hand-off act only when asked. The poses below say what moves between runs: the ships’ share.

The giant’s line on the screen, read by the first gate’s probe (`lab/5b-gate3/probe-gas-line.mjs`) at this `HEAD`, exit 0:

```
 148 system E:0,0:19 giant E:0,0:19:0
 162 turned E:0,0:19:0 {"prompt":"Phualu is a gas giant: there’s no ground under its clouds to come down on.","note":"Phualu is a gas giant: there’s no ground under its clouds to come down on.","hash":"#/universe/E:0,0:19:0"}
 162 errors []
```

### The fandom planets’ landings, as before

Each against the dev server on 5192, the logs and shots in `lab/5b-gate3b/checks/`:

| check | outcome | as before? |
| --- | --- | --- |
| `BASE=… node scripts/entry-check.mjs` | 11 of 11 ok, no errors: Middle-earth and Birdworld flown into at cruise, Breaking Bad crashed into at the boost and taken on to `/albuquerque` | the same as Task 16, on both sides |
| `WALK_MS=300000 PORT=5192 node scripts/landing-check.mjs` | Breaking Bad and Rick and Morty land, their title cards up (“The desert”, “Dimension C-137”), their crews out; Middle-earth’s `startFoot()` false; warnings only (software GL, the frame guard, ReadPixels stalls) | the same as Task 16’s lane end and the branch’s start (`lab/5b-t16/checks/landing-after4.log`, `landing-before.log`) |

Middle-earth’s landing fails alike at the branch’s start (`04b317d0a`, main’s code), so it is main’s, recorded and left, as Task 16 found. Down there the check counts Breaking Bad at 85 calls and 126 thousand triangles and Rick and Morty at 85 and 122 thousand, against Task 16’s 84 and 119, 84 and 122: a crew is caught mid-walk.

### Calls and triangles, before and after

Three of the universe’s poses: `node scripts/universe-check.mjs --url http://127.0.0.1:5192 --quality mid --frames 3 --draws --poses overview,middleearth-limb,expanse-system --out lab/5b-gate3b/uc-mid` (7 min, no page errors), set against the lane’s start (main’s run at PR 5b.1’s first gate and `before-5b/endless-mid.json`) and Task 16’s end (`after-5b/baseline-mid.json`, `endless/mid.json`) with Task 16’s `compare.mjs`:

| pose | the lane’s start: calls, triangles | Task 16: calls, triangles | now: calls, triangles | ships set aside: start / Task 16 / now | frame ms, Task 16 / now |
| --- | --: | --: | --: | --: | --: |
| `overview` | 94, 488,926 | 95, 530,709 | 100, 523,925 | 66, 444,325 / 65, 444,058 / 65, 444,058 | 930.8 / 1,363.1 |
| `middleearth-limb` | 40, 39,581 | 35, 64,755 | 35, 64,753 | 34, 21,448, all three | 559.1 / 598.5 |
| `expanse-system` | 48, 180,286 | 46, 209,949 | 44, 206,959 | 44, 178,354, all three | 629.5 / 919.7 |

Set aside the ships, all three are Task 16’s draw for draw, and the lane’s start’s but for `overview`’s far fights’ flicker (one `Points` draw of 267), the first gate’s known drift. What moved is in the ships’ share, and it is what flew by: at `overview` two of the traffic’s X-wings (8 calls) and their engines’ quads, where Task 16 drew a Sketchfab model beside the Falcon’s (4 calls, in that run alone of the lane’s) and no traffic, and one more basic-material draw of 80 triangles outside the scene’s root. The endless check’s `start` lists no parts, so its 110 is most likely the same kind of thing. The other poses weren’t run again (below).

### Frame times: `perf-probe`

`BASE=http://127.0.0.1:5192 QUALITY=mid node scripts/perf-probe.mjs fly` with `FLY=hoth` and `FLY=e:-13,-19:0:1` (Xieequu, Task 8’s planet), and `… universe`, against Task 16’s runs:

| journey | run | ready s | fps | p50 ms | worst 1 % ms | draws | ktris | programs | late pipelines |
| --- | --- | --: | --: | --: | --: | --: | --: | --: | --: |
| `fly`, Hoth | now | 32.8 | 1.1 | 930.8 | 1,532.3 | 170 | 496 | 24 | 3 |
| | Task 16’s end | 25.2 | 0.5 | 1,929.2 | 2,460.7 | 168 | 490 | 24 | 2 |
| | the branch’s start | 40.2 | 0.8 | 1,118.2 | 1,997.1 | 169 | 493 | 24 | 2 |
| `fly`, Xieequu | now | 17.7 | 0.8 | 1,226.7 | 1,504.2 | 68 | 246 | 17 | 4 |
| | Task 16’s end | 20.1 | 0.8 | 1,316.4 | 1,584.4 | 68 | 245 | 16 | 3 |
| `universe` | now | 139.9 | 0.4 | 2,243.3 | 3,051.9 | 90 | 481 | 184 | 0 |
| | Task 16’s end | 120.7 | 0.6 | 1,653.1 | 2,676.3 | 87 | 477 | 184 | 0 |
| | the branch’s start | 215.8 | 0.4 | 2,188.5 | 3,222.4 | 88 | 481 | 180 | 0 |

Hoth settles at 150 draws and 448 thousand triangles, where both earlier runs settled at 149 and 448; flown, it draws 170, between them. It links the same 24 programs: a named world makes no walker now (the second review), and the hidden one it made at Task 16 was never drawn, so never compiled. Xieequu draws the same 68 and links one program more, 17. The probe never steps out, so that fits the walker being readied as it is made, while hidden (the first review’s ninth finding), where at Task 16 its program came with the first step out; the probe counts programs, not their names. The universe draws within its spread and links the same 184. The frame times are software GL on a shared machine, a frame or two a second. Hoth’s and Xieequu’s are faster than Task 16’s, the universe’s slower, between Task 16’s end and the branch’s start: they say nothing got much slower, and no more.

### Where it differs from the task

- The fourteen baseline poses weren’t all run again: three were, one from each kind (the home view, a fandom world’s limb, a generated system wearing its maps). Set aside the ships, they are Task 16’s draw for draw, and nothing the reviews changed draws in the universe.

The numbers are in `gate-5b3b/numbers.json`.
