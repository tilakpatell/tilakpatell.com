# Endless universe, lane 4c: the first minute and saves

The lane’s numbers, task by task. Plan: `docs/superpowers/plans/2026-10-18-endless-universe-lane-4c-first-minute.md`. Spec: `docs/superpowers/specs/2026-10-18-endless-universe-design.md`, with the owner’s later `docs/superpowers/specs/2026-11-18-universe-neighbourhoods-design.md`.

## Where the lane starts

Taken on 2026-11-30 on `eu/lane-4c` at `7d3fb31e4` (the branch’s start, `ed6c9bf90`: main with lanes 4b and 5b, and this lane’s plan), before any code of this lane, in headless Chromium in software GL on the shared machine (lane 6b’s checks running beside it).

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --quality mid --frames 3 --poses "$BASE" --out lab/universe/before-4c/mid
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --quality mid --frames 3 --poses old-rim,above-core,expanse-system,expanse-station,in-nebula,veil-side --out lab/universe/before-4c/endless-mid
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --quality mid --frames 3 --poses station --draws --out lab/universe/before-4c/station-draws-<n>   (n = 1, 2, 3)
node scripts/health.mjs --only boundary-breaks,cycles
```

`$BASE` is the fourteen baseline poses. Every pose drew, none threw.

| pose | calls | triangles |
|---|---|---|
| `overview` | 97 | 489,802 |
| `falcon-sun` | 77 | 474,010 |
| `middleearth-limb` | 37 | 35,102 |
| `rickmorty` | 38 | 36,286 |
| `gaming` | 41 | 45,462 |
| `caribbean` | 37 | 27,156 |
| `middleearth` | 37 | 35,096 |
| `breakingbad` | 63 | 29,296 |
| `office` | 38 | 20,600 |
| `belt` | 52 | 428,782 |
| `maw` | 42 | 74,254 |
| `landing-middleearth` | 117 | 133,004 |
| `station` | 75 | 473,280 |
| `far-rim` | 39 | 40,584 |
| `old-rim` | 37 | 52,554 |
| `above-core` | 39 | 21,606 |
| `expanse-system` | 46 | 177,328 |
| `expanse-station` | 40 | 51,258 |
| `in-nebula` | 34 | 13,322 |
| `veil-side` | 33 | 13,266 |

`station`’s three `--draws` runs: 74, 73 and 74 calls (79, 78 and 79 in the draw lists, which count a few passes the report leaves out). Their lists differ in three rows only: `… / Mesh · MeshBasicMaterial` (5, 4, 4 calls), `Scene / Group / Mesh · MeshBasicMaterial` (1, 1, 2) and an engine’s plume, `Scene / Group / engines · ShaderMaterial` (18, 8, 18 triangles).

`belt`’s three `--draws` runs, taken later (`before/belt-draws-<n>.json`, below), with this task’s change put away: 44 calls each.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

The JSONs are in `before/` (`mid.json`, `endless-mid.json`, `station-draws-<n>.json`, `belt-draws-<n>.json`), with `overview`, `falcon-sun`, `belt`, `far-rim` and `station` as JPEG at 80.

Only `mid` was taken. The coordinator holds each task’s browser check to `--quality mid`, and the lane’s last task measures once: Task 12 takes its `low` before and its frame-time before (`perf-probe`, three runs a tier) at the branch’s start, whose tree differs from `7d3fb31e4` by this plan alone, beside its after on the same machine’s load.

## Task 1: the arrival’s giant in the core

Tempest, one hand-placed supergiant (lane 4a’s `giant` form), 5,500 across (101.8 planets) at `[-50000, -3500, -20000]`, 53,965 from home: `expanse/gen/arrivalGiant.js`’s `ARRIVAL_GIANT`, the one row of lane 4a’s `ARRIVAL_GARGANTUANS`. The shared universe’s core lists it at `E:0,0:w4`; a pocket universe’s core doesn’t. Its mesh is built only within 41,500 of its middle (`giantK`), so from anywhere within 12,000 of the sun it is the far layer’s discs.

The core’s generated content keeps off the line of sight from home to it: `arrivalClearings()`, 29 spheres from 6,400 out (radius 1,369) to 53,344 (radius 7,007), each half a radius on from the one before. Appended systems keep off them by their reach, the lattice by nine of a thing’s sizes and the lists by size and extent, as they keep off a gargantuan’s solid parts (`fullSector`’s `clearings`).

### What moved in the core

`appendSystems` throws all the core’s darts from one `rng`, so a dart the sight turns away moves every later system. Counted on the seeded core:

| | appended systems | where they were | lattice things | comets | fields | rigs | stations |
|---|---|---|---|---|---|---|---|
| the branch’s start | 113 | | 7,945 | 27 | 32 | 5 | 50 |
| with Tempest, no sight (`clearings: []`) | 113 | 113 | 7,941 | 27 | 32 | 5 | 50 |
| with Tempest and the sight | 113 | 32 | 7,927 | 25 | 32 | 5 | 50 |

Tempest alone moved no system (its keep, 7,500 round its middle, turned no dart away) and took four lattice things. The sight turned away one dart, system 32’s first: from `E:0,0:32` on, each system took the dart its predecessor had, so 81 systems are somewhere else under the same id, while 112 of the 113 places still hold a system. The sight took 18 more lattice things and two comets.

For the coordinator: a core system’s id now names another system from `:32` on. Lane 6b’s known-places table, which will name core systems, ships in the same deploy as this lane. Two saves on `main` already key the core by number, though:
- `tp-explore` keeps the core’s scanned systems as a bit by index (`record.js`’s `scanSystem`, `1 << i`). A pilot who scanned core systems from 32 on may find some marked scanned that they haven’t seen, and others to scan again.
- `tp-market` keeps what was sold at a station and the fields emptied, by id, for a couple of hours.
- A shared link to `/universe/E:0,0:<n>` (n 32 or more) or one of its planets now opens another system.

### Where it differs from the plan

- `holds.test.js`’s “keeps the core lighter” held every row of the core’s lists to the kinds that may sit there (`KINDS[kind].core`), the arrival’s empty list too. A giant may not (`catalogue.test.js` pins the core kinds), so it described lane 4a’s empty table as the one line in `gargantuans.test.js` did. It now holds every list but the arrival’s to those kinds, pins the arrival’s to exactly `ARRIVAL_GARGANTUANS`, and holds the arrival’s, as well as each `gargantuan` list, past 20,000 from home. The plan named only `gargantuans.test.js`’s line.
- The giant’s `light`, `[0.798, 0.301, -0.522]`, is 0.9999 long; the row takes it made unit, as it does `axis`.
- `arrivalClearings()` hands back spheres made once, as the module loads.
- The row’s arrays are frozen too: every core sector shares the one row.
- `arrivalGiant.test.js` adds a test that the shared core clears the sight by default and that `clearings: []` opens it (21 lattice things stood in the sight at the branch’s start). `weight.test.js` adds a case that the packages walk does see three.js where a file reaches it (`expanse/scene/near.js`).

### On the sky

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --quality mid --frames 3 --poses overview,falcon-sun,belt,far-rim,station --out lab/universe/after-4c-1/mid
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --quality mid --frames 3 --poses station --draws --out lab/universe/after-4c-1/station-draws-<n>   (n = 1, 2, 3)
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --quality mid --frames 3 --poses belt --draws --out lab/universe/after-4c-1/belt-draws-<n>   (and before-4c/, with the change stashed)
```

| pose | calls before | calls after | triangles before | triangles after |
|---|---|---|---|---|
| `overview` | 97 | 94 | 489,802 | 488,926 |
| `falcon-sun` | 77 | 76 | 474,010 | 473,918 |
| `belt` | 52 | 44 | 428,782 | 421,306 |
| `far-rim` | 39 | 39 | 40,584 | 40,580 |
| `station` | 75 | 74 | 473,280 | 473,200 |

No pose is higher. Tempest shows at `falcon-sun` (a pale disc at the top left, past the sun) and `belt` (left of the middle, behind the rocks), as the plan’s scratch run had it; not at `overview`, `far-rim` or `station`. The shots are in `after-4c-1/`, beside `before/`’s.

`station`’s three `--draws` runs after: 74, 74 and 74 calls (79 each in the lists). Every row of the six lists, before and after, is the same but the three that moved between the befores: `… / Mesh · MeshBasicMaterial` (5, 4, 4 before; 4, 4, 5 after), `Scene / Group / Mesh · MeshBasicMaterial` (1, 1, 2; 2, 2, 1) and the engine’s plume (18, 8, 18 triangles; 30, 10, 10). (The first after run, and `belt`’s second below, timed out waiting for the page on the loaded machine and were taken again.)

`belt` differed most, so it was run three times a side with `--draws`, the change put away (`git stash`) for the before: 44, 44 and 44 calls before (421,296 to 421,306 triangles) and 44, 44 and 44 after (421,298 to 421,306), the six lists the same row by row but the engine’s plume (8 to 18 triangles). The first before run’s 52 calls and 428,782 triangles were that run’s alone.

`overview` and `falcon-sun` are three and one call lower, inside the 2 to 16 calls lane 3 measured traffic and hunters moving by between runs, and weren’t run again.

Whether a far body’s disc gave way to the giant’s isn’t read by any check here: the report has no disc count. At `mid` the far layer holds 1,200 discs; Task 2’s pose test is where it is pinned.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

The same as the lane’s start.

## Task 2: the arrival’s parks, and what the camera sees from them

`arrival/parks.js`: where a first visit parks, made for the open part of the canvas the scene centres its view in (`scene.js`’s `measure`, `flight.js`’s `cover`), and what the chase camera sees from there (`arrivalShot`). The sun’s disc is 0.3 of the open part’s height (`fill`), its middle 0.66 of the way down (`low`); the ship is level and faces the sun, turned up to 20° round the sun-to-giant line and moved up to 8% nearer or further. `easeOut` moved to `lib/ease.js`, lent on by `lib/three/renderer.js` (its six importers unchanged), so `flight.js`, and with it the arrival’s pure half, reaches no three.js.

The open parts, and the ranges at every extreme of the jitter, a park made for either open part of its screen seen under each. Measured by `arrivalPark` and `arrivalShot`, the functions the test reads; shares are of the open part, y down:

| | desktop, 76 px bar (and a wide touch screen, panel put away) | wide touch screen, 412 px panel open | phone upright, sheet resting | phone upright, thumbs’ grid |
|---|---|---|---|---|
| open part | 1280 × 644 | 868 × 644 | 390 × 455 | 390 × 440 |
| the sun across | 0.28–0.33 | 0.28–0.33 | 0.27–0.33 | 0.28–0.34 |
| the sun’s middle down | 0.63–0.66 | 0.63–0.66 | 0.62–0.66 | 0.62–0.67 |
| the stations across | 0.35–0.64 | 0.27–0.71 | 0.15–0.83 | 0.15–0.83 |
| the stations down | 0.57–0.77 | 0.57–0.77 | 0.56–0.75 | 0.56–0.76 |
| the giant’s middle across | 0.43–0.58 | 0.39–0.61 | 0.26–0.74 | 0.26–0.74 |
| the giant’s middle down | 0.24 | 0.24 | 0.07–0.08 | 0.06 |
| the giant across | 0.37 | 0.37 | 0.60–0.61 | 0.62–0.63 |

The sun’s middle is on the nose’s line (0.50 across) in all of them.

| | desktop and wide touch screen | phone upright |
|---|---|---|
| `sep` (the line to the sun turned down from the giant’s) | 13.3° | 11.2°–11.3° |
| the park from the sun | 844–991 | 1,397–1,696 |
| the ship above the sun’s middle, as it looks down at it | 16.2°–17.0° (236–290 up) | 14.3°–15.1° (346–438 up) |
| the giant from the ship | 54,787–54,930 | 55,336–55,630 |
| the giant’s phase (its light to the ship) | 55.4°–55.6° | 55.4°–55.6° |

An open part under half the canvas’s height parks as for half: 1,506–1,768 from the sun, inside the home keep-out (8,000) and short of the sight’s first sphere (6,400 out). Every park is past the home system’s edge (332), clear of every solid by its reach and 14 more, out of the Maw’s pull, under the home system’s ceiling (1,400 there, the ship under 440 up), and its mesh unbuilt (`giantK`’s mesh 0: built only within 41,500 of the giant’s middle). Nothing generated in the seeded core, and no hand-made place past the home system, stands between any park and the giant’s disc. Of 400 arrivals from one seeded stream, fewer than one pair in a hundred is within 2 of another.

On a phone held upright the giant’s middle is in the open part’s top sixth and its disc is 0.6 of the open part’s height, so its top is past the bar: its place on screen is its own (3.7° under the disc, 54,000 away) and the chase camera’s 12° tilt, and no park can lower it.

The baseline pictures that show the giant, by the test’s rule (a pose’s eye sees its disc in a 1280 × 720 frame): `falcon-sun` and `belt`, as Task 1’s shots showed. The overview has no eye, and its shot doesn’t show it. No baseline pose or eye is within its mesh’s reach.

### Where it differs from the plan

- The test’s two desktop views are named for what they are: `desk` (no panel: a desktop flying with its panel over the map, and a wide touch screen with its panel put away) and `touch` (that touch screen with its 412 px panel open). The plan’s `desk` had the panel and its `wide` had none.
- `NAV.homeJammed` reads “Jumping home once you’ve shaken off the hunters”, not “…once you’re clear of the jammer”: hunters are what jam the jump in the glossary (`JAMMED`), and one thing has one word.
- `words.test.js` reads `ARRIVAL_WORDS` and `NAV` alone, as it reads the landing’s and the walk’s words: no retired word, curly quotes.
- `parks.test.js` also holds the park level and facing the sun on its nose’s line, the ship above the sun, under the home system’s ceiling and inside the edge, `ARRIVAL_FRAME` the desktop view, and each arrival’s distance within the jitter’s bounds.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## Task 4: where a new ship starts

`arrival/start.js`’s `startPlan({ sel, link, saved, shared, view, rand, places })` is the one question the spawn asks, pure and in Node: the page’s pick, then a link (beside a hand-made place, by `places.park` for a generated one with `travel` when its sector hasn’t come, `startAt`’s for the Maw or anything else, as today), then a save that is clear (`resume`, with `saved`, `place` and `settle` for a generated place), then the arrival (`arrivalAt(rand, view)`, its object on the plan), then `startAt` in a pocket universe. Nothing reads the save before its row, and nothing on screen changes until Task 6 wires it.

### Where it differs from the plan

- `startPlan` reads `saved` again through `readWhere` (inside a `try`), so anything that isn’t a save, a getter that throws included, is no save and gives the arrival; the test runs Review Focus 1’s list through it.
- A save that isn’t clear is parked off its hand-made place on the side the ship was (`parkFor(place, [x, z])`), only when that park is clear itself and the place isn’t a portal: the Maw’s park is in its pull, and a portal’s is its middle, which would send a returning pilot through to another sector. Both go to the arrival.
- `travel` is `places.missing(link)` on a generated place’s link alone, as the plan’s table has it; a hand-made link, the Maw and any other link carry none (today’s `missing` gives false for each).

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```
