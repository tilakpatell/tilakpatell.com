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

The core’s generated content keeps off the line of sight from home to it: `arrivalClearings()`, 29 spheres from 6,400 out (radius 1,369) to 53,344 (radius 7,007), each half a radius on from the one before. The lattice keeps off them by nine of a thing’s sizes and the lists by size and extent, as they keep off a gargantuan’s solid parts; an appended system keeps off each less its pad of 600, by its reach, and a comet keeps off them by its path (`fullSector`’s `clearings`, and below).

### What moved in the core

No system, station or list row moved, and of the lattice 21 slots went (below). The core’s appended systems are darted from one `rng`, so a dart turned away moves every system after it, and with them their stations, fields, comets and rigs; and a list’s rows are numbered in order, so a comet turned away renumbers every comet after it. The task’s first cut let the sight’s pad turn one dart away (system 32’s first, at `[-19509, -2239, -12349]`, 241 inside a sphere of radius 3,480 by its reach of 1,209), which moved 81 systems, 36 stations, 23 of the 32 fields, 4 of the 5 rigs and every comet under the same ids. The review held that no core system may move, so two things keep off the sight more exactly than the rest:

- An appended system keeps off each sphere less its pad (`bare`: the cone of the giant’s disc plus `widen`), by its reach. System 32 is 359 clear of it: 10.65° off Tempest’s middle seen from home, against the disc’s 5.85° and its own reach’s 2.99°, and at least 1.42° clear of the disc from every park.
- A comet keeps off the sight by its path, its size and tail on (`extras/systems.js`’s `pathClear`: 64 points even in eccentric anomaly, kept the most the comet moves between two of them further off), not by the sphere round its star that its whole ellipse fits in. System 32’s comet, `w30010`, goes 2,656 out: that sphere reaches 1,770 into the sight, while the comet comes no nearer than 442 to any sphere, pad and all, and stays at least 3.18° clear of the disc from every park. A gargantuan’s solid parts are kept off by the sphere, as before, so no other sector changes.

Counted on the seeded core:

| | appended systems | lattice things | stations | fields | comets | rigs |
|---|---|---|---|---|---|---|
| the branch’s start (`arrivals: [], clearings: []`) | 113 | 7,945 | 50 | 32 | 27 | 5 |
| with Tempest, no sight (`clearings: []`) | 113 | 7,941 | 50 | 32 | 27 | 5 |
| with Tempest and the sight | 113 | 7,924 | 50 | 32 | 27 | 5 |

Every system, station, field, comet and rig is the same row under the same id in all three; `arrivalGiant.test.js` holds the core’s against both of the others. Tempest’s own keep (7,500 round its middle for an appended system) turns no dart away. The core has no fleets or shipyards. The lattice lost 21 slots and gained none, and every slot it kept holds the same thing in the same place. All 21 stood in the sight at the branch’s start: Tempest’s solid part (5,775 round its middle, which the lattice keeps nine of a thing’s sizes off) takes four of them (`w2644`, `w2645`, `w2665` and `w3045`: an ice and three rocks) and the sight the other 17 (`w2646`, `w2647`, `w2666`, `w2667`, `w3026`, `w3028`, `w3046` to `w3048`, `w3066` to `w3068`, `w3448` to `w3450`, `w3468` and `w3471`: rocks, ice, a rogue and two beacons).

What’s still touched: a link to one of those 21 slots (`/universe/E:0,0:w2644` and the like) now opens nothing. None of them is a derelict or an outpost, the lattice kinds a pilot salvages, so no salvaged id in `tp-market` names one, and `tp-explore` keeps systems and list rows, never a lattice slot. No field went, so no note in `tp-market` of a field emptied (kept two hours) has lost its field.

### Where it differs from the plan

- `holds.test.js`’s “keeps the core lighter” held every row of the core’s lists to the kinds that may sit there (`KINDS[kind].core`), the arrival’s empty list too. A giant may not (`catalogue.test.js` pins the core kinds), so it described lane 4a’s empty table as the one line in `gargantuans.test.js` did. It now holds every list but the arrival’s to those kinds, pins the arrival’s to exactly `ARRIVAL_GARGANTUANS`, and holds the arrival’s, as well as each `gargantuan` list, past 20,000 from home. The plan named only `gargantuans.test.js`’s line.
- The giant’s `light`, `[0.798, 0.301, -0.522]`, is 0.9999 long; the row takes it made unit, as it does `axis`.
- `arrivalClearings()` hands back spheres made once, as the module loads.
- The row’s arrays are frozen too: every core sector shares the one row.
- `arrivalGiant.test.js` adds a test that the shared core clears the sight by default and that `clearings: []` opens it (21 lattice things stood in the sight at the branch’s start). `weight.test.js` adds a case that the packages walk does see three.js where a file reaches it (`expanse/scene/near.js`).
- The plan had the appended systems keep off the sight’s spheres whole, and said the core’s systems might move as a whole. The review held that none may: a system keeps off each sphere less its pad, and a comet keeps off the sight by its path (above). The pad, which the plan gave for a park up to 330 off the line, still holds the lattice and the other lists; for the systems and the comets, `parks.test.js`’s sight test measures from every park.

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

## Task 3: where you were, kept between visits

`arrival/where.js` reads and writes `tp-universe-where` through `rt.saves`: the sector, where in it to a hundredth, the heading, the place’s id and the time on the shared clock (`WHERE = { key: 'tp-universe-where', version: 1, every: 5, moved: 20, settle: 10, air: 1.25, maw: 20, far: 54000, sectors: 8000 }`). Nothing generated is kept, only ids. A sector past 8,000 each way (9.6 × 10^8 out, inside lane 2’s 10^9), a save inside 1.25 radii of a solid or within the Maw’s reach plus 20, junk, a bad wrapper and a store that throws all read as no save to resume; a bad place id is dropped and the position kept. Nothing writes it yet: Task 6 wires the scene. `where.js` reaches no generator file and no `three` or `react` (`places/weight.test.js`).

“Start over” forgets the key with the visit’s other ones, and `restartSite` now sends `tp:restart` (`RESTARTING`) before it forgets anything, since the reload’s `pagehide` would otherwise write the save straight back. `restart.test.js`’s three old `it`s are unchanged, and a fourth holds the order.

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

## The gate for PR 4c.1 (Tasks 1 to 4)

Run on 2026-11-30 at `f0b42957b`, in this checkout, on the shared machine (lane 6b’s checks running beside it from 05:55).

| check | outcome |
|---|---|
| `npm run lint` | clean |
| `npm test` | 2,031 files passed, 1 skipped; 22,198 tests passed, 8 skipped (452 s). The lane adds no skip. |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 37 s, 1.6 GB; the folder deleted and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: boundary-breaks 473 (475), cycles 5 (5), big-files 22 (22) |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

Every existing test of the restart, the saves, the gargantuans, the things and the flight passed in that run. `things/clear.test.js`, `ship.test.js` (its `STARTS` and `startAt`), `poses.test.js`, `runtime/saves.test.js` and `flight.test.js` are as they were at the lane’s start. Two existing tests changed, each for the arrival list it described as empty: `gargantuans.test.js`’s one line, as the plan says, and `holds.test.js`’s core-kinds test (Task 1’s deviation, above), which now pins that list to the one giant.

`scene.js` is 6,268 lines before and after: PR 4c.1 doesn’t touch it.

### Tempest on the sky

Task 1’s browser check stands. After its commit the drawn code changed only where `flight.js` takes `easeOut`: from `lib/ease.js` now, the same function, which `lib/three/renderer.js` lends on. The new words draw nothing until Task 6, and the restart event fires only on a restart. So Task 1’s numbers above are cited, not taken again: calls and triangles no higher at `overview`, `falcon-sun`, `belt`, `far-rim` and `station`, Tempest on the sky at `falcon-sun` and `belt` only. The sight is held in Node by `arrivalGiant.test.js`: no appended system (by its reach), lattice thing (by nine of its sizes) or list row (by size and extent) of the seeded core in any of the 29 spheres. The home keep-out (8,000) holds the rest. (That was at `f0b42957b`. After the review a system is held out of each sphere less its pad and a comet by its path: below.)

The frame-time runs below drew `falcon-sun` again at the tip, three times a side: Tempest is there (`gate-4c-1/falcon-sun-head.jpg`), at 76 calls and 473,922 to 473,930 triangles each time, against 81, 77 and 77 calls and 474,004 to 486,126 triangles at the lane’s start.

### Frame time

Task 1’s single runs (`after-4c-1/mid.json`) are slower than `before/mid.json` at every pose, `far-rim` (279.9 to 747.4 ms) as much as the poses that show the giant. The two are one run each, taken at different times on a machine another lane was loading, and `station`’s and `belt`’s three-run `--draws` runs differ far less (692.1 to 749.6 ms and 510.9 to 533.6 ms, the medians of each side’s three). So the gate measured it again, before and after on the same load: the lane’s start (`7d3fb31e4`, in a scratch worktree under `/dev/shm`, removed after) against `f0b42957b`, three runs a side, the order flipped each round.

```
CHROMIUM=… CHROME=… OUT=… QUALITY=mid node scripts/perf-probe.mjs universe   (1470 × 956 at 2)
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --quality mid --frames 3 --poses falcon-sun --out …
```

`perf-probe universe`, frame time p50 in ms. The after passes a phase when its median is at most the before’s median plus the larger of 2% and the before’s spread (the plan’s rule; `load` isn’t held):

| phase | before | median | spread | after | median | bound | holds |
|---|---|---|---|---|---|---|---|
| settle | 1,719.8, 1,432, 0 | 1,432 | 1,719.8 | 1,363.9, 1,419, 0 | 1,363.9 | 3,151.8 | yes |
| idle | 1,780.3, 1,323, 2,767.4 | 1,780.3 | 1,444.4 | 1,297.1, 1,371.7, 2,423.6 | 1,371.7 | 3,224.7 | yes |
| fly | 1,386, 1,443.2, 2,048.9 | 1,443.2 | 662.9 | 1,239.8, 1,413.1, 2,369 | 1,413.1 | 2,106.1 | yes |
| play | 1,406.1, 1,443.2, 2,084.7 | 1,443.2 | 678.6 | 1,251.1, 1,408.5, 2,331.9 | 1,408.5 | 2,121.8 | yes |

Every phase’s after median is below its before’s. (`settle` is 4 s at under a frame a second: the third round held one frame on each side, so no gap and a p50 of 0.) The map was ready in 134 to 186 s before and 136 to 188 s after; `play` drew 86 to 91 calls before and 87 to 89 after, 476 to 482 thousand triangles on both sides. No run stopped or threw.

`falcon-sun`, where Tempest is largest on the sky, `frameMsMedian` by round: 760.7 before and 664.9 after, 1,312.1 and 1,095.1, 899 and 1,094.4 (medians 899 and 1,094.4; the after is inside the before’s 899 plus its 551.4 spread). Faster after in two rounds of three: nothing measurable comes of the giant.

The reports are in `gate-4c-1/` (`perf-mid-<side>-<n>.json`, `falcon-sun-<side>-<n>.json`). This is `mid` only: Task 12 still measures once at the lane’s end, `low` too.

## After the review of PR 4c.1

The review of Tasks 1 to 4 left four findings, each fixed:

1. **No core system moves.** The sight’s pad had turned one of the core’s darts away and moved 81 systems and what follows them under the same ids. An appended system now keeps off each sphere less its pad, and a comet keeps off the sight by its path; nothing else changed, Tempest’s place and size and the sight’s spheres included. “What moved in the core”, above, has the counts and the 21 lattice slots that went. The other way the review offered, moving Tempest until no dart was turned away, needed it 5° or more off where it is (some 5,000 to one side), since system 32’s comet’s sphere reaches into the disc’s own cone; that would have moved the arrival’s whole composition.
2. **“What moved in the core”** is written again from what was measured after the fix.
3. **`fullSector`’s list of what the appended systems keep off** is `walls`, so it no longer shadows the module’s sector cache, `kept`.
4. **`WHERE` is frozen** (`Object.freeze`), as `ARRIVAL_VIEW`, `ARRIVAL_SIGHT` and `ARRIVAL_FRAME` are. Nothing writes to it: `start.js` imports none of it, and the two tests that do only read it.

The tests:

- `arrivalGiant.test.js` holds the core’s systems, stations, fields, comets, rigs, fleets and shipyards equal to the core’s with `clearings: []` and with `arrivals: [], clearings: []`. Its sight test holds each system out of each sphere less its pad, by its reach, and off the giant’s disc seen from home, the angle to it past the disc’s and its own reach’s; and a comet out of every sphere, pad and all, at 4,096 points along its path with its size, its tail and half the most it moves between two points on. Before, it held a system and a comet by the sphere each fits in.
- `parks.test.js`’s “sees the giant clear” measures a comet at 1,024 points along its path (each with its size, tail and half a step), not as the sphere round its star its ellipse fits in. Everything else it holds, every system by its reach among them, is as it was.
- `extras/systems.test.js` adds that a comet keeps off a clearing by its path and a gargantuan’s solid parts by its whole sphere; `where.test.js`, that `WHERE` is frozen.

### Tempest on the sky again

What the core holds near home changed (its systems back where they were at the branch’s start, and with them its lattice and `w30010`), so `falcon-sun` and `belt` were drawn again at `mid` with `--draws`, the fix against the branch’s tip (`1f51e0bf8`, the fix stashed), one run each, on the dev server on port 5194 (lane 6b’s checks running beside it):

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --url http://localhost:5194 --quality mid --frames 3 --poses falcon-sun,belt --draws --out lab/universe/review-4c-1/mid-draws   (and tip-draws, the fix stashed)
```

| pose | calls at the tip | calls after | triangles at the tip | triangles after |
|---|---|---|---|---|
| `falcon-sun` | 79 | 82 | 476,996 | 477,676 |
| `belt` | 44 | 44 | 421,302 | 421,302 |

`belt`’s two draw lists are the same row for row. `falcon-sun`’s differ in traffic alone, and the engine’s plume (10 and 12 triangles): an interceptor at the tip (2 calls, 2,994 triangles) and three TIEs after (12 calls, 5,616). Without them the two lists are 82 calls each, and 484,862 and 484,864 triangles. So nothing the fix moved is drawn, and no call or triangle comes of it. Tempest is on the sky at both, where Task 1’s shots had it: the pale disc at the top left past the sun at `falcon-sun`, left of the middle behind the rocks at `belt` (`review-4c-1/falcon-sun.jpg`, `belt.jpg`, beside the two reports).

The build (`npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir`) passed in 34 s; the folder is deleted and `public/github.json` put back.

## Task 5: traffic crossing the arrival

`arrival/parks.js`’s `arrivalLane(park, view = ARRIVAL_FRAME) → [p0, p1, p2] | null` lays the crossing for the view the park was made for. Its middle is on the line to the sun, 0.12 of the way there (`ARRIVAL_VIEW.lane.at`), raised half the sun’s radius as seen (`lift`), so it passes in front of the home system’s upper half. Its ends are level across the chase camera’s view, 1.1 of the open part’s half-width either side of the middle (`span`), out of sight past its sides, and its middle control point is pushed 10 along the nose. It is null within 2 of anything solid, the sun and the six stations among them.

`traffic.js` gains three calls, and lane 6b’s `chart` shows the crossing on the nav map with no code of this lane’s (a test holds it):

- `cross(pts, { kinds, speed, event = 'arrival' }) → id | null`: a column on the lane it’s given, at `speed` a second. With no `kinds` it flies three of the crew’s side’s ordinary ships with the side’s convoy escort third; with no side (no crew yet, or a ship of no side) four of every side’s, so it never waits on the crew. It takes a slot past the cap, as a convoy does.
- `progress(id) → 0 to 1 | null`: the group’s `t`, null once it has ended, flown its course or been cleared by a change of crew.
- `end(id) → boolean`: that group alone ended through the file’s own `end(g)`, its ships back in the pool.

`traffic.js` is 729 lines before and 764 after.

The lane and the column at every extreme of the jitter, from `arrivalLane` and `TYPES`’s lengths, each ship seen side-on at the depth of the lane’s middle (the scene’s pace, `6 × PACE`, is 3.6 a second):

| | desktop, 1280 × 644 open | wide touch screen, panel open, 868 × 644 | phone upright, sheet resting, 390 × 455 | phone upright, thumbs’ grid, 390 × 440 |
|---|---|---|---|---|
| the lane’s middle, in front of the camera | 100–118 | 100–118 | 166–196 | 172–202 |
| the lane’s length | 120–141 | 82–96 | 53–62 | 55–64 |
| across it at 3.6 a second | 33–39 s | 23–27 s | 15–17 s | 15–18 s |
| Star Wars: freighter, transport, corvette (px) | 7.0–8.2, 18–21, 32–38 | the same | 4.9–5.8, 12.7–14.9, 22.6–26.5 | 4.8–5.6, 12.3–14.4, 21.8–25.7 |
| Rick and Morty: saucer, hauler, gearship (px) | 4.5–5.3, 9.0–10.6, 12.0–14.1 | the same | 3.2–3.7, 6.3–7.5, 8.5–9.9 | 3.1–3.6, 6.1–7.2, 8.2–9.6 |
| Albuquerque: Pollos truck, Madrigal freighter (px) | 5.0–5.9, 16.0–18.9 | the same | 3.5–4.1, 11.3–13.3 | 3.4–4.0, 10.9–12.8 |
| the escort: an X-wing, a patrol (px) | 3.6–4.2, 3.4–4.0 | the same | 2.5–3.0, 2.4–2.8 | 2.5–2.9, 2.3–2.7 |

Before and after the lane the column flies `spawn`’s own straight runs, as a convoy does: 36 in from further out of sight and 36 on (10 s each at 3.6). So its tail, at most 17 behind its lead (three corvettes ahead of it, with no side), is out of sight before the group ends, and the lead comes into view about 10 s after the crossing is asked for (Task 6 asks at 1 s). The whole flight is 35 s on a phone to 59 s on a desktop. `progress` is over that whole flight; with both runs clear, 0.5 is the lane’s middle, which the test holds.

### Where it differs from the plan

- `ARRIVAL_VIEW.lane.at` is 0.12, not 0.2. At 0.2 a desktop’s lane was 200 to 235 long, 55 to 65 s across, past the plan’s own 40 to 160 (10 to 45 s), and its freighters 4 to 5 px. The test holds for `at` between 0.092 (a phone’s shortest lane is 40) and 0.135 (a desktop’s longest is 160); 0.12 has room both ways.
- The new `describe` is in a new `traffic.cross.test.js`, as lane 6b’s `traffic.chart.test.js` is, not in `traffic.test.js`, which is 792 lines and would pass 800.
- `cross` keeps `spawn`’s runs in and out, so `progress` is the group’s `t` over its whole flight, not over the lane alone; the escort is third of the four.
- `parks.test.js`’s new `it` also holds the whole lane nearer the camera than the sun and every station, its ends at a height inside the open part, its middle control point 10 along the nose, no lane through the sun, and a desktop’s lane before the canvas is measured. It reads the camera from its own frame, checked against `arrivalShot` on the sun.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## Task 6: the scene’s first minute, and its saves

`arrival/firstMinute.js`’s `createFirstMinute(deps)` is the scene’s side of the arrival and the saves, in Node beside its tests: `{ start({ sel, link }), started(ship), update(dt, state), heard(e), straightIn(), portalDue(state), save(reason), debug: { plan(), arrival(), saved(), lane(), line(), offset(), save(reason) }, dispose() }`, with `FIRST = { line: 6, cross: 1, crossBy: 20, name: 60 }`.

- **The start.** `start` hands the spawn `startPlan`’s ship (a pick, a link, where you left off, the arrival, `startAt`), reading the save only in the shared universe and only with no pick or link. `started` makes the plan’s follow-ups: lane 3’s jump to a link’s place once its sector lands and lane 4b’s gentle minute when there’s no link, both moved in unchanged, and for the arrival the line, the crossing and the giant’s naming, none of them while Rick’s portal is pending.
- **The park made again.** A page that knows its ship as it loads spawns before the runtime’s first resize, at 1 × 1, so the park is `ARRIVAL_FRAME`’s, a desktop’s. On the first update with the canvas measured (after that resize, before the first frame is shown) the arrival’s park is made again for that view with the same two draws, which `arrivalAt` now carries (`turn` and `near`), unless the stick’s been taken, a pose is held, Rick’s portal is pending or the ship has left its park. Never again after that update.
- **The line** waits for the canvas to be shown (its box’s `data-gl` is `'on'`) and shows for 6 s of the wall’s from then: in software the canvas is held behind the loading veil a minute or more after the spawn. Not at a held pose.
- **Tempest** is marked as named once `places.resolve('E:0,0:w4')` answers, tried each update for 60 s of the scene’s clock.
- **The crossing** is asked for from 1 s of the scene’s clock past the spawn, and again on any update when none of it flies, until 20 s, until it has been seen halfway across, until the stick’s been taken, or until the ship is 200 from its park. At a held pose a crossing still flying is ended (`traffic.end`), and none starts after.
- **A resume by a generated place** asks for its sector at the start, then within 10 s of the scene’s clock: a planet or a moon puts the pilot’s offset back on it where it is now (`'moved'`), a place that stays put leaves the ship exactly where it was (`'kept'`), and a generated body that has come onto the spot has the ship parked off it (`'parked'`).
- **The saves:** on the cadence (5 s of the wall’s and 20 units, or a change of place), at once on a place arrived or docked at, as the page goes (`pagehide`, `visibilitychange` hidden) and as the scene goes; never held, diving, on foot, crashing, jumping, frozen, in a solid’s air or the Maw’s pull, in a pocket universe, or once `RESTARTING` has been heard. The dive’s hand-over writes the last ship that passed those guards, with the planet as its place.
- **The cockpit’s portal arrival** moved in from `scene.js`: taken as the first minute is made (no wall clock then: its 12 s are stamped on the first update or `portalDue`), and again on `tp:arrive`, which asks for a frame.

`scene.js` is wiring only: 6,248 lines before and 6,228 after (the plan’s count), the import, the creation, the spawn’s seven lines, `first.update`, `first.heard`, `!first.straightIn()` on the first frame’s camera, `first.portalDue` in `fly()`, `first.dispose()`, and `first` and `start` on the dev hooks; the portal arrival, its listeners and the `takeArrival` import went, and `isGoal` and `startAt` left the `./ship` import. The first minute is made on the line after lane 4b’s `const events`, where `state`, `size`, `wall`, `emit` and `travel` are still to come, so every one of them is a thunk and making it calls none (a test throws a `ReferenceError` from each until it’s let through).

### Where it differs from the plan

- A resume by a generated place writes nothing until it has settled or its 10 s have passed: written before, the save would have the ship where it was left with the shared clock’s time now, and a pilot whose page went before the sector came would lose their offset from a planet.
- The settle stops too once a trip or a jump has begun or something else has moved the ship 50 or more (a teleport, the autopilot): a pilot who picks a place in the first seconds after a resume isn’t moved under the trip when the sector lands.
- `parks.js` exports `isMeasured(view)`, the rule its parks already read a view by, so the first minute knows a measured canvas as the parks do.
- A dock’s or an arrival’s write keeps the place the event names (a station, rather than the system round it).
- The `portal` step (`scripts/lib/endless-first.mjs`) also shoots the route’s own page as `arrival-first.jpg` while it’s still at the arrival it started at, before it parks it; the step takes the route’s `page` for that. The endless check’s header names the step on one line more: 745 lines before, 748 after.

### Before and after, in the browser

The befores for PR group 4c.2 were taken at `mid` on this branch at `697f8b9bf` (Task 5 drew nothing: `traffic.cross` had no caller), in a scratch worktree under `/dev/shm` served on port 5194 (removed after), before any of this task’s code: a fresh visitor with the Falcon opening `#/universe` at 1280 × 720 and at 390 × 844 with touch, shot once the canvas was shown and the scene’s clock had run 4 s (a lab script, not committed), and `universe-check --quality mid --frames 3 --poses overview,falcon-sun` for Task 7 to compare with. The afters are the same script and the endless check, on this checkout’s tree, on the lab server (`npx vite --config lab/4c/vite.lab.config.mjs --port 5194 --strictPort`), between 15:43 and 15:55 with another lane’s checks beside them (load 6 to 9).

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --only start,portal --shots lab/universe/after-4c-6
```

Exit 0, no console or page errors:

```
start     {"at":[867,288,367],"start":"arrival","sector":"E:0,0","loaded":27,"built":[],"workMs":1.3,"discs":215,"calls":94,"tris":518633,"around":{"count":6,"nearest":853.5787813888912},"pops":{"count":0,"px":0},"map":"ok"}
arrival   shot at the arrival, as the route started (arrival-first.jpg)
portal    the cruiser out in Rick’s dimension at 1372,298,-61725, 105 s of the wall’s from the page’s start; no line, no crossing
ok
```

The `start` row reads `arrival`: 985 from the sun and 288 above it, inside a desktop’s range (844 to 991 off, 236 to 290 up). Rick’s cruiser, launched with the portal’s sector in the session ten minutes fresh, came out in his dimension as soon as it flew, with no line and no crossing all the while, the first minute made as the scene was (`portal.jpg`). The first look:

| | before (`before-4c-2/`) | after (`after-4c-6/`) |
|---|---|---|
| desktop, 1280 × 720 | `startAt`’s, 333 from home: the sun filling the frame | the arrival 852 off: the home system low in the frame, the stations round the sun, Tempest above and behind it; the line noted from the first shown frame (`first.line()` from 83.0 to 89.0 s of the wall’s), the crossing flying (`lane` 2) |
| phone, 390 × 844, sheet resting | the sun filling the open part | the park made again for the measured phone: 1,428 off (a phone’s range is 1,397 to 1,696; a desktop’s park would be under 991), the sun low in the open part above the sheet, the stations whole across it, Tempest above; the line and the crossing as on the desktop |

The scene’s own `state.rect` at the phone’s shot is the open part `parks.test.js`’s `phone` view is (390 × 455 under the 68 px bar). The line isn’t in the shots: each was taken once the scene’s clock had run 4 s, a minute or more of the wall’s in software, after its 6 s.

The endless check is 745 lines before and 748 after (the import, the step and one line of its header); `read()`’s row has `start`.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## Task 7: the arrival as a pose

`poses.js` gains a table of its own, `FIRST_POSES = { arrival: { first: true } }`, with `FIRST_POSE_NAMES`, beside `ENDLESS_POSES`; `POSE_NAMES` (sixteen) and `ENDLESS_POSE_NAMES` are as they were. `poseFor('arrival')` is `{ name, arrival: true, at, heading, eye, look }`, made when asked (nothing at import) from `arrivalPark({ view: ARRIVAL_FRAME })`, with no turn and `near` 1: a desktop’s park, as `universe-check` runs at 1280 × 720. The ship is at 814.3, 268.7, 325.7, 917.3 from the sun, heading 1.1903. The eye is `CHASE.dist` (1.1) back along the view, which looks `CHASE.tilt` (0.21) down along the nose, and the look is 40 on along it, so `holdPose` frames it as the chase camera does at rest.

Projected from that eye at 1280 × 720 with `ARRIVAL_FRAME`’s lens shift, the sun’s middle is 0.5 across the open part and 0.6598 down it, and the giant’s 0.5 across and 0.2400 down. `arrivalShot` has 0.6600 and 0.2400: the camera’s real place, 1.1 behind, moves nothing a visitor could see. The test holds the sun, the giant and the six stations within 2% of the open part, the eye’s distance, the tilt and the nose, and that the pose is in neither pinned list.

`universe-check.mjs` takes `arrival` when it’s named (`FIRST = ['arrival']`, beside `ENDLESS` and `NEBULA_POSES`), never in the default fourteen. Every pose’s record gains `crossing`, the arrival’s crossing group still flying (`__universeDebug.first.lane()`), read after the timed frames; a pose with one fails, naming it. It is 339 lines before and 348 after.

### Measured

At `mid`, on the lab server on port 5194 (another lane’s tests running beside it, load 8), with `--draws` so traffic could be set aside:

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --url http://localhost:5194 --quality mid --frames 3 --poses arrival,overview,falcon-sun --draws --out lab/universe/after-4c-7/mid
```

Exit 0, no page errors, `crossing: null` at all three.

| pose | calls | triangles | `frameMsMedian` |
|---|---|---|---|
| `arrival` | 94 | 518,605 | 1,767.6 |
| `overview` | 100 | 524,497 | 1,246.6 |
| `falcon-sun` | 75 | 503,659 | 1,330.8 |

The shot (`after-4c-7/arrival.jpg`) has the home system low in the frame, the six stations round the sun on their ring, the belt round them and the Falcon over the sun’s top, with Tempest’s pale disc above and behind. No column crosses it: the page had been at the arrival a minute or more, its crossing flying, and the hold ended it. The two TIEs in its draw list are the home system’s own traffic.

`overview` and `falcon-sun` aren’t equal to Task 1’s or the review’s numbers, nor to `before-4c-2/` (92 and 78 calls, 518,581 and 504,453 triangles): Task 1’s and the review’s were taken before lane 6b came on, and `before-4c-2/` has no draw lists. So both poses were run once more at `4f88ff3b6` (lanes 4b, 5b and 6b in, PR 4c.2 not), in a scratch worktree under `/dev/shm` served on port 5195 and removed after, by this checkout’s `universe-check` (at that tree there’s no first minute, so `crossing` is null), at load 4.5:

| pose | `4f88ff3b6` | after | the lists without ships, `4f88ff3b6` | after |
|---|---|---|---|---|
| `overview` | 95 calls, 521,499 | 100 calls, 524,497 | 95, 529,182 | 96, 529,262 |
| `falcon-sun` | 74 calls, 503,585 | 75 calls, 503,659 | 78, 514,427 | 79, 514,507 |

The ships are traffic’s (a transport at `overview`, one before and two after) and the engines’ plume. What differs without them is one row at both poses, `Group / Group / Group / Group / Group / Mesh · MeshBasicMaterial`, 4 calls and 7,600 triangles before and 5 and 7,680 after: the row that varied between three runs of the one tree at the lane’s start (`station`, 5, 4 and 4 calls) and that the review’s two `falcon-sun` runs drew at 5. Set aside too, the two sides’ lists are the same row for row: 91 calls and 521,582 triangles at `overview`, 74 and 506,827 at `falcon-sun`. So starting every pose’s page at the arrival, and ending its crossing as the pose is held, draws nothing at a baseline pose. (`overview`’s renderer holds 4 more geometries and 2 more textures after: models the crossing loaded, back in traffic’s pool once it ended.)

The frame time is over the plan’s first look. The bound was 1.15 times the median of the six planet poses’ `frameMsMedian` at the lane’s start (`before/mid.json`: 383.9 to 905.8, median 550.3, so 632.8 ms); the arrival’s is 1,767.6. That bound was set when the arrival was a world’s day side; it is the home system now, whose poses were 1,190.8 (`falcon-sun`) and 1,456.9 (`overview`) in that run, and the arrival draws what they draw (94 calls, 518,605 triangles, the sun, its rays, the belt and the stations). In this run it is 1.33 times `falcon-sun`’s and 1.42 times `overview`’s, three frames each under load 8. Task 12 measures it in the same hour as the planet poses and the home system’s, which is the one that counts.

The shots and both reports are in `after-4c-7/` (`arrival.jpg`, `overview.jpg`, `falcon-sun.jpg`, `mid.json`; `base-mid.json` is `4f88ff3b6`’s).

### Where it differs from the plan

- The run took `--draws` and the lab server, and the compare was with `4f88ff3b6` at once, since Task 1’s and the review’s numbers are from before lane 6b and `before-4c-2/` has no draw lists; one run a side, the one row left being one known to vary between runs of the same tree.
- The test also holds the six stations within 2%, the eye’s distance and tilt, and that `poseFor('arrival')` is the same each time.
- `poseFor('arrival')` also says `arrival: true`, as the endless poses say their `system` or `station`; `holdPose` reads none of it.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## Task 8: the flat map shows the saved ship

`FlatMap.jsx` is the map when 3D is off, fails or is lost: `FlatMap({ selected, onSelect, saves = localSaves(), shared = true })` reads `readSaved(saves)` once, as it’s made (a `useState` initialiser), and renders lane 6a’s `<MiniMap … interactive ship={…} />` with `shipOfWhere(…)`, or no ship with no save, one `readWhere` won’t take or a store that throws. `localSaves` comes from `runtime/local.js` itself. Far out, `MiniMap`’s `placeShip` pins the ship to the map’s edge (`data-edge`), its nose on its heading. The chart’s tools are as they were; Home’s teaser (`MiniMap kind="fandom"`) is untouched and shows no ship.

`UniverseMap.jsx`’s flat branch renders `<FlatMap selected={selected} onSelect={onSelect} shared={!pocket} />` in place of the `MiniMap`, and imports `FlatMap` in place of it (454 lines before and after). `places/weight.test.js`’s “the saved position reaches no generator” `it.each` gains `FlatMap.jsx`, so reading the save brings no generator into the flat map.

`FlatMap.test.jsx` (`renderToStaticMarkup`, a counting store under `createSaves`) holds a save at `[1, 2, 3]` from home drawn without `data-edge`, one 80 sectors out (9.6 million) with it, no ship with no save, a broken one, a sector past `WHERE.sectors`, a string or a store that throws, the save read once, and none read in a pocket universe.

### In the browser

`navmap-check.mjs`’s `minimap` mode gains a context of its own after its two shots (`12`, `13`, as they were, in a context with no save, which now also checks the flat map shows no ship): `tp-3d` off and `tp-universe-where` set to `{"v":1,"data":{"sector":[80,0,0],"at":[10,0,0],"heading":0,"place":null,"t":1}}`, it opens `#/universe`, waits for `.universe-flat .minimap-ship[data-edge]` and shoots `26-minimap-saved-ship.jpg` with the check’s `jpg`. It is 468 lines before and 483 after.

```
OUT=docs/superpowers/evidence/endless-universe-lane-4c/navmap BASE=http://localhost:5194 node scripts/navmap-check.mjs minimap
```

On the lab server (port 5194, stopped after), exit 0:

```
ok   with no ship left anywhere, the flat map shows none
ok   the flat map has the wonders and the Curve’s worlds (true,true,true)
ok   and no orbit rings that match nothing
ok   + zooms the flat map (universe → neighbourhood)
ok   Home’s teaser map is there
ok   the teaser keeps to the worlds ()
ok   a ship left 9.6 million out is on the flat map, pinned to its edge
no page errors
all ok
```

The shot (`navmap/26-minimap-saved-ship.jpg`) has the ship on the flat map’s east edge, level with home, nose up (heading 0 is −z); `12-minimap-flat.png` and `13-minimap-teaser.png` beside it are the mode’s two shots from the same run.

### Where it differs from the plan

- `FlatMap` takes `shared` too, and reads nothing in a pocket universe (the Review Focus’s fifth point, and finding 6: the save is the shared universe’s, and a pocket’s ship starts where `startAt` puts it); so `UniverseMap` takes `pocket` (in the line of its props, 0 lines), and the page hands it `pocket={pocket.pocket}` beside `universe` (`Universe.jsx` 717 lines before, 718 after), since nothing the flat map may import knows the shared universe’s seed.
- `UniverseMap.jsx`’s header names `FlatMap.jsx` where it said “the flat MiniMap”, in the same line.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## Task 9: one press for Home

`chart/home.js`’s `homeOffer({ ship, canFly, hyper, asked })` is the rule, pure: `{ show, label, title, disabled, go }`. It shows for a ship that can fly (not on foot, not crashed: the nav map’s `canFly`) and is far from home (`farFromHome`: past `WHERE.far`, 54,000, the Core’s edge, and not in the Curve, whose way home is its portal). Not pressed, it reads “Fly home”, titled “Jump back to the home system”, enabled whatever the jump is doing: the press is what waits. Pressed with the jump ready, `go`. Pressed while it charges, “Jumping home in N s” (`Math.ceil` of the wait), disabled; while hunters jam it, “Jumping home once you’ve shaken off the hunters”, disabled; `go` the moment it’s ready.

`chart/HomeOffer.jsx`’s `HomeOffer({ ship, canFly, hyper, onHome })` draws it as the house `.btn` (`btn btn-ghost navmap-home`, with Tailwind’s utilities to fill the panel’s width and wrap; no rule of its own). A press reads the rule as pressed: with `go`, it calls `onHome()` inside the press, so the jump can sound; else it holds the press (`useState`), and an effect calls `onHome()` once `go` and lets the press go. A map closed, or an offer gone (on foot, a crash, near home), drops a waiting press.

`NavMap.jsx` renders `<HomeOffer ship={now.ship} canFly={canFly} hyper={hyper} onHome={() => onTravel('home', 'hyper', { keep: true })} />` in its status block’s flying branch, under the jump’s line (491 lines before, 493 after). The trip is lane 3’s, to the Home station, by the jump, from any distance: a hand-made place is always one jump (`explore/route.js`). The page’s `travel` takes `keep` and leaves the drive picked as it was (`if (!keep) setDrive(d)`), and NavMap’s `onTravel` hands it on (`(id, d, o) => travel(id, d, o)`); NavMap’s other calls pass no third argument, so they set the drive as before (`Universe.jsx` 718 lines before and after). `scene.js` isn’t touched (6,228).

`home.test.js` holds a ship 9.6 million out shown, its words, `go` pressed with the jump ready, the charge’s count (“Jumping home in 4 s” at 3.2 s) and `go` once ready, “Fly home” enabled while charging unpressed, the jammed line, a ship at Marvel shown, and none at home, 50,000 above it, in the Curve, with no ship or with `canFly` false. `HomeOffer.test.jsx` (`renderToStaticMarkup`) holds one `button.btn.navmap-home` in the glossary’s words with no `disabled` or `aria-disabled`, and nothing for a ship that can’t fly or is near home. `places/weight.test.js`’s `LOADS_NAV` still holds `NavMap.jsx` off the generator, now through `chart/home.js` and `arrival/where.js`.

### In the browser

`navmap-check.mjs`’s `far` mode goes on after its pinned-ship shot (`16-far-ship-pinned`), the ship 250,000 out: it picks cruise, sets `__universeDebug.state.hyperAt` a minute on (the jump charging, on the scene’s own `wall()`), starts a log in the page (every 50 ms: the jump to `home` seen, and whether the autopilot set off for `home` before it), presses `.navmap-home`, and reads its words as it finds it `aria-disabled`, in one go. It shoots the side panel’s top by its box (`27-home-waiting.png`), waits (120 s at most) for `__universe().at === 'home'`, checks the log, that the nav map is gone, shoots `27-home-from-far.jpg`, opens the map again and reads the drive picked and that there’s no Home to press at home. It is 483 lines before and 520 after.

```
OUT=docs/superpowers/evidence/endless-universe-lane-4c/navmap BASE=http://localhost:5194 QUALITY=mid node scripts/navmap-check.mjs far
```

On the lab server (port 5194, stopped after), at load 7 to 14 with another lane’s checks beside it, exit 0:

```
ok   the ship is on the chart, far out ({"drawn":true,"inside":true,"edge":false,"readout":"Sector 2, 0, 0 · 3,800 ship-lengths above the disc"})
ok   its sector, two and more out (Sector 2, 0, 0 · 3,800 ship-lengths above the disc)
ok   dragged away, the ship is pinned to the chart’s rim ({"drawn":true,"inside":true,"edge":true,"readout":"Sector 2, 0, 0 · 3,800 ship-lengths above the disc"})
ok   pressed while the jump charges, Home waits and says so (Jumping home in 56 s)
ok   then it jumps home, never at super speed ({"jumped":true,"super":false})
ok   the nav map closed as the ship went
ok   the drive is still cruise, and at home there’s no Home to press ({"drive":"cruise","offer":false})
no page errors
all ok
```

`27-home-waiting.png` has the ship’s status (613,400 ship-lengths from Invincible, held by a generated faction), “Jump: charging, 44 s”, the button under it reading “Jumping home in 44 s” and dimmed, and Cruise still picked. `27-home-from-far.jpg` has the Falcon parked under the Home station, the panel on Home’s card, as the site’s jump fades. `14-far-ship.png` and `16-far-ship-pinned.png` are the mode’s two shots before it, from the same run.

The run was the fourth: the first passed with the charge pushed 10 s on (“Jumping home in 6 s”); the second, under more load, found the button waiting and read its words a moment later, after the charge had ended and the press had gone, and failed; so the words are read in the same call that finds it waiting, and the charge is pushed on far enough to shoot it too. The third’s element shot of `.navmap-status` came out as the page under the map, so the fourth shoots the panel by its box.

### Where it differs from the plan

- While a press waits, the button is `aria-disabled`, not `disabled`, so the focus stays on it in the dialog (`ChartTools`’ way); `homeOffer`’s `disabled` is what it reads, and the check looks for `aria-disabled="true"`.
- `go` needs `show` too, and a waiting press is dropped once the offer goes (on foot, a crash, near home) as well as when the map closes.
- The button is `btn btn-ghost` with Tailwind’s `w-full`, `whitespace-normal`, `h-auto`, `py-2`, `mt-2`, `leading-snug` and `aria-disabled:` utilities, since the house `.btn` doesn’t wrap and the jammed line is wider than the 320 px panel; no CSS rule is written.
- The check pushes the charge a minute on rather than starting it now, logs the trip in the page from before the press, reads the drive by opening the map again (its radio is in the map, which has closed), checks there’s no Home at home, and adds the `27-home-waiting.png` shot.
- `Universe.jsx` is 718 lines before and after (the plan’s 717 was before Task 8’s line).

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## The gate for PR 4c.2 (Tasks 5 to 9)

Run on 2026-11-30 at `ebb2714e5`, in this checkout, from 17:23 to 19:13, on the shared machine with another lane’s tests and checks beside it (a load of 4 to 9).

| check | outcome |
|---|---|
| `npm run lint` | clean |
| `npm test` | 2,050 files: 2,047 passed, 1 skipped, 2 failed; 22,392 tests passed, 8 skipped, 2 failed (509 s). Both failures were the 5 s timeout under load: `src/imports.test.js`’s “names its extension where it must” (5,738 ms) and `scripts/health/art-mix.test.mjs`’s “measures the site in the health table’s shape” (5,816 ms). Run alone, both files passed, 5 tests of 5 in 3.4 s. So 2,049 files and 22,394 tests passed; 8 skipped, as at PR 4c.1’s gate. The group adds no skip, and its only removed test lines are five import lines that now import more. |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 36.5 s, 1.6 GB; the folder deleted and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: boundary-breaks 473 (475), cycles 5 (5), big-files 22 (22) |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

`scene.js` is 6,248 lines at `4f88ff3b6` and at PR 4c.1’s end, and 6,228 at the tip: 20 fewer, all in Task 6. The other files the group touches: `traffic.js` 729 to 764, `NavMap.jsx` 491 to 493, `UniverseMap.jsx` 454 to 454, `Universe.jsx` 717 to 718, `universe-endless-check.mjs` 745 to 748, `navmap-check.mjs` 468 to 520, `universe-check.mjs` 339 to 348. The largest new file is `firstMinute.test.js`, 716 lines.

### The first minute, a resume, Start over, Home and the links, in the browser

A lab script (`lab/4c/gate-4c2.mjs`, not committed) on the lab server (port 5194, stopped after), at `mid`, 1280 × 720, a fresh context each, as a fresh visitor with the Falcon. It times the canvas shown (the box’s `data-gl`) and the HUD’s prompt by mutation, in the task that changed them, and the frames by `requestAnimationFrame`. Every check passed, with no page errors. The reports are `gate-4c-2/first.json` and `cases.json`.

**A first visit** (no save, no link) starts at the arrival, 876 from the sun (`first-visit.jpg`: the home system low in the frame, the stations round the sun, Tempest above, the Falcon over the sun).

- **The line.** The canvas was shown at 116.770 s of the wall’s, and the line, “The home system: my pages round the sun, with Tempest rising behind them”, was noted 0.016 s later, on the update in the same frame. Its 6 s run from then to 122.787 s. The HUD’s prompt is placed before the first minute’s update in a frame, so the line reached it on the next frame (119.022 s). It left on the first frame past its 6 s (124.432 s). It was in the prompt for 5.41 s, painted in 3 frames of about 2 s each.
- **The crossing** first flew at 1.016 s of the scene’s clock past the spawn, and the update before it was at 0.916 s. It flew as group 2, four ships at `t` 0.002.
- **Tempest** was in the known table as `named` at 0.32 s of the scene’s clock (127.3 s of the wall’s), once the core’s sector was at hand.

**A returning pilot.** A save at `[3000, 400, 3000]` in sector `[0, 0, 0]`, heading 0.5, resumed there exactly (`resume`, 0.00 off, `resume.jpg`), with “Back where you left off” and no crossing. Teleported 300 on, the save was written there 5.2 s of the wall’s later. On the nav map, 40,112 from home (inside 54,000) there was no Home, and 60,075 from home (past it) “Fly home” was offered. Then Start over, pressed on the panel: after its reload no save was left, read as the new page’s first script ran and again after it loaded. Opened again, `#/universe` started at the arrival, 857 from the sun, with no save.

**Links over a save.** Each was opened with a save 9.6 million out (`[80, 0, 0]`):

| link | started as | where |
|---|---|---|
| `/universe/marvel` (a pick) | `sel` | `[180859, 600, -149512]`, by Marvel at `[180800, 600, -149600]` |
| `/universe/aurelia` (a wonder) | `link` | `[-13262, 135, -16834]`, by Aurelia at `[-13380, 135, -17010]` |
| `/universe/E:1,0:0:0` (a take-off’s, lane 5b) | `link`, with `travel` | `startAt`’s (333 from home) while its sector hadn’t come, then the jump: at `E:1,0:0:0` (Lithialsur, round Ledex) once it landed, `[130425, 401, -4020]` (`link-E-1-0-0-0.jpg`) |

None started at the save.

**The flat map’s ship.** `OUT=… BASE=http://localhost:5194 node scripts/navmap-check.mjs minimap`, again at the tip, since Task 9 touched the page after Task 8 ran it: `all ok`, no page errors. A ship left 9.6 million out is on the flat map, pinned to its edge, and with no save there’s none.

**Cited, not run again.** Nothing those checks ran through has changed since they ran.

- Home from far out (Task 9’s `far` run, at this tip): it waits for the jump, says so, jumps home and keeps the drive.
- Rick’s cruiser out of the cockpit’s portal (Task 6’s `portal` step): the arrival gives way.

The script’s first run had two misses of its own and one page error of its own, and none was the site’s. Its poll was held up by the long frames, so it saw the canvas shown 2.1 s after the line was noted. It held a link to a generated place beside that place at the spawn, when its sector hadn’t come. And its init script read `localStorage` on `about:blank`. The script now times by mutation, checks the link by its plan’s `travel` and skips `about:blank`; the numbers above are the runs after that.

### The baseline poses at `mid`

From Task 6 every pose’s page starts at the arrival, so all fourteen were measured, with `arrival`, at the tip:

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --url http://localhost:5194 --quality mid --frames 3 --poses arrival,$BASE --draws --out lab/universe/gate-4c-2/mid
```

Then the fourteen at `4f88ff3b6` (lanes 4b, 5b and 6b in, PR 4c.2 not), in a scratch worktree under `/dev/shm` (removed after) served on port 5195, by this checkout’s `universe-check`. Exit 0 on both sides, no page errors, and `crossing: null` at every pose of the tip’s. The “set aside” columns are the `--draws` lists less three kinds of row. The ships go first, as before (traffic, hunters, NPCs, the engines’ plumes). Then the wing a long hunt calls in (`wingmen.js`, `Group / … / <kind>wing`), which `holdPose` doesn’t clear, as before; lane 6b’s before drew an A-wing at `middleearth-limb` too. Last, the one row seen to vary between runs of one tree (`Group / Group / Group / Group / Group / Mesh · MeshBasicMaterial`).

| pose | `4f88ff3b6` | tip | set aside, `4f88ff3b6` | tip | the same row for row | `frameMsMedian`, `4f88ff3b6` | tip |
|---|---|---|---|---|---|---|---|
| `overview` | 94, 519,377 | 94, 521,585 | 91, 521,582 | 91, 521,582 | yes | 1,517.6 | 835.3 |
| `falcon-sun` | 74, 503,581 | 82, 509,409 | 74, 506,827 | 74, 506,827 | yes | 1,270.9 | 793.6 |
| `middleearth-limb` | 39, 68,495 | 35, 64,753 | 39, 74,929 | 39, 74,929 | yes | 823.1 | 516.8 |
| `rickmorty` | 36, 65,941 | 36, 65,941 | 40, 76,055 | 40, 76,055 | yes | 1,004.6 | 1,016.4 |
| `gaming` | 39, 75,117 | 39, 75,117 | 43, 85,281 | 43, 85,281 | yes | 775.1 | 469.4 |
| `caribbean` | 35, 56,811 | 35, 56,811 | 39, 66,989 | 39, 66,989 | yes | 830.6 | 500.6 |
| `middleearth` | 35, 64,751 | 35, 64,751 | 39, 74,929 | 39, 74,929 | yes | 699.6 | 437.5 |
| `breakingbad` | 61, 58,951 | 61, 58,951 | 65, 69,369 | 65, 69,369 | yes | 737.9 | 492 |
| `office` | 36, 50,255 | 36, 50,255 | 40, 60,433 | 40, 60,433 | yes | 421.4 | 658.1 |
| `belt` | 42, 450,951 | 45, 455,425 | 46, 461,163 | 46, 461,163 | yes | 1,015.6 | 942.2 |
| `maw` | 40, 103,907 | 40, 103,905 | 44, 114,065 | 44, 114,065 | yes | 634.7 | 675.3 |
| `landing-middleearth` | 118, 144,084 | 118, 144,080 | 122, 153,409 | 122, 153,409 | yes | 1,309.6 | 1,160.4 |
| `station` | 72, 502,865 | 73, 502,941 | 72, 506,121 | 72, 506,121 | yes | 1,441.8 | 1,304.6 |
| `far-rim` | 37, 70,257 | 37, 70,235 | 41, 80,461 | 41, 80,461 | yes | 657.7 | 547.2 |

The set-aside lists are the same row for row at every pose. Four reports are higher at the tip, and in their draw lists the whole difference is in what was set aside:

- `overview`: a Y-wing a hunt called in (2 calls, 2,916 triangles) and the varying row, less a traffic X-wing
- `falcon-sun`: a traffic transport (8 calls, 5,832)
- `belt`: an A-wing a hunt called in (3 calls, 4,464)
- `station`: the varying row (5 calls against 4)

Calls and triangles are no higher at any pose for anything the group draws.

Against the lane’s own before (`before/mid.json`, at `7d3fb31e4`), every planet pose has 2 calls fewer and 29,651 to 29,655 triangles more at the tip, as `4f88ff3b6`’s run has, traffic aside. That is the Falcon’s own model (its `nose` meshes, 4 calls and 38,761 triangles in the draw lists) where that run drew its code-built stand-in, lane 5b’s finding: whether the model has come by the first frame. It isn’t this lane’s.

`gate-4c-2/mid.json` is the tip’s run and `base-mid.json` `4f88ff3b6`’s.

### Frame times

The fourteen poses’ `frameMsMedian`, above, are one run a side. `4f88ff3b6`’s ran after the tip’s, at a similar load (7 to 9), and the tip’s was faster at 11 of 14 poses: a median of 666.7 ms against 826.9.

The arrival was first in the tip’s run, and a run’s first pose tends to be slow: `overview` was first at `4f88ff3b6` and at the lane’s start, and the slowest of each. So it was measured again second:

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --url http://localhost:5194 --quality mid --frames 3 --poses overview,arrival,falcon-sun --draws --out lab/universe/gate-4c-2c/mid
```

| pose | calls | triangles | `frameMsMedian` |
|---|---|---|---|
| `overview` | 92 | 518,581 | 1,306.8 |
| `arrival` | 95 | 518,681 | 1,557.5 |
| `falcon-sun` | 75 | 503,685 | 1,154.4 |

The arrival is 1.19 times `overview` and 1.35 times `falcon-sun` here. Its set-aside list (94 calls, 521,853 triangles) is Task 7’s and the first run’s, row for row. It is still over the plan’s first look, 1.15 times the six planet poses’ median: 632.8 ms at the lane’s start, and 570.7 in the tip’s run, where that median is 496.3. Task 7 found the same and said why. That bound was set for a world’s day side, and the arrival is the home system, drawing what `overview` and `falcon-sun` draw. Task 12 measures frame time with `perf-probe`. The report is `gate-4c-2/arrival-mid.json`.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## After the review of PR 4c.2

The review of Tasks 5 to 9 approved them and left five minor findings. Each was checked against the code, found to hold, and fixed:

1. **The dive’s save keeps its own time.** The hand-over wrote the last ship that passed every guard, about where it came into the planet’s air, with the hand-over’s time on the shared clock. A resume by a moving planet shifts the ship by where the planet is now less where it was at the save’s `t`, so it was off by however far the planet went round during the descent. The ship kept for it (`lastShip`) now carries the shared clock’s time it was taken at, and the dive’s save is written at that time.
2. **The cadence looks a few times a second.** It asked `here()` and the guards, which make small lists and walk every generated body, and made a new `lastShip` on every frame of the visit. It now looks every `LOOK` (0.25 s) of the wall’s clock, before `here()` and the guards are asked, and `lastShip` is one object, written over. A change of place is written within a look. In software GL, at a frame or two a second, every frame is still a look.
3. **The traffic’s crew comes from where the ship starts.** `setShip` sets the crew before the spawn, when there’s no ship yet, so a first spawn always took the main map’s. A pilot resumed in Rick’s pocket, or one picking one of his worlds, met their own side’s traffic there until a portal set it again. `first.started(ship)` now calls a `crew(sector)` thunk with the spawned ship’s sector (`mapSectorOf`), and the scene makes it `traffic?.setCrew(crewAt(state.kind, sector))` on the line that makes the first minute. `scene.js` is 6,228 lines before and after.
4. **Home unlocks the sound in the press.** A press while the jump charges or is jammed asked for the jump later, from an effect, so the page’s `audioContext()` ran outside a gesture. The press now calls `audioContext()` itself, as the interests’ cards do.
5. **`navmap-check.mjs`’s `const has = await`** has its space back.

The tests, each seen failing first:

- `firstMinute.test.js`, “writes the dive’s ship at the shared clock’s time it was taken”: the shared clock runs 300 s on through the dive, the save’s `t` is the time the ship last passed, and a resume 600 s on puts the pilot’s offset from the planet back to within 0.05, the planet having moved more than 50. It failed on the hand-over’s time (1,760,000,306.5 against 1,760,000,003.5).
- “looks a few times a second, not on every frame”: a second of frames at 60 asks `here()`, `bodies()`, `onFoot()` and `frozen()` five times at most (it was 60), and a change of place is written within a look.
- “sets the traffic’s crew for the sector the ship starts in”: a resume in the pocket gives `rickmorty`, the arrival `main`, a pick the ship `spawn()` parked, and a start Rick’s portal takes over or one in a pocket universe calls it once. It failed with no call.
- The cadence test’s “at the shared clock’s time” now reads the shared clock at the update that wrote, not the last `now()` asked, since each look now asks `now()` for `lastShip`’s time. It holds the same thing, read directly, and passed on the code before the change.
- `HomeOffer.test.jsx` runs the part by hand, as `online/PartyDialog.test.jsx` does. With the jump ready, charging or jammed, a press unlocks the sound once, before the jump is asked; a waiting press is `aria-disabled` and goes from its effect once the jump’s ready, with no second unlock. It failed with no unlock.

## The gate for PR 4c.2 again, after its review

Run on 2026-11-30 at `8ce1491ad` (the review’s fixes), in this checkout, from 19:41 to 21:09, on the shared machine with another lane’s checks beside it (a load of 1.5 at the start, 4 to 10 through the browser checks).

| check | outcome |
|---|---|
| `npm run lint` | clean |
| `npm test` | 2,050 files: 2,048 passed, 1 skipped, 1 failed; 22,406 tests: 22,397 passed, 8 skipped, 1 failed (602 s, at a load of 8.4 by its end). The failure was the 5 s timeout under load, `src/imports.test.js`’s “names its extension where it must”, as at the first gate. Run alone, the file passed, 2 tests of 2 in 2.95 s. So 2,049 files and 22,398 tests passed, and 8 skipped, as before. The review’s fixes add four tests to the first gate’s 22,402. |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 31.0 s (52.5 s with the prebuild), 1.6 GB; the folder deleted and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: boundary-breaks 473 (475), cycles 5 (5), big-files 22 (22) |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

`scene.js` is 6,248 lines at `4f88ff3b6` and at PR 4c.1’s end (`074745bf6`), and 6,228 at the first gate’s tip and at this one: the review’s third fix changed one line in place.

### In the browser

The review changed the first minute’s start and its cadence, and Home’s press, so every check of the first gate ran again at the tip, at `mid`, on the lab server (port 5194, stopped after): the gate’s cases (`lab/4c/gate-4c2.mjs`, not committed), `navmap-check.mjs`’s `minimap` and `far`, and the arrival with the fourteen poses. Every check passed, with no page errors. The cases’ report is `gate-4c-2r/cases.json`.

- **A first visit** starts at the arrival, 854 from the sun (`gate-4c-2r/first-visit.jpg`: the home system low in the frame, the stations round the sun, Tempest above, the Falcon over the sun). The canvas was shown at 130.865 s of the wall’s and the line was noted 0.022 s later. It reached the HUD’s prompt on the next frame (132.953 s) and left it on the first frame past its 6 s (138.487 s): 5.53 s in the prompt, painted in 3 frames. The crossing first flew at 1.066 s of the scene’s clock past the spawn (the update before it at 0.966 s), group 2, four ships. Tempest was named at 0.27 s of the scene’s clock.
- **A returning pilot.** A save at `[3000, 400, 3000]` in sector `[0, 0, 0]`, heading 0.5, resumed there exactly, with “Back where you left off” and no crossing. Teleported 300 on, the save was written there 5.6 s of the wall’s later. On the nav map there was no Home 40,112 from home, and “Fly home” 60,075 from it. Start over left no save through its reload, and the next visit arrived, 849 from the sun.
- **Links over a save** 9.6 million out: `/universe/marvel` started as `sel` by Marvel (`[180859, 600, -149512]`), `/universe/aurelia` as `link` by Aurelia (`[-13262, 135, -16834]`), and `/universe/E:1,0:0:0` as `link` with `travel`, at `startAt`’s 333 from home until its sector landed and then at `E:1,0:0:0` (`[130609, 392, -4089]`). None started at the save.
- **The flat map’s ship** (`OUT=… BASE=http://localhost:5194 node scripts/navmap-check.mjs minimap`): all ok. A ship left 9.6 million out is on the flat map, pinned to its edge, and with no save there’s none.
- **Home from far out** (`… QUALITY=mid node scripts/navmap-check.mjs far`): all ok. Pressed while the jump charged, Home waited and said so (“Jumping home in 55 s”), then jumped home, never at super speed. The nav map closed as the ship went, the drive was still cruise, and at home there was no Home to press.

### The poses at `mid`

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --url http://localhost:5194 --quality mid --frames 3 --poses arrival,$BASE --draws --out lab/universe/gate-4c-2r/mid
```

Exit 0, no page errors, and `crossing: null` at every pose. Each is set beside `4f88ff3b6`’s run at the first gate (`gate-4c-2/base-mid.json`), which nothing since has changed. The “set aside” columns are the `--draws` lists less the same three kinds of row as at the first gate: the ships, the wing a long hunt calls in, and the one row known to vary.

| pose | tip | set aside, tip | set aside, `4f88ff3b6` | the same row for row | `frameMsMedian`, tip | `4f88ff3b6` |
|---|---|---|---|---|---|---|
| `arrival` | 95, 518,693 | 94, 521,853 | (the first gate’s tip: 94, 521,853) | yes | 1,553.6 | |
| `overview` | 94, 518,699 | 91, 521,582 | 91, 521,582 | yes | 1,052.2 | 1,517.6 |
| `falcon-sun` | 77, 506,651 | 76, 509,821 | 74, 506,827 | yes, less a hunter’s TIE interceptor | 1,228.5 | 1,270.9 |
| `middleearth-limb` | 43, 72,239 | 39, 74,929 | 39, 74,929 | yes | 862.1 | 823.1 |
| `rickmorty` | 36, 65,941 | 40, 76,055 | 40, 76,055 | yes | 1,022.2 | 1,004.6 |
| `gaming` | 39, 75,117 | 43, 85,281 | 43, 85,281 | yes | 726 | 775.1 |
| `caribbean` | 35, 56,811 | 39, 66,989 | 39, 66,989 | yes | 779.1 | 830.6 |
| `middleearth` | 35, 64,751 | 39, 74,929 | 39, 74,929 | yes | 794.9 | 699.6 |
| `breakingbad` | 61, 58,951 | 65, 69,369 | 65, 69,369 | yes | 886.1 | 737.9 |
| `office` | 36, 50,255 | 40, 60,433 | 40, 60,433 | yes | 884.5 | 421.4 |
| `belt` | 42, 450,973 | 46, 461,163 | 46, 461,163 | yes | 969.2 | 1,015.6 |
| `maw` | 40, 103,907 | 44, 114,065 | 44, 114,065 | yes | 529.9 | 634.7 |
| `landing-middleearth` | 86, 97,713 | 90, 107,040 | 122, 153,409 | another patch of ground (below) | 897.4 | 1,309.6 |
| `station` | 72, 502,857 | 72, 506,121 | 72, 506,121 | yes | 870.2 | 1,441.8 |
| `far-rim` | 37, 70,257 | 41, 80,461 | 41, 80,461 | yes | 641.6 | 657.7 |

Three reports are higher than `4f88ff3b6`’s, and in their draw lists the whole difference is ships:

- `falcon-sun`: a hunter’s TIE interceptor (`Group / … / interceptor`, 2 calls, 2,994 triangles) and the varying row (5 calls against 4). The interceptor drew at `falcon-sun` in PR 4c.1’s review too, before any of this group’s code, and lane 5b found one at `old-rim` (its README). It’s one of the fleet’s models, as the hunt’s wing is, but its name doesn’t end in `wing`, so the first gate’s rule didn’t catch it.
- `middleearth-limb`: a second traffic freighter (4 calls, 3,744 triangles).
- `belt`: the engines’ plume (22 triangles more).

**`landing-middleearth`** came down on another patch of ground: among pines at dusk, where every earlier run stood in daylight by Bag End (`gate-4c-2r/landing-two-runs.jpg`, this run on the left). The pose lands where the ship’s fixed spot meets the planet. Planets turn on the page’s own clock (`scene.js`’s render: `(now - t0) / 1000`), and Middle-earth makes a full turn every one to two minutes (`planets.js`: `spin` 0.05 to 0.1 a second). The ground under the spot is read off the turned planet’s map (`footScene.js`’s `begin`), so it depends on how long the page ran before the pose, which in software varies by tens of seconds. To be sure it isn’t the code, the pose was run on its own four times, the sides taken in turn: `4f88ff3b6` from a scratch worktree under `/dev/shm` (port 5195, removed after) and the tip, by this checkout’s `universe-check`.

| run | ended | calls, triangles | set aside |
|---|---|---|---|
| `4f88ff3b6` | 20:56 | 118, 144,084 | 122, 153,409 |
| tip | 21:01 | 118, 144,090 | 122, 153,409 |
| `4f88ff3b6` | 21:05 | 118, 144,098 | 122, 153,409 |
| tip | 21:08 | 118, 144,108 | 122, 153,409 |

All four landed by Bag End, and their set-aside lists are the same as `4f88ff3b6`’s at the first gate, row for row. The two sides differ only in the engines’ plume. The tip landed among pines at 20:45 and by Bag End at 21:01 and 21:08 with no change to its code, so the patch is the run’s and not this group’s. The four reports are `gate-4c-2r/landing-ab.json`.

Calls and triangles are no higher at any pose for anything the group draws, and the arrival’s draw list is the first gate’s, row for row.

### Frame times

These are one run, under a load of 7 to 10. The tip’s fourteen poses have a median `frameMsMedian` of 877.4 ms, against 826.9 for `4f88ff3b6` at the first gate (load 7 to 9) and 666.7 for the first gate’s tip. The arrival was first in the run again, at 1,553.6 ms: 1.48 times `overview` and 1.26 times `falcon-sun`. It is still over the plan’s first look, 1.15 times the six planet poses’ median: 965.7 ms here, where that median is 839.7. The first gate measured it second, at 1.19 times `overview`, and said why that bound, set for a world’s day side, doesn’t fit the home system. Task 12 measures frame time with `perf-probe`.

`gate-4c-2r/mid.json` is the tip’s run.

```
metric           value  unit     budget
boundary-breaks  473    imports  475     ok
cycles           5      cycles   5       ok
```

## Task 10: the endless check starts at the arrival, resumes, and goes home

The steps’ bodies are in `scripts/lib/endless-first.mjs` (Task 6’s `portal` was already there), each handed the check’s own helpers, and `scripts/universe-endless-check.mjs` has one import and a line a step. Every wait is on a condition; one on the scene’s clock gives up after 30 s of it or 120 s of the wall’s (`capped`). The shots go into this folder.

- **`start`** (`startArrival`, on the route’s own page once it’s up, before lane 2’s `start` row; only when `start` is asked for). Hands off: nothing touches a key. A first visit, with no save and no link, starts at the arrival, in the Core, the ship within 1 of `first.arrival().ship` (the park made again for the measured canvas). The line, “The home system: my pages round the sun, with Tempest rising behind them”, shows for `FIRST.line` (6) s from no earlier than the canvas was last seen hidden (`window.__glOff`, kept by the route’s init script every 250 ms till the host’s `data-gl` is `'on'`), and while it’s live, any frame drawn must put it in the HUD’s prompt. The crossing flies (`traffic.groups` has the first minute’s lane, a member alive), and Tempest is known by name on the chart. Tempest’s place on screen (lane 3’s rows’ `places.screen`, else its place through the map group and the page’s camera) is inside the open part, in its upper half, once the chase camera has stopped easing in. Shot as `arrival.jpg`. Then on a phone held upright (390 × 844 with touch, `freshPage({}, { viewport, hasTouch })`), beside the route’s page: the open part is the sheet’s or the thumbs’ (Task 2’s, within 8 px on `y`, `h` and `sy`), the park is `arrivalPark` for the measured view and not `ARRIVAL_FRAME`’s, and `arrivalShot` puts the sun’s whole disc, the six stations and the giant’s middle inside the open part. Shot as `arrival-phone.jpg`, its row recorded there.
- **`resume`** (`resumeStep`, on a page of its own, the route’s parked; it returns the round 2 save as stored). Each round is the scene’s own save (`first.save()`, the page seeding none), a reload of `/universe`, its checks, and its row on that page. Round 1, half Ledex’s span in (lane 6b’s `toSystem`, `E:1,0:0`; the next of five if that spot were a planet’s): the place is the system, the reload resumes within 1 of the save, settles `kept` and never moves, flies no crossing, and says “Back where you left off: Ledex”. Round 2, at its first planet by the jump: the save names the planet, the reload resumes and settles `moved`, the place is the planet again, and the pilot’s offset from it is within 1 of the save’s. Round 3, “Start over” on the panel: no save after its reload (read as the new page’s first script runs, and after it loads), and the universe opened again is a first visit’s arrival. Shot as `resume.jpg`, `resume-planet.jpg` and `start-over.jpg`.
- **`home`** (`homeStep`, on the route’s own page, after `pick`): 360,000 out (`E:3,0`, its 27 sectors in), M, then lane 2’s `step('home', …)` presses `.navmap-home` and waits (240 s) for the ship at home with no jump. The page watches the trip every 250 ms and in the step’s own wait: the trip was the jump, and the nav map was closed as the ship came home. Shot as `home.jpg` once the site’s jump has played out.
- **`mini`** (`miniStep`, pages of their own): with `tp-3d` off, Task 8’s save 9.6 million out is on the flat map pinned to its edge (`.universe-flat .minimap-ship[data-edge]`), and one 100 off home is on it unpinned. No scene, so no row: `map: —`. Shot as `mini.jpg`, the one by home.
- **`link` again** (`linkWithSave`, each link in a context of its own, the round 2 save behind it, or one 100 off `E:1,0`’s centre with no place when `resume` didn’t run): `/universe/marvel` parks at Marvel as a pick (`sel`), `/universe/aurelia` comes within its reach + 20 as a `link`, `/universe/E:1,0:0:0` is at the planet with its card as a `link`; none resumes, and the save is there all along.

The check’s helpers: `record(name, p = page)` is lane 2’s row (`read(p)`, lane 6b’s `onChart(p)`, the pops, `within9` and `nearest` judged), moved out of `step()`, which keeps its wait and calls it; `freshPage(more, opts)` spreads `opts` into its context’s options. `scripts/lib/endless-first.test.mjs` (18 tests) holds the pure judges (`whichOpen`, `outOfOpen`, `inUpperHalf`, `lineProblems`, `promptSaid`, `linkProblems`, `capped`’s two caps, the seeded saves) and runs `miniStep` and `linkWithSave` on fake pages.

`universe-endless-check.mjs` is 748 lines before and 761 after; `endless-first.mjs` 97 and 641. `scene.js` isn’t touched (6,228).

### In the browser

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --only start,system,home,resume,mini,link
```

On the lab server (port 5194; `npx vite --config lab/4c/vite.lab.config.mjs`, the one started for the run before, still up, stopped after), on 2026-12-01 from 00:01 to 00:26, at a load of 4.5 to 8 with another lane’s checks beside it. Exit 0, no console or page errors, every row `map: ok` but `mini`’s `—`:

```
start     the arrival 923 from the sun; the line “The home system: my pages round the sun, with Tempest rising behind them” from 63.11 to 69.11 s (hidden till 5.52 s), in the HUD’s prompt; the crossing group 2, 4 flying at t 0.001; Tempest named: true, on screen at 661, 231 by rows, 0.24 down the open part
start     on a phone held upright (390 × 844, inner 390 × 844): the open part {"x":0,"y":68,"w":390,"h":455.28125,"sx":0,"sy":-126.359375}, phone’s; the park 1631 off the sun, made again for it (0.00 off, 646.61 off a desktop’s); outside it: nothing
start     {"at":[1464,423,580],"start":"arrival","sector":"E:0,0","loaded":27,"built":[],"workMs":1,"discs":214,"calls":81,"tris":275475,"around":{"count":6,"nearest":1498.241052835947},"pops":{"count":0,"px":0},"map":"ok"}
start     {"at":[826,270,313],"start":"arrival","sector":"E:0,0","loaded":27,"built":[],"workMs":0.6,"discs":214,"calls":122,"tris":542946,"around":{"count":6,"nearest":793.5937059594808},"pops":{"count":0,"px":0},"map":"ok"}
system    {"at":[10115,-3713,13227],"start":"arrival","sector":"E:0,0","loaded":27,"built":["E:0,0:19"],"workMs":2,"discs":222,"calls":39,"tris":137481,"around":{"count":15,"nearest":1073.6559510519483},"pops":{"count":0,"px":0},"map":"ok"}
home      {"at":[29,0,140],"start":"arrival","sector":"E:0,0","loaded":22,"built":[],"workMs":1.4,"discs":35,"calls":65,"tris":476663,"around":{"count":6,"nearest":29.201541055225153},"pops":{"count":0,"px":0},"map":"ok"}
home      one press from 360,000 out: the jump home, the nav map closed as it came
link      E:1,0:0:0: started at Lithialsur, its card up
resume    E:1,0:0 (Ledex), half its span in: resumed 0.00 off the save, kept, 0.00 moved since, no crossing; the line “Back where you left off: Ledex”, in the HUD’s prompt
resume    {"at":[130523,416,-3104],"start":"resume","sector":"E:1,0","loaded":25,"built":[],"workMs":9.4,"discs":35,"calls":43,"tris":153065,"around":{"count":16,"nearest":1230.462793048034},"pops":{"count":0,"px":0},"map":"ok"}
resume    E:1,0:0:0: moved, the pilot’s offset from it 0.003 from the save’s (32.6,0.3,166.3)
resume    {"at":[130353,439,-4459],"start":"resume","sector":"E:1,0","loaded":20,"built":[],"workMs":7.1,"discs":35,"calls":34,"tris":85337,"around":{"count":13,"nearest":211.9788920388546},"pops":{"count":0,"px":0},"map":"ok"}
resume    Start over: {"atLoad":null,"now":null,"hash":"#/"} after its reload; then arrival, the save null
resume    {"at":[778,246,263],"start":"arrival","sector":"E:0,0","loaded":27,"built":[],"workMs":0.9,"discs":213,"calls":95,"tris":518713,"around":{"count":6,"nearest":728.2690556498301},"pops":{"count":0,"px":0},"map":"ok"}
mini      with 3D off, the saved ship on the flat map: 9.6 million out, pinned to its edge; by home, on it unpinned; map: —
link      /universe/marvel over a save: sel, at 180859,600,-149512 (marvel), not resumed
link      /universe/aurelia over a save: link, at -13262,135,-16834 (no place), not resumed
link      /universe/E:1,0:0:0 over a save: link, at 130100,443,-4326 (E:1,0:0:0), not resumed
ok
```

- **The arrival** (`arrival.jpg`): 923 from the sun, the home system low in the frame, the six stations round the sun, Tempest’s pale disc above them and 0.24 down the open part. The line was noted at 63.11 s of the page’s and was in the HUD’s prompt while it was live (the log’s “hidden till 5.52 s” is `__glOff` read as the page came up, where the init script’s interval had got to, not its last tick before the canvas showed: below, and the third review of PR 4c.3); the crossing flew as group 2, four ships; Tempest was known by name.
- **On a phone held upright** (`arrival-phone.jpg`), the scene’s own `state.rect` was `{"x":0,"y":68,"w":390,"h":455.28125,"sx":0,"sy":-126.359375}`: the sheet’s, Task 2’s `phone` (`y` 68, `h` 455, `sy` −126.5) to 0.3 px, so `VIEWS` stay as they are. The park was 1,631 from the sun, made again for that view (0.00 off it, 647 off a desktop’s), with the sun’s whole disc, the six stations and Tempest’s middle inside the open part. The tour’s offer (“New here? I’ll show you round”) lies over the top of the open part on a first visit, where Tempest is.
- **A resume** (`resume.jpg`, `resume-planet.jpg`): half Ledex’s span in, back 0.00 off the save, `kept`, unmoved, no crossing, “Back where you left off: Ledex” in the prompt; at Lithialsur, back `moved`, the place the planet, the pilot’s offset from it 0.003 from the save’s. Start over left no save, read as its reload’s first script ran and after it loaded, and the next visit was a first visit’s arrival (`start-over.jpg`).
- **Home** (`home.jpg`): one press 360,000 out, the jump home (seen in the page), the nav map closed as the ship came, the row at home 29 from the Home station; the shot once the site’s jump had played out, the Falcon under the station with Home’s card.
- **The flat map** (`mini.jpg`): a ship left 9.6 million out pinned to its edge, and one left by home on it unpinned, by Home.
- **The links over a save** (the round 2 save, at Lithialsur): Marvel as a pick at `[180859, 600, -149512]`, Aurelia as a link within its reach, `E:1,0:0:0` as a link at the planet with its card; none resumed. Lane 3’s own `link` started at Lithialsur with its card, as before.

The runs before it (one of `start` alone, one of `resume` alone, and four of these six steps, one of them stopped when its server reached its time limit) found what’s fixed below and in the check’s own steps: the line’s prompt looked for before a frame could draw it, the resume’s reloads that were links, a resume by a planet carried twice and then kept at the system, the save’s time a frame on, and Start over’s next visit made again under the check. Their logs are in `lab/4c/` (ignored).

### What the check found, and its fix

A resume by a moving planet, never run in a browser before (the gate’s resume was by the core with no place), came back off the planet, out of its zone, and drifted away from it. Three things in the scene’s frame, each traced with a lab probe (`lab/4c/probe-planet.mjs`, not committed) or the check’s own rows:

1. **The carry, twice.** The scene carries a ship by the moving place it’s at from `state.carryT` to the shared clock each frame (`places.carry`). After a reload, the first frame sets `carryT` to the clock as the page began; the settle then puts the pilot’s offset back on the planet where it is at that frame, and the next frame’s carry moves the ship again by all the planet went in between. In software the sector came about 20 s after the page began: the ship came back 13.5 off its offset, past the planet’s zone. So while a resume waits to settle, the first minute holds `carryT` at the clock, and a settle that parks the ship off a body sets it there too.
2. **The place.** Lane 3’s `here()` keeps the place a still ship is at till it has left it, and takes a smaller place inside it only under way (`orbitingPlace`). On a slow load the planet has gone on past the saved spot before its sector comes, so `here()` takes the system, and once the settle has put the ship back by the planet, a still ship stays at the system: not carried, it drifted off (354 from the planet three minutes on, in the run before this fix). So a settle that moves the ship ends a trip there (`state.arrived = { id }`, a new object), as a jump’s end or the autopilot’s does, which `here()` prefers.
3. **The save’s time.** Each frame carries the ship to the clock the frame before had, and only then moves the shared clock on. So a save wrote a ship one frame behind its `t`, and `debug.offset()` read one frame behind too. At 60 frames a second that’s a hundredth of a unit; in software, frames of 2 to 7 s by a planet going 0.64 a second, a unit or more: with the first two fixes the check’s round 2 came back at the planet, settled `moved` and carried, 1.8 off the offset read at the save. A save’s `t`, the dive’s kept ship’s and the offset read are now the carry’s time (`state.carryT`), else the clock.

All three in `arrival/firstMinute.js` (420 lines before, 436 after), each test seen failing first, in a new `arrival/firstMinute.carry.test.js` (`firstMinute.test.js` is 785 lines): the carry from the settle’s time leaves the offset as the settle put it, where one from the page’s start moves it more than 1; held at the clock till then, and the scene’s own after; a park off a body sets it too; the settle ends a trip at the planet, where lane 3’s `orbitingPlace` with the system current keeps a still ship at the system and with the planet preferred gives the planet; and a save written 5 s into a frame has the carry’s `t`, with the offset read at it (1.74 off at the clock’s). With the first, the probe’s resume (whose place happened to be the planet from its first look) came back 0.44 from the save’s offset, and over the next 51 looks (205 s of the shared clock) the offset moved by 0.52 at most, carried at the planet. The check’s run below has both.

### Where it differs from the plan

- The resume’s reloads are of `/universe`: at a generated place the address holds its id (`Universe.jsx`), and a reload of that is a link, which wins over a save, so the address is replaced first (`history.replaceState`, unheard by the router, as Start over does).
- `start` takes Tempest’s place on screen last, once two frames have it within a pixel, so the line is read while it may be live and the place isn’t the swoop in’s.
- The HUD’s prompt is judged on the frames drawn while the line is live (`promptSaid`): the scene fills it a frame after the one that noted the line, and in software under load that next frame can come past its 6 s (the first run noted it at 133.36 s and drew no frame till past 139.36 s), when there is nothing to judge, and that’s printed.
- `__glOff` was read as soon as the page was up, before the canvas showed, while the init script’s interval was still running: so it was only where the interval had got to, not its last tick before the host turned `'on'` as the plan’s item 4 has it, and a line begun before the canvas showed would have passed. Every log’s “hidden till” (5.52 s here, 7.02 and 9.33 s in Task 12’s routes, 27.70 s in the second review’s) is that early read. The gap to the line isn’t a main thread held: a probe (`lab/4c/probe-line.log`, ignored) had the scene up at 9.26 s of the page’s, the host `'on'` at 101.83 s and the line noted at 101.85 s, a frame after the canvas showed. The third review of PR 4c.3 found it; the step now waits for the canvas first (below, “After the third review of PR 4c.3”).
- `home` first waits out any jump still to come out of and calls off a trip a step before began (the pick’s), so its teleport holds in the whole route.
- Round 2 also checks the save names the planet, and waits for the planet to be the place again before reading the offset; round 1 reads the line before it waits for the settle.
- The rows on fresh pages (the phone’s, Start over’s) are taken once their 27 sectors are in, as lane 2’s `start` row is.
- After Start over, `#/universe` is opened as a page of its own (the address replaced and the page reloaded), not by a hash change from the front door its reload left: there the front door’s own move to the universe came after the check’s, and made the page again under it.
- Lane 3’s own `link` step shoots into lane 3’s folder; its `card.jpg` was put back after each run.

## Task 11: the whole route, in the spec’s order, and its checklist

- **`scripts/lib/endless-route.mjs`** (new, 167 lines, imports nothing): `ROUTE`, the spec’s nine legs in its order, each `{ leg, says, steps }` in the spec’s words; `SWEEPS` (`kinds`, then `events`); `EXTRAS`, every other step, judged as one more leg, `extras`; `LANES`, whose plan each step is; `PAGE` and `pageOf(step)` (`dive`, `ground` and `weigh` on the flight’s page, `mini` and `flat` with 3D off, `terminal` its own, every other the universe’s); `NEXT_SPEED` (300, `SHIP.pulse`, pinned by the test); `MEASURES`, each with the pages it’s judged on, its bound and its judge (lane 1’s three judged at `nebula` alone); `order(only)`; `checklist(rows, { only })`; `missing(known, names)`; `prepFor(step, { route })`; `rowOf` and `nextOf`; `runSteps(names, deps)`, the runner; and `rowLines` and `checklistLines`, the two tables. `endless-route.test.mjs` (15 tests): the plan’s five, and a step’s every row judged, a step the check doesn’t know named with its lane, what the route does between steps, a row from lane 2’s read, the runner on fake steps (each row’s `ok` and `errors`, a row recorded where a step left none, a bare row off the universe’s page, a throw that goes on or stops), and the two tables.
- **`scripts/lib/endless-rows.mjs`** (new, 69 lines): `rowsOf({ page, fail, quality })` → `{ read, record, rows }`. Lane 2’s `read` and Task 10’s `record(name, p)` moved out of the check whole, lane 2’s rule kept (a pop over 4 px, fewer than three places within 9,000, none within 6,000 or the ship off the chart fails the step there and then), with the new columns beside them: `page`, `frameMs` (the median of 10 drawn frames’ wall time, each either side of `__universe().frames(1)`), `next` (`nearest / NEXT_SPEED`, to 0.1 s) and `workBudget` (`universeBudget({ detail: quality }).expanseMs`: 1, 1.5 or 2). Each record also pushes the checklist’s row. `endless-rows.test.mjs` (3 tests) on a fake page.
- **`scripts/lib/nebula-shots.mjs`** (new, 173 lines): lane 1’s three measures, moved out of `scripts/nebula-check.mjs` as they were (`measureNebulae(page, { width, height, verdict, keep })`, `hideAround`, `showAround`), so the check and the route share one copy. `nebula-check.mjs` calls it (267 lines before, 131 after) and prints and writes what it did.
- **The `nebula` step** (`nebulaStep`, `scripts/lib/endless-first.mjs`, 641 lines before, 689 after): a page of its own with reduced motion and kept frames, as `nebula-check.mjs` opens it, the route’s page parked; the three measures, each failed as lane 1’s check fails it; `nebula.jpg` at in-nebula with the HUD back; its row there with `parallax`, `roll` and `inside` beside lane 2’s columns (`nebulaRow`). Three new tests in `endless-first.test.mjs` (21 now).
- **Every step’s row.** `portal` (`portalStep`), lane 3’s `link` and lane 4b’s `arrival` record theirs on their own pages, a line each. The runner records one on the route’s page after a step that ends there and left none (`kinds`, `act`, `events`, `life`, `fights`, `travel`, `dock`, `pick`, `map`, `back`, `gas`), and a bare `{ step, page, map: '—' }` for `dive`, `ground`, `weigh`, `mini`, `flat` and `terminal`. Every row a step left gets its `ok` (whether a fail came while it ran) and its `errors` (the page errors meanwhile). The runner resets the far layer’s pops as each step begins on the route’s page.
- **`scripts/universe-endless-check.mjs`** (761 lines before, 772 after): the steps are one table, `STEPS`, in the script’s own order; `--route` runs `order(--only)` instead, `start` first, `weigh` last when named. Before a step on its own page, `--route` brings the page back into space where a step before parked or left it (`inSpace`), and puts the ship back at `E:1,0`, its 27 sectors in, before `life` and `fights` (`inSpace(what, true)`), where lane 6b found the whole run stopping at `life` after `events`’ wormhole had thrown the ship 62 sectors out with no system held by a side round it. A name in `order()` or `--only` the check has no step for stops the run before the page loads, naming the lane whose plan it is. Every run ends with the rows and the checklist, cut to `--only`; `--route` exits 1 unless the checklist passes too.

### In the browser

On the lab server (port 5194, `npx vite --config lab/4c/vite.lab.config.mjs`), on 2026-12-01, at a load of 5 to 7.5 with another lane’s checks beside it.

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --only start,old-rim,boundary
```

From 00:49 to 01:04, exit 1 on the checklist alone, with no FAIL line, no console or page errors, and every row `map: ok`:

```
row       start      universe  ok    errors 0 pops 0 workMs 1/1.5 map ok frameMs 2073.3 within9 6 nearest 1266.7 next 4.2
row       start      universe  ok    errors 0 pops 0 workMs 0.6/1.5 map ok frameMs 1487.3 within9 6 nearest 776.58 next 2.6
row       old-rim    universe  ok    errors 0 pops 0 workMs 1/1.5 map ok frameMs 638.3 within9 15 nearest 3599.92 next 12
row       boundary   universe  ok    errors 0 pops 0 workMs 2.3/1.5 map ok frameMs 551.6 within9 10 nearest 4617.65 next 15.4
arrival     ok       starts at the arrival: arrival not run
rim         ok       crosses the old rim
boundary    FAIL     crosses a sector boundary: boundary: workMs 2.3 (budget 1.5)
system      not run  enters a generated system
…           not run  (nebula, gargantuan, climb, land, return, things, events, extras)
checklist FAIL
```

The first `start` row is the phone’s (390 × 844 with touch, two scenes drawing at once), the second the desktop’s. `rim` is `ok` and `arrival` is `ok` with “arrival not run”, as the plan expects, but `boundary` fails on `workMs`: 2.3 ms the frame its row was read, against mid’s 1.5. The plan expected the run to exit 0. See below.

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --only nebula,portal,link,arrival
```

From 01:04 to 01:28, the new rows on pages of their own, in the route’s order (`start`, `arrival`, `nebula`, `portal`, `link`). Exit 1 on the checklist alone, again with no FAIL line and no console or page errors:

```
arrival   bloom at 21.32 s of the scene's clock (492 s of the wall's; the first pick due 20 to 40 s in), gentle and not big, 1 registered
nebula    lane 1’s three: parallax ok {"predicted":148,"measured":150.7,"pixels":[47947,54615]}; roll ok {"turn":30,"cloud":30,"cloudShare":0.029}; inside ok {"share":0.995}
portal    the cruiser out in Rick’s dimension at 1471,-134,-66957, 104 s of the wall’s from the page’s start; no line, no crossing
row       start      universe  ok    errors 0 pops 0 workMs 1.1/1.5 map ok frameMs 824.5 within9 6 nearest 858.52 next 2.9
row       arrival    universe  ok    errors 0 pops 0 workMs 0.5/1.5 map ok frameMs 909.3 within9 6 nearest 757.05 next 2.5
row       nebula     universe  ok    errors 0 pops 0 workMs 7.5/1.5 map ok frameMs 994.8 within9 10 nearest 2700 next 9 parallax {"predicted":148,"measured":150.7} roll {"stars":30,"cloud":30} inside 0.99
row       portal     universe  ok    errors 0 pops 0 workMs 5/1.5 map ok frameMs 911 within9 13 nearest 46.53 next 0.2
row       link       universe  ok    errors 0 pops 0 workMs 3.6/1.5 map ok frameMs 1053 within9 13 nearest 426.7 next 1.4
arrival     ok       starts at the arrival: start not run
nebula      FAIL     flies into a nebula: nebula: workMs 7.5 (budget 1.5)
extras      FAIL     every other step: portal: workMs 5 (budget 1.5); link: workMs 3.6 (budget 1.5); resume not run; … map not run
checklist FAIL
```

Lane 1’s three pass at mid on the route: the cloud’s centroid moved 150.7 px against its projection’s 148, the cloud turned 30° with the picture, and the fog covers 99.5 % of the frame in the Cradle. The `nebula` row is at in-nebula, 2,700 from the Cradle’s middle, with ten places within 9,000 and the ship on the chart (`nebula.jpg`). The `portal` row is in Rick’s dimension, and lane 4b’s `arrival` row, recorded on its page once the gentle event (a bloom at 21.32 s) had come, is at the arrival. Lane 3’s `link` row is at Lithialsur with its card up.

```
CHROMIUM=… CHROME=… node scripts/nebula-check.mjs --url http://localhost:5194 --quality mid --out lab/4c/t11-nebula-check.json
```

Exit 0 on the shared measures: parallax 148 and 150.7, roll 30° and 30°, inside 0.995, the same numbers as the route’s step (reduced motion holds the scene still). Lane 1 ran it at `high`; this is its first run at `mid` that this lane knows of.

### What the checklist found: the Expanse’s time, one frame at a time

The checklist judges lane 2’s `workMs`, the Expanse’s whole `update()` on the last frame drawn (`expanse.js`’s `lastMs`), against `expanseMs`. Only the inbox loop is held to that budget; the rest of the update isn’t. In software GL here it is over mid’s 1.5 on most rows read soon after sectors came in. Lane 6b’s mid run in this container had 1.8, 1.3, 2, 2.4 and 1.6 at `start`, `old-rim`, `boundary`, `system` and `climb`, Task 10’s had 2.0 at `system` and 9.4 and 7.1 at a resume’s reloads, and these runs had 2.3 at `boundary` and 7.5, 5 and 3.6 on the fresh pages of `nebula`, `portal` and `link`. The bound is as the plan wrote it, not loosened. So Task 12’s whole route will be red on `workMs` on most legs in this container. Whether that is judged on a real chip, or on a median over the frames a row times rather than on one frame, is for the coordinator. Every other measure held on every row.

### Where it differs from the plan

- The runner and the row live in two new modules, `endless-route.mjs`’s `runSteps` and `endless-rows.mjs`’s `rowsOf`, so the check stays under 800 lines (772).
- The `nebula` step’s measures are lane 1’s own code, moved to `scripts/lib/nebula-shots.mjs` and called by `nebula-check.mjs` too, not a second copy; the step itself is in `endless-first.mjs`, as the plan says.
- Lane 3’s `link` records its row at the planet with its card up, before it goes on to the place that isn’t there, rather than just before its page closes.
- Without `--route`, lane 3’s `link` and its run again over a save are one step, one row, after `mini`, and `nebula` follows it; the script’s own order is otherwise as it was.
- With `--route`, a step that throws fails and the route goes on, so one red step doesn’t end hours of route; without it, the run stops there as it did.
- A step on the universe’s page that left no row (one that failed before recording on a page of its own) gets none from the runner, and the checklist says `<step>: no row`.
- `--only` names the check doesn’t know stop the run too, as `order()`’s do.
- Lane 3’s `card.jpg` and Task 10’s `arrival.jpg` and `arrival-phone.jpg`, shot again by these runs, were put back.

## Task 12: the full measure, the whole route, the contact sheet

Run on 2026-12-01 at `6fbe0d0ef` (Task 11’s commit; `src/` as at `290b0452c`), in this checkout, against `4f88ff3b6` (lanes 4b, 5b and 6b and PR 4c.1 in, PR 4c.2 not), on the shared machine with another lane’s browser and dev server beside it the whole time. The befores ran from a scratch worktree at `4f88ff3b6` under `/dev/shm` (`/dev/shm/lane-4c-before`, its `node_modules` a link to the main checkout’s, a Vite cache of its own), served on port 5197 by the lab config, and the tip on 5194; both sides by this checkout’s scripts, at once, so each pair ran on the same load. The worktree was removed after.

A container restart at 02:17 stopped the task’s first attempt partway, and with it `/dev/shm` (the worktree and its server). What that attempt had measured and written down was kept: the contact sheet, and the first eleven baseline poses at `mid` on both sides (01:36 to 02:12, from a load of 4), whose lines are `before-4c2/mid-first-eleven.txt` and `after/mid-first-eleven.txt` (the run was killed before it wrote its JSON, so these eleven have their calls, triangles and mean frame time, and no draw lists). Everything else ran from 02:23 on a fresh worktree at the same commit.

### The scene’s numbers at `mid`

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --url http://localhost:<5194|5197> --quality mid --frames 3 --poses <poses> --draws --out lab/universe/<after-4c|before-4c2>/<…>
```

The fourteen baseline poses: the first eleven from the first attempt, the last three and `middleearth-limb` again with their draw lists (02:23 to 02:41, a load of 11 to 20). Every pose drew on both sides with no page errors, and every one of the tip’s was `ok`, which the check gives a pose only with no crossing flying (`crossing: null` in the JSON of the four).

| pose | `4f88ff3b6` | tip | `frameMs`, `4f88ff3b6` | tip |
|---|---|---|---|---|
| `overview` | 92, 518,581 | 92, 518,581 | 1,846.5 | 1,797.8 |
| `falcon-sun` | 75, 503,653 | 74, 503,573 | 1,760.2 | 1,840.8 |
| `middleearth-limb` | 35, 64,757 | 35, 64,759 | 1,181.1 | 1,145.2 |
| `rickmorty` | 36, 65,941 | 36, 65,941 | 1,026 | 1,281.3 |
| `gaming` | 39, 75,117 | 39, 75,117 | 1,001.4 | 972 |
| `caribbean` | 35, 56,811 | 35, 56,811 | 935 | 1,034.3 |
| `middleearth` | 35, 64,751 | 35, 64,751 | 1,120.8 | 1,258.5 |
| `breakingbad` | 61, 58,951 | 61, 58,951 | 1,131.1 | 1,279.2 |
| `office` | 36, 50,255 | 36, 50,255 | 612.9 | 996.3 |
| `belt` | 42, 450,949 | 42, 450,949 | 1,235.8 | 1,658.3 |
| `maw` | 40, 103,913 | 40, 103,909 | 838.8 | 744.6 |

(`frameMs` here is the mean the check prints; its JSON’s median was never written.)

The four with their draw lists. The “set aside” columns are the lists less the ships (traffic, hunters and their wings, the fleet’s interceptor, NPCs, the engines’ plume) and the one row known to vary between runs of one tree, as at PR 4c.2’s gate (`lab/4c/t12-compare.mjs`, not committed):

| pose | `4f88ff3b6` | tip | set aside, `4f88ff3b6` | tip | the same row for row | `frameMsMedian`, `4f88ff3b6` | tip |
|---|---|---|---|---|---|---|---|
| `middleearth-limb` | 36, 66,250 | 37, 67,735 | 39, 74,929 | 39, 74,929 | yes | 1,326.3 | 1,121 |
| `landing-middleearth` | 118, 144,076 | 118, 144,082 | 122, 153,409 | 122, 153,409 | yes | 2,565.9 | 1,963.6 |
| `station` | 72, 502,853 | 72, 502,853 | 72, 506,121 | 72, 506,121 | yes | 2,164.2 | 2,133.6 |
| `far-rim` | 37, 70,237 | 37, 70,239 | 41, 80,461 | 41, 80,461 | yes | 695.3 | 682.8 |

Calls and triangles are no higher at the tip at any pose but by the ships. Of the eleven, the tip is lower or equal at ten, and `middleearth-limb` is 2 triangles over, the size of the engines’ plume’s run-to-run change (8 to 14 triangles in the four); run again with its list, its set-aside list is `4f88ff3b6`’s row for row, the difference an A-wing a hunt called in at the tip and a hunter’s interceptor at `4f88ff3b6`. `landing-middleearth` and `far-rim` differ by the plume alone, and `landing-middleearth` came down on the same ground on both sides (its two pictures 0.04 % of pixels apart).

The endless and nebula poses with `arrival`, at once (02:41 to 03:05, a load of 13 to 19):

| pose | `4f88ff3b6` | tip | set aside, `4f88ff3b6` | tip | the same row for row | `frameMsMedian`, `4f88ff3b6` | tip |
|---|---|---|---|---|---|---|---|
| `old-rim` | 35, 82,205 | 35, 82,209 | 39, 92,381 | 39, 92,381 | yes | 947.4 | 715.6 |
| `above-core` | 30, 42,913 | 30, 42,933 | 34, 53,079 | 34, 53,079 | yes | 752.6 | 788.6 |
| `expanse-system` | 44, 206,955 | 60, 217,479 | 48, 217,115 | 48, 217,115 | yes | 1,173.8 | 1,314.5 |
| `expanse-station` | 38, 80,913 | 38, 80,913 | 42, 91,075 | 42, 91,075 | yes | 1,076.7 | 920.2 |
| `in-nebula` | 32, 42,973 | 32, 42,973 | 36, 53,083 | 36, 53,083 | yes | 1,399.9 | 1,389.6 |
| `veil-side` | 34, 47,390 | 31, 42,907 | 38, 57,554 | 35, 53,081 | the tip less a TIE bomber | 865 | 775.4 |
| `arrival` | (not a pose) | 94, 518,601 | | 94, 521,853 | Task 7’s and both gates’, row for row | | 1,802.6 |

`expanse-system` is higher at the tip by a column of four traffic X-wings (16 calls, 10,496 triangles) and the plume; `veil-side` is lower, `4f88ff3b6` having drawn a TIE bomber a hunt called in (3 calls, 4,473 triangles: the fleet’s model, whose name doesn’t end in `wing`). Nothing else differs. `arrival` is measured without its crossing (`crossing: null`), and is `endless/mid.json`, this folder’s endless baseline at `mid`.

**The pictures** are the before’s. By the RMS of their pixels (`lab/4c/t12-pixels.mjs`, not committed), `maw`, `far-rim`, `landing-middleearth` and every endless pose but `in-nebula` are within 7.7 of 255 and 0.7 % of pixels apart. The rest differ by what moves on the page’s own clock, which in software runs tens of seconds apart between two runs: the planets’ spin and their moons (`gaming`’s Game Boy, `middleearth-limb` 14 % of pixels apart), the station’s ring and the sun’s surface (`station`, 45 %), and the Cradle’s near puffs of fog drifting (`in-nebula`, 25 %). Looked at side by side, each pair is the same scene. Tempest is on the sky where it was at `4f88ff3b6` (`falcon-sun`, `belt`, the arrival above the sun).

### The scene’s numbers at `low`

The same commands at `--quality low`, every pose with its draw list: the fourteen at once on both sides (03:05 to 03:27, a load of 8 to 16), then the endless and nebula poses with `arrival` (03:27 to 03:34, a load of 6 to 8). Every pose drew on both sides, no page errors, and `crossing: null` at every pose of the tip’s.

| pose | `4f88ff3b6` | tip | set aside, `4f88ff3b6` | tip | the same row for row | `frameMsMedian`, `4f88ff3b6` | tip |
|---|---|---|---|---|---|---|---|
| `overview` | 87, 518,511 | 91, 518,535 | 92, 521,551 | 92, 521,551 | yes | 2,715.3 | 3,245.4 |
| `falcon-sun` | 74, 503,541 | 74, 503,541 | 74, 506,529 | 74, 506,529 | yes | 2,265.6 | 2,740.7 |
| `middleearth-limb` | 38, 69,105 | 39, 68,463 | 39, 74,631 | 39, 74,631 | yes | 2,042.3 | 1,789.4 |
| `rickmorty` | 36, 65,877 | 36, 65,877 | 40, 75,757 | 40, 75,757 | yes | 2,389.6 | 2,740.4 |
| `gaming` | 39, 75,085 | 39, 75,085 | 43, 84,983 | 43, 84,983 | the same draws (below) | 1,866 | 1,569.6 |
| `caribbean` | 35, 56,779 | 35, 56,779 | 39, 66,691 | 39, 66,691 | yes | 1,683.2 | 1,459.7 |
| `middleearth` | 35, 64,719 | 35, 64,719 | 39, 74,631 | 39, 74,631 | yes | 1,533.5 | 1,417.6 |
| `breakingbad` | 61, 58,919 | 61, 58,919 | 65, 69,071 | 65, 69,071 | yes | 1,238.6 | 1,479.2 |
| `office` | 36, 50,223 | 36, 50,223 | 40, 60,135 | 40, 60,135 | yes | 1,135.3 | 1,160.2 |
| `belt` | 42, 450,917 | 42, 450,921 | 46, 460,865 | 46, 460,865 | yes | 1,566.7 | 1,426.5 |
| `maw` | 40, 103,873 | 40, 103,873 | 44, 113,767 | 44, 113,767 | yes | 786.5 | 796.7 |
| `landing-middleearth` | 118, 143,760 | 118, 143,784 | 122, 153,143 | 122, 153,143 | yes | 1,702.7 | 1,885.6 |
| `station` | 72, 502,821 | 72, 502,821 | 72, 505,823 | 72, 505,823 | yes | 1,698.7 | 1,642.9 |
| `far-rim` | 37, 70,205 | 37, 70,203 | 41, 80,163 | 41, 80,163 | yes | 446.4 | 640.2 |
| `old-rim` | 50, 89,639 | 34, 79,113 | 38, 89,023 | 38, 89,023 | yes | 753.6 | 862.9 |
| `above-core` | 30, 42,873 | 42, 50,765 | 34, 52,781 | 34, 52,781 | yes | 606.8 | 591 |
| `expanse-system` | 44, 206,921 | 44, 206,927 | 48, 216,817 | 48, 216,817 | yes | 967.1 | 848.8 |
| `expanse-station` | 38, 80,881 | 38, 80,881 | 42, 90,777 | 42, 90,777 | yes | 959.3 | 816 |
| `in-nebula` | 32, 42,907 | 32, 42,907 | 36, 52,785 | 36, 52,785 | yes | 1,886.7 | 1,483.1 |
| `veil-side` | 31, 42,881 | 31, 42,879 | 35, 52,783 | 35, 52,783 | yes | 780.7 | 794.6 |
| `arrival` | (not a pose) | 97, 519,373 | | 94, 521,555 | | | 1,068.7 |

Five reports are higher at the tip, and in their draw lists the whole difference is ships and the row that varies:

- `overview`: the varying row, 5 calls against 4 (98 and 97 in the lists); the report’s count, 91 against 87, leaves out passes the lists count, as Task 1 found at `station`
- `middleearth-limb`: a traffic freighter at the tip (4 calls, 3,742 triangles), where `4f88ff3b6` drew a Y-wing a hunt called in
- `above-core`: three traffic X-wings (12 calls, 7,872 triangles); `old-rim` drew four at `4f88ff3b6`
- `belt`, `expanse-system` and `landing-middleearth`: the engines’ plume, 4 to 24 triangles

`gaming`’s lists differ only in the path of one row: the piranha plant’s mesh, 1 call and 6,000 triangles on both sides, listed as `Mesh / Group / …` at `4f88ff3b6` and `Group / Mesh / …` at the tip, the same draw. Calls and triangles are no higher at `low` at any pose for anything this lane draws. `arrival` at `low` is `endless/low.json`, this folder’s endless baseline at `low`.

**The pictures** at `low` are the before’s by the same rule: `landing-middleearth`, `far-rim`, `maw`, `overview`, `middleearth` and every endless pose but `in-nebula` within 7.7 RMS and 1.7 % of pixels apart, the rest by the planets’ spin, the station’s ring, the sun’s surface and the Cradle’s fog on the page’s clock (`middleearth-limb` 25 %, `station` 17 %, `falcon-sun` 14 %, `in-nebula` 11 %), Tempest in the same place over the sun at `falcon-sun` on both sides.

**The arrival’s frame time** (done item 10’s first look: at most 1.15 times the six planet poses’ median, `middleearth-limb`, `rickmorty`, `gaming`, `caribbean`, `middleearth` and `breakingbad`). At `low` the six’s median is 1,524.4 ms, so 1,753.1, and the arrival’s `frameMsMedian` is 1,068.7: within, though the endless run had the lighter load. At `mid` the six’s median of their mean frame times is 1,201.9 (the first attempt’s eleven; their medians weren’t written), so 1,382.1, and the arrival’s is 1,802.6, measured an hour later at a load of 13 to 19 against 4 to 11: over, as at both of PR 4c.2’s gates, where it was 1.19 to 1.48 times `overview`. The arrival draws the home system, what `overview` and `falcon-sun` draw, not a world’s day side, which is what the bound was set for. The frame-time measure is `perf-probe`’s, below.

### Frame time: `perf-probe`, three runs a side

```
CHROMIUM=… CHROME=… BASE=http://localhost:<5197|5194> QUALITY=<mid|low> OUT=lab/perf/4c-<before|after>-<tier>-<n> node scripts/perf-probe.mjs universe   (1470 × 956 at 2)
```

One run at a time, the sides in turn and the order flipped each round (before, after; after, before; before, after), `mid` from 03:34 to 03:53 and `low` from 03:53 to 03:58, at a load of 5 to 14 with the whole route’s first steps and the other lane’s browser beside them. Frame time p50 in ms. The after passes a phase when its median is at most the before’s median plus the larger of 2 % and the before’s spread (the plan’s rule; `load` isn’t held):

`mid`:

| phase | `4f88ff3b6` | median | spread | tip | median | bound | holds |
|---|---|---|---|---|---|---|---|
| settle | 1,812.5, 0, 0 | 0 | 1,812.5 | 0, 0, 0 | 0 | 1,812.5 | yes |
| idle | 1,953.6, 1,901.9, 3,387.9 | 1,953.6 | 1,486 | 2,630.2, 2,838.3, 2,666.5 | 2,666.5 | 3,439.6 | yes |
| fly | 1,880.4, 1,884.2, 2,288.2 | 1,884.2 | 407.8 | 1,905.7, 1,901.8, 2,678.9 | 1,905.7 | 2,292 | yes |
| play | 1,880.4, 1,884.2, 2,375.7 | 1,884.2 | 495.3 | 1,881.9, 1,955.4, 2,666.5 | 1,955.4 | 2,379.5 | yes |

`low`:

| phase | `4f88ff3b6` | median | spread | tip | median | bound | holds |
|---|---|---|---|---|---|---|---|
| settle | 0, 1,921.5, 0 | 0 | 1,921.5 | 0, 1,045.8, 0 | 0 | 1,921.5 | yes |
| idle | 1,984.4, 2,825.8, 1,798.8 | 1,984.4 | 1,027 | 3,376, 2,552.1, 2,590.7 | 2,590.7 | 3,011.4 | yes |
| fly | 2,264.6, 2,362.1, 2,511.9 | 2,362.1 | 247.3 | 2,234.3, 2,413, 2,607.5 | 2,413 | 2,609.4 | yes |
| play | 2,264.6, 2,434.8, 2,339.3 | 2,339.3 | 170.2 | 2,470, 2,457.1, 2,607.5 | 2,470 | 2,509.5 | yes |

Every phase holds at both tiers, and no run stopped, threw or logged an error. (`settle` is 4 s at under a frame a second, so most runs held one frame or none: a p50 of 0.) Two things differ, and both are the journey’s new start, not a slower scene:

- **`idle` is slower at the tip,** its median 2,666.5 ms against 1,953.6 at `mid` and 2,590.7 against 1,984.4 at `low`, round by round slower in four of six, and it holds only by the before’s spread. Before, the journey sat at the home system’s edge (`startAt`); now it sits at the arrival, the whole home system in front of it (the sun, the six stations, the belt, Tempest), with the crossing’s column flying through the view, which `perf-probe` doesn’t hold as a pose does. `fly` and `play`, which leave the spot, are 1.1 % and 3.8 % over at `mid` (medians) and 2.2 % and 5.6 % at `low`, each inside its bound.
- **The tip draws more there:** `play` drew 101 to 102 calls and 486 to 487 thousand triangles at `mid` against 87 to 91 and 477 to 481, and 35 to 53 calls at `low` against 25 to 45. The view from the arrival holds more of the home system than its edge did, and the crossing’s four ships fly in it.

At `low` the map was ready in 16.5 to 21 s on both sides, before the world had warmed (48 late pipelines in the first run), so `idle` and `fly` there carry the warm-up’s compiles on both sides alike. Each number is software GL’s at a frame or two a second on a shared machine; real-chip frame times are the owner’s to take. The reports are `before-4c2/perf-<tier>-<n>.json` and `after/perf-<tier>-<n>.json`.

### The contact sheet

```
node scripts/planet-contact-sheet.mjs --out lab/planets/contact-4c
```

Lane 5a’s, in Node, by the first attempt (done at 01:39): `lab/planets/contact-4c: 24 planets`. `contact/sheet.jpg` is its `sheet.png` as JPEG at 80, 2,304 × 2,528, 853 KB, and byte for byte lane 5b’s `contact-sheet.jpg`: the same seed, and nothing since lane 5b has changed what it draws.

Looked at as lane 5a’s Task 13 says. No two neighbours are alike: where two of a type sit side by side (Zheizhi and Oouamaiaeai, both ice continents, in the top row), one is teal and the other violet, and the 24 run through rock, desert, forest, ice, lava and ocean with mesas, dunes, ridges, craters, plateaus, continents, canyons and an archipelago. Each orbit map wears its ground’s colours: Dukvok’s amber land and purple sea are the same on its globe, its map and its ground, Aeaivo’s red seams on black, Xieequu’s greens. Land and sea show where the type has them (Dukvok’s archipelago; the continents worlds’ 3 km windows of ground fell on land). No ground is a flat plane, though Layooein’s forest plateau and Mifei’s mesas read nearly flat at 3 km. Whether that is “unique” is the owner’s eye’s.

### The repo’s checks

Against the tip’s lab server (port 5194), each check in turn from 03:58 to 06:06, beside the whole route and the other lane’s browser (a load of 9 to 17), with this checkout’s scripts. Every one that failed was run at `4f88ff3b6` too (port 5197), by the same script, the same morning; `navmap-check.mjs` changed since `4f88ff3b6` (Tasks 8 and 9’s modes), so its `desktop` mode there ran by the worktree’s own copy.

| check | tip | `4f88ff3b6` |
|---|---|---|
| `navmap-check.mjs` (all modes) | `desktop`: 9 ok, then FAIL “it opens at the neighbourhood’s zoom (universe)”, and the run stops at its drag (`from` undefined: no place name near the chart’s middle at the universe level) | the same 9, the same FAIL, the same stop |
| `navmap-check.mjs phone` | 10 of 10 ok, no page errors | |
| `navmap-check.mjs minimap` | 7 of 7 ok, no page errors (a ship left 9.6 million out pinned to the flat map’s edge, none with no save) | |
| `navmap-check.mjs far` | 7 of 7 ok, no page errors (Home waits out the charge, “Jumping home in 53 s”, jumps, never at super speed, keeps cruise) | |
| `navmap-check.mjs endless` | 37 of 37 ok, no page errors (Naerphae found by name from Loui in 3.0 s) | |
| `sector-check.mjs` | 6 ok, 6 FAIL, no errors: “going on to Gazorpazorp from the far side”, “the nav map opens on the sector’s chart”, “crew out on Gazorpazorp”, “at the Citadel”, “back through into the main map”, “home” | 8 ok, 4 FAIL, no errors: “the nav map opens on the sector’s chart”, “crew out on Gazorpazorp”, “back through into the main map”, “home” (06:19 to 06:58, a load of 12 to 18) |
| `flyto-check.mjs --fake` | 1 FAIL, “it goes by the portal first”; out of the jump 6.2 from Fakey | the same FAIL; out of the jump 6.3 |
| `links-check.mjs` | 2 ok, then “nothing at .universe-navmap-btn” | the same |
| `wonders-check.mjs` | “nothing at .universe-navmap-btn” | the same |
| `events-check.mjs rv` | ALL OK: a rift, through it 766 on and closed, a flare, a meteor stream of 16 and a bolt popping one, a bounty hunter alone (the Cousins), leviathans | |
| `flare-check.mjs xwing` | FAIL “the flare never started” and “the shockwave never reached the ship” (at `high`, 60 s of the wall’s for the flare to start), no page errors | the same two |
| `entry-check.mjs` | all ok, no errors: Middle-earth and Bird World straight into their worlds at cruise, Breaking Bad a crash at the boost that goes on into its world | |
| `landing-check.mjs` | Breaking Bad and Rick and Morty landed with their title cards; Middle-earth, the first, FAIL “landing”, “title card: null” and “crew never out”: `startFoot()` 2.5 s after the teleport found no planet to land on | the same three FAILs at Middle-earth, and Breaking Bad’s and Rick and Morty’s crews not out within its two minutes (“crew never out: out”), the load’s, as lanes 4b, 5b and 6b found |
| `RELAY=fake online-check.mjs --universe` | ALL OK: Alpha and Bravo hear each other on the map, each sees exactly one other pilot, the far and near tags, the roster, allies | |

Then, with the build served from `/dev/shm` through a link at `dist` (`npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir`: built in 1 min 30 s, 1.6 GB; the link and the folder removed after, `public/github.json` put back):

| check | tip | `4f88ff3b6` |
|---|---|---|
| `autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe,/fly` (07:10 to 07:15, a load of 13) | the eight flat pages and `/fly` ok in 3 to 16 s; `/` and `/universe` “no canvas: the 3D never started” at 104 and 103 s | not run: the smoke’s 90 s for a canvas in software GL is the branch start’s own, as lanes 4b, 5b and 6b found on `main`’s tree |
| `tour-check.mjs --no-build` (07:15 to 07:29) | classic 9 stops, recruiter 23, player 45 and mixed 58, every one passed; universe FAIL “the tour never opened on tp:tour”. Run again alone (`--tour universe`): it opened and went 10 stops, and failed at the 8th, “Stuck? Press ?: it asks for ? but ? opened nothing” | `--tour universe` twice, from the worktree with its own build (`npx vite build`, removed after): “the tour never opened on tp:tour” both times |

`tour-check.mjs` serves `dist/` with `vite preview` and builds it when it is older than the source, so it ran with `--no-build` against the link. No lane before this one had run it; the universe tour fails at `4f88ff3b6` too, and the tip got further.

No check failed at the tip that passed at `4f88ff3b6` but two steps of `sector-check.mjs`, “going on to Gazorpazorp from the far side” and “at the Citadel”, which failed the same way in lane 6b’s own runs of it, before any of this lane’s code (the gate’s “`sector-check.mjs`’s two more failures”, below). Run again alone after the second review, the tip and `4f88ff3b6` at once, “at the Citadel” failed on both sides, and “going on to Gazorpazorp from the far side” failed at the tip and passed at `4f88ff3b6` a second time, so by the plan’s rule it isn’t red-before (“After the second review of PR 4c.3”). None assumed where a fresh ship starts in a way the arrival broke, so none was given a start (the plan’s Step 4 commit has nothing to commit): `flyto-check.mjs` and `online-check.mjs` read the arrival’s line in the HUD and went on, `events-check.mjs` forced its events at the arrival, and the checks that need a place put the ship there themselves.

### The whole route at `mid`

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --shots lab/universe/route-mid
```

This run and the one at `low` below were taken at `f3a1554e1`, with that commit’s checklist: `workMs` judged on the one frame a row reads, the runner’s own rows judged there and then, and lane 2’s `start` row and lane 1’s three as now. The reviews of PR 4c.3 changed what it judges (`workMs` on the median over the ten frames a row times, the far layer’s pops at `life` and `events` too, the runner’s rows left to the checklist); the legs most over on one frame (`nebula`, `portal`, `resume` and `link`) were run again after the third review, and the whole route at both tiers by the gate after it (below).

A first run from 02:23, beside the measure’s two browsers and the other lane’s (a load of 16 to 20), was stopped at its second step: the first visit’s line never came within 120 s of the wall’s (the canvas was held behind the veil past it), and lane 4b’s gentle event not by 1,200 s. Its output is `lab/4c/t12b/route-mid-killed/` (ignored). The run that counts went from 03:34 to 05:33, beside `perf-probe` and the repo’s checks (a load of 8 to 15): exit 1, “4 failed”. Every step ran, in the spec’s order (`start`, `arrival`, `old-rim`, `boundary`, `system`, `nebula`, `gargantuan`, `climb`, `dive`, `ground`, `back`, `kinds`, `events`, then the extras). Its rows:

```
row       start      universe  ok    errors 0 pops 0 workMs 1.4/1.5 map ok frameMs 2465.8 within9 6 nearest 1417.38 next 4.7
row       start      universe  ok    errors 0 pops 0 workMs 0.6/1.5 map ok frameMs 1821.4 within9 6 nearest 773.96 next 2.6
row       arrival    universe  ok    errors 0 pops 0 workMs 0.4/1.5 map ok frameMs 1956.7 within9 6 nearest 833.8 next 2.8
row       old-rim    universe  ok    errors 0 pops 0 workMs 26.5/1.5 map ok frameMs 591.8 within9 15 nearest 3599.92 next 12
row       boundary   universe  ok    errors 0 pops 0 workMs 11.3/1.5 map ok frameMs 560.5 within9 10 nearest 4617.65 next 15.4
row       system     universe  ok    errors 0 pops 0 workMs 1.4/1.5 map ok frameMs 931.4 within9 15 nearest 2059.85 next 6.9
row       nebula     universe  ok    errors 0 pops 0 workMs 4.2/1.5 map ok frameMs 909.5 within9 10 nearest 2700 next 9 parallax {"predicted":148,"measured":150.7} roll {"stars":30,"cloud":30} inside 0.99
row       gargantuan universe  ok    errors 0 pops 0 workMs 7.8/1.5 map ok frameMs 732.8 within9 16 nearest 1568.94 next 5.2
row       climb      universe  ok    errors 0 pops 0 workMs 1.1/1.5 map ok frameMs 571.1 within9 15 nearest 3716.22 next 12.4
row       dive       fly       ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       ground     fly       ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       back       universe  ok    errors 0 pops 0 workMs 1.6/1.5 map ok frameMs 1399 within9 15 nearest 1136.51 next 3.8
row       kinds      universe  ok    errors 0 pops 0 workMs 2.9/1.5 map ok frameMs 585.6 within9 17 nearest 1954.32 next 6.5
row       events     universe  ok    errors 0 pops 0 workMs 1.1/1.5 map ok frameMs 609.7 within9 17 nearest 1244.75 next 4.1
row       portal     universe  ok    errors 0 pops 0 workMs 5.6/1.5 map ok frameMs 1048.5 within9 13 nearest 46.53 next 0.2
row       resume     universe  ok    errors 0 pops 0 workMs 14.6/1.5 map ok frameMs 1089.9 within9 16 nearest 1230.46 next 4.1
row       resume     universe  ok    errors 0 pops 0 workMs 28.8/1.5 map ok frameMs 1316.3 within9 12 nearest 329.63 next 1.1
row       resume     universe  ok    errors 0 pops 0 workMs 0.9/1.5 map ok frameMs 1652.4 within9 6 nearest 780.28 next 2.6
row       home       universe  ok    errors 0 pops 0 workMs 1.3/1.5 map ok frameMs 1193.4 within9 6 nearest 29.2 next 0.1
row       mini       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       act        universe  FAIL  errors 0 pops 0 workMs 1.7/1.5 map ok frameMs 831.4 within9 13 nearest 2355.5 next 7.9
row       link       universe  ok    errors 0 pops 0 workMs 28.3/1.5 map ok frameMs 910.9 within9 14 nearest 380.31 next 1.3
row       flat       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       travel     universe  FAIL  errors 0 pops 0 workMs 1.2/1.5 map ok frameMs 1621.7 within9 13 nearest 208.46 next 0.7
row       dock       universe  ok    errors 0 pops 0 workMs 1.3/1.5 map ok frameMs 707.8 within9 15 nearest 416.94 next 1.4
row       pick       universe  FAIL  errors 0 pops 0 workMs 1.1/1.5 map ok frameMs 1201.7 within9 16 nearest 1476.55 next 4.9
row       terminal   terminal  ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       life       universe  FAIL  errors 0 pops 109.78 workMs 0.9/1.5 map ok frameMs 650.6 within9 10 nearest 4210.09 next 14
row       fights     universe  ok    errors 0 pops 0 workMs 2.5/1.5 map ok frameMs 773.6 within9 15 nearest 2555.62 next 8.5
row       gas        universe  ok    errors 0 pops 0 workMs 2.1/1.5 map ok frameMs 697.6 within9 15 nearest 1115.08 next 3.7
row       map        universe  ok    errors 0 pops 0 workMs 1.1/1.5 map ok frameMs 600.1 within9 12 nearest 2448.17 next 8.2
```

and the checklist:

```
arrival     ok       starts at the arrival
rim         FAIL     crosses the old rim: old-rim: workMs 26.5 (budget 1.5)
boundary    FAIL     crosses a sector boundary: boundary: workMs 11.3 (budget 1.5)
system      ok       enters a generated system
nebula      FAIL     flies into a nebula: nebula: workMs 4.2 (budget 1.5)
gargantuan  FAIL     reaches a gargantuan: gargantuan: workMs 7.8 (budget 1.5)
climb       ok       climbs 50,000 units straight up
land        ok       lands on a generated planet
return      FAIL     returns: back: workMs 1.6 (budget 1.5)
things      FAIL     forces every kind of thing … once: kinds: workMs 2.9 (budget 1.5)
events      ok       … and every event once
extras      FAIL     every other step: portal: workMs 5.6 (budget 1.5); resume: workMs 14.6 (budget 1.5); resume: workMs 28.8 (budget 1.5); act: failed; act: workMs 1.7 (budget 1.5); link: workMs 28.3 (budget 1.5); travel: failed; pick: failed; life: failed; life: pops 109.78; fights: workMs 2.5 (budget 1.5); gas: workMs 2.1 (budget 1.5)
checklist FAIL
```

On every row: no console or page error, `map: ok` wherever the universe’s page was, at least three places within 9,000 (6 to 17) and the nearest within 6,000 (29 to 4,618), `frameMs` and `next` recorded. Lane 1’s three passed at `nebula` (parallax 148 predicted and 150.7 measured, the cloud turned 30° with the stars, 99 % of the frame in fog). Lane 4a’s eighteen lattice kinds were each drawn (`kinds`), and lane 4b’s thirty events each forced and going out in generated space (`events`), the rift, the wormhole, the trader, the waylay, the derelict, the storm front and the comet pass each played through. The first minute held on a desktop and a phone held upright: the line in the HUD’s prompt for its 6 s from the first frame shown, the crossing flying, Tempest named and in the open part’s upper half; the portal gave way to Rick’s cruiser; a resume came back by Ledex and by its moving planet (0.005 off the pilot’s offset), Start over gave a first visit, Home jumped home in one press, and the flat map showed the saved ship.

What failed, by kind:

- **`workMs`**, lane 2’s Expanse update on the frame a row is read, against its budget (1.5 ms at `mid`): over on 13 of the 26 universe rows, as Task 11 said it would be in this container (1.6 to 28.8 ms, the most on rows read on a fresh page or just after a jump). It fails eight legs of the checklist on its own. The bound is as the plan wrote it, not loosened.
- **Four steps:** `act` (“E at debris never salvaged it”), `travel` (“left behind by the planet E:1,0:0:0 within 30 s”), `pick` (“Ledex’s point never held still”) and `life` (“a pop of 110 px”). Each was run again alone, and at `4f88ff3b6`: below.

**The four again, alone** (`--route --only act,travel,pick,life`, the tip on 5194 and `4f88ff3b6` on 5197 at once, by this checkout’s check, 08:08 to 08:32, a load of 8 to 11; at `4f88ff3b6` its `start` has no first minute to judge, and a fresh page takes `startAt`):

| step | tip | `4f88ff3b6` |
|---|---|---|
| `act` | FAIL “E at debris never salvaged it” | the same |
| `travel` | FAIL “left behind by the planet E:1,0:0:0 within 30 s” | ok, “parked and carried 30 s” |
| `pick` | FAIL “Ledex’s point never held still” | the same |
| `life` | FAIL “a pop of 133 px” | FAIL “a pop of 118 px” |

- **`act`** is `main`’s, as lanes 5b and 6b found: the market’s hold took the salvage line.
- **`pick`** fails alike on both sides: it gives the star’s point on screen 30 s of the wall’s to hold within a pixel between two looks while the camera eases round to the ship’s new heading, at a frame a second or more apart here.
- **`life`’s pop** is on both sides. The step teleports the ship to five places, one of them ten million out, and boosts at each till something moves, and Task 11’s runner counts the far layer’s pops over the whole step, where lane 4b’s step had printed its own lines and recorded no row. Lane 2’s steps, which teleport once and then fly, had none, and the one other pop in both routes was `events`’ at `low`, where a wormhole throws the ship 44 sectors (it didn’t come again alone). So it is the far layer’s answer to a ten-million-unit teleport and back, not this lane’s; lane 2’s rule (“no wall of things popping in”) is about flying, and whether a step that teleports should be judged on it is the coordinator’s call. The bound wasn’t changed.
- **`travel`’s planet leg** failed its reading at the tip twice, and passed at `4f88ff3b6` once. A probe of the leg on both sides at once (`lab/4c/t12-travel-probe.mjs`, ignored; its lines are `endless/travel-probe-tip.txt` and `travel-probe-4f88ff3b6.txt`) shows why: the ship stays at the planet the whole time on both sides, its place the planet’s, no autopilot, no jump, but the scene carries it to the shared clock of the frame before (`state.carryT`, 1.5 to 3.5 s behind `spaceT` in software GL), so it is 0.84 to 2.18 off the park as it is now, the planet having moved on, and a single reading against the check’s bound of 1 passes or fails by how long that frame took. Both sides ended the probe outside 1. It is the bound at a frame every 2 s, not the arrival, and it passed at `low` in the whole route.

So nothing the route found at `mid` fails at the tip and passes at `4f88ff3b6` but `travel`’s one reading, which the probe puts down to the frame time.

### The whole route at `low`

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality low --url http://localhost:5194 --route --shots lab/universe/route-low
```

At `f3a1554e1`, with that commit’s checklist, as the run at `mid` above.

From 05:33 to 08:08, beside the repo’s checks and the other lane’s browser (a load of 8 to 17): exit 1, “8 failed”. Its rows:

```
row       start      universe  ok    errors 0 pops 0 workMs 3.5/1 map ok frameMs 3241.5 within9 6 nearest 1477.36 next 4.9
row       start      universe  ok    errors 0 pops 0 workMs 2.4/1 map ok frameMs 2455.6 within9 6 nearest 777.73 next 2.6
row       arrival    universe  FAIL  errors 0 pops 0 workMs 0.7/1 map ok frameMs 1772.4 within9 6 nearest 739.35 next 2.5
row       old-rim    universe  ok    errors 0 pops 0 workMs 4.8/1 map ok frameMs 1159 within9 15 nearest 3599.92 next 12
row       boundary   universe  ok    errors 0 pops 0 workMs 0.8/1 map ok frameMs 967.5 within9 10 nearest 4617.65 next 15.4
row       system     universe  ok    errors 0 pops 0 workMs 1.7/1 map ok frameMs 1426.8 within9 15 nearest 2059.85 next 6.9
row       nebula     universe  ok    errors 0 pops 0 workMs 5.7/1 map ok frameMs 2064.1 within9 10 nearest 2700 next 9 parallax {"predicted":148,"measured":151.2} roll {"stars":30,"cloud":30} inside 0.99
row       gargantuan universe  ok    errors 0 pops 0 workMs 7.5/1 map ok frameMs 1280 within9 16 nearest 1568.94 next 5.2
row       climb      universe  ok    errors 0 pops 0 workMs 7.1/1 map ok frameMs 1319.1 within9 15 nearest 3716.22 next 12.4
row       dive       fly       FAIL  errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       ground     fly       FAIL  errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       kinds      universe  ok    errors 0 pops 0 workMs 2.2/1 map ok frameMs 936.9 within9 13 nearest 3032.32 next 10.1
row       events     universe  FAIL  errors 0 pops 117.62 workMs 1/1 map ok frameMs 1148.1 within9 18 nearest 1244.75 next 4.1
row       portal     universe  ok    errors 0 pops 0 workMs 1/1 map ok frameMs 2009.2 within9 13 nearest 42.3 next 0.1
row       resume     universe  ok    errors 0 pops 0 workMs 6/1 map ok frameMs 833.7 within9 16 nearest 1230.46 next 4.1
row       resume     universe  ok    errors 0 pops 0 workMs 11.9/1 map ok frameMs 2363.5 within9 12 nearest 405.86 next 1.4
row       resume     universe  ok    errors 0 pops 0 workMs 4.5/1 map ok frameMs 1593 within9 6 nearest 762.05 next 2.5
row       home       universe  ok    errors 0 pops 0 workMs 25.1/1 map ok frameMs 2061.4 within9 6 nearest 29.2 next 0.1
row       mini       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       act        universe  FAIL  errors 0 pops 0 workMs 1.6/1 map ok frameMs 2131.1 within9 14 nearest 3777.16 next 12.6
row       link       universe  ok    errors 0 pops 0 workMs 3.3/1 map ok frameMs 2545.3 within9 12 nearest 304.16 next 1
row       flat       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       travel     universe  ok    errors 0 pops 0 workMs 1.3/1 map ok frameMs 1507.1 within9 12 nearest 346.92 next 1.2
row       dock       universe  ok    errors 0 pops 0 workMs 2.4/1 map ok frameMs 934.7 within9 15 nearest 416.94 next 1.4
row       pick       universe  FAIL  errors 0 pops 0 workMs 1.2/1 map ok frameMs 1257.4 within9 16 nearest 1476.55 next 4.9
row       terminal   terminal  ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       life       universe  FAIL  errors 0 pops 146.37 workMs 1/1 map ok frameMs 791.4 within9 10 nearest 4333.35 next 14.4
row       fights     universe  ok    errors 0 pops 0 workMs 1.3/1 map ok frameMs 829.7 within9 18 nearest 2003.5 next 6.7
row       gas        universe  ok    errors 0 pops 0 workMs 2/1 map ok frameMs 771.3 within9 12 nearest 1041.7 next 3.5
row       map        universe  ok    errors 0 pops 0 workMs 3.4/1 map ok frameMs 790.4 within9 12 nearest 2448.17 next 8.2
```

and the checklist:

```
arrival     FAIL     starts at the arrival: start: workMs 3.5 (budget 1); start: workMs 2.4 (budget 1); arrival: failed
rim         FAIL     crosses the old rim: old-rim: workMs 4.8 (budget 1)
boundary    ok       crosses a sector boundary
system      FAIL     enters a generated system: system: workMs 1.7 (budget 1)
nebula      FAIL     flies into a nebula: nebula: workMs 5.7 (budget 1)
gargantuan  FAIL     reaches a gargantuan: gargantuan: workMs 7.5 (budget 1)
climb       FAIL     climbs 50,000 units straight up: climb: workMs 7.1 (budget 1)
land        FAIL     lands on a generated planet: dive: failed; ground: failed
return      FAIL     returns: back: no row
things      FAIL     forces every kind of thing … once: kinds: workMs 2.2 (budget 1)
events      FAIL     … and every event once: events: failed; events: pops 117.62
extras      FAIL     every other step: resume: workMs 6 (budget 1); resume: workMs 11.9 (budget 1); resume: workMs 4.5 (budget 1); home: workMs 25.1 (budget 1); act: failed; act: workMs 1.6 (budget 1); link: workMs 3.3 (budget 1); travel: workMs 1.3 (budget 1); dock: workMs 2.4 (budget 1); pick: failed; pick: workMs 1.2 (budget 1); life: failed; life: pops 146.37; fights: workMs 1.3 (budget 1); gas: workMs 2 (budget 1); map: workMs 3.4 (budget 1)
checklist FAIL
```

On every universe row: no console or page error, `map: ok`, 6 to 18 places within 9,000, the nearest within 6,000 (29 to 4,617), `frameMs` and `next` recorded; `workMs` over `low`’s budget of 1 ms on 20 of 25. Lane 1’s three passed at `nebula` (148 predicted, 151.2 measured; 30° and 30°; 99 % in fog), the eighteen kinds were drawn and the thirty events forced and going out. The first minute held on a desktop and a phone (the line in the HUD’s prompt for 6 s from the first frame shown), the portal gave way, a resume came back by Ledex and by its planet (0.006 off), Start over gave a first visit, Home jumped, the flat map showed the ship, and lane 3’s `travel` carried the ship with its planet the whole 30 s at this tier. Eight steps failed: `arrival` (“no event by 24.22 s of the scene’s clock (1201 s of the wall’s)”), `dive` (“the flight never came up over e:0,0:74:0”) and with it `ground` and `back`, `events` (“a pop of 118 px”), `act`, `pick` and `life` (“a pop of 146 px”).

**The eight again, alone** (`--route --only arrival,dive,ground,back,events,act,pick,life` at `low`, both sides at once as at `mid`, 08:32 to 09:55, a load of 6 to 11):

| step | tip | `4f88ff3b6` |
|---|---|---|
| `arrival` | FAIL “no event by 23.47 s of the scene’s clock (1201 s of the wall’s)” | ok, a bloom at 22.67 s (1,150 s of the wall’s) |
| `dive` | FAIL “the flight never came up over e:1,0:256:1” | the same |
| `ground`, `back` | FAIL, after `dive` | the same |
| `events` | ok, the thirty, no pop | ok, no pop |
| `act` | FAIL “never salvaged it” | the same |
| `pick` | ok | ok |
| `life` | FAIL “a pop of 96 px” | ok, no pop |

- **`arrival`** (lane 4b’s): the first gentle event is picked 20 to 40 s into the scene’s clock, and the step waits 1,200 s of the wall’s for it. At `low` here a frame took about 2.5 s of the wall’s and at most 50 ms of the scene’s, so both sides saw only the first 23 to 24 s of that window, at the same rate (0.0196 and 0.0197 s of the scene’s a second): `4f88ff3b6`’s pick fell at 22.67 s, inside it, and the tip’s, in this run and the whole route, after it. It is the wall’s cap at this frame rate, as the route at `mid` shows (a convoy at 28.37 s, 1,082 s of the wall’s).
- **`dive`, `ground` and `back`** fail alike at `low`: the planet flight’s page doesn’t come up over the spot within the step’s wait here. They passed at `mid`.
- **`events`’ pop** in the whole route (118 px) didn’t come again, and **`pick`** passed alone.
- **`life`’s pop**: `life` was run alone twice more at `mid`, both sides at once (`--route --only life`, 09:56 to 10:15): the tip had no pop and then one of 117.51 px, `4f88ff3b6` one of 117.51 px both times, the same disc to the hundredth. Over every run here the step popped at the tip in five of six and at `4f88ff3b6` in three of four, 96 to 146 px. It is the far layer’s, on both sides (above, at `mid`).

So at `low` too, nothing fails at the tip and passes at `4f88ff3b6` but by a cap or a pop seen on both sides.

### The spec’s ten, checked

“What done looks like” (the design’s ten items), each where it’s checked and how it came out here. “Software GL” means a check whose bound this container can’t meet at a frame or two a second, red the same at `4f88ff3b6` where it was run there.

| # | item | where it’s checked | outcome |
|---|---|---|---|
| 1 | No end, no edge, no ceiling | the route’s `old-rim`, `boundary` and `climb` legs at `mid` and `low` (no pop, the map, the places round, 50,000 straight up); lane 2’s `ship.test.js` “has no roof, and SPACE keeps its own” | pass: in the whole route run again by the gate after the third review, `old-rim`, `boundary` and `climb` are `ok` legs at `mid` and `low`, `workMs` within its budget on the median (0.9 ms at each). Every leg’s other measures held. Task 12 judged lane 2’s `workMs` on the one frame read, and it was over its budget at `old-rim` and `boundary` (`mid`) and at `old-rim` and `climb` (`low`). The checklist now judges it as the plan has it, on the median over the ten frames a row times: within its 1.5 ms at `mid` on the short route, at the tip (0.9 to 1.1 ms in two runs) and at `4f88ff3b6` (0.8 and 1.2) (“After the second review of PR 4c.3”). The first review’s `takeMs` couldn’t fail, and is shown only |
| 2 | It seems populated, in every direction | lane 2’s `density.test.js` (three within 9,000 and one within 6,000 of 1,000 points); every universe row’s `within9` (6 to 18) and `nearest` (29 to 4,618) at both tiers; lane 4b’s `life` (something moved within 20 s at all five places: 0.4 to 12.9 s at `mid`, 0.7 to 12.25 s at `low`) | pass but for `life`’s row: something moved at all five places, and the row is red on the far layer’s pop across its teleports (96 to 146 px at both tiers; 117.51 px at both in the gate after the third review). That is red the same at `4f88ff3b6`: the same 117.51 px disc on both sides, below. The checklist judges pops at `life` as at every step since the second review (“After the second review of PR 4c.3”) |
| 3 | More than planets | lane 4a’s `catalogue.test.js` (the spec’s 23 entries, at least 20); lane 4b’s `sceneEvents.kinds.test.js` (thirty kinds) and `pacing.test.js` (three different events in ten minutes from every start); the route’s `kinds` (eighteen lattice kinds drawn) and `events` (thirty forced, each going out in generated space) at both tiers | pass in the steps: the eighteen kinds drawn and the thirty events going out at both tiers. The `events` leg is red at `low` on the far layer’s pop across the wormhole’s throw: Task 12’s 118 px didn’t come again alone, but the gate after the third review found it in its route and both sides at once, 117.62 px at the tip and at `4f88ff3b6` alike, so it is red the same before this lane. The checklist judges pops at `events`, whose wormhole a visitor sees, since the second review |
| 4 | Every place you see, you can go to | lane 3’s tests (`places/*.test.js`); the route’s `travel`, `dock`, `pick`, `link` and `flat` | pass but in software GL: `dock`, `link` and `flat` passed at both tiers; `travel` passed at `low` and failed its one reading at `mid`, the ship a frame behind its moving planet (the probe above, both sides alike); `pick` passed alone at `low` and failed at `mid` on its 30 s wait for a still point, on both sides. In the gate after the third review lane 3’s `link`, `pick` and `travel` each failed now and then, on both sides alike (`travel` on both at the same minute at `low`) |
| 5 | Nebulae stay put | lane 1’s three at `nebula` at both tiers (parallax 148 against 150.7 and 151.2, the cloud rolling with the stars, 99 % in fog); lane 4a’s `giants.test.js` (each form as discs at its true size, in the world) and the route’s `gargantuan` | pass |
| 6 | Generated planets are unique, and you can land on them | lane 5a’s tests (`planetLook.test.js`: 500 neighbours clearly apart); the route’s `dive`, `ground` and `back` (down, set down, walked 300 m, back in, `/universe/E:…` in orbit); the contact sheet | landing: pass at `mid`, and at `low` the flight’s page never came up within the step’s wait, on both sides (software GL). “Unique”: for the owner, by the contact sheet |
| 7 | The map is dynamic | lanes 6a and 6b’s tests; the route’s `map` at both tiers (the universe level, the neighbourhood, the table full, answers within 4 ms) and `mini`; `navmap-check.mjs`’s `phone`, `minimap`, `far` and `endless` | pass; `navmap-check.mjs desktop` stops at its eleventh step on both sides (lane 6b’s finding 23) |
| 8 | The first minute is a “wow” | Tasks 1 to 6’s tests (`arrivalGiant.test.js`, `arrival/*.test.js`, `traffic.cross.test.js`); the route’s `start` (a desktop and a phone held upright), `portal` and lane 4b’s `arrival`; `arrival.jpg` and `arrival-phone.jpg` | pass in the checks: the arrival in the Core by the site’s own pages (finding 1), Tempest above, the crossing flying, the line for its 6 s, a gentle event (a convoy at 28.37 s at `mid`; at `low` the step’s 1,200 s of the wall’s held only the first 23 s of the scene’s, on both sides; in the gate after the third review a bloom at 33.62 s at `mid` and a trader at 30.97 s at `low`). “A wow”: for the owner, by the two pictures |
| 9 | Nothing is lost | `npm test` (below); the repo’s checks, each as at `4f88ff3b6`; the replaced assertions (this lane’s: `gargantuans.test.js`’s one line and `holds.test.js`’s core kinds, Task 1); Start over giving a first visit again (`resume`’s round 3, both tiers) | pass |
| 10 | Phones still fly | the route at `low`; `perf-probe` at `low` (every phase within the noise rule); the `low` poses (calls and triangles no higher but by ships); the arrival pose’s `frameMsMedian` against 1.15 times the six planet poses’ (Step 2) | pass in software GL but for the arrival’s bound at `mid`: within at `low` (1,068.7 against 1,753.1), over at `mid` (1,070.4 against 760.8 in the gate’s one run with the planet poses, 1.62 times; 1.06 times `falcon-sun`), the arrival drawing the home system; left for the owner. Real-chip frame times are the owner’s |

### The gates

Run at `6fbe0d0ef` with this task’s evidence in the checkout (no code changed), the lab servers stopped and the worktree removed:

| check | outcome |
|---|---|
| `npm run lint` | clean, during the route’s re-runs |
| `npm test` | 2,054 files: 2,051 passed, 2 failed, 1 skipped; 22,450 tests: 22,440 passed, 2 failed, 8 skipped (516 s, 10:15 to 10:24, the other lane’s browser beside it). Both failures were time-outs under load: `scripts/assets-upload.test.mjs`’s “no tracked file or workflow holds a secret key or its role” (30 s) and `scripts/flight-island.test.mjs`’s “has every outside row marked…” (5 s). Run alone, both files passed, 17 tests of 17 in 8.1 s. So 2,053 files and 22,442 tests passed, and 8 skipped, as before; the task adds no test and no skip. |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 1 min 30 s (1 min 53 s with the prebuild), 1.6 GB; served to the smoke and `tour-check.mjs` through the `dist` link, then the link and the folder removed and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: boundary-breaks 473 (475), cycles 5 (5), big-files 22 (22), as at Task 1’s Step 0 |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

`scene.js` is 6,228 lines and `universe-endless-check.mjs` 772, as Task 11 left them: this task changed no code.

### Where it differs from the plan

- **The first eleven baseline poses at `mid`** are the first attempt’s, killed by a container restart before it wrote its JSON: their calls, triangles and mean frame times are its log lines (`*/mid-first-eleven.txt`), and `middleearth-limb` was run again with its draw list beside the three it hadn’t reached.
- **The endless and nebula poses went to `lab/universe/endless-4c/<tier>`**, not `lab/universe/endless/<tier>`, because lane 4b committed that folder as the endless baseline (the `.gitignore` lets it in) and the plan’s `--out` would have written over committed files; this lane’s are `endless/<tier>.json` here, and the committed ones are left for the coordinator.
- **The befores’ and afters’ JSON** is `before-4c2/` and `after/` (`mid-rest.json`, `low.json`, `endless-<tier>.json`, `perf-<tier>-<n>.json`) with no pictures: the shots, WebP, stayed in `lab/universe/`, and the pairs that differ most are described above.
- **`online-check.mjs --fake`** isn’t a mode of that check: its fake relays are `RELAY=fake` and its universe run is `--universe`, so it ran as `RELAY=fake node scripts/online-check.mjs --universe`.
- **The whole route ran beside `perf-probe` and the repo’s checks**, not alone, at a load of 8 to 17, and every step it failed was run again alone, the tip and `4f88ff3b6` at once, by this checkout’s check with `--route --only`; `4f88ff3b6`’s `start` has no first minute to judge and took `startAt`. A first run beside the measure, at a load of 16 to 20, was stopped at its second step.
- **`travel`, `life` and `arrival`** were looked into further than “run again”: a probe of `travel`’s planet leg on both sides, `life` twice more a side, and `arrival`’s clock rate on both.
- **`tour-check.mjs`** ran with `--no-build` against the `dist` link, and its universe tour at `4f88ff3b6` from the worktree’s own `npx vite build`, since the plan’s compare needs a build there; the smoke wasn’t run at `4f88ff3b6`, the plan naming its 90 s as the branch start’s.
- **No repo check was given a start**, so Step 4’s commit of its own has nothing to commit.
- **`high`** wasn’t measured: the coordinator held this lane to `mid` and `low`.
- **`arrival.jpg` and `arrival-phone.jpg`** are Task 10’s, at this code; the route’s runs shot them again and were put back, their copies in `lab/4c/t12b/route-*-evidence/`.
- **`HANDOFF-universe.md` was folded here** (this lane’s notes and lane 5b’s, and `tp-universe-where` added to the owner’s “Nothing a visitor can do is lost”, as the plan’s “when folded” note words it), where the plan’s Global Constraints leave the fold to the coordinator: this lane was the last on the branch and lane 5b’s notes left the fold to whoever came last, so the coordinator may keep it or fold again from the notes.


## The gate for PR 4c.3 (Tasks 10 to 12)

Run on 2026-12-01 at `f3a1554e1` (Task 12’s commit), in this checkout, from 10:26 to 10:55, on the shared machine with another lane’s dev server beside it (a load of 2.4 to 10). Task 12’s commit changed only this folder and `HANDOFF-universe.md`: `git diff 6fbe0d0ef f3a1554e1 -- src scripts` is empty, and `src/` is `290b0452c`’s, which every browser run of Tasks 10 to 12 used.

| check | outcome |
|---|---|
| `npm run lint` | clean (1 min 57 s) |
| `npm test` | 2,054 files: 2,053 passed, 1 skipped; 22,450 tests: 22,442 passed, 8 skipped, none failed (452.5 s, at a load of 5 to 10). Task 12’s run had two time-outs under load, each passing alone; this one had none. |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 23.4 s (41 s with the prebuild), 1.6 GB; the folder deleted and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: big-files 22 (22), boundary-breaks 473 (475), cycles 5 (5), lint-disables 54 (54), glsl-sites 610 (613), renderers 13 (14), loops 55 (58) |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

`scene.js` is 6,228 lines at `36703aaf9` (PR 4c.2’s second gate) and at the tip: this group changed no line of it. `universe-endless-check.mjs` is 748 lines at `36703aaf9` and 772 at the tip, under 800; `endless-first.mjs` is 689, `endless-route.mjs` 167, `endless-rows.mjs` 69, `nebula-shots.mjs` 173 and `firstMinute.js` 436.

### The group’s own checks, cited

Nothing the endless check, the poses, `perf-probe` or the contact sheet read has changed since Tasks 10 to 12 ran them, so their numbers stand and weren’t run again:

- **The endless check from the arrival, resuming and going home**: Task 10’s run at `mid`, and in both whole routes `start` (a desktop and a phone held upright), `portal`, the three `resume` rounds (by a system, by its moving planet 0.005 and 0.006 off, then Start over giving a first visit), `home`, `mini` and `link` all `ok`.
- **The whole route in the spec’s order** at `mid` and `low` (Task 12): exit 1 at both. Every step red at the tip was run again alone beside `4f88ff3b6`, and is red there too (`act`, `pick`, `dive` at `low`, `life`’s pop), or was put down to the frame time on both sides (`travel` at `mid`, by a probe of both: the ship a frame behind its moving planet, 1.06 to 2.18 off the park at the tip and 0.84 to 1.43 at `4f88ff3b6`, against a bound of 1, each in step with how long that side’s frames took, about 0.6 for every second behind), or to the wall’s cap at this frame rate (`arrival` at `low`). `workMs` is over its budget at `4f88ff3b6` too: 5.5 and 3.1 ms at `mid` in its re-run, against 1.5.
- **`perf-probe`**, three runs a side at `mid` and `low`: every phase within the noise rule (Task 12’s tables).
- **The contact sheet**: 24 planets, `contact/sheet.jpg`, 853 KB.
- **The baseline poses at `mid`**: recomputed here from the committed JSON by Task 12’s compare (`before-4c2/` against `after/` and `endless/`: the four of `mid-rest.json`, `middleearth-limb`, `landing-middleearth`, `station` and `far-rim`; the first eleven’s calls, triangles and mean frame times are their lines, `*/mid-first-eleven.txt`, committed after the review), calls and triangles are no higher at the tip but by ships (traffic, a hunt’s wing, a hunter’s TIE bomber at `veil-side` on `4f88ff3b6`’s side, the engines’ plume) and the one row known to vary. Every pose has `crossing: null` and no errors.

**`sector-check.mjs`’s two more failures.** Task 12’s table has it failing six at the tip and four at `4f88ff3b6`; the two more are “going on to Gazorpazorp from the far side” and “at the Citadel”. Neither is the arrival’s. The tip’s log read the ship “out at −391945 −195 −54767 · The portal’s got you! · going on to rmportal”, the very reading, to the unit, of both of lane 6b’s runs (its start and its tip, before any of this lane’s code: `lab/6b-t12/checks-*/sector.log` in lane 6b’s checkout), which failed the same step. And “at the Citadel” failed with the nav map open over the Citadel (`sector-1-citadel.png`; the step before’s M hadn’t opened it within its 2.5 s, and it was open by then), which is lane 6b’s start’s shot of that step too, where it failed the same. Both are the check’s waits on the wall’s clock, red at the tree before this lane. The second review’s re-run, alone and both sides at once, bears that out for “at the Citadel”, red on both, and not for “going on to Gazorpazorp from the far side”, red at the tip and not at `4f88ff3b6` a second time (“After the second review of PR 4c.3”).

### The arrival’s frame time, in one run with the planet poses

Task 12 set the arrival’s `frameMsMedian` at `mid` against the six planet poses’ mean frame times from a run an hour earlier, at a lighter load, since their medians weren’t written. Plan Task 7 says the measure in the same hour is the one that counts, so the gate took it in one run:

```
CHROMIUM=… CHROME=… node scripts/universe-check.mjs --url http://localhost:5194 --quality mid --frames 3 --poses overview,middleearth-limb,rickmorty,gaming,arrival,caribbean,middleearth,breakingbad,falcon-sun --draws --out lab/universe/gate-4c-3/mid
```

On the lab server (port 5194, `npx vite --config lab/4c/vite.lab.config.mjs`, stopped after), 10:35 to 10:54, a load of 2.4 to 9.2. Exit 0, no page errors, `crossing: null` at every pose. `gate-4c-3/mid.json` is its report.

| pose | calls, triangles | set aside | the same as PR 4c.2’s second gate (`gate-4c-2r/mid.json`) | `frameMsMedian` |
|---|---|---|---|---|
| `overview` | 103, 526,477 | 91, 521,582 | yes | 763.2 |
| `middleearth-limb` | 35, 64,753 | 39, 74,929 | yes | 669.3 |
| `rickmorty` | 36, 65,941 | 40, 76,055 | yes | 816.2 |
| `gaming` | 39, 75,117 | 43, 85,281 | yes | 653.9 |
| `arrival` | 95, 520,100 | 95, 523,348 | yes, and a Slave I (1 call, 1,495 triangles) | 1,070.4 |
| `caribbean` | 35, 56,811 | 39, 66,989 | yes | 514.9 |
| `middleearth` | 35, 64,751 | 39, 74,929 | yes | 702.8 |
| `breakingbad` | 61, 58,951 | 65, 69,369 | yes | 634.3 |
| `falcon-sun` | 75, 503,677 | 74, 506,827 | yes | 1,011.4 |

`overview`’s report is higher (103 calls against 94), but its draw list is one call lower (108 against 109) and 2,194 triangles higher: three traffic X-wings where the gate before had three TIEs, and the row known to vary (the report’s count leaves out passes the lists count, as Task 1 found at `station`). `arrival`’s list holds a Slave I, a bounty hunter in traffic, one of the fleet’s models whose name the set-aside rule doesn’t catch (as the TIE interceptor and the TIE bomber before it). Nothing else differs.

**The six planet poses’ median is 661.6 ms, so the plan’s bound is 760.8, and the arrival’s is 1,070.4: 1.62 times, over.** It is 1.40 times `overview` and 1.06 times `falcon-sun` in the same run. The cause is what the view holds: the arrival frames the home system, 95 calls and 520,100 triangles (the sun, the six stations, the belt and Tempest, with the Falcon over the sun), what `overview` and `falcon-sun` draw, where a planet pose draws a world’s day side, 35 to 61 calls and 56,811 to 75,117 triangles. In software GL its frame costs what the home system’s does at `falcon-sun`. Bringing it under the bound would mean drawing less of the home system at the first minute, which the spec’s first minute and the owner’s 2026-11-18 design put in view, so it isn’t changed here: it is the coordinator’s and the owner’s, and a real chip’s to measure. `perf-probe`’s phases, which the ten-row table holds done item 10 to, hold at both tiers (Task 12).

## After the review of PR 4c.3

The review of Tasks 10 to 12 left one important finding and five minor ones. Each was checked against the code and the evidence, found to hold, and fixed:

1. **The runner’s own rows are the checklist’s to judge.** After a step on the universe’s page that recorded no row of its own (`kinds`, `act`, `events`, `life`, `fights`, `travel`, `dock`, `pick`, `map`, `gas`), Task 11’s runner called `record(name)`, which applied lane 2’s rule there and then, its pops counted from the step’s start. `life` and `events` teleport the ship next to things inside their bodies (five places, one ten million out; a wormhole’s throw of 44 to 62 sectors), so the far layer’s disc whole the frame after failed them with or without `--route`, where lane 4b’s `--only life` had exited 0 (its README, Task 12 and PR 4b.2’s second review). `record` now takes `{ judge: false }`, and the runner’s own row uses it: it is pushed, printed and left to the checklist, which decides the exit with `--route` alone. `step()`’s six, and the steps that record their own rows, still fail there and then, as lane 2’s did. And the checklist leaves `pops` unjudged at `life` and `events` (`MEASURES.pops.skip`), their row printing `pops —`; every other measure is judged there still.
2. **The checklist judges the Expanse’s time taking sectors in.** `workMs` is the Expanse’s whole `update()` on one frame, where `expanseMs` budgets only the loop that takes in what the workers sent back, so the route’s checklist could not pass in this container (13 of 26 rows over at `mid`, 20 of 25 at `low`). `expanse.js` keeps `takeMs()` beside `workMs()`: its time when it stopped taking sectors in, on the budget’s own clock, from the update’s start. Each row now carries `takeMs`, its median over the ten frames `record` already times, judged against `workBudget`; `workMs` is shown beside, recorded and unjudged.
3. **The evidence the README cites is committed.** The `.gitignore`’s `*.log` kept out the first eleven `mid` poses’ lines and the travel probe’s; they are `before-4c2/mid-first-eleven.txt`, `after/mid-first-eleven.txt`, `endless/travel-probe-tip.txt` and `endless/travel-probe-4f88ff3b6.txt` now, and the README names them so.
4. **Two of `sector-check.mjs`’s steps** failed at the tip and passed at `4f88ff3b6`; Task 12’s sentence after the repo’s checks now names them and points to the gate’s explanation.
5. **Done item 10’s row** gives the arrival’s bound as over at `mid` (1,070.4 ms against 760.8, 1.06 times `falcon-sun`), left for the owner.
6. **Home’s watch in the route’s page is cleared when its step ends.** `homeGo`’s 250 ms interval stopped only once the ship was home with no jump; if Home never brought it home, the step failed and the interval kept polling for the rest of the route. It is kept on `window.__homeWatch`, and `homeStep` clears it after `step()` returns, however it came out (and a second press clears the first’s).

And the fold of `HANDOFF-universe.md` is recorded under Task 12’s “Where it differs from the plan”; the hand-off notes and `HANDOFF-universe.md` say what this review changed.

The tests, each seen failing first:

- `endless-route.test.mjs`: the runner records its own rows with `{ judge: false }` (it passed none); “judges the Expanse’s time taking sectors in against its budget, and shows its whole update unjudged” (a row with `workMs` 26.5 passes, one with `takeMs` 2.1 fails “takeMs 2.1 (budget 1.5)”, a row without either names it); “leaves the far layer’s pops unjudged at life and events, whose bodies teleport the ship next to things” (117.51 and 118 px pass, 6 px at `kinds` fails, and `life`’s `map: FAIL` still fails its leg); the table prints `takeMs` against its budget and `pops —` at `life`. The test that held `workMs` to the budget (“passes a clean run…”) now holds `takeMs` to it, its successor.
- `endless-rows.test.mjs`: “records without judging when asked, the checklist’s to judge” (a 117.5 px pop, one place within 9,000, the nearest 7,000 off and the ship off the chart: nothing failed, the row kept); the first row’s `takeMs` is the median of the ten frames’ (0.03 among 0.01 to 1.7).
- `expanse.test.js`: “times its taking sectors in on its budget’s own clock, apart from the rest of its update”, on a clock a millisecond a look: with a budget of 2.5 ms two of three sectors are taken in, `takeMs()` is at least the budget and under `workMs()`, and with nothing left to take it is under the budget. It failed with no `takeMs`.
- `endless-first.test.mjs`: “stops watching the trip in the page when Home never brought the ship home”: no timer left after the step. It failed with one.

### In the browser

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://127.0.0.1:5194 --only life
```

On the lab server (port 5194, the lab config, stopped after), 11:19 to 11:25, a load of 2.3 to 9 with another lane’s tests beside it. Exit 0, “ok”, no page errors. `life` found something moving within 20 s of the scene’s clock at all five places (held 1.45 s, deep 6.4, above 2.55, far 5.55 with a leviathan, home 2.25). Its row:

```
row       start      universe  ok    errors 0 pops 0 workMs 4.1 takeMs 0/1.5 map ok frameMs 1534.6 within9 6 nearest 797.12 next 2.7
row       life       universe  ok    errors 0 pops — workMs 0.8 takeMs 0/1.5 map ok frameMs 254.9 within9 6 nearest 1179.26 next 3.9
extras      ok       every other step: portal not run; …
checklist ok
```

The far layer’s pop across `life`’s teleports came again, the same disc as both sides’ runs in Task 12 (117.51 px, in the row’s printed read), and is left unjudged. `takeMs` was 0 to the hundredth on both rows, where `workMs` on the frame read was 4.1 and 0.8: the Expanse spends next to nothing a frame taking sectors in once they’re in. The whole route wasn’t run again.

`scene.js` is 6,228 lines before and after: this review changed no line of it. `universe-endless-check.mjs` is 776 lines (772 before: its header says what the runner’s rows and `takeMs` are), `endless-first.mjs` 696, `endless-route.mjs` 174, `endless-rows.mjs` 78 and `expanse.js` 398.

## After the second review of PR 4c.3

The second review of Tasks 10 to 12 left one important finding and four minor ones. Each was checked against the code and the evidence, and held:

1. **The Expanse’s time is judged on a figure that can fail.** The first review’s fix judged `takeMs`, the Expanse’s time taking sectors in, against `expanseMs`. The loop that takes them in stops once the budget is spent (`while (inbox.length && performance.now() − t0 < budget.expanseMs)`), so `takeMs` is held to the budget by construction, give or take one sector’s take. And a row reads it after its step has waited for its 27 sectors, when nothing is left to take, so it was 0 to the hundredth on every row (the first review’s `life` run, above, and every row of the tip’s below). It couldn’t fail. The checklist judges `workMs` against `workBudget` again, as the plan’s Task 11 has it, now the median over the ten frames `record` times rather than lane 2’s one frame read before them. `takeMs` is shown beside it and never judged (`MEASURES.takeMs`, “shown, not judged”). The first review’s item 2 is undone by this.
2. **The far layer’s pops are judged at `life` and `events` again.** `MEASURES.pops.skip` is gone, undoing the first review’s item 1’s last sentence. A wormhole’s throw of 44 to 62 sectors is something a visitor sees, so a pop across it is the checklist’s to catch. `life`’s pop across its debug teleports is red the same at `4f88ff3b6` (Task 12: the same 117.51 px disc on both sides), so it is named red-before rather than let off; the ten-row table’s items 2 and 3 say so. The runner’s own row is still recorded unjudged (the first review’s item 1), so `--only life` without `--route` exits as lane 4b’s did.
3. **A row reads `takeMs` only where the Expanse has it** (`ex.takeMs?.() ?? null`; the table prints `takeMs none`), so this checkout’s check runs against `4f88ff3b6`’s tree, whose Expanse has none, as the pair below did.
4. **The short route and `home` again, and the gates**, at `66b236e7d`: below.
5. **`sector-check.mjs` alone, the tip and `4f88ff3b6` side by side**: below.

The tests, each seen failing first:

- `endless-route.test.mjs`: the plan’s row with `workMs` 2.1 at `old-rim` fails its leg “workMs 2.1 (budget 1.5)” again, as the plan’s test had it before the first review. “judges the Expanse’s whole update, the median over the frames a row times, against its budget, and shows its time taking sectors in unjudged” is the successor of the first review’s “judges the Expanse’s time taking sectors in against its budget…”: 26.5 ms at `old-rim` fails “old-rim: workMs 26.5 (budget 1.5)”, a missing `workMs` fails, and a `takeMs` of 2.1 or none passes. “judges the far layer’s pops on every step on the universe’s page, life and events too” is the successor of “leaves the far layer’s pops unjudged at life and events”: 117.51 px at `life` and 118 at `events` fail their legs. The table prints `workMs 0.6/1.5 takeMs 0.3`, `pops 117.51` at `life` and `takeMs none`.
- `endless-rows.test.mjs`: a row’s `workMs` is the median of the ten frames’ (1.3 among 0.8 to 26.5, where lane 2’s one frame read 0.84); “records on a tree whose Expanse has no takeMs” (no throw, `takeMs: null` in the row and its line). It threw “ex.takeMs is not a function” before.

`npx vitest run scripts`: 223 files, 2,070 tests passed and 2 skipped. `npx eslint` on the five files changed: clean.

### In the browser

On the lab servers (`npx vite --config lab/4c/vite.lab.config.mjs`): the tip on 5194, and `4f88ff3b6` on 5197 from a scratch worktree at `/dev/shm/lane-4c-before` (its `node_modules` a link to the main checkout’s, a Vite cache of its own), by this checkout’s scripts, each pair at once. The servers were stopped and the worktree removed after (`lab/4c/r2-run.sh`, ignored). The runs’ output is this folder’s `review2/` (`route-tip.txt`, `route-4f88ff3b6.txt`, `route-tip-alone.txt`, `sector-tip.txt`, `sector-4f88ff3b6.txt`, and `runs.txt` and `gates.txt` with their times and loads).

**The short route, both sides at once** (11:46 to 12:04, a load of 5 to 13, the other lane’s browser beside them):

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --only start,old-rim,boundary,home
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5197 --route --only start,old-rim,boundary
```

| row | tip | `4f88ff3b6` |
|---|---|---|
| `start` (a phone, then a desktop) | FAIL “the line: no line within 120 s of the wall’s”; `workMs` 0.7 and 0.7 | FAIL: no first minute there (`__universeDebug.first` is the tip’s), so no row |
| `old-rim` | ok, `workMs` 0.9 | ok, `workMs` 0.8 |
| `boundary` | ok, `workMs` 1 | ok, `workMs` 1.2 |
| `home` | ok, one press from 360,000 out, `workMs` 0.7 | not run (Home is Task 9’s) |

Every row: no error, no pop, `map: ok`, the places round as Task 12 had them; `takeMs` 0 at the tip and `none` at `4f88ff3b6`. The Expanse’s whole update, on the median over the ten frames, was within its 1.5 ms on every row on both sides. The tip’s `start` was loading beside `4f88ff3b6`’s first page, whose server was making its Vite cache from nothing, and its line didn’t come within the check’s 120 s; so the tip ran again alone.

**The short route at the tip alone** (12:48 to 13:08, a load of 6 to 10):

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --only start,old-rim,boundary,home
```

Exit 0, “ok”, no FAIL line and no page errors, as the plan’s Task 11 Step 4 expects:

```
row       start      universe  ok    errors 0 pops 0 workMs 0.8/1.5 takeMs 0 map ok frameMs 2676.2 within9 6 nearest 1377.61 next 4.6
row       start      universe  ok    errors 0 pops 0 workMs 1/1.5 takeMs 0 map ok frameMs 1702.3 within9 6 nearest 832.6 next 2.8
row       old-rim    universe  ok    errors 0 pops 0 workMs 1.1/1.5 takeMs 0 map ok frameMs 633.2 within9 15 nearest 3599.92 next 12
row       boundary   universe  ok    errors 0 pops 0 workMs 0.9/1.5 takeMs 0 map ok frameMs 465.5 within9 10 nearest 4617.65 next 15.4
row       home       universe  ok    errors 0 pops 0 workMs 1/1.5 takeMs 0 map ok frameMs 1402.1 within9 6 nearest 29.2 next 0.1
arrival     ok       starts at the arrival: arrival not run
rim         ok       crosses the old rim
boundary    ok       crosses a sector boundary
…           not run  (system, nebula, gargantuan, climb, land, return, things, events)
extras      ok       every other step: portal not run; … map not run
checklist ok
```

The line said “The home system: my pages round the sun, with Tempest rising behind them” from 118.20 to 124.20 s of the page’s, inside the check’s 120 s only because that wait began as the page came up, not once the canvas showed (the third review of PR 4c.3); the crossing was flying, Tempest named and 0.24 down the open part; on a phone held upright the park was made again for its open part; Home took the ship home in one press from 360,000 out. The Expanse’s whole update was 0.8 to 1.1 ms on the median, within mid’s 1.5 on every row, where Task 12’s one frame read 26.5 at `old-rim` and 11.3 at `boundary`. So on these legs the plan’s bound holds and is judged on a figure that can fail. The whole route hasn’t been run again: Task 12’s one-frame reads were highest on fresh pages and just after a jump (`resume` 28.8, `link` 28.3, `nebula` 4.2 at `mid`), and the median there is unmeasured.

**`sector-check.mjs`, alone, both sides at once** (12:04 to 12:48, a load of 7 to 12; `BASE=http://localhost:<5194|5197> OUT=lab/4c/r2/sector-<tip|before> node scripts/sector-check.mjs`; the script hasn’t changed since `4f88ff3b6`):

| step | tip | `4f88ff3b6` |
|---|---|---|
| autopilot to Gazorpazorp, from home | ok | ok |
| through the portal into the sector on the way | ok | ok |
| going on to Gazorpazorp from the far side | FAIL: “out at −391945 −195 −54767 · The portal’s got you! · going on to rmportal” | ok: “out at −23 20 −65599 · Through the portal: The Central Finite Curve · going on to gazorpazorp” |
| at Gazorpazorp | ok | ok |
| the nav map opens on the sector’s chart | FAIL | FAIL |
| landing on Gazorpazorp | ok | ok |
| crew out on Gazorpazorp | FAIL | FAIL |
| autopilot to the Citadel | ok | ok |
| at the Citadel | FAIL | FAIL |
| autopilot home | ok | ok |
| back through into the main map | FAIL | FAIL |
| home | FAIL | FAIL |
| errors | one, React’s “Maximum update depth exceeded” | none |

- **“At the Citadel”** failed on both sides: red-before, as the gate said.
- **“Going on to Gazorpazorp from the far side”** failed at the tip and passed at `4f88ff3b6`, as in Task 12’s pair. Two same-hour pairs out of two, so by the plan’s rule it isn’t red-before, whatever lane 6b’s runs found. What it reads: the check parks the ship 63 units off the portal (`lookAt`), at `z` −54,747, already past the next step’s `z < -20000`; that step passes at once, and the autopilot is read straight after `travel()`. The autopilot turns the ship into the portal, the Rift’s grab carries it round and in (`pull.js`), and the crossing comes up to 2.5 s of the wall’s after (`CROSS.most`), each on a frame. So the read finds the ship through, or held in the grab at the portal’s middle (the tip’s reading, the portal’s own spot to a few units, the same in every run), by how many frames the page drew between `travel()` and the read. Lane 6b’s start, with none of this lane’s code, failed it the same way. Why the tip lost it in both pairs isn’t known: nothing of this lane’s touches the portal, the grab or the autopilot (`pull.js`, `portals.js` and `nav.js` are as at `4f88ff3b6`), and its frames may have been slower there. It is left as a finding for the coordinator: the check waiting on the crossing itself rather than on `z`, or a run on a real chip, would settle it. The check wasn’t changed here.
- **The update-depth error** is the one lane 6b’s start had (its README, Task 12’s checks); `4f88ff3b6` had none this time, and the tip none in Task 12.

### The gates

Run at `66b236e7d` (this review’s code; the evidence uncommitted beside it) from 13:08 to 13:18, after the browser runs, at a load of 4 to 9 with another lane beside it (`lab/4c/r2-gates.sh`, ignored):

| check | outcome |
|---|---|
| `npm run lint` | clean (113 s) |
| `npm test` | 2,054 files: 2,053 passed, 1 skipped; 22,456 tests: 22,448 passed, 8 skipped, none failed (402 s). One more than the review’s count at `1cfce4fc6` (22,447 passed): the rows’ test of a tree with no `takeMs` |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 24.8 s (41 s with the prebuild), 1.6 GB; the folder deleted and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: big-files 22 (22), boundary-breaks 473 (475), cycles 5 (5), lint-disables 54 (54), glsl-sites 610 (613), renderers 13 (14), loops 55 (58) |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

`scene.js` is 6,228 lines before and after: this review changed no line of it. `universe-endless-check.mjs` is 776 lines (its header’s two sentences on the Expanse’s time reworded), `endless-route.mjs` 174, `endless-rows.mjs` 82, and `expanse.js` 398, unchanged.

## After the third review of PR 4c.3

The third review of Tasks 10 to 12 left one important finding and five minor ones. Each was checked against the code and the evidence, and held:

1. **`start` read the canvas’s hidden time too early.** It read `window.__glOff` as soon as the page was up, before it waited for the line. The canvas wasn’t shown yet, so the init script’s interval was still running, and the value was only where it had got to, not its last tick before the host turned `'on'` (the plan’s Task 10 Step 1 item 4). So `line.from >= tOff` held whatever the scene did, and the check that the line begins only once the canvas can be seen couldn’t fail; it is also the one check that wires the scene’s `shown()` to the real host. The 120 s wait for the line began at the page’s start too, where the canvas can show 90 s or more later in software (the second review’s side-by-side `start` failed so). `shownLine` now waits for the host’s `data-gl` to be `'on'` (the page’s own wait, 600 s), then for the line (120 s), reading `__glOff` in the same look that first finds the line: the interval clears itself at `'on'`, so the value is final. That look also starts the watch on the HUD’s prompt, so the line is looked for there from the first look that finds it: the first browser run of the fix read it one look later and found it over (“over when read”), its 6 s spent on three looks a frame apart. Task 10’s “`__glOff` is a bound only” is corrected above, with the probe that contradicts it; every log’s “hidden till” was the early read.
2. **`takeMs` is gone.** The first review added it to `expanse.js` for the checklist to judge, the second left it shown and unjudged, and it read 0 on every row. It is out of `expanse.js` (as at `4f88ff3b6` again), the rows and `MEASURES`.
3. **The whole route’s tables were the old checklist’s.** Task 12’s two runs were taken at `f3a1554e1`, before the reviews changed what the checklist judges; the two sections now say so. The legs whose one-frame `workMs` was furthest over were run again on the median: below.
4. **`start`’s rows are judged whatever `--only` names.** Every run runs `start` and records its rows, but the checklist printed the arrival leg “not run” unless `--only` named it. `checklist()` treats `start` as always asked for.
5. **`nebula-shots.mjs` has a test beside it**, `nebula-shots.test.mjs`, on a fake page in Node: a camera held as `state.held.view` holds it and a shot that draws the Veil’s cloud, an ellipse in its own plane, through it. A cloud that is a place passes lane 1’s three (the parallax 112.5 px predicted and measured within 2, the cloud turning with the view’s 30°, the fog over the whole frame inside); a picture riding the camera fails the parallax and the roll, and a fog over 30 % of the frame fails inside; a shot of the wrong size throws. `hideAround` adds its style and marks the canvas, and `showAround` takes the style away.
6. **`sector-check.mjs`’s “going on to Gazorpazorp from the far side”** stays in the coordinator’s list as it was (the hand-off notes and `HANDOFF-universe.md`): a check that waits on the portal’s crossing, not the autopilot read straight after `travel()`, is the follow-up. Nothing changed here.

The tests, each seen failing first:

- `endless-first.test.mjs`: “the line on the route’s page, from when the canvas could be seen”, on a fake page whose `__glOff` advances every look till the host turns `'on'`: a line begun at 50 s, the canvas shown at 60, fails “it began at 50 s of the page’s, before the canvas was shown (hidden at 59.75 s)”, where the step before passed it with `tOff` 0.25; a line once it was passes, in the HUD’s prompt; with looks 2.5 s apart the prompt is still looked for while the line is live (it read “over when read” before); a line that never came, and a canvas never shown, are named.
- `endless-route.test.mjs`: “judges start’s rows whatever --only names” (`--only old-rim` with a `start` row 7,000 from the nearest fails the arrival leg; it was “not run”). The tests of `takeMs` are gone with it, and the table’s and the row’s tests pin rows without it.
- `endless-rows.test.mjs`: the row has no `takeMs`; the test of a tree without one is gone with it.
- `expanse.test.js`: “times its whole update on its budget’s own clock”, the successor of the `takeMs` test: with two sectors taken in, `workMs()` is over the 2.5 ms budget, and with nothing left to take it is less, and there is no `takeMs`.

### In the browser

On the lab server (`npx vite --config lab/4c/vite.lab.config.mjs`, port 5194, stopped after each run; the pictures the runs shot over put back). The runs’ output is this folder’s `review3/` (`route-tip.txt`, `link-tip.txt`, `link-4f88ff3b6.txt`, `route-tip-final.txt`, and `runs.txt` with their times and loads).

**The legs most over on one frame, on the median** (13:42 to 14:11, a load of 3.2 to 8.1, with the fix as it first was):

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --only start,nebula,portal,resume,link
```

Exit 1, “the checklist failed”: no FAIL line and no page error, every step’s own checks passed, and the checklist failed on `workMs` alone.

| row | `workMs` on the median (budget 1.5) | Task 12’s one frame at `mid` |
|---|---|---|
| `start` (a phone, then a desktop) | 0.8, 0.7 | 1.4, 0.6 |
| `nebula` | **1.7** | 4.2 |
| `portal` | 0.2 | 5.6 |
| `resume` (by Ledex, by its planet, after Start over) | **1.8**, **1.6**, 0.8 | 14.6, 28.8, 0.9 |
| `link` (lane 3’s, at `E:1,0:0:0`) | **1.6** | 28.3 |

Every row: no pop, `map: ok`, 6 to 16 places within 9,000 and the nearest 42 to 2,700 off. Lane 1’s three passed at `nebula` (148 px predicted and 150.7 measured, the cloud turned 30° with the stars, 99.5 % of the frame in fog); the portal gave way to Rick’s cruiser 68 s from the page’s start; the resume came back by Ledex unmoved and by its planet 0.004 off the pilot’s offset, and Start over gave a first visit; the three links over a save started where they say. The line was noted at 124.35 s of the page’s, the canvas last seen hidden at 121.54 s, and so began once it could be seen; but it was over when read (above, item 1), so the next run.

On the median, the rows read on a fresh page are just over the budget (0.1 to 0.3 ms) where on one frame they were 3 to 19 times it. **Lane 3’s `link` row at both sides at once** (14:12 to 14:19, a load of 1.5 to 7.7; `4f88ff3b6` from a scratch worktree at `/dev/shm/lane-4c-before` on 5197, removed after; each run stopped once its `link` row was printed, so each then printed “link: page.reload: …” as its browser closed under it):

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:<5194|5197> --route --only link
```

| row | tip | `4f88ff3b6` |
|---|---|---|
| `link` at `E:1,0:0:0`, a fresh page | `workMs` **1.6** | `workMs` **1.7** |
| `start` (the route’s page: the arrival at the tip, `startAt` there) | 2 | 0.9 |

So the one of those rows `4f88ff3b6` can record is over the same there: the Expanse is `4f88ff3b6`’s own (`expanse.js` unchanged against it now), and a fresh page’s first seconds over it are its own, not this lane’s. `nebula`, `portal` and `resume` are this lane’s steps and have no row at `4f88ff3b6`. The tip’s `start` row at 2 ms, with the other browser beside it, failed the arrival leg: `start` is judged now though `--only` didn’t name it (item 4). The bound was left as the plan wrote it; whether `expanseMs` should hold the whole update is the coordinator’s call (the hand-off notes, “Left”).

**`start` and `resume` again, on the final code** (14:19 to 14:37, a load of 4 to 5.7):

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --only start,resume
```

Exit 1 on `resume`’s first row’s `workMs` alone (2 against 1.5); no FAIL line and no page error. The first minute held, the line from when the canvas could be seen and in the HUD’s prompt:

```
start     the arrival 873 from the sun; the line “The home system: my pages round the sun, with Tempest rising behind them” from 89.32 to 95.32 s (the canvas last seen hidden at 89.18 s), in the HUD’s prompt; the crossing group 2, 4 flying at t 0.002; Tempest named: true, on screen at 567, 230 by rows, 0.24 down the open part
start     on a phone held upright (390 × 844, inner 390 × 844): the open part {"x":0,"y":68,"w":390,"h":455.28125,"sx":0,"sy":-126.359375}, phone’s; the park 1414 off the sun, made again for it (0.00 off, 560.66 off a desktop’s); outside it: nothing
resume    E:1,0:0 (Ledex), half its span in: resumed 0.00 off the save, kept, 0.00 moved since, no crossing; the line “Back where you left off: Ledex”, in the HUD’s prompt
resume    E:1,0:0:0: moved, the pilot’s offset from it 0.004 from the save’s (-0.4,0.3,169.1)
resume    Start over: {"atLoad":null,"now":null,"hash":"#/"} after its reload; then arrival, the save null
row       start      universe  ok    errors 0 pops 0 workMs 0.7/1.5 map ok frameMs 1239.5 within9 6 nearest 1282.74 next 4.3
row       start      universe  ok    errors 0 pops 0 workMs 0.7/1.5 map ok frameMs 867.6 within9 6 nearest 740.88 next 2.5
row       resume     universe  ok    errors 0 pops 0 workMs 2/1.5 map ok frameMs 578.4 within9 16 nearest 1230.46 next 4.1
row       resume     universe  ok    errors 0 pops 0 workMs 1.2/1.5 map ok frameMs 555.4 within9 13 nearest 203.57 next 0.7
row       resume     universe  ok    errors 0 pops 0 workMs 0.8/1.5 map ok frameMs 802.9 within9 6 nearest 749.82 next 2.5
arrival     ok       starts at the arrival: arrival not run
extras      FAIL     every other step: resume: workMs 2 (budget 1.5); portal not run; …
```

The canvas was last seen hidden at 89.18 s and the line noted at 89.32 s, the next frame: the scene’s `shown()` gates the line on the real host, as the probe found. The 120 s wait for the line began once the canvas showed.

### The gates

Run on this review’s working tree (its code as committed) from 14:37 to 14:45, after the browser runs, at a load of 1.7 to 4.5 with another lane beside it (`lab/4c/r3-gates.sh`, ignored; `review3/gates.txt`):

| check | outcome |
|---|---|
| `npm run lint` | clean (80 s) |
| `npm test` | 2,055 files: 2,054 passed, 1 skipped; 22,465 tests: 22,457 passed, 8 skipped, none failed (345 s). Nine more than the second review’s 22,448: `shownLine`’s five, the checklist’s `start`, `nebula-shots.test.mjs`’s four, less the rows’ test of a tree with no `takeMs` |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 23.4 s (39 s with the prebuild), 1.6 GB; the folder deleted and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: big-files 22 (22), boundary-breaks 473 (475), cycles 5 (5), lint-disables 54 (54), glsl-sites 610 (613), renderers 13 (14), loops 55 (58) |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

`npx vitest run scripts/lib src/components/expanse`: 193 files, 1,900 tests passed. `npx eslint` on the ten code files changed: clean.

`scene.js` is 6,228 lines before and after: this review changed no line of it. `universe-endless-check.mjs` is 775 lines (776 before: its header’s sentence on the Expanse’s time, and `start` always in the checklist), `endless-first.mjs` 721 (696), `endless-route.mjs` 171 (174), `endless-rows.mjs` 79 (82), `expanse.js` 393 (398, as at `4f88ff3b6`), and `nebula-shots.test.mjs` 155, new.

## The gate for PR 4c.3 again, after its third review

Run on 2026-12-01 at `886a3f650` (the third review’s commit), in this checkout, from 14:48 to 21:06, on the shared machine. The gates ran first, then the whole route at `mid` and `low` on the lab server alone (port 5194, `npx vite --config lab/4c/vite.lab.config.mjs`), then every step red in it again with `4f88ff3b6` beside it (a scratch worktree at `/dev/shm/lane-4c-before`, its `node_modules` a link to the main checkout’s, a Vite cache of its own, on 5197), both sides by this checkout’s script and at once. The servers were stopped and the worktree removed after each run, and the pictures the runs shot over put back (`lab/4c/g4-*.sh`, ignored). The runs’ output is this folder’s `gate-4c-3r/` (`gates.txt`; `runs.txt` with every run’s times and loads; `route-mid.txt` and `route-low.txt`; the pairs’ `pair-<tip|before>-<mid|low>.txt` and `pair3-<tip|before>-low.txt`).

| check | outcome |
|---|---|
| `npm run lint` | clean (86 s) |
| `npm test` | 2,055 files: 2,054 passed, 1 skipped; 22,465 tests: 22,457 passed, 8 skipped, none failed (350 s, at a load of 2 to 4). The third review’s count; no time-out |
| `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` | built in 25.4 s (42 s with the prebuild), 1.6 GB; the folder deleted and `public/github.json` put back |
| `node scripts/health.mjs --check --skip build` | within budget: big-files 22 (22), boundary-breaks 473 (475), cycles 5 (5), lint-disables 54 (54), glsl-sites 610 (613), renderers 13 (14), loops 55 (58) |
| `node scripts/flight-island.mjs --check` | ok: 200 files on the island, 51 marked rows, 72 references |

`scene.js` is 6,228 lines at `36703aaf9` (PR 4c.2’s second gate) and at the tip, and 6,248 at `4f88ff3b6`: this group changed no line of it. `universe-endless-check.mjs` is 748 lines at `36703aaf9` and 775 at the tip, under 800; `endless-first.mjs` is 721, `endless-route.mjs` 171, `endless-rows.mjs` 79, `nebula-shots.mjs` 173 and its test 155, and `expanse.js` 393, as at `4f88ff3b6`.

### What was run again, and what is cited

`src/` at the tip is `f3a1554e1`’s, which Task 12 measured, but for `expanse.test.js` (`git diff f3a1554e1 HEAD -- src` holds nothing else, and `expanse.js` is `4f88ff3b6`’s again since the third review), and `universe-check.mjs`, `perf-probe.mjs` and `planet-contact-sheet.mjs` haven’t changed. So the scene draws what Task 12 measured, and its numbers stand, not run again:

- **The baseline poses at `mid`** (Task 12, and in one run with the arrival at PR 4c.3’s first gate): calls and triangles no higher at the tip than at `4f88ff3b6` at any pose but by ships (traffic, a hunt’s wing, the engines’ plume) and the one row known to vary, `crossing: null` at every pose. `arrival` is 94 calls and 521,853 triangles in its draw list at `mid` (the report’s 94 and 518,601), and 94 and 521,555 at `low`.
- **`perf-probe universe`**, three runs a side at `mid` and `low` against `4f88ff3b6`: every phase within the noise rule (`idle` at `mid` 2,666.5 ms against 1,953.6, within the before’s spread).
- **The arrival’s frame time**: 1,070.4 ms at `mid` against the six planet poses’ 661.6 in one run, 1.62 times and over the plan’s 1.15 (1.06 times `falcon-sun`’s); within at `low` (1,068.7 against 1,753.1). Left for the owner, as the first gate said.
- **The contact sheet**: 24 planets, `contact/sheet.jpg`, 853 KB.

The endless check has changed since Task 12’s runs (what its checklist judges, and `start`’s wait for the line), so **the whole route was run again** at both tiers on the final code: the first time since Task 12 that every step ran with `workMs` judged on the median and the far layer’s pops judged at every step.

### The whole route at `mid`

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --shots lab/universe/g4-route-mid
```

From 14:56 to 16:25, a load of 2 to 5: exit 1, “3 failed”. Every step ran, in the spec’s order. Its rows:

```
row       start      universe  ok    errors 0 pops 0 workMs 0.6/1.5 map ok frameMs 1288 within9 6 nearest 1301.12 next 4.3
row       start      universe  ok    errors 0 pops 0 workMs 0.7/1.5 map ok frameMs 901.4 within9 6 nearest 749.46 next 2.5
row       arrival    universe  ok    errors 0 pops 0 workMs 0.5/1.5 map ok frameMs 811.4 within9 6 nearest 772.78 next 2.6
row       old-rim    universe  ok    errors 0 pops 0 workMs 0.9/1.5 map ok frameMs 294.1 within9 15 nearest 3599.92 next 12
row       boundary   universe  ok    errors 0 pops 0 workMs 0.9/1.5 map ok frameMs 276 within9 10 nearest 4617.65 next 15.4
row       system     universe  ok    errors 0 pops 0 workMs 1.7/1.5 map ok frameMs 405.7 within9 15 nearest 2059.85 next 6.9
row       nebula     universe  ok    errors 0 pops 0 workMs 1.9/1.5 map ok frameMs 460.6 within9 10 nearest 2700 next 9 parallax {"predicted":148,"measured":150.7} roll {"stars":30,"cloud":30} inside 0.99
row       gargantuan universe  ok    errors 0 pops 0 workMs 1.1/1.5 map ok frameMs 353.8 within9 16 nearest 1568.94 next 5.2
row       climb      universe  ok    errors 0 pops 0 workMs 0.9/1.5 map ok frameMs 300.4 within9 15 nearest 3716.22 next 12.4
row       dive       fly       ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       ground     fly       ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       back       universe  ok    errors 0 pops 0 workMs 1.9/1.5 map ok frameMs 558.1 within9 18 nearest 1282.77 next 4.3
row       kinds      universe  ok    errors 0 pops 0 workMs 1.4/1.5 map ok frameMs 292.5 within9 17 nearest 1954.32 next 6.5
row       events     universe  ok    errors 0 pops 23.24 workMs 1.1/1.5 map ok frameMs 335 within9 17 nearest 1244.75 next 4.1
row       portal     universe  ok    errors 0 pops 0 workMs 0.1/1.5 map ok frameMs 448.6 within9 14 nearest 38.07 next 0.1
row       resume     universe  ok    errors 0 pops 0 workMs 1.7/1.5 map ok frameMs 534.8 within9 16 nearest 1230.46 next 4.1
row       resume     universe  ok    errors 0 pops 0 workMs 1.3/1.5 map ok frameMs 486.3 within9 13 nearest 262.11 next 0.9
row       resume     universe  ok    errors 0 pops 0 workMs 0.8/1.5 map ok frameMs 788.5 within9 6 nearest 839.8 next 2.8
row       home       universe  ok    errors 0 pops 0 workMs 0.8/1.5 map ok frameMs 684 within9 6 nearest 29.2 next 0.1
row       mini       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       act        universe  FAIL  errors 0 pops 0 workMs 1.4/1.5 map ok frameMs 397.1 within9 13 nearest 3089.35 next 10.3
row       flat       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       travel     universe  ok    errors 0 pops 0 workMs 1.7/1.5 map ok frameMs 843 within9 14 nearest 399.92 next 1.3
row       dock       universe  ok    errors 0 pops 0 workMs 1.5/1.5 map ok frameMs 556.4 within9 15 nearest 416.94 next 1.4
row       pick       universe  FAIL  errors 0 pops 0 workMs 1.3/1.5 map ok frameMs 853.6 within9 12 nearest 356.46 next 1.2
row       terminal   terminal  ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       life       universe  ok    errors 0 pops 117.51 workMs 1/1.5 map ok frameMs 1147 within9 10 nearest 4532.31 next 15.1
row       fights     universe  ok    errors 0 pops 0 workMs 1/1.5 map ok frameMs 1164.1 within9 14 nearest 2270.52 next 7.6
row       gas        universe  ok    errors 0 pops 104.95 workMs 1.3/1.5 map ok frameMs 774.7 within9 16 nearest 334.09 next 1.1
row       map        universe  ok    errors 0 pops 0 workMs 1.3/1.5 map ok frameMs 993.3 within9 12 nearest 2448.17 next 8.2
```

and the checklist:

```
arrival     ok       starts at the arrival
rim         ok       crosses the old rim
boundary    ok       crosses a sector boundary
system      FAIL     enters a generated system: system: workMs 1.7 (budget 1.5)
nebula      FAIL     flies into a nebula: nebula: workMs 1.9 (budget 1.5)
gargantuan  ok       reaches a gargantuan
climb       ok       climbs 50,000 units straight up
land        ok       lands on a generated planet
return      FAIL     returns: back: workMs 1.9 (budget 1.5)
things      ok       forces every kind of thing … once
events      FAIL     … and every event once: events: pops 23.24
extras      FAIL     every other step: resume: workMs 1.7 (budget 1.5); act: failed; link: no row; travel: workMs 1.7 (budget 1.5); pick: failed; life: pops 117.51; gas: pops 104.95
checklist FAIL
```

The three failed steps: `act` (“E at debris never salvaged it”), lane 3’s `link` (“never at E:1,0:0:0 with its card”, so no row) and `pick` (“a click on Ledex didn’t fly there”).

### The whole route at `low`

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality low --url http://localhost:5194 --route --shots lab/universe/g4-route-low
```

From 16:25 to 17:57, a load of 0 to 5: exit 1, “4 failed”. Its rows:

```
row       start      universe  ok    errors 0 pops 0 workMs 0.8/1 map ok frameMs 1486.7 within9 6 nearest 1437.44 next 4.8
row       start      universe  ok    errors 0 pops 0 workMs 0.6/1 map ok frameMs 985.4 within9 6 nearest 779.41 next 2.6
row       arrival    universe  ok    errors 0 pops 0 workMs 0.7/1 map ok frameMs 1055.7 within9 6 nearest 844.38 next 2.8
row       old-rim    universe  ok    errors 0 pops 0 workMs 0.9/1 map ok frameMs 492.3 within9 15 nearest 3599.92 next 12
row       boundary   universe  ok    errors 0 pops 0 workMs 0.9/1 map ok frameMs 459.6 within9 10 nearest 4617.65 next 15.4
row       system     universe  ok    errors 0 pops 0 workMs 1.2/1 map ok frameMs 617 within9 15 nearest 2059.85 next 6.9
row       nebula     universe  ok    errors 0 pops 0 workMs 2.2/1 map ok frameMs 929.3 within9 10 nearest 2700 next 9 parallax {"predicted":148,"measured":151.2} roll {"stars":30,"cloud":30} inside 0.99
row       gargantuan universe  ok    errors 0 pops 0 workMs 1/1 map ok frameMs 546.3 within9 16 nearest 1568.94 next 5.2
row       climb      universe  ok    errors 0 pops 0 workMs 0.9/1 map ok frameMs 425.7 within9 15 nearest 3716.22 next 12.4
row       dive       fly       FAIL  errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       ground     fly       FAIL  errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       kinds      universe  ok    errors 0 pops 0 workMs 2/1 map ok frameMs 485.7 within9 13 nearest 3032.32 next 10.1
row       events     universe  ok    errors 0 pops 117.62 workMs 1.5/1 map ok frameMs 559.8 within9 18 nearest 1244.75 next 4.1
row       portal     universe  ok    errors 0 pops 0 workMs 0.2/1 map ok frameMs 765 within9 13 nearest 44.42 next 0.1
row       resume     universe  ok    errors 0 pops 0 workMs 1.4/1 map ok frameMs 883.6 within9 16 nearest 1230.46 next 4.1
row       resume     universe  ok    errors 0 pops 0 workMs 1.4/1 map ok frameMs 994.7 within9 13 nearest 199.7 next 0.7
row       resume     universe  ok    errors 0 pops 0 workMs 0.7/1 map ok frameMs 952.9 within9 6 nearest 778.69 next 2.6
row       home       universe  ok    errors 0 pops 0 workMs 0.8/1 map ok frameMs 969.1 within9 6 nearest 29.2 next 0.1
row       mini       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       act        universe  FAIL  errors 0 pops 0 workMs 1.6/1 map ok frameMs 922.9 within9 14 nearest 3023.07 next 10.1
row       link       universe  ok    errors 0 pops 0 workMs 1.2/1 map ok frameMs 1050.2 within9 13 nearest 376.48 next 1.3
row       flat       flat      ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       travel     universe  ok    errors 0 pops 0 workMs 1.2/1 map ok frameMs 850 within9 13 nearest 199.43 next 0.7
row       dock       universe  ok    errors 0 pops 0 workMs 1.3/1 map ok frameMs 433.2 within9 15 nearest 416.94 next 1.4
row       pick       universe  ok    errors 0 pops 0 workMs 1.3/1 map ok frameMs 831.8 within9 16 nearest 1268.79 next 4.2
row       terminal   terminal  ok    errors 0 pops — workMs — map — frameMs — within9 — nearest — next —
row       life       universe  ok    errors 0 pops 117.51 workMs 1.1/1 map ok frameMs 437.7 within9 10 nearest 3352.94 next 11.2
row       fights     universe  ok    errors 0 pops 0 workMs 1.5/1 map ok frameMs 504.3 within9 13 nearest 1591.24 next 5.3
row       gas        universe  ok    errors 0 pops 20.87 workMs 1.7/1 map ok frameMs 467 within9 16 nearest 732.66 next 2.4
row       map        universe  ok    errors 0 pops 0 workMs 1.2/1 map ok frameMs 424.5 within9 12 nearest 2448.17 next 8.2
```

and the checklist:

```
arrival     ok       starts at the arrival
rim         ok       crosses the old rim
boundary    ok       crosses a sector boundary
system      FAIL     enters a generated system: system: workMs 1.2 (budget 1)
nebula      FAIL     flies into a nebula: nebula: workMs 2.2 (budget 1)
gargantuan  ok       reaches a gargantuan
climb       ok       climbs 50,000 units straight up
land        FAIL     lands on a generated planet: dive: failed; ground: failed
return      FAIL     returns: back: no row
things      FAIL     forces every kind of thing … once: kinds: workMs 2 (budget 1)
events      FAIL     … and every event once: events: pops 117.62; events: workMs 1.5 (budget 1)
extras      FAIL     every other step: resume: workMs 1.4 (budget 1); act: failed; act: workMs 1.6 (budget 1); link: workMs 1.2 (budget 1); travel: workMs 1.2 (budget 1); dock: workMs 1.3 (budget 1); pick: workMs 1.3 (budget 1); life: pops 117.51; life: workMs 1.1 (budget 1); fights: workMs 1.5 (budget 1); gas: pops 20.87; gas: workMs 1.7 (budget 1); map: workMs 1.2 (budget 1)
checklist FAIL
```

The four failed steps: `dive` (“the flight never came up over e:0,0:74:0”), and after it `ground` and `back`, and `act`.

**What held at both tiers.** On every row: no console or page error, `map: ok` wherever the universe’s page was, 6 to 18 places within 9,000 and the nearest 29 to 4,618 off, `frameMs` and `next` recorded. The arrival, the old rim, the sector’s face, the gargantuan and the climb are `ok` legs at both tiers, `workMs` within its budget on the median (Task 12’s one frame read 26.5 ms at `old-rim` at `mid`). Lane 1’s three at `nebula` (148 px predicted, 150.7 and 151.2 measured; the cloud turned 30° with the stars; 99 % in fog). Lane 4a’s eighteen lattice kinds each drawn, and lane 4b’s thirty events each forced and going out, the rift, the wormhole (thrown 44.6 and 41.2 sectors), the trader, the waylay, the derelict, the storm front and the comet pass each played through. Lane 4b’s `arrival` gave a gentle event in its window at both tiers this time: a bloom at 33.62 s of the scene’s clock at `mid` (650 s of the wall’s) and a trader at 30.97 s at `low` (642 s), where Task 12’s `low` ran out of the wall’s 1,200 s. This lane’s steps passed every check of theirs at both tiers: the first minute on a desktop and a phone held upright (the line “The home system: my pages round the sun, with Tempest rising behind them” in the HUD’s prompt for its 6 s from when the canvas showed; the crossing flying; Tempest named, 0.24 down the open part), the portal giving way to Rick’s cruiser, the resume by Ledex (0.00 off) and by its moving planet (0.003 and 0.004 off the pilot’s offset), Start over giving a first visit, Home in one press from 360,000 out, and the flat map showing the saved ship. `travel`, `dock`, `terminal` and `map` (its answers a median of 0.5 to 2.55 ms against 4) passed at both tiers, and the planet flight (`dive`, `ground`, `back`) at `mid`.

**`workMs` on the median** is over its budget on 5 of 26 universe rows at `mid` (1.7 to 1.9 against 1.5: `system`, `nebula`, `back`, `resume`’s first, `travel`), where Task 12’s one frame was over on 13 of 26 (to 28.8), and on 15 of 26 at `low` (1.1 to 2.2 against 1), where it was 20 of 25.

### The red steps again, the tip and `4f88ff3b6` at once

The steps red in either route were run again, both sides at once by this checkout’s script, with `--route --only`, but these: `act` (`main`’s salvage line, as lanes 5b and 6b and Task 12 found), the planet flight at `low` (Task 12’s pair, cited), `life` at `mid` (run at `low` only) and `resume` at both tiers. `resume` was red on `workMs` in both routes (1.7 at `mid`, 1.4 at `low`) and neither pair’s list held it, nor could: like `nebula` and the link over a save it is this lane’s own step, and `4f88ff3b6` has no first minute to resume. So `resume` has no before, and its legs were never shown red the same: they were called red-before by likeness to lane 3’s `link` row, which isn’t the same thing (corrected after the merge’s review, below; `da5688236`’s message says it as it was). `4f88ff3b6` can’t run lane 4c’s `nebula` or the link over a save (their wait for the page reads the first minute’s debug, which isn’t there: “the map never came up” after 600 s each), and its `start` has no first minute and takes `startAt`. Rows are `workMs` on the median against the budget (bold where over); a pop is the far layer’s, in px.

**At `mid`** (17:59 to 19:24, a load of 2 to 8.5; `--only system,nebula,dive,ground,back,events,link,travel,pick,gas`):

| step | tip | `4f88ff3b6` |
|---|---|---|
| `start` | ok, 0.6 | ok, 0.9 |
| `system` | ok, 1.4 | ok, 1.3 |
| `nebula` | ok, 1.5, lane 1’s three | can’t run |
| `dive`, `ground`, `back` | ok, `back` 1.3 | ok, `back` **1.9** |
| `events` | ok, the thirty, no pop, 1.1 | ok, the thirty, no pop, 1.1 |
| `link` (lane 3’s) | ok, 1.2 | FAIL “never at E:1,0:0:0 with its card” |
| `travel` | ok, 1.3 | ok, 1.4 |
| `pick` | ok, 1.1 | FAIL “Ledex’s point never held still”, 1.4 |
| `gas` (by E:1,0:0:0) | ok, no pop, 1.1 | ok, no pop, 1.5 |
| exit | 0, “ok”, the checklist ok | 1 |

**At `low`** (19:25 to 20:46, a load of 3.4 to 9.3; the tip `--only system,nebula,kinds,events,link,travel,dock,pick,life,fights,gas,map`, `4f88ff3b6` the same less `nebula`):

| step | tip | `4f88ff3b6` |
|---|---|---|
| `start` | 0.7 | **1.5** |
| `system` | **1.1** | **1.9** |
| `nebula` | **4.2**, lane 1’s three | can’t run |
| `kinds` | the eighteen, **1.6** | the eighteen, **1.6** |
| `events` | the thirty, a pop of **117.62**, 1 | the thirty, a pop of **117.62**, **1.2** |
| `link` (lane 3’s) | FAIL “never at E:1,0:0:0 with its card” | ok, **1.6** |
| `travel` | FAIL “never parked at the planet E:1,0:0:0”, **1.8**, frames of 2,307 ms | ok, **1.2**, frames of 1,397 ms (run later, the tip at `life` by then) |
| `dock` | **1.4** | **1.4** |
| `pick` | FAIL “Ledex’s point never held still”, **1.6** | ok, **1.7** |
| `life` | a pop of **117.51**, **1.1** | no pop, 0.9 |
| `fights` | **1.3** | **1.4** |
| `gas` | by E:1,0:16:0, a pop of **101.42**, **1.6** | by E:1,0:28:2, no pop, **1.6** |
| `map` | **1.2** | 1 |

The far fights are on the shared clock, and the tip’s `fights` and `gas` ran some minutes before `4f88ff3b6`’s, so the two went to different fights and different gas giants. So **`travel`, `fights` and `gas` at `low` once more** (20:47 to 21:02, a load of 2.4 to 8.5), at the same minute on both sides:

| step | tip | `4f88ff3b6` |
|---|---|---|
| `travel` | FAIL “never parked at the planet E:1,0:0:0”, frames of 1,621 ms | FAIL “left behind by the planet E:1,0:0:0 within 30 s”, frames of 1,679 ms |
| `fights` | the skirmish near Selenserel (E:1,0:239) | the same fight |
| `gas` | FAIL “no giant in E:1,0:239, E:1,0:108, E:1,0:48, E:1,0:108, E:1,0:171”; a pop of 8.52 px, by E:1,0:171 | the same, and a pop of 8.52 px, the same to seven places |

### What it comes to

Not everything red at the tip was red at `4f88ff3b6` in these pairs (this said “nothing red at the tip passes at `4f88ff3b6`” until the merge’s review, which its own `low` table contradicts):

- **`map` at `low`**: `workMs` 1.2 at the tip, 1 at `4f88ff3b6`, within the budget of 1 there. One row a side, 0.2 ms apart in software GL; `map` was within at `mid` in the route (1.3 against 1.5). Not shown red-before.
- **`life` at `low`**: a pop of 117.51 px and 1.1 ms at the tip, no pop and 0.9 at `4f88ff3b6`. Its pop is red-before by Task 12’s runs (the same disc at `4f88ff3b6`, twice), its `workMs` isn’t.
- **`link`, `travel` and `pick` at `low`** failed as steps at the tip and passed as steps at `4f88ff3b6`, red there only on `workMs` (1.6, 1.2 and 1.7). Each failed as a step at `4f88ff3b6` in another run (`link` and `pick` in the `mid` pair, `travel` in the third pair at `low`), so they fail now and then on both sides, but in this pair the tip did worse.
- **`resume` and `nebula`** have no before (above).
- **The far layer’s pops seen at the tip alone.** `events`’ 23.24 px at `mid` in the route had no pop on either side in the `mid` pair, whose steps both ended where the route’s did. `gas`’s is the pop where its step lands, which follows the far fights on the shared clock: 104.95 px by E:1,0:16:0 in the route at `mid`, 101.42 px by it in the `low` pair and 20.87 px by E:1,0:79:1 in the route at `low` were the tip’s alone, since no `4f88ff3b6` run ended at those spots (its `gas` ended by E:1,0:0:0 in the `mid` pair and by E:1,0:28:2 in the `low` pair, with no pop, as the tip’s did by E:1,0:0:0 in the `mid` pair). Not shown red-before. By what the two draw, not by a run, they would come the same at `4f88ff3b6`: no line of the generator (`expanse/gen`, `lib/space`, `sector.worker.js`), `expanse.js`, `discs.js`, `giants.js` or `farStars.js` differs between it and the tip, so every sector, wherever a step’s teleport or a wormhole’s throw took it, is the same sector drawn the same way on both sides, and E:1,0, where `gas` landed, the lane doesn’t change at all (at the merge `links.test.js` found the lane’s generator apart from `main`’s in the shared core alone); and the one body the lane adds to the generator, Tempest, already there at `4f88ff3b6`, is a gargantuan, whose discs `discs.js` pushes with no key, and `farStars.js` counts a pop only for a keyed disc, so the giant’s disc can’t be one.

What is red the same on both sides:

- **`act`** is `main`’s (the market’s hold took the salvage line), as lanes 5b and 6b and Task 12 found.
- **The planet flight at `low`** (`dive`, `ground`, `back`): Task 12’s pair, red the same at `4f88ff3b6` (the flight’s page never comes up over the spot within the step’s wait at this tier in software GL). It passed at `mid` in the route and in both sides’ pair.
- **Lane 3’s `link`** fails now and then on both sides with the same words: at the tip in the route at `mid` and the pair at `low`, at `4f88ff3b6` in the pair at `mid`; it passed at the tip in the pair at `mid` and the route at `low`, at `4f88ff3b6` in the pair at `low`, and on both sides in Task 12 and the third review. The step waits 300 s for the card and the place together on a fresh page, and fails the same way at `4f88ff3b6`, before PR 4c.2’s first minute (which reads no save when there’s a link).
- **`pick`** fails now and then on both sides, as in Task 12: its two looks a pixel apart while the camera eases round, at a frame a second or more, then a click where the star was (“didn’t fly there”, the route at `mid`) or no two looks alike (“never held still”, the tip at `low` and `4f88ff3b6` at `mid`).
- **`travel`’s planet leg** failed on both sides at the same minute at `low`, the tip “never parked”, `4f88ff3b6` “left behind”, at frames of 1.6 to 1.7 s: the bound of 1 against a ship carried a frame behind its moving planet, about 0.6 off for every second a frame takes (Task 12’s probe). It passed at the tip in both whole routes and the pair at `mid`, at frames of 0.6 to 0.85 s.
- **The far layer’s pops** across a step’s teleport, where both sides were seen to pop. `events`’ at `low` is 117.62 px on both sides at once, the same disc to the hundredth. `life`’s 117.51 px is Task 12’s disc, which popped at `4f88ff3b6` in its runs there (117.51 px, twice); it didn’t in this gate’s pair, so three runs of five there now. `gas`’s 8.52 px came on both sides, the same to seven places, the one time both sides’ steps ended at the same spot at once (by E:1,0:171, where they found no giant). The rest were the tip’s alone (above). Whether the far layer should fade in what a teleport brings is the open question in the hand-off notes; the bound wasn’t changed.
- **`gas`’s “no giant”** came when the far fights had moved on to Selenserel, whose systems have no gas giant within the step’s reach: on both sides alike.
- **`workMs`**: `expanse.js` is `4f88ff3b6`’s, and on the median it runs over on both sides at a like rate. At `low`, of the eleven rows both sides recorded, nine are over at the tip and nine at `4f88ff3b6` (the middle row 1.3 and 1.4 ms against 1); at `mid`, the tip’s pair was within on every row and `4f88ff3b6`’s `back` was 1.9, the very figure of the tip’s route. `nebula`’s and `resume`’s rows, on pages of their own, have no row at `4f88ff3b6`; lane 3’s `link`, the fresh page it can record, was over there too (1.6 at `low` here, 1.7 at `mid` in the third review).

So by the plan’s rule `act`, the planet flight at `low`, the far layer’s pops seen on both sides (`events`’ 117.62 px at `low`, `life`’s 117.51 px, `gas`’s 8.52 px), `gas`’s “no giant” and `workMs` on the rows both sides record are red before this lane, and `link`, `pick` and `travel` fail now and then on both sides. Not shown red-before: `map`’s and `life`’s `workMs` at `low`, within at `4f88ff3b6` in the pair; `resume`’s and `nebula`’s `workMs`, which have no before; and the pops seen at the tip alone, `events`’ 23.24 px at `mid` and `gas`’s 101.42 and 104.95 px by E:1,0:16:0 and 20.87 px by E:1,0:79:1, argued the same at `4f88ff3b6` from what the two draw (above) but not shown; the hand-off notes’ “Left” names them. The bounds were left as the plan wrote them.

## Merged into the session branch, with `main`’s map and HUD

The lane (`da5688236`) merged into the session branch at `112eeca35`, which had `main` merged in twice (`b676d71f5`, `5d86ba82b`) and reviewed three times after each. `main`’s design is the frame; the hand-off notes’ “On the session branch” says what was fitted. Checked here, at `mid`, on a dev server:

- **The generator.** `links.test.js` failed on the merge for the shared core alone: its things 7,921 against `main`’s 7,942, its list rows 65 against 64. The 21 things were the lane’s sight and Tempest’s body taking lattice slots (Notia, Thiathaethi, Liamvex, Siathi, Thiarnaes, Selixclir, Selomum, Taerni, the rogue world Alestan, Sixtho, Serude, Teselaene, the beacon Eclasdi, Alali, Phuvae, Phaenae, Thiana, the beacon Ritisnal, Clucle, Cinna, Cilume); the one row more was Tempest. No system, planet, moon, station, wonder or other list row moved. Now the shared core’s lattice is `main`’s whole and Tempest is held by its own test, so every digest matches. From the parks the eight lattice things in the giant’s sight are 23,174 to 54,283 off, past `THING_DISC` (20,000), and none is drawn at the arrival. Four of `main`’s lattice things are in the giant’s solid part, not the two this said at the merge: `w2645` and `w3045` in its body, `w2644` and `w2665` at its skin; a link to any of them parked the ship in the solid, and since the merge’s review it parks beside the giant (“The merge’s review”, below). The owner’s call, in the notes’ “Left”.
- **The route’s first-minute steps** (`--only home,portal,resume,mini,link,nebula`, and `--only start`): exit 0. `start`: the arrival 885 from the sun on a desktop under the flight’s 56 px bar, the line from the canvas shown, in the HUD’s prompt, the crossing flying, Tempest named and 0.25 down the open part. On a phone it was red at first: the open part `{ y: 56, h: 512 }` (the thumbs’ three rows), the park 500.29 off the one for it and 40.68 off a desktop’s, the sun outside the open part. A probe of the phone’s page saw why: the first measure, the canvas loading, was `{ y: 56, h: 788 }`, with no sheet (the quiet HUD) and no thumbs (they come in with the canvas shown), and the park was made once. With the park made again as the open part changes: the thumbs’ open part, the park 0.00 off, nothing outside (`after-main/arrival-phone.jpg`). `home`: one press from 360,000 out, the jump, the map shut as it came (`after-main/home.jpg`). `portal`: the cruiser out in Rick’s dimension 57 s in, no line, no crossing. `resume`: by Ledex kept, by its planet moved 0.005 off, then Start over found on the flight menu’s Map tab, no save after, a first visit’s arrival. `mini`: pinned far out, unpinned by home. `link`: lane 3’s row recorded before the menu, the card on its Map tab; with a save, marvel a pick, aurelia and `E:1,0:0:0` links, none resumed, the planet’s card on the menu. `nebula`: lane 1’s three ok.
- **navmap-check** at `mid`: `desktop` stops at its sixth (“it opens at the neighbourhood’s zoom”, universe) and eleventh steps (no place near the middle to drag from), as the second merge recorded for `main`’s own script; `phone` 10 of 10; `minimap` 7 of 7 with the saved ship; `far` 7 of 7 with Home, pressed while charging, waiting, then the jump and the drive kept. `endless`: 41 of 42 with Home in the ship’s status, the one red at 360 × 640: the panel 95 px, the status 109. Home moved to its own row under the status:
  `endless` 42 of 42, the status 57 px in the 95 px panel at 360 × 640 and in the 205 px one at 390 × 844; `far` 7 of 7 again.
- **universe-check** at `mid` (`--frames 5`), the fourteen baseline poses and `arrival`, every page starting at the arrival now: exit 0, no crossing flying at any held pose, `arrival` 95 calls and 518,685 triangles.
- **Sizes and rules.** `scene.js` 6,253 lines, the session branch’s 6,273 less the lane’s 20; `pages/Universe.jsx` 799 (a comment reflowed for the lane’s one line); `universe-endless-check.mjs` 796 (both sides’ steps made it 808, so the flight menu’s `menuCard` went to `lib/endless-first.mjs`, under a test); `firstMinute.test.js` 786, the quiet HUD’s two tests beside it in `firstMinute.view.test.js`.

The pictures of the merge are `after-main/`: `arrival.jpg` (a desktop under the flight’s bar), `arrival-phone.jpg` (the thumbs’ open part, the park made again for it) and `home.jpg` (home by one press, the side panel back at a place with a market). The lane’s own pictures in this folder are as it took them.

## On the branch with `main`’s map and HUD

The merge (`aad1e92e9`) seen in the browser where the lane meets `main`’s quiet HUD and full-window nav map, and its one fix (`425b6d9b7`). At `mid` on a dev server (`npx vite --port 5196 --strictPort`), one Chromium at a time; each side alone, where a step was red, from a scratch worktree under `/dev/shm` on 5197 or 5198 (`node_modules` a link to this checkout’s, a Vite cache of its own, removed after). The pictures the runs shot over in this folder were put back; five are kept in `after-merge/`.

**The line under `main`’s first-flight hint (fixed).** On a desktop, flying, the quiet HUD puts its first-flight hint (the keys, till the first launch) in the prompt’s band and draws it after the prompt, so the line lay under it on every first visit, and “Back where you left off…” on a resume. The merge’s own checks only asked whether the prompt said it. Now the scene marks a note on the prompt (`data-note`), `hud.css` has the hint give way while one is up, and `start` and `resume` fail a line the hint lies over. Its four tests were seen failing against `aad1e92e9`, and the fixed check on `aad1e92e9` (5198):

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5198 --only start
```

exits 1: “start: the line: the first-flight hint lay over it, so it couldn’t be read (live from 77.86 to 81.71 s of the page’s)”. On a phone the hint is apart from the line, which is cut short with an ellipsis, as on the lane alone. `after-merge/arrival-line.jpg` is the line on the quiet HUD with the hint away.

**The first minute’s steps, before the fix:**

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only start,map,pick,home,portal,resume,mini,link,nebula
```

Exit 1, no page error. `start`: the arrival 868 from the sun, the line in the prompt from 67.93 to 73.93 s (the hint not yet looked for), the crossing flying, Tempest named and 0.25 down the open part; on a phone the thumbs’ open part `{ y: 56, h: 512 }` and the park made again for it, 1,405 off the sun and 0.00 off its own. `map`: the universe level at first, the neighbourhood by four presses of + (25 systems of 56 generated marks), answers a median of 2.35 ms at the neighbourhood and 0.7 ms at the universe level (bound 4), the table 2,000 of 2,000, nothing asked past 3,000,000. `pick`: Ledex tagged and flown to. `home`: one press from 360,000 out, the jump, the map shut. `portal`: Rick’s cruiser 57 s in, no line, no crossing. `resume`: by Ledex 0.00 off the save and kept, by its planet 0.001 off the pilot’s offset, then Start over: no save, a first visit’s arrival. `mini`: with 3D off the saved ship pinned 9.6 million out, unpinned by home. Red: `link`’s third link over a save, “/universe/E:1,0:0:0 with a save: never there”, and the checklist on `nebula`’s `workMs`, 1.6 on the median against 1.5. `--only link` again: exit 0.

**After the fix:**

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only resume,link
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --route --only start,old-rim,boundary,home
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality low --url http://localhost:5196 --only start
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only nebula,mini
```

| run | exit | seen |
|---|---|---|
| `resume,link` at `mid` | 0, the checklist ok | “Back where you left off: Ledex” in the prompt, clear of the hint; the planet 0.002 off; Start over a first visit; over a save marvel a pick, aurelia and `E:1,0:0:0` links, none resumed, the planet’s card on the flight menu’s Map tab; `workMs` 0.7 to 1.4 |
| the short route at `mid` | 0, ok | the arrival 975 from the sun, the line from 63.64 to 69.64 s in the prompt, clear; Tempest 0.25 down; the phone’s park 1,244 off the sun, 0.00 off its own, 399.95 off a desktop’s; `old-rim`, `boundary` and `home` ok; `workMs` 0.6 to 0.9 |
| `start` at `low`, a desktop and a phone | 0, ok | 937 from the sun, the line from 29.76 to 35.76 s, clear; Tempest 0.25 down; the phone’s park 1,374 off the sun, 0.00 off its own, 441.59 off a desktop’s, nothing outside the open part; `workMs` 0.6 against 1 |
| `nebula,mini` at `mid` | 0, the checklist failed on `nebula`’s `workMs`, 1.6 | lane 1’s three (148 px predicted, 150.4 measured; 30° and 30°; 99.5 % in fog); `mini` as before |

`nebula`’s `workMs` was 1.6 on the median twice on the merge, and 1.5 on the lane alone (`da5688236`, 5197) straight after, on the budget. The lane’s own gate had 1.5 in its pair and 1.9 in its whole route at `mid` (above), so the merge’s 1.6, 0.1 ms over, is inside the lane’s own spread; the bound is as the plan wrote it. `link` to `E:1,0:0:0` over a save was red once in three runs, as lane 3’s link to the same planet is now and then on both sides (“What it comes to”, above).

**Home on `main`’s full-window nav map**, by a probe (`lab/`, ignored), the map opened far out (961,893). A desktop (1280 × 720): the chart the whole dialog (1,254 × 694), “Fly home” 289 × 44 under the ship’s status in the side panel; `wide` puts the panel and Home away and brings them back; one press, the jump home and the map shut (`after-merge/home-map.jpg`). A phone (390 × 844): the list first; on the chart (348 × 388) Home under the status beneath it (`after-merge/home-phone.jpg`); `wide` gives the chart 621 px and puts Home away; one press, home. No page error on either.

```
BASE=http://localhost:5196 QUALITY=mid node scripts/navmap-check.mjs endless
BASE=http://localhost:5196 QUALITY=mid node scripts/navmap-check.mjs phone
```

`endless` 42 of 42, exit 0: the chart’s last tool puts the side panel away and a search brings it back in 0.8 s; the panel 205 px at 390 × 844 and 95 px at 360 × 640, the status’s 57 px wholly in each. `phone` 10 of 10, exit 0.

**Seen and left.** `main`’s first-flight hint lies over whatever the prompt says: on a first visit the J prompt (“Jump · Mesnomserux”) is under it, as at `112eeca35` alone (“Jump · Idia”, under the hint 4 s after the canvas showed, a probe there); the cluster’s J button says the same. While the line is up, Tempest isn’t drawn yet in software GL here, as on the lane alone; it is by the end of `start` (`after-merge/arrival-low.jpg`). `scene.js` is 6,251 lines, two under the merge’s 6,253.

`after-merge/`: `arrival-line.jpg` (the line at `mid`, the hint away), `arrival-low.jpg` (a desktop at `low`, Tempest above), `arrival-phone-low.jpg` (a phone at `low`, the park for the thumbs’ open part), `home-map.jpg` and `home-phone.jpg` (Home’s one press on the full-window map, a desktop and a phone).

## The merge’s review

Five findings on the merge (`aad1e92e9`) and its two commits after, fixed on the session branch at `c22a01d41`. Each checked first.

**Tempest over four of `main`’s live link targets (fixed for a link and a trip; Tempest’s place left to the owner).** The merge kept `main`’s lattice whole in the shared core, rightly, and with it turned off the lattice’s keep-off of the giant there, which neither side had: `main` had no giant and the lane’s lattice kept off it. A scratch run of `fullSector(UNIVERSE, 0, 0, 0)` against `gargantuanKeeps(ARRIVAL_GIANT)` (5,775 round its middle, lane 4a’s nine of a thing’s sizes) finds four things in it, not the two the merge said: Thiathaethi `E:0,0:w2645` (a rock, 1,913.25 from the middle) and Sixtho `w3045` (a rock, 3,829.22) in the drawn body, Notia `w2644` (an ice, 5,739.87) and Thiarnaes `w2665` (a rock, 5,717.28) at the skin. Lane 3’s park from `[0, 0]`, a link’s, for every place `main` makes in `E:0,0` (9,379): those four in the solid (1,927, 3,854, 5,710 and 5,699 from its middle), no other.

The review’s first fix was to move Tempest, the lane’s own row and never live. A scratch scan (removed) of every spot at Tempest’s size on the sky (0.1019 of its distance across), 20° round its line from home and 10° above and below it in steps of 1°, 43,500 to 54,500 from home in steps of 250 (whole in the core’s cube, and no mesh within 3,000 of the sun by lane 4a’s `giantK`), for none of the shared core’s lattice things within the giant’s keep plus the thing’s park and the ship’s radius, or nine of its sizes, found two: 9° round and 3° and 4° lower, clear by 30 and 28 units, where the giant would sit lower in the frame (the plan’s finding 22), and the systems and lists not yet checked there. The review’s other finding saw no spot within 8,000 of it clear by 6,000. So Tempest stays, and moving it, a smaller Tempest, or rocks inside a star is the owner’s (the hand-off notes’ “Left”).

What a visitor met: `/universe/E:0,0:w2645` started the ship at the rock’s park, in the solid, and its first step pushed it out onto the skin. A trip to one (the nav map’s list) stopped where the autopilot’s `clearPark` moved its stop out of the giant, which the scene hands it among the solids to steer round: a probe at `mid` with a first fix that parked 16 past the skin found the trip ending 3,305 off that park, and the pure test below the same 3,305. Now `places/resolve.js` hands a place its sector’s gargantuan’s solid parts (`dest.solids`, made once a sector), and `places/park.js`’s `parkPlace` puts a park that is in one out level with the place, on the line from the part’s middle through it as seen from above, facing it and the part, at `clearOf` the part’s radius at that height, where `clearPark` leaves a stop: 7,508.65 from Tempest’s middle. Every link and trip goes through `parkPlace`, so a link starts where a trip stops. (Not for every place: a park outside the solid but inside the ring `clearPark` keeps clear round it was left where it was, so Liamvex, Serude, Tempest itself and Notia from its far side still broke. The merge’s second review, below.)

Tests first, each seen failing on `c22a01d41`’s `park.js`: `park.test.js`’s park out of a part (and on out of an overlapping one, in either order), and a trip to `w2645` with the giant handed to the step and the autopilot as the scene does (red: the ship stopped 6,644 off lane 3’s park); `resolve.test.js`’s every place in `E:0,0` (red: “E:0,0:w2644: expected true to be false”, its park in the solid), which now holds all 9,379 parks out of the solid, the four named, and every other park as it was. `gargantuans.test.js`’s “keeps the core off it” checked a made-up hole at `[30000, 0, 30000]`, where `main`’s lattice holds nothing, so it passed with the keep-off on or off: it is titled for what it checks (the core’s systems), and a test of its own points the lattice check at Tempest: the shared core keeps those four, as `main` made it; a pocket’s core given Tempest keeps none, where it held six (`marble`) and three (`ab`). Seen failing by two edits of `space.js`, put back: the keep-off for every core (the shared core’s four gone) and for none (the pocket’s six kept).

In the browser at `mid` (a dev server on 5196, a probe in the scratchpad): `/universe/E:0,0:w2645` starts 7,508.65 from Tempest’s middle, level with the rock and 6,689 from it, facing it, still 16 s on (`after-merge/link-in-tempest.jpg`: the giant fills the view, Thiathaethi’s tag on it); `/universe/E:0,0:w2644` 7,508.65 out and 1,935 from Notia, facing it; a trip to `w2645` from 2,000 further out ends in 56 s 0.38 off that park. No page error.

**The arrival list in every sector `main`’s digests hold (fixed).** The digest leaves the arrival list out of all ten sectors, and its own test looked at `E:0,0` and four neighbours, one of them `[0, 1, 0]`, not `main`’s. It walks every key now: Tempest at `E:0,0`’s `w4`, none in the other nine.

**`scene.js`’s size in the hand-off notes (fixed).** 6,251 lines, the session branch’s 6,273 less the lane’s 20 and the first-flight hint’s fix’s 2.

**The gate’s red-before (corrected above).** “Every step red in either route was run again” and “nothing red at the tip passes at `4f88ff3b6`” overstated it: `resume` was red in both routes and in neither pair, nor could be (this lane’s own step, with no before, as `nebula`), and in the `low` pair `map`’s and `life`’s `workMs` were within at `4f88ff3b6`, and `link`, `travel` and `pick` failed as steps at the tip and passed there. The gate’s section says so now, and the hand-off notes; `da5688236`’s message, on the lane’s branch, is left as it was.

Checked: vitest over `src/components/universe` and `src/components/expanse`, 4,266 passed and 1 skipped; `npm test`, 22,733 passed and 8 skipped; `npm run lint`, and `npx eslint` on the changed files; the build (`/dev/shm`, deleted, `public/github.json` put back); `node scripts/health.mjs --check --skip build` within budget. `scene.js` 6,251 lines and `pages/Universe.jsx` 799, unchanged.

## The merge’s second review

Six findings on the merge and its review (`d6746503c`), fixed on the session branch. Each checked first; behaviour test first, seen failing for the right reason.

**Trips into Tempest’s ring (fixed: a link and a trip agree for every place, and arrive).** The first review moved a park only when it was in the giant’s solid part (`k.r + SHIP.radius`), but the autopilot’s `clearPark` moves a stop out of the wider ring it keeps round a solid it steers round (`clearOf(5,775)`, 7,508.65 round the middle, as wide as that is at the stop’s height), and the scene hands it the giant’s part. Checked in a scratch run of the scene’s autopilot and step: a trip to Liamvex (`E:0,0:w2646`, an ice 6,697 from the middle) stopped 715 off its park and 820 from it, against a here-zone of 113; Serude (`w3046`, an ice) 213 off, 286 from it, against 81; Tempest itself (`w4`) 892 off its park, 7,508 from its middle, against 6,624; Notia (`w2644`) from the far side was moved 1,892 by `clearPark` and not by `parkPlace`. All as the review said.

Tests first, each red on `d6746503c`: `resolve.test.js` now walks every one of the 9,379 places `main` makes in `E:0,0` from five ways in (home, the arrival’s side, the far side, either flank) and asks that `clearPark` leaves each park be (red: `w4` from all five, `w2644` from the far side, `w2646` and `w3046` from all five), each moved park where it should be, and the moved places named: the four in the solid, the two ices in the ring, and Tempest. `park.test.js`: a park in a part’s ring but outside the part goes out past the ring from any way in, and a place with a way in clear of the ring parks there, not on it (red); trips to Thiathaethi, Liamvex, Serude and Tempest with the giant handed to the step and the autopilot as the scene does (red: 715.1, 213.3 and 892.3 off for the last three). `around.test.js`: a ship at each of the seven’s parks, from four ways in, is at the place, with and without a trip’s end there (red: 30 of 56, the four whose parks the first review had moved). `scenePlaces.test.js`: a trip’s end at Liamvex’s park is an arrival there, and flying out of its zone a leave (red with the zone from the middle: the scene said Tempest).

The fix. `park.js` keeps a park out of each part’s ring as `clearPark` measures it: a way in clear of every ring scores 20 over any that isn’t; where none is, the park goes out level with the place, on the line from the middle of the part whose ring holds the place through it (through the way in, for Tempest, whose middle is its part’s), a unit past the ring, and on past any other part the line meets. “Here” for such a place is at its park: `parkZone` gives a place every way into which is moved to the same spot that spot, and around.js’s row carries it (`zoneAt`), so its here-zone goes out with its park, in at its own park distance + 8 round it and out at + 14, not 6,700 round a rock inside a star. Tempest’s park differs by the way in, so its zone stays on its middle, out to its park: 7,518, where it was 6,624. `resolve.js` lends `sectorSolids`, which around.js’s rows take. Where each of the seven now parks, from home: Thiathaethi 6,690 off, Sixtho 3,691, Thiarnaes 3,650, Notia 1,936, Liamvex 821, Serude 287, each 7,509 to 7,510 from Tempest’s middle; Tempest 7,510 off its middle. No other park of `main`’s places in the core moved, and no digest changed.

**The crawl round the giant (fixed, not by the margin the review asked for).** The review’s run of a trip to Thiathaethi from 12,000 out on the home side reproduced: 764 s at cruise on `d6746503c`, against the review’s 966. Its cause wasn’t the park on the steer-round circle: a margin of 16, 50 and 200 past it took 743, 680 and 339 s. A frame-by-frame look found the autopilot chattering between two headings at cruise: `ship.js` counted a solid dead ahead when its middle was no further than the stopping distance and its own radius along the nose’s line, and within its margin to the side; by a giant 5,775 round, that is a band of headings that pass it by (at 8,145 from its middle, 47.7° to 53.9° off its line), and the way to the stop lay across it, so steering for the stop took the nose into the band and swerving out of it took it back. At super speed, the default drive, the same chatter at the stop: from most of 24 starts round the giant (8 ways, 9,000, 12,500 and 30,000 from its middle) a trip never stopped in 1,200 s. On `d6746503c` (a scratch worktree) trips to Thiathaethi and Sixtho circled 1 to 35 off their parks; with the parks above and the autopilot as it was, trips to those two, Liamvex and Serude circled 2 to 23 off theirs. Now a solid is dead ahead only when the way the nose points comes within its margin before the ship could stop (`along > stopping + √(clear² − cross²)` is clear, on top of the test it had, so it only drops dangers). `ship.giant.test.js`, beside `ship.test.js` (1,180 lines): a stop laid as Thiathaethi’s by a giant of Tempest’s size, from 8 ways round 12,500 from its middle at cruise and at super speed (red: at cruise the home side 478.9 off after 240 s; at super speed 7 of 8 never stopped, 1.1 to 434.3 off). In the scratch run every trip to the seven from those 24 starts stops at its park, the slowest in 158 s at cruise and 58 at super speed, and from the arrival’s park, 54,000 off, in 176 to 242 s at cruise and 62 to 86 at super speed. The pushed park sits a unit past the ring, so `clearPark` leaves it be and the line out meets the next part; the review’s margin, for what it asked, is that unit. The autopilot is `main`’s, and other worlds fly it: vitest over `src/components/universe`, `galaxy`, `earth`, `rickmorty` and `cybertron` passed with it (3,576 and 4,845).

In the browser at `mid` (a dev server on 5196, a probe in the scratchpad), a trip at super speed to each, the ship put down level with the place and 3,000 out past the ring (Tempest 4,000 out on its side; Thiathaethi from the home side, `[-37529, -5318, -19635]`, the review’s crawl): Liamvex ended 0.38 off its park, 821.3 from the ice, `__universe().place` Liamvex; Serude 0.39 off, 287.3 from it, Serude; Tempest 0.37 off, 7,509.5 from its middle, Tempest; Thiathaethi 0.33 off, 6,690.1 from the rock, Thiathaethi, its leg 15 s of the scene’s clock with the probe’s waits. No page error. On `d6746503c` the review saw Liamvex end 820.1 from it with the place null, and Serude unfinished after ten minutes.

**Home’s row on the side panel (fixed).** `NavMap.test.jsx` draws the nav map as React draws it first (no DOM, its portal in place, `online/PartyHost.test.jsx`’s way): with a ship 360,000 out, Home is in `.navmap-side`, after `.navmap-status` and not in it; with no ship, none. Seen failing with Home put back in the status’s flying branch.

**A crossing past half way, as the arrival is made again (fixed).** `remakeStep` ended a flying crossing whenever the open part changed before the pilot flew, and `crossStep` lays one again only before it has passed half way: so a window resized, or a phone turned, in the first 20 s after the column passed half way, and it vanished in mid-flight. Now `remakeStep` leaves one past half way flying across the old lane. `firstMinute.view.test.js`: the ship parked again, the lane the same, `end` not called, one `cross` (red: `end` called once).

**The arrival pose’s frame (said, not changed).** `ARRIVAL_FRAME` frames the park under the site’s 76 px bar, and a flying desktop under `main`’s quiet HUD has the flight’s 56 px, which the first minute makes the park again for once the canvas is measured. Framing it under 56 would move the `arrival` pose and want its baselines taken again, so `parks.js`, `poses.js` and `universe-check.mjs` say the pose is the frame before the canvas is measured, not the quiet HUD’s.

**Four of `nebula-shots.mjs`’s guards (pinned).** The fake page takes a cloud’s size, the veil-side pose’s distance and a view the roll doesn’t take, and four tests fail a reading too small to judge though the cloud kept with the view: a parallax predicted at 90 px (`far` 10,000), one read off clouds of 28 and 32 pixels (`size` 0.025), each measured on its projection, a roll read off about 1,600 pixels (`size` 0.7) that turned the 30° it should, and a roll where the view never turned (`stuck`). Each was seen failing with its guard taken out of the module, the other seven passing: `predicted >= 100`, `ca.n > 50 && cb.n > 50`, `seen * W * H > 2000`, and `Math.abs(Math.abs(turn) - 30) <= 1`.

Checked: vitest over `src/components/universe`, `src/components/expanse` and `scripts/lib`, 5,533 passed and 1 skipped, and over `galaxy`, `earth`, `rickmorty` and `cybertron`, the autopilot’s other worlds, 4,845 passed; `npm test`, 22,749 passed and 8 skipped; `npm run lint`, and `npx eslint` on the changed files; the build (`/dev/shm`, deleted, `public/github.json` put back); `node scripts/health.mjs --check --skip build` within budget. `scene.js` 6,251 lines, `pages/Universe.jsx` 799 and `ship.js` 902, unchanged.

## The merge’s third review

Nine findings on the merge and its two reviews (`f901f215d`), each checked first; behaviour test first, seen failing for the right reason.

**The saves past `main`’s flight menu (fixed).** `main` changed what `frozen` means: `Boolean(leaving)` on both sides before, `Boolean(leaving) || (menu.open && !online.on)` now, so the flight menu opened offline (the default) freezes the scene. The saves’ guard refused every write while frozen, those as the page goes and as the scene goes too, so a reload, a closed tab or a phone’s switch of apps with the menu open resumed from the last cadence write, up to 5 s of flight back. Now `firstMinute.js`’s `saveGoing`, on `pagehide`, a hidden tab and `dispose`: with nothing but `frozen` in the way, the last ship that passed every guard (the cadence keeps it, its place and its shared-clock time with it) is written, unless a write since holds it. The dive’s hand-over stands (diving is a guard of its own), and Start over, on the flight menu’s Map tab while a ship flies, still writes nothing. `firstMinute.main.test.js` (beside `firstMinute.test.js`, at 786 lines): a ship flown at 1,000 units a second 1.5 s past the cadence’s write, then frozen, then the page, the tab or the scene going (red: one write, the cadence’s, 1,500 behind); frozen with a pose held, or after `RESTARTING`, nothing; the dive’s hand-over left as written.

**The scene’s one note (fixed).** `main`’s planet play (`things/index.js`) says “E: Survey · <planet>” on the scene’s one note when a planet comes in reach, and the first minute’s line is on the same note: a resume by a generated planet (the per-visit ledger empty, so the verb is survey) had whichever came second wipe the other, the line cut short or the only E cue lost. Now `createFirstMinute` lends `lineUp()`, the line still to come or up, and `createThingPlay` takes `noteHeld`: a thing’s key waits while the note is held and is said once it is down, if the thing is still in reach. `things/planets.test.js` (red: the key said with the note held) and `firstMinute.main.test.js` (`lineUp` on an arrival and a resume from the spawn till the line is down, never on a link, a pick or Rick’s portal; red: no such function), and the scene’s wiring pinned from its source. Found by reading, as the review said: software GL shows the canvas a minute after the sectors, so the route can’t see it.

**The crews’ “out into deep space” over the line (fixed).** At every arrival park openness is 1 (a scratch run: 819 to 961 from the sun, past the home system’s ball and `DEEP.near` and `ramp`), so `scene.js`’s `deep` event fired on the first frame and Han said “Out here it’s just us and the stars, pal” beside “The home system…” (`after-merge/arrival-line.jpg`). Now `deepHeld(ship)` holds it while the line is up and, at an arrival, while the ship is within the home keep-out, 8,000 from the sun; past it the crews say it as before, and a pick, a link or a resume after its line are as `main` has them. `firstMinute.main.test.js` (red: no such function; and the scene’s `deep` condition read from its source). In the browser (below), `deepSaid` false at the park through the line and after it.

**A phone’s line, cut short (fixed).** Held upright, flying, the HUD’s prompt sits over the thumbs’ grid as one line with an ellipsis, in what the grid’s inset and the edge leave: at 390 × 844 the arrival’s line is 456 px in 358, and Tempest’s name never shows. Now on a touch screen a note on the HUD wraps (`thumbs.css`: `.universe-prompt[data-note]`, `white-space: normal`, the hint’s 14 px corners), growing up from the grid. The route’s `start` now reads the line on the phone too and fails one cut short (`lineWatch`’s `cut`, the prompt’s `scrollWidth` past its `clientWidth`; `promptSaid`’s problem). Tests first: `endless-first.test.mjs`’s `promptSaid` with `cut` and the route’s fake page with a prompt 456 in 358 (red), and `firstMinute.view.test.js`’s read of `thumbs.css` (red). A first run of the check on the merge as it was failed on its own look (the scene not yet on the phone’s fresh page: `shown` now waits for it, its test red first). Then:

```
CHROMIUM=… CHROME=… node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5196 --only start
```

| | exit | seen |
|---|---|---|
| before the CSS | 1 | “start: on a phone, the line: the HUD’s prompt cut it short, so it couldn’t be read whole (live from 175.17 to 177.19 s of the page’s)”; the desktop’s line from 64.95 to 70.95 s, in the prompt, Tempest 0.25 down |
| after | 0, the checklist ok | the desktop’s arrival 945 from the sun, the line from 73.12 to 79.12 s in the prompt, the crossing flying, Tempest named and 0.25 down; the phone’s line from 166.50 to 172.50 s in the prompt, whole; its park 1,283 off the sun, 0.00 off its own; `workMs` 0.7 against 1.5 |

A probe at `mid` after the fix (in `lab/`, ignored, then removed): on the phone the line’s prompt 366 × 54 px over the grid, two lines, its `scrollWidth` its `clientWidth`, Tempest’s name read (`after-merge/arrival-phone-line.jpg`); on a desktop `deepSaid` false as the line came up (61.07 to 67.07 s of the page’s) and still 4 s after it went, the ship on its park 821 from the sun. No page error.

**`main`’s first-flight hint and every note (said).** `425b6d9b7` marks every word the HUD says a moment as a note, not only the first minute’s line, so on a desktop `main`’s first-flight hint gives way to a sector’s name, a region’s note, an earning and the rest on a first flight too (those lay under the hint as well before). It is in the owner’s list in `HANDOFF-universe.md` and the hand-off notes.

**Home in `wide` (left, as handed over).** Home is the side panel’s own row, so `wide` puts it away with the panel; `useWide` starts off each time the map opens. Already the owner’s call in `HANDOFF-universe.md`; nothing changed.

**`THING_DISC` read, not copied (fixed).** `parks.test.js` copied 20,000 as a literal. The layer rules let the universe read another world only through its `shared/`, and `THING_DISC` lived in `expanse/scene/nearThings.js`, which draws with three.js. It is `expanse/scene/levels.js`’s now (pure; `nearThings.js` imports it and still lends it, so `discs.js` and `arrivalGiant.test.js` are as they were), lent through `expanse/shared/levels.js`, whose test names it (red first), and `parks.test.js` reads it there.

**The two headers (fixed).** `arrivalGiant.js` and `gargantuans.js` said the lattice keeps off the giant and its sight. In the shared core it keeps off neither (`space.js`’s `latticeKeeps`); the lists and the appended systems do. They say so now, with the four of `main`’s things in its solid part (`E:0,0:w2644`, `w2645`, `w2665`, `w3045`, two of them in its body) and the 21 in its sight (a scratch count against `arrivalClearings()` at the lattice’s nine sizes: the slots the lane’s clearing took), none drawn on the disc from a park.

**A phone on its side (in the test; Tempest’s share left to the owner).** Flying, a phone on its side has no bar (`--nav-h` 0) and `measure()` counts no thumbs, so its open part is the whole canvas, which `parks.test.js` didn’t frame. Added (`sideways`, 844 × 390), it was red only on the giant’s share, as the review said: 0.33 at every park (0.3298 to 0.3306), against the 0.35 floor (0.40 under the old 68 px bar). The sun (0.28 to 0.33 of the height, 0.64 to 0.66 down), the six stations and the giant’s middle (0.27 down) are where the test wants them. The giant’s share is its angle against the camera’s field over the open part’s share of the canvas, so no park moves it by more than a hundredth; on the whole canvas it is a third. `OWNS` holds that view at a third, and a bigger or nearer Tempest, or a narrower field on such a phone, is in the notes’ “Left” and the owner’s list.

Checked: vitest over `src/components/universe`, `src/components/expanse` and `scripts/lib`, 5,549 passed and 1 skipped; `npm test`, 22,765 passed and 8 skipped; `npm run lint`, and `npx eslint` on the changed files; the build (`/dev/shm`, deleted, `public/github.json` put back); `node scripts/health.mjs --check --skip build` within budget. `scene.js` 6,251 lines (its two fits within lines), `pages/Universe.jsx` 799, `firstMinute.test.js` 786 and `lib/endless-first.mjs` 785. The pictures the runs shot over in this folder were put back; `after-merge/arrival-phone-line.jpg` is new.
