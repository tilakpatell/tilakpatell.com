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
