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
