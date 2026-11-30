# Endless universe, lane 4b: events and life

The lane’s numbers, PR by PR. Plan: `docs/superpowers/plans/2026-10-18-endless-universe-lane-4b-events.md`. Spec: `docs/superpowers/specs/2026-10-18-endless-universe-design.md`. Data and text only.

## PR 4b.1: the pure half (Tasks 1 to 8)

Nothing on screen changes. The new rules are pure files under `src/components/universe/events/` with their Node tests; `lanes.js`, `nav.js`’s `riftSpot`, `minefield.js` and `hunterRules.js`’s `entryPoint` gain a pitched branch beside today’s level lines (a level ship’s lanes are today’s to the last bit: `fixtures/lanes-level.json`, written once from the code before them); and another pilot’s hunters are read anywhere, kept near their pilot. No picture is shot here: Task 9 shoots the before on `main` as it stands, before any code of 4b.2.

| Task | Commit | What |
| --- | --- | --- |
| 1 | `7a26c933b` | Whose space it is (`events/holder.js`; `sides.js`’s `sideAt`, `lawAt`) |
| 2 | `fcc0726cb` | What is round the ship (`events/zones.js`) |
| 3 | `f0ecee708` | The director’s thirty events (`director.js`, `events/lines.js`, `EVENT` in `words.js`) |
| 4 | `485ec8d5f`, `02946aa77` | The face lends `rngOf`, `hash64`, `clearOfKeepOuts`; `events` stepped; ten minutes from a hundred starts (`events/pacing.test.js`) |
| 5 | `c4a14cad3` | Lanes, spots and packs along the 3D nose (`noseFrame`) |
| 6 | `279a2ce43` | The traffic a system keeps (`events/life.js`, `lanes.js`’s `portLane`) |
| 7 | `ef2d87ef5` | Far fights out (`events/fightsOut.js`, `fightLabel(at, near)`) |
| 8 | `20fe96b5f` | Another pilot’s hunters anywhere (`readPack(data, from)`, `PACK_NEAR`) |

### The gate

Run at `20fe96b5f` on 2026-11-29, with lane 5b’s suite and its headless Chromium checks running on the same four cores (load average 9 to 17 throughout).

- **`npm run lint`:** clean, exit 0, in 1 min 44 s.
- **`npm test`:** 1,987 files, 21,606 tests: 21,594 passed, 8 skipped and 4 failed, in 1,084 s. All four are a timing under that load, in files this lane doesn’t touch, and each is green run alone: `src/imports.test.js` “names its extension where it must” (5 s timeout), `scripts/health/art-mix.test.mjs` “measures the site in the health table’s shape” (5 s timeout), `middleearth/road/terrain.test.js` “builds a whole stage … in good time” (747 ms against 250) and `rickmorty/world/rules.test.js` “can be walked” (5 s timeout). Every file of this lane passed in the full run.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 54.9 s (1 min 20 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, and as on `main` at `0e6bad63d`: `big-files` 22 of 22, `boundary-breaks` 473 of 475, `cycles` 5 of 5, `glsl-sites` 610 of 613, `loops` 55 of 58 (`lint-disables` 54, `renderers` 13, `art-mix` 7).
- **`scene.js`:** 6,538 lines, untouched by every task.

### The gate, run again

Run at `40a2f5105` (the code as at `20fe96b5f`, with this README) on 2026-11-29, again beside lane 5b’s checks (load average 10 to 21). No picture is shot in PR 4b.1, so there are no draw calls, triangles or frame times to give: Task 9 shoots the before.

- **`node scripts/flight-island.mjs --check`:** ok, 169 files on the island, 39 marked rows, 62 references, in 7 s.
- **`npm run lint`:** clean, exit 0, in 3 min 1 s.
- **`npm test`:** 1,987 files, 21,606 tests: 21,588 passed, 8 skipped and 10 failed, in 908 s. All ten are a timing under that load, in nine files this lane doesn’t touch, and each file is green run alone (load 10.5 to 11.4): nine time out (`galaxy/warfront.test.js`’s 20 s, and 5 s in `scripts/lib/guest-clips.test.mjs` (two), `scripts/flight-island.test.mjs`, `cybertron/rollout/rules.test.js`, `universe/places/around.test.js`, `scripts/health/art-mix.test.mjs`, `galaxy/surface/missions/blast.test.js` and `src/imports.test.js`) and one is a measure, `scripts/lib/bf2017-hulls.test.mjs`’s capital budget (379 ms against 100). Every file of this lane passed.
- **This lane’s files and the ones it leans on**, run together (`events/`, `director`, `sides`, `crews`, `lanes`, `hunters`, `hunterRules`, `hunterSkills`, `farFights`, `nav`, `budget`, `traffic`, both `roam` tests, `online/protocol`, `online/client.pack`, `expanse/shared/gen` and `lib/words`): 23 files, 514 tests, 513 passed. `crews.test.js`’s “have a word for each moment out of the ship” timed out (5,019 ms) with the 23 at once; it passed in the full run and twice alone (2.3 and 2.4 s), its time is its `import('./footScene')`, and the lane’s change to `crews.js` is `linesFor`’s `'event'` branch, which it doesn’t take. `events/pacing.test.js`, the hundred seeded starts: 4 passed, 9.1 s for the file.
- **The build:** built in 39.2 s (58.9 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, exit 0, the same numbers as above.
- **`scene.js`:** 6,538 lines, no different from `main`.

`zones.test.js`’s sweep (below) passed in the full run and three times alone at a load of 18.5. Timed outside the test (the same 20 points, ten rounds, under `jiti`) at a load of 19 to 22, a warmed sweep of the 27 is 0.6 to 1.1 ms; the rounds over 2 ms are the first two after its one warm pass (up to 5.7 ms, before the JIT settles) and runs of three under a stall (up to 13 ms). Three warm passes bring the first three rounds’ best from 0.79 to 1.70 ms down to 0.66 to 1.32, but a stall still can’t be warmed away, so the test is left as Task 2 wrote it.

### Sizes

Before is the plan’s commit, `d6a1ef7d5` (`main` and the lanes’ plans); after is `20fe96b5f`. Every new file is under 800 lines, and no file crosses 1,500.

| File | Before | After |
| --- | --: | --: |
| `universe/hunterRules.js` | 1,412 | 1,423 |
| `universe/crews.js` | 3,195 | 3,203 |
| `universe/director.js` | 189 | 322 |
| `universe/lanes.js` | 322 | 449 |
| `universe/nav.js` | 477 | 483 |
| `universe/minefield.js` | 123 | 125 |
| `universe/farFights.js` | 241 | 245 |
| `universe/sides.js` | 313 | 319 |
| `universe/words.js` | 207 | 261 |
| `universe/budget.js` | 64 | 65 |
| `expanse/shared/gen.js` | 37 | 40 |
| `universe/online/protocol.js` | 644 | 649 |
| `universe/online/client.js` | 747 | 748 |
| `events/holder.js` | new | 104 |
| `events/zones.js` | new | 297 |
| `events/lines.js` | new | 294 |
| `events/life.js` | new | 87 |
| `events/fightsOut.js` | new | 107 |

### The new test files’ times

Each run alone (`npx vitest run src/components/universe/events src/components/universe/online/client.pack.test.js --reporter=json`), at a load average of 14 to 16 from the other lane: the file’s time includes its `beforeAll` (the sectors it builds). RULES asks under a second an `it`; the four over it here are over only under this load (the commits measured them quieter: pacing’s `it`s at 0.4 to 0.8 s).

| File | `it`s | Slowest `it` | File |
| --- | --: | --: | --: |
| `events/holder.test.js` | 13 | 605 ms | 648 ms |
| `events/zones.test.js` | 15 | 381 ms | 894 ms |
| `events/lines.test.js` | 3 | 14 ms | 16 ms |
| `events/pacing.test.js` | 4 | 2,404 ms (the first, cold; the rest 744 to 1,042) | 4,980 ms |
| `events/life.test.js` | 7 | 25 ms | 79 ms |
| `events/fightsOut.test.js` | 13 | 1,357 ms (a sector rebuilt) | 2,759 ms |
| `online/client.pack.test.js` | 3 | 6 ms | 13 ms |

`zones.test.js`’s “sweeps 27 sectors in a few milliseconds” (the best of three rounds’ means under 2 ms) is tight under this load: it passed in the full run, then failed in two of four runs outside it (2.02 ms in one). It is Task 2’s bound and is left as it is.

### Task 4: the fewest different events met

Over the hundred seeded starts on a phone’s budget (`BUDGET.low.events`, one at once), ten minutes each: the fewest any start met is **4 at home** (start 5; a mean of 7.4, 6 to 13 events a flight) and **5 far out** (starts 7, 23, 87 and 95; a mean of 6.6, 7 to 9 events). The first event comes 13.5 to 49.5 s in. The spec asks for three.

### A test replaced

One, named in its commit (`20fe96b5f`): `online/protocol.test.js`’s junk test pinned the authored map’s bound, a hunter at a billion clamped to 90,000. The spec removes that bound, so it now expects `1e9`, and the new `describe('a pack out in the endless universe')` shows what stands in its place: `PACK_NEAR` (4,000) against the pilot’s last pose, and ±1e12 as a shot has.

## PR 4b.2: life out there (Tasks 9 to 13)

### Task 9: the numbers the lane is held to

Read at `9d7f82416` (PR 4b.1’s gate run again) on 2026-11-29, before any code of 4b.2. The lane ends no higher than these.

- **`node scripts/health.mjs --only glsl-sites,big-files,boundary-breaks,cycles,loops`:** `glsl-sites` 610 of 613, `big-files` 22 of 22, `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58: as on `main` at `0e6bad63d`.
- **`scene.js`:** 6,538 lines (`wc -l`; the health table counts 6,539, the line after the last newline).
- **The suite:** the gate’s run at `40a2f5105` above stands for it (the code is `20fe96b5f`’s, untouched since); it runs again whole after the move, below.

### Task 9: the before

Shot on the code as `main` ships it (PR 4b.1 changes nothing on screen), in headless Chromium in software GL, `--quality mid --frames 3`, beside lane 5b’s checks (load average 7 to 10). The shots and their numbers are in `lab/universe/before-4b/` (`mid.json` and `mid/`, `endless-mid.json` and `endless-mid/`), which git leaves out: `scripts/universe-check.mjs` makes them again. No pose threw, none was blank, and no pose logged an error.

`node scripts/universe-check.mjs --quality mid --frames 3 --out lab/universe/before-4b/mid` (the fourteen poses, 2,370 s), beside `lab/universe/baseline/mid.json`. The committed baseline is older than lanes 1 to 6a and has ten of the fourteen poses; today every one of its ten draws fewer triangles than it says, and every one fewer calls but `landing-middleearth` (118 against 92). Frame times compare only within a run.

| pose | calls | triangles | frame (ms) | baseline calls | baseline triangles |
| --- | --: | --: | --: | --: | --: |
| overview | 92 | 518,581 | 1,703 | 148 | 1,060,040 |
| falcon-sun | 75 | 503,653 | 1,652 | 143 | 1,123,692 |
| middleearth-limb | 51 | 75,279 | 1,528 | 69 | 286,264 |
| rickmorty | 36 | 65,941 | 1,071 | 57 | 183,596 |
| gaming | 39 | 75,117 | 1,237 | 58 | 188,584 |
| caribbean | 35 | 56,811 | 1,086 | 58 | 266,922 |
| middleearth | 35 | 64,751 | 1,075 | none | none |
| breakingbad | 61 | 58,951 | 1,228 | none | none |
| office | 36 | 50,255 | 934 | none | none |
| belt | 42 | 450,949 | 1,491 | 80 | 968,370 |
| maw | 40 | 103,905 | 344 | 49 | 137,812 |
| landing-middleearth | 118 | 144,076 | 977 | 92 | 168,948 |
| station | 72 | 502,857 | 812 | 120 | 1,137,204 |
| far-rim | 37 | 70,265 | 379 | none | none |

`node scripts/universe-check.mjs --quality mid --frames 3 --poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/before-4b/endless-mid` (the four endless poses in one run, 483 s). Nobody committed an endless baseline, and 4a never made `at-gargantuan` or `in-field`, so these four are the lane’s before there.

| pose | calls | triangles | frame (ms) |
| --- | --: | --: | --: |
| old-rim | 35 | 82,207 | 324 |
| above-core | 30 | 42,905 | 504 |
| expanse-system | 47 | 207,237 | 956 |
| expanse-station | 42 | 81,627 | 406 |

`BASE=http://localhost:5191 OUT=lab/universe/before-4b/events node scripts/events-check.mjs rv`, with this lane’s dev server on 5191 (the three checks that opened `localhost:5173` as written read `BASE` now, as `navmap-check.mjs` does; the default is unchanged). Its shots went under `lab/` beside the rest, this folder being data and text. Run three times on the code before the move, and twice after it (Task 9’s step 6, `lab/universe/after-9/`):

| run | load | rift opens, takes the ship, closes | flare | meteor stream | a bolt pops a rock | one bounty hunter | leviathans | page errors | time |
| --- | --: | --- | --- | --- | --- | --- | --- | --: | --: |
| before 1 | 9 | ok | ok | timed out | (no rock) | ok | timed out | 0 | 228 s |
| before 2 | 9 | ok | ok | timed out | (no rock) | ok | ok | 0 | 230 s |
| before 3 | 4 | ok | ok | ok, 16 rocks | ok | ok | ok | 0 | 115 s |
| after 1 | 3 | ok | ok | ok, 16 rocks | ok | ok | ok | 0 | 100 s |
| after 2 | 3 | ok | ok | ok, 16 rocks | ok | ok | ok | 0 | 103 s |

The meteor stream’s and the leviathans’ 30 s waits are the wall’s, a few seconds of the scene’s clock in software GL under load (HANDOFF-universe’s “Left”): the code before the move passed them all once the machine was quieter, as the moved code did.

### Task 9: the scene’s `happen` moves out

`events/playExisting.js`’s `createExistingPlay(deps)` plays the director’s seventeen events as the scene did, with the escort’s and the eclipse’s state and steps and the queue of what’s due a moment on (`play.later`, still run by `adventure`). It is the first player of the events’ contract: `start(id, ship, ctx)` (false where today’s branch gave up), `update(dt, t, live)` (whether the escort or the eclipse is moving), `running()` (each event registered while it runs, `{ id, kind, name, at, big, from, t0 }`), `busy`, `clear()`, `dispose()`. The Planet Remover’s start stays the scene’s (`startRemover`), and so does `hunts`, through two thunks. `playExisting.test.js` pins the moved behaviour over fakes of every collaborator: 30 tests, 0.7 s for the file.

`scene.js` goes from 6,538 lines to 6,374 (−164; the plan’s “about −175” before the comments kept and the remover’s three lines of wrapper).

After the move, on 2026-11-29 (load average 3 to 7):

- **`npm test`:** 1,988 files (1,987 passed, 1 skipped), 21,637 tests: 21,629 passed and 8 skipped, none failed, in 476 s.
- **`npm run lint`:** clean, exit 0, in 89 s.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 49 s with the prebuild, 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, the numbers above but `big-files`’ count of `scene.js` (6,375 by its count); the island ok, 169 files.
- **`npx vitest run src/components/universe/events`:** 7 files, 85 tests passed.

No after was shot for the move: none of it is drawn at a held pose (the eclipse’s moon is made the first time one is wanted, as before), and the events check above is what it changes. The lane’s last task measures again.

### Task 10: the scene’s events

`events/sceneEvents.js`’s `createSceneEvents(deps)` is the scene’s events, put together: what’s round the ship (`zonesAround`, once a second of the scene’s clock or after 2,000 units of flight), whose space it is (`createHere`, the Rick and Morty pocket nobody’s), the traffic it keeps (`trafficHere`), the director (made here, from the kinds the players play), and one list of what’s going on from every player. `happen(id, ship, { force, hold, at, side })` starts one as the director would allow it, forced at once, or forced and held (the law’s bounty: after the arrival’s minute, a big one and a full budget). The events cap is `budget.events`, stepped with the pace (`setStep`). Every place that ends what’s going on calls `events.clear()`, a portal too, and anything left 30,000 behind is let go by its player’s new `drop(id)`. A check’s `soon` starts on the next step, whatever the arrival or the budget, and `spotFor(kind)` says where and for which side a check forces each kind. `sceneEvents.test.js` pins it over the generated sector `E:1,0`: 24 tests, 2.6 s for the file (the slowest `it`s the two ten-minute runs, 0.3 s each).

`scene.js` goes from 6,374 lines to 6,367 (−7): the director, `happen` and the director’s block in `adventure` out; `holderNow`, the events’ line, `events.arrive()` at a new pilot’s spawn, `events.setStep` in `paceTo`, a portal’s clear and `where()`’s `events` and `holder` in. The six `dropEscort(); dropEclipse();` pairs are each `events.clear();`. `fly`’s own `events` (a crash, a bump) is `stepEvents` now, so the scene’s aren’t shadowed in it.

The checks that force events, with this lane’s dev server on 5191 and lane 5b’s checks on the same cores (load average 7 to 12). Each was run on this task’s code and, the same hour, on the code before it (`scene.js` as at `d28de8ca5`, put back after), so the load is the same on both sides. The shots are under `lab/universe/after-10/` and `lab/universe/before-10/`.

| run | code | load | rift | flare | meteor stream | a bolt pops a rock | one bounty hunter | leviathans | page errors |
| --- | --- | --: | --- | --- | --- | --- | --- | --- | --: |
| events 1 | after | 11 | ok | ok | timed out | (no rock) | ok | ok | 0 |
| events 2 (logged) | after | 9 | ok | ok | ok, 16 rocks | ok | ok | ok | 0 |
| events 3 | after | 12 | ok | ok | timed out | (no rock) | ok | ok | 0 |
| events 1 | before | 8 | ok | ok | timed out | (no rock) | ok | ok | 0 |
| events 2 | before | 8 | ok | ok | ok, 16 rocks | ok | ok | ok | 0 |

| run | code | load | the flare starts | the shock reaches the ship | page errors |
| --- | --- | --: | --- | --- | --: |
| flare 1 | after | 10 | timed out | no | 0 |
| flare 2 (logged) | after | 10 | ok, on the first step | ok | 0 |
| flare 3 | after | 11 | timed out | no | 0 |
| flare 1 | before | 10 | timed out | no | 0 |
| flare 2 | before | 7 | timed out | no | 0 |

The failures are the wall’s, not the code’s, on both sides alike. The logged flare run shows why: the scene’s clock was still 0 when the check’s 60 s wait for the flare ran out (`flare-check` loads `?quality=high`, and in software GL under this load no frame of the scene had run), and the flare was registered on the first step once the clock moved, its shock reaching the ship. In the logged events run the meteor stream was registered on the step after it was asked for, before the check began its 30 s wait. The rift throws the ship 263,000 to 404,000 units out on either code (`riftExit`’s far wonders, as on `main`: Task 11 changes the rift), where the Expanse loads its sectors before the next frame comes.

After it, on 2026-11-29 (load average 6 to 9):

- **`npx vitest run src/components/universe`:** 267 files, 2,932 passed and 1 skipped, in 140 s; `events/` alone, with `director`, `sides`, `law`, `module`, `ship`, `trips`, `outfit`, `places/scenePlaces`, `lib/words` and the galaxy’s `roamRules`: 18 files, 447 tests passed.
- **`npm test`:** 1,989 files (1,988 passed, 1 skipped), 21,663 tests: 21,655 passed and 8 skipped, none failed, in 506 s.
- **`npm run lint`:** clean, exit 0, in 98 s.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 30 s (50 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, as Task 9 read them: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,368 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58; the island ok, 169 files.

### Task 11: the existing events, out there

The events the map always had play in generated space, each from what the scene’s events hand it (`ctx`: the zones round the ship, whose space it is, the traffic its system keeps, now `ctx.life`, and the frame’s solids). With no `ctx` each plays as before, so Task 9’s tests stand unchanged.

- **The flare** comes from the nearest star within 30,000 of the ship, the map’s or a generated system’s; with none that near it doesn’t start (before, it flared a star of the map’s however far, its shock minutes away).
- **The eclipse** crosses the sun lighting you among the Expanse’s stars, a generated one too, never a neighbourhood’s glow; the director’s `sun` reads the same.
- **The supernova** goes off at a generated star 6,000 to 40,000 off when none of the map’s sites is within 40,000.
- **The rift** opens clear of the frame’s solids (the set pieces take `solidsNow`, so the capital ship’s spot sees a generated planet too), and out past the core it throws you to a system round you that you haven’t been to, parked as lane 3 parks it (`events.riftExit(ship)`, the player’s answer; in the core, the scene’s own `riftExit` and `parkFor`, as ever).
- **The escort** makes for a port of the system round you; out there with no system within 30,000 it doesn’t start.
- **The convoy** flies its column between two of the system’s ports (`traffic.convoy(ship, side, { ports, solids })`, on `portLane`, from the point of it nearest you), else past you as before, then on a lane near you; it always has room, and registers where its lead comes in (`traffic.convoyAt()`).
- **The meteor stream, the minefield and the leviathans** keep clear of the frame’s solids. The bounty comes anywhere, as it did; the Planet Remover already refuses away from the map’s planets (`startRemover`), so the director’s pick goes back.

`scene.js` goes from 6,367 lines to 6,368 (+1, `riftThrough` asking the events first).

`node scripts/universe-endless-check.mjs --quality mid --only events --events flare,meteors,leviathan,minefield,escort,eclipse,rift,convoy,bounty --shots lab/universe/after-11`, the endless check’s new `events` step, run twice (load average 3 to 8, beside lane 5b’s checks). Each kind is forced where `events.debug.spotFor` puts it, waited for until its system is built and lighting the ship, shot (`lab/universe/after-11/events-<kind>.jpg`, which git leaves out) and cleared. Both runs: exit 0, all nine going on the frame they were forced, every spot `out: true`, no console errors. The second run (358 s) also says the eclipse’s sun and flies into the rift:

| kind | out | system round it, and whose | registered at |
| --- | --- | --- | --- |
| flare | yes | `E:0,0:19`, the Rick and Morty side’s | its star |
| meteors | yes | `E:0,0:19` | the ship |
| leviathan | yes | `E:0,0:19` | the ship |
| minefield | yes | `E:0,0:19` | the ship |
| escort | yes | `E:0,0:19` | the ship |
| eclipse | yes | `E:0,0:19` | the ship, across the generated sun `E:0,0:19` |
| rift | yes | `E:0,0:19` | its mouth; through it, thrown to `E:0,0:108` and parked there |
| convoy | yes | `E:0,0:108`, the Breaking Bad side’s | its lead, 86 off |
| bounty | yes | `E:0,0:108` | the ship |

The tests, test first: `playExisting.test.js`’s new `describe('out there')` (seven, over the zones and the traffic of `E:1,0`), `sceneEvents.test.js`’s (three: `ctx.life`, the rift’s exit gathered, a generated sun for the director), `traffic.test.js`’s `describe('a convoy between ports')` (four) and one each in `meteors.test.js`, `mines.test.js` and `leviathans.test.js` (solids given are kept clear of). Each was seen failing for its own reason before the code; the convoy’s solids test was also run on the code before and fails there (a lead 3 from a planet of 6).

After it, on 2026-11-29 (load average 6 to 9, beside lane 5b’s checks):

- **`npx vitest run src/components/universe`:** 267 files, 2,949 passed and 1 skipped, in 119 s.
- **`npx vitest run scripts`:** 214 files, 1,985 passed and 2 skipped; `health/art-mix.test.mjs`’s timing timed out (5.9 s against 5) and passed alone.
- **`npm test`:** 1,989 files, 21,680 tests: 21,669 passed, 8 skipped and 3 failed, in 546 s. All three timed out under the load (6.7 to 6.9 s against 5), in files this task doesn’t touch, and the three files pass alone: `src/imports.test.js`, `scripts/lib/guest-clips.test.mjs` and `galaxy/surface/missions/blast.test.js`.
- **`npm run lint`:** clean, exit 0, in 127 s.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 45 s (65 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, as Task 9 read them: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,369 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58.

### Task 12: traffic from the nearest system

Out among the generated systems the traffic is the nearest system’s. The scene hands `traffic.update` the system round the ship (`here: events.life()`, Task 6’s `trafficHere`, null among the hand-made places and in the Rick and Morty pocket) and the frame’s solids (`solids: solidsNow`), on the line it was (`scene.js` 6,368 lines before and after, 0). With `here` null nothing changes: `fixtures/traffic-core.json`, written once from the code before (three seeded runs of ten minutes at 30 frames a second by the home planet, what’s flying every ten seconds), is reproduced exactly with `here` null and with no `here` at all. With `here`:

- **Who flies.** New groups, the flyby among them, are the system’s side’s ships (the nearer system’s between two), whoever you fly with; their models are asked for once a side. Whose space it is changing clears nothing: what’s flying flies on.
- **How often.** The next group comes `here.gap` on: today’s gaps (a phone’s on `small`) over the system’s density.
- **Where.** `LIFE.portShare` of them fly between two of the system’s ports (`portLane`, the pair whose line passes nearest you first, from the point of it nearest you), fading in there and out beside the far port, never more than `here.cap` at once; the rest cross the space round you (`laneNear`), their runs in and out clear of the frame’s solids, a generated planet among them. The everyday cap stays.
- **The law.** A patrol reports a wanted pilot to the law in force there (`here.law`), and to nobody in an independent system’s hold.

`traffic.test.js`’s new `describe`s, test first: `with no system round you` (the fixture, one `it` a seed, 0.3 to 0.7 s each) and `the traffic of the system round you` (six). Five of the six failed on the code before for their own reasons (`kindsFor` not exported, then the RV’s own ships flying; the gap ratio 1; no port lane; a lead 2.6 inside a planet of 30; the RV’s own DEA reporting where nobody’s law is); the sixth, a change of side clearing nothing, holds already and pins it.

`node scripts/universe-endless-check.mjs --quality mid --only life`, the endless check’s new `life` step: at five places, teleported there level on the boost, the scene’s clock till something new moved within 3,000 of the ship. Exit 0, no console errors (load average 5 to 14, beside lane 5b’s checks).

| place | where | what moved first | clock |
| --- | --- | --- | --: |
| held | `E:0,0:19`, held by the Federation (the Rick and Morty side), 500 past its reach | a group of the traffic, the Rick and Morty side’s (the Falcon’s crew is Star Wars) | 3.55 s |
| deep | 9,000 past `E:0,0:19`’s reach | a group of the traffic, `E:0,0:19`’s side’s | 6.5 s |
| above | 50,000 over the core (`E:0,0:74`’s, the Star Wars side’s, nearest) | the leviathans, the director’s | 2.1 s |
| far | `[1e7, 0, 0]`, before its sectors were in | a group of the traffic (with no system round you yet, today’s) | 0.3 s |
| home | where the flight started | a group of the traffic, today’s | 4.5 s |

At the held system and in deep space the step also looks at each group that comes once the events have the place (up to 60 s of the clock): every one was the system’s side’s, and at the held system the side flying was the holder’s.

After it, on 2026-11-29:

- **`npx vitest run src/components/universe`:** 267 files, 2,958 passed and 1 skipped, in 133 s (load average 8 to 9). A run before it, beside the endless check at a load of 13, had `events/zones.test.js`’s sweep timing over its bound (3.0 ms against 2), which passed alone.
- **`npx vitest run scripts`:** 214 files, 1,986 passed and 2 skipped, in 66 s.
- **`npm test`:** 1,989 files (1,988 passed, 1 skipped), 21,689 tests: 21,681 passed and 8 skipped, none failed, in 629 s (load average 7 to 9).
- **`node scripts/health.mjs --only glsl-sites,big-files,boundary-breaks,cycles,loops`:** as Task 9 read them: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,369 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5 (`traffic.js` reading `LIFE` from `events/life.js` makes none), `loops` 55 of 58.
- **Sizes:** `traffic.js` 650 to 698 lines, `traffic.test.js` 566 to 745, `scripts/universe-endless-check.mjs` 703 to 783; `fixtures/traffic-core.json` 214 KB.

### Task 13: hunters, the law and far fights read whose space it is

The fights that aren’t yours move out of the scene into `events/playFar.js`’s `createFarPlay(deps)`, a player of the events’ contract with no kind of the director’s yet (the battle you can join is Task 17’s), as they were in the core and taught the generated universe out of it. `events.update` runs it every frame, a live ship or none (the scene’s events hand every player a ctx either way now), and it writes `state.fights` four times a second, as the scene did, which `farFights.update` draws where it always has.

- **Fights out.** The three nearest burning past `FAR` among every system of the sectors loaded round the ship (lane 2’s `expanse.loaded()` and `sectors()`, the list made again only when the loaded set changes), looked for again once a second of the scene’s clock or after 2,000 of the camera’s way (`OUT_EVERY`), each named for its system (`Fighting near Caebi`) and at its height. None while a pose is held, in the core (a hand-made region or the Rick and Morty pocket), or with reduced motion; a held pose’s first frame burns nothing from before (the far play’s `clear()` drops `state.fights`).
- **Coming up on one.** Within `FAR` of a fight out that’s on, a skirmish starts there (`placeAt`, clear of the frame’s solids), the side’s whose space it is, once a window: not again till its next 240 s. Its light gives way to the skirmish, which the map lists by the system’s name.
- **Out ahead.** In the core the skirmish goes to the map’s waypoints and beacons as ever; out there, to where a system round you would burn, or a beacon of the map’s within 30,000 (none of either: the map’s).
- **Its spot.** `events.spot(ship)` is the scene’s old `skirmishSpot`, clear of the frame’s solids, for a character come by and the dev hook’s `meetNpc`.
- **What they fly round.** The hunters, the wingmen, the skirmishes and the characters take the frame’s solids (`solidsNow`), so a generated planet, moon, station or thing is in their way too.
- **Whose law.** The law’s side (`createLaw`), your standing, a level reached, the stars with reduced motion and a big bounty’s second hunter read `lawAt(state.kind, holderNow)`: nobody’s in an independent system, the holder’s side’s in a held one, the crew’s in the core.
- **The map’s far fights** carry their height and their name (`where().farFights`: `y`, and `label` from the fight).

`scene.js` goes from 6,368 lines to 6,304 (−64): out, the far fights (`SKIRMISH_EVERY` through `fightsNow`, 62 lines), `adventure`’s two (`farFight` and the refresh of `state.fights`) and the imports of `regionAt` and `placeAt`; in, `createFarPlay`’s line and its import. The plan’s “about −59” left the two imports in.

The tests, test first: `events/playFar.test.js` (8, over `E:1,0`: the fights out round the camera on the shared clock, the same for two pilots; none held, in the core, with reduced motion, or the frame after a held pose’s clear; read again by the clock or the camera’s way; a skirmish where you come up on one, the holder’s side’s, once a window, its light given way; the skirmish out ahead within 30,000 out there; the spot clear of a generated solid), `sceneEvents.test.js`’s `the fights that aren’t yours, gathered` (2: a ctx with no live ship, the spot and fights gathered) and `law.test.js`’s `whose law it is` (1, which passes on the code before, as the plan says: it pins what the scene’s new `side` leans on). Each new test of the far play and the events failed first for its own reason (the module missing, then the clear and the loaded sectors).

`node scripts/universe-endless-check.mjs --quality mid --only fights,life`, with the new `fights` step in `scripts/lib/endless-fights.mjs` (the check itself would have crossed 800 lines). The `fights` step goes to `E:1,0`’s middle, out of any system’s reach, waits for a fight out listed by the far play, then 1,500 from the nearest, waits for a skirmish there and listed by the system’s name. Load average 4 to 8, beside lane 5b’s checks.

| run | life | fights |
| --- | --- | --- |
| 1 (`fights,life`) | held 3.1 s, deep 3.8 s, above 5.65 s, far 1.4 s; then at home the scene’s debug hook went away mid-leg (the page left the map), so `fights` never ran | not run |
| 2 (`fights` alone) | not run | ok: three out, 36,861, 43,303 and 46,654 off (one 36,630 below, one 40,027 above); a Breaking Bad skirmish at `E:1,0:239`, held by the Breaking Bad side (the Falcon’s crew is Star Wars) |
| 3 (`fights,life`) | held 2.75 s, deep 4.25 s, above 3.3 s, far 2.1 s, home 2 s | ok: three out, 7,708, 31,619 and 40,151 off; a Star Wars skirmish at `E:1,0:16`, the holder’s, listed “Fighting near Caebi” |

Run 1’s home leg is the life step’s own: it flies home on the boost along the heading it started with, and the hook went away with no page error: whether a world was left for or the map was lost, the log doesn’t say. It came again in neither later run.

PR 4b.2’s other checks, with this lane’s dev server on 5191, each also run the same hour on the code before this task (`7847d4408`, this task’s changes stashed):

- **`BASE=http://localhost:5191 node scripts/navmap-check.mjs`:** “it opens at the neighbourhood’s zoom (universe)” fails, then the drag from a place’s name finds no name near the middle and the script throws (`navmap-check.mjs:154`). The same on the code before, to the line.
- **`PORT=5191 node scripts/flyto-check.mjs --fake`:** “it goes by the portal first” fails, on this code twice and on the code before once. One run of this code also had the jump to the drifting pilot come out 24.9 from them (8.5 wanted); the next came out 8.4 off.

`node scripts/universe-check.mjs --quality mid --frames 3 --out lab/universe/after-4b2/mid` (2,542 s) and `--poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/after-4b2/endless-mid` (600 s), beside Task 9’s before. A rise was measured again, on this code and on the code before (`--draws` lists every draw of the counted frame):

| pose | calls | triangles | before-4b calls | before-4b triangles | again |
| --- | --: | --: | --: | --: | --- |
| overview | 92 | 518,581 | 92 | 518,581 | |
| falcon-sun | 74 | 503,573 | 75 | 503,653 | |
| middleearth-limb | 39 | 68,495 | 51 | 75,279 | |
| rickmorty | 36 | 65,941 | 36 | 65,941 | |
| gaming | 39 | 75,117 | 39 | 75,117 | |
| caribbean | 35 | 56,811 | 35 | 56,811 | |
| middleearth | 35 | 64,751 | 35 | 64,751 | |
| breakingbad | 61 | 58,951 | 61 | 58,951 | |
| office | 36 | 50,255 | 36 | 50,255 | |
| belt | 42 | 450,961 | 42 | 450,949 | +12 triangles: the clock’s drift |
| maw | 40 | 103,905 | 40 | 103,905 | |
| landing-middleearth | 118 | 144,078 | 118 | 144,076 | +2 triangles: the clock’s drift |
| station | 73 | 502,933 | 72 | 502,857 | 73 and 502,933 again, and on the code before the same hour 72 and 502,853 once, then 73 and 502,933 with every draw the same as this code’s |
| far-rim | 37 | 70,241 | 37 | 70,265 | |
| old-rim | 36 | 83,669 | 35 | 82,207 | 35 and 82,207 again, as on the code before (35, 82,207) |
| above-core | 30 | 42,905 | 30 | 42,905 | |
| expanse-system | 44 | 206,951 | 47 | 207,237 | |
| expanse-station | 39 | 82,412 | 42 | 81,627 | 38 and 80,925 again; on the code before, 38 and 80,917 |

No far fight’s Points (`far-fight`) is among the draws listed at `old-rim`, `station` or `expanse-station`. Task 12’s port-lane traffic is not seen to raise `expanse-system` or `expanse-station`: both draw fewer calls than Task 9’s before.

After it, on 2026-11-29:

- **`npm test`:** 1,990 files (1,989 passed, 1 skipped), 21,701 tests: 21,693 passed and 8 skipped, none failed, in 528 s (load average 6 to 8).
- **`npx vitest run src/components/universe`:** 268 files, 2,968 passed and 1 skipped, in 133 s (before the fights out read the loaded sectors; the suite above has it after). `events/`, `law`, `farFights`, `skirmish` and `lib/words`, after: 13 files, 277 passed.
- **`npx vitest run scripts`:** 214 files, 1,982 passed, 2 skipped and 4 failed beside the poses’ measure (load 8 to 12): timeouts in `lib/guest-clips.test.mjs` and `health/art-mix.test.mjs`, files this task doesn’t touch; both passed in the whole suite above.
- **`npm run lint`:** clean, exit 0, in 152 s.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 42 s (64 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, as Task 9 read them: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,305 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58; the island ok, 169 files.
- **Sizes:** `events/playFar.js` 237 lines, `playFar.test.js` 272, `events/sceneEvents.js` 383 to 394, `scripts/universe-endless-check.mjs` 783 to 787, `scripts/lib/endless-fights.mjs` 94.

### PR 4b.2’s gate

Run at `f2338d861` (Task 13’s commit) on 2026-11-29, beside lane 5b’s suite and checks (load average 3 to 10). One thing was red for this lane, the events check’s flare after a far rift, and its check is fixed below; nothing else in the code changed.

- **`node scripts/flight-island.mjs --check`:** ok, 169 files on the island, 39 marked rows, 62 references, in 4.5 s.
- **`npm run lint`:** clean, exit 0, in 133 s.
- **`npm test`:** 1,990 files (1,982 passed, 1 skipped, 7 failed), 21,701 tests: 21,686 passed, 8 skipped and 7 failed, in 689 s at a load of about 10. All seven are a timing under that load, in files this lane doesn’t touch, and each file is green run alone (load 8 to 10): six time out at 5 s (`src/imports.test.js`, `scripts/health/art-mix.test.mjs`, `scripts/lib/guest-clips.test.mjs`, `rickmorty/portal/rules.test.js`, `universe/places/around.test.js`, `galaxy/surface/missions/blast.test.js`) and one is a measure, `scripts/lib/bf2017-hulls.test.mjs`’s 10,000 segment tests (404 ms against 50). Alone: 2, 3, 43, 43, 13, 4 and 44 passed. Every file of this lane passed in the full run.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 41.9 s (65 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, exit 0, as Task 9 read them: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,305 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58 (`lint-disables` 54, `renderers` 13, `art-mix` 7).
- **`scene.js`:** 6,538 lines on `main` and at PR 4b.1, 6,304 now (`wc -l`): −234 over the PR (Task 9 −164, Task 10 −7, Task 11 +1, Task 12 0, Task 13 −64).
- **Sizes:** every new file under 800 lines: `events/playExisting.js` 397, `sceneEvents.js` 394, `playFar.js` 237, their tests 697, 689 and 272; `traffic.js` 602 to 698, `traffic.test.js` 483 to 745; `scripts/universe-endless-check.mjs` 787, `scripts/lib/endless-fights.mjs` 94.

#### The poses, before and after

Task 13’s shots stand for the gate: the code they ran on is this commit’s. The stashes made while they ran (08:13, before the fourteen poses began; 09:18, as the endless four ended; 09:35, after the draws were listed again) hold the same source as `f2338d861`, but for the curly quotes put into two comments after them (`events/playFar.js` and `scripts/lib/endless-fights.mjs`). Calls and triangles of the counted frame; frame times are the three timed frames’ mean in software GL, and compare only within a run (the two were shot hours apart, at different loads).

| pose | calls before | calls after | triangles before | triangles after | frame before (ms) | frame after (ms) |
| --- | --: | --: | --: | --: | --: | --: |
| overview | 92 | 92 | 518,581 | 518,581 | 1,703 | 2,055 |
| falcon-sun | 75 | 74 | 503,653 | 503,573 | 1,652 | 1,852 |
| middleearth-limb | 51 | 39 | 75,279 | 68,495 | 1,528 | 996 |
| rickmorty | 36 | 36 | 65,941 | 65,941 | 1,071 | 1,188 |
| gaming | 39 | 39 | 75,117 | 75,117 | 1,237 | 899 |
| caribbean | 35 | 35 | 56,811 | 56,811 | 1,086 | 1,013 |
| middleearth | 35 | 35 | 64,751 | 64,751 | 1,075 | 813 |
| breakingbad | 61 | 61 | 58,951 | 58,951 | 1,228 | 855 |
| office | 36 | 36 | 50,255 | 50,255 | 934 | 692 |
| belt | 42 | 42 | 450,949 | 450,961 | 1,491 | 1,050 |
| maw | 40 | 40 | 103,905 | 103,905 | 344 | 698 |
| landing-middleearth | 118 | 118 | 144,076 | 144,078 | 977 | 1,591 |
| station | 72 | 73 | 502,857 | 502,933 | 812 | 1,571 |
| far-rim | 37 | 37 | 70,265 | 70,241 | 379 | 605 |
| old-rim | 35 | 36 | 82,207 | 83,669 | 324 | 578 |
| above-core | 30 | 30 | 42,905 | 42,905 | 504 | 580 |
| expanse-system | 47 | 44 | 207,237 | 206,951 | 956 | 1,123 |
| expanse-station | 42 | 39 | 81,627 | 82,412 | 406 | 778 |

The five rises were each measured again (Task 13) or are the clock’s drift: `old-rim` 35 and 82,207, as before; `expanse-station` 38 and 80,925, under the before; `belt` and `landing-middleearth` are the clock’s drift (12 and 2 triangles). `station` was 73 and 502,933 again, and the gate measured it on `main` (`0e6bad63d`, a scratch worktree) the same hour with every draw listed (`--draws`): 75 and 473,278, because `main`’s counted frame drew the ship as its stand-in (cockpit, dish, guns, hull, machinery and windows: 6 calls, 9,106 triangles) where this lane’s had its model in (`nose`: 4 calls, 38,761). Without the ship, the two frames are the same draw for draw: 69 calls and 464,172 triangles each. So `main` draws the frame that counts 73 too, and the 72 of the before is the drift; no pose draws more than `main` does.

`middleearth-limb`’s fall (51 calls to 39, 75,279 triangles to 68,495) is what happens to be in frame, not a change of this lane’s: the pose is in the core, where nothing of this lane draws but the traffic, which flies there as it always has, at random. Middle-earth turns, and the Ring goes round it every 29 s, by the scene’s own clock (seconds since it was made), and at the counted frame that is however long the page took to load, so the two shots show the planet turned differently and the Ring out of sight in the after. Measured again on this code after the review below, twice in one hour with every draw listed: 39 calls and 68,495 triangles, then 35 and 64,763, the four calls between them a traffic freighter in frame in the first and not the second (its glass, glow, metal and paint: 3,742 triangles); the planet showed the same face both times, the Ring behind it but still drawn (its band, 14,720 triangles, is in both lists). The before’s frame held 12 more geometries than the after’s (411 against 399): more of the traffic in frame, most likely, though without its draw list that can’t be said for sure.

#### The events check

`scripts/events-check.mjs` learns `QUALITY` (the tier it loads, `low` by default as before) so it can run at mid, and against `main`’s server the same script runs as it is (the `main` runs are from a scratch worktree whose `node_modules` is a link outside it, so Vite refuses it nine fonts: the nine page errors there are those 403s). With this lane’s dev server on 5191, `BASE=http://localhost:5191 QUALITY=<tier> node scripts/events-check.mjs rv`:

| run | code | tier | load | rift | flare | meteor stream | a bolt pops a rock | one bounty hunter | leviathans | page errors | time |
| --- | --- | --- | --: | --- | --- | --- | --- | --- | --- | --: | --: |
| 1 | `f2338d861` | mid | 7 | the clock still 0 | ok | ok, 16 rocks | ok | ok | ok | 0 | 207 s |
| 1 | `main` | mid | 7 | the clock still 0 | ok | ok, 16 rocks | ok | ok | ok | 9 (fonts) | 213 s |
| 2 | `f2338d861` | low | 6 | ok, 299,435 out (a world’s planet) | **no** | no (a world’s planet) | (no rock) | ok | ok | 0 | 185 s |
| 3 | the fix | low | 7 | ok, 309,418 out (Middle-earth) | ok | no (a world’s planet) | (no rock) | ok | ok | 0 | 202 s |
| 4 | the fix | mid | 9 | ok, 309,323 out (Middle-earth) | ok | no (a world’s planet) | (no rock) | ok | ok | 0 | 234 s |
| 2 | `main` | mid | 8 | ok, 294 out (by home) | ok | ok, 16 rocks | ok | ok | ok | 9 (fonts) | 182 s |

- **The flare after a far rift (this lane’s, fixed in the check).** Task 11’s flare is the nearest star within 30,000, the map’s or a generated system’s, and the rift can throw you anywhere up to 405,000 out. The check asked for the flare as soon as the rift closed, before the events had the zones round where it threw you, so there was no star to flare and the check’s force was spent. A probe thrown to the Cradle and asked for a flare on the next step: on this lane, one zone and no system, no flare; 2.6 s of the clock later, 107 zones and 17 systems, and the flare went; on `main`, it went at once (a star of the map’s however far, as before). At each of the seven wonders over 100,000 out, once the zones were in, a forced flare went (the nearest system 6,800 to 17,000 off). The rule is the plan’s and stays; the check now waits, as long as its other waits (90 s), till the events’ zones hold a system before it asks (at once on `main`, which has no zones).
- **The meteor stream at a world (`main`’s, left).** Parked at a world’s planet (100 off it, facing it), no lane of the stream’s (50 to 75 ahead, 70 to each side) is clear of the map’s own solids, so the stream never comes there. `meteorLane` at the park of every place a rift can throw you to, on `main`’s own code: never clear at the worlds (Potter, Music, Middle-earth, Rick and Morty, Marvel, Breaking Bad, the Office, Gaming, Travel, the Caribbean, Invincible), at Glacia or at the Wanderer (0 of 500 each, from each of four starts by home); a fifth of the time at Transformers; always or nearly at the other wonders; and at the places by home it hangs on where you came from (never, from one start of the four, at home, the experience, contact and the terminal). A probe parked at Middle-earth: 16 rocks at home, then none there, on `main` and on this lane alike. So some of the meteor stream’s timeouts that HANDOFF-universe’s “Left” puts down to the wall are this: a rift to a world, and the stream asked for there.
- **The rift at mid (the wall’s).** Both trees’ first runs at mid ended the rift’s 90 s wait with the scene’s clock still 0: no frame of the scene had run.

#### The existing events, forced out in generated space

`node scripts/universe-endless-check.mjs --quality mid --only events --events flare,meteors,leviathan,minefield,escort,eclipse,rift,convoy,bounty --shots lab/universe/gate-4b2/events-out` (load average 3 to 4): exit 0 in 225 s, no console errors, all nine going on the frame they were forced through `__universeDebug.happen`, every spot `out: true`. As at Task 11, in the system `E:0,0:19` (the Rick and Morty side’s) for the first seven, the eclipse across that generated sun, and the rift throwing the ship to `E:0,0:11` (nobody’s) and parking it there, where the convoy (its lead 86 off) and the bounty came.

### PR 4b.2’s review

On `fd2901a49`, each finding checked first, its test seen failing for the reason given, then the fix.

- **A convoy into a port.** A port lane ends 6 to 16 past its port’s reach, and the convoy’s run on from there (30 to 90) wasn’t checked against the frame’s solids: between two stations (size 18 to 36, reach 1.5 × size, the body’s `r` its size), 7 convoys of 40 seeded ones went into a station. Handing `spawn` the solids it is given brought that to 2, both a convoy’s escort, flying 2.4 out to the side of the column, grazing a station (0.09 and 0.28 inside) where the run itself was clear by its one unit. So a column’s runs now keep its escorts’ width further off as well (`COLUMN`: 2.4 out, 0.6 up and 0.5 for the weave, about 3 more), and none of the 40 comes within a port’s body (`traffic.test.js`, “never flies into a port, on its way in or its way out”).
- **The frame’s allocations.** Every player’s update is handed one ctx, set in place each frame (built with nothing read: the scene’s `state` isn’t made when the events are); a start and `riftExit` still get their own. What’s going on is gathered once a frame, in `update`, and again only after a start, a let-go or a clear; what’s left behind is let go by the player that plays its kind, with no array made for where the ship is. The far play looks for a fight to come up on four times a second (`READ_EVERY`), not every frame, and over the zones as they are, with no list filtered out of them (`sceneEvents.test.js`, “hands them the same ctx every frame…”; `playFar.test.js`, “looks for a fight to come up on four times a second…”).
- **Coming up on a fight.** It now waits, as the skirmish out ahead does, while hunters are on you, a capital ship is here, leviathans are passing, meteors are coming or the map is up (all but the out-ahead timer), and starts once they’re gone if you’re still there in its window; a fight is given up for its window only once its skirmish has started. `node scripts/universe-endless-check.mjs --quality mid --only fights`: exit 0, the skirmish at `fight:E:1,0:28` (“Fighting near Nianu”), the Star Wars side’s, in that side’s space.
- **A convoy with no traffic** (reduced motion, through the dev hook) is no longer registered: `start('convoy')` is false.
- **The rift’s solids** are pinned in Node (`setpieces.test.js`, “the rift”): the set pieces made over a stand-in canvas, a far-off ship’s rift opens clear of a generated moon it is handed, and not at all with a planet across the way; handing `riftSpot` the map’s solids instead fails it.
- **`middleearth-limb`’s fall** is explained under the poses above.

`npx vitest run src/components/universe/`: 268 files, 2,973 tests passed and 1 skipped; one test timed out at 5 s under a load of 12 (`crews.test.js`, which this lane doesn’t touch) and passed alone. `npx eslint` on the changed files: clean. `scene.js` is untouched: 6,304 lines before and after.

### PR 4b.2’s second review

On `9c0a77db9`, each finding checked first, its test seen failing for the reason given, then the fix.

- **Fights out in the core before the events know where the ship is.** The events’ `core` started false and was worked out only in `step`, with a live ship, which `adventure` runs after `update` (where the far play runs). With no ship at all (a first visit: the map with no saved ship) it stayed false for good, so the far play listed and drew the three nearest fights out among the loaded sectors’ systems at home; and arriving in the core from out there (a jump, the rift, a teleport), the first frame after the clear still read the place before. In Node, with the real far play wired to the events over `E:1,0` and the camera at home: no ship and no step, three fights out; one frame home from an Empire system, three. Now what isn’t known yet is the core’s (`core` starts true, `life()` null), and `update` works out what’s round a live ship first whenever it’s somewhere new (2,000 of flight, as `happen` and `riftExit` already did), so a jump’s first frame is right; while you’re down out there, the last place known stands, and the far fights burn on (`sceneEvents.test.js`: “burns no fight out in the core before it knows where the ship is…”, “knows the core on the first frame back in it…”).
- **Traffic past every system.** Past 30,000 from every system’s reach, and while a far sector’s systems were still coming in, `trafficHere` gave null, which traffic takes for the core: the crew’s own side at the core’s rate (a group every 1 to 3 s), just past where the nearest system’s had thinned to one every 6.7 to 20. The spec’s “from the nearest system’s density and faction” wins over the plan’s null there: it now gives a thin one, nobody’s system, the last holder’s side and law (the crew’s own with none), at `LIFE.least`, between no ports; null is the core’s alone. 30,000 out from the busiest system the gaps are the same either side of the line (`life.test.js`, “flies at its thinnest past every system…”, in place of the two lines that pinned null there; the nothing-loaded `life()` in `sceneEvents.test.js` likewise). The endless check’s `life` step reads a `life()` with no system now.
- **A frame’s lists.** Letting go gathered every player’s `running()` each frame with a live ship: two arrays a frame, nothing running or not. Each player now says how many it has (`count`: the existing play’s list’s length, the far play’s 0), and while every one says none, nothing is gathered: one frozen empty list stands for it. A player with no `count` is asked every frame, as before (`sceneEvents.test.js`, “asks no player what it has running while nothing is going on”; the players’ own tests pin `count`). The new check of where the ship is in `update` makes no array unless it gathers.
- **The ports test’s time.** “never flies into a port, on its way in or its way out” took 1.0 to 1.2 s at a load of 3 to 4; over 20 seeds, 0.63 s at 4.7, at the same 0.25 s a step. Its first 20 seeds still catch both faults the fix mended: on the code before, seeds 10, 13, 17 and 19 went into a station (all seven of the 40’s were 10 to 30), and without the escorts’ width, seed 19 (of 19 and 25). At 0.5 s a step the 40 would have kept only seed 19 of the second.

`node scripts/universe-endless-check.mjs --quality mid --only life`: exit 0 in 413 s, no console errors (load average 5 to 12, beside lane 5b’s checks). Ten million out, before its sectors were in, `life()` was the thin one (no system, the Rick and Morty side’s, the last holder’s), where the step would have thrown on `life.system.id` before it learnt to read one with none; at home it was null, the core’s.

| place | what moved first | `life()` | clock |
| --- | --- | --- | --: |
| held | a group of the traffic, `E:0,0:19`’s (the Rick and Morty side’s) | `E:0,0:19` | 3.35 s |
| deep | a group of the traffic, `E:0,0:19`’s | `E:0,0:19` | 6.05 s |
| above | a group of the traffic | `E:0,0:74` (the Star Wars side’s; the law still the last holder’s) | 3.2 s |
| far | the leviathans, the director’s | no system, the Rick and Morty side’s | 0.85 s |
| home | a group of the traffic, today’s | null | 0.25 s |

`npx vitest run src/components/universe/`: 268 files, 2,976 passed, 1 skipped and 2 failed at a load of 12, both timing: `events/zones.test.js`’s sweep (2.5 ms against 2) and `landings/landings.test.js`’s every-thing build (5 s, a lane 5 file this round doesn’t touch); each passed alone. `npx eslint` on the changed files: clean. `node scripts/health.mjs --check --skip build`: within budget. `scene.js` is untouched: 6,304 lines before and after.

Left: traffic, which the scene updates before the events, still reads the place before for the one frame of an arrival (one group spawned in it, now and then, of the wrong side, flying on where it was sent). Making it right moves traffic’s update after the events’ in the scene’s loop, which this round leaves alone.

### PR 4b.2’s gate, run again

Run at `f849b234d` (the second review’s commit) on 2026-11-29, beside lane 5b’s suite and checks (load average 2 to 17). Nothing was red for this lane, and no code changed: every rise at a pose was measured again and is what happened to be in frame, as it is on `main`.

- **`node scripts/flight-island.mjs --check`:** ok, 169 files on the island, 39 marked rows, 62 references, in 3.9 s.
- **`npm run lint`:** clean, exit 0, in 100 s.
- **`npm test`:** 1,990 files (1,989 passed, 1 skipped), 21,710 tests: 21,702 passed and 8 skipped, none failed, in 613 s (load average 8 to 14).
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 44.3 s (68 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, exit 0, as Task 9 read them: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,305 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58 (`lint-disables` 54, `renderers` 13, `art-mix` 7); the island ok, 169 files.
- **`scene.js`:** 6,538 lines on `main`, 6,304 now (`wc -l`): −234 over the PR, untouched by both reviews.
- **Sizes:** every new file under 800 lines: `events/playExisting.js` 402, `sceneEvents.js` 438, `playFar.js` 249, their tests 705, 771 and 324; `events/life.js` 90; `traffic.js` 703, `traffic.test.js` 768; `scripts/universe-endless-check.mjs` 787, `scripts/lib/endless-fights.mjs` 94.

#### The poses, before and after

`node scripts/universe-check.mjs --quality mid --frames 3 --out lab/universe/gate2-4b2/mid` (2,751 s at a load of 8 to 17; its first pose, `overview`, timed out at 300 s while the cold server was first loaded beside the suite, and was shot alone after, `--poses overview`, 179 s) and `--poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/gate2-4b2/endless-mid` (458 s), beside Task 9’s before. No pose threw after that, none logged an error. Frame times compare only within a run.

| pose | calls before | calls after | triangles before | triangles after | frame before (ms) | frame after (ms) | again |
| --- | --: | --: | --: | --: | --: | --: | --- |
| overview | 92 | 93 | 518,581 | 518,661 | 1,703 | 1,945 | 92 and 518,581, the before’s |
| falcon-sun | 75 | 74 | 503,653 | 503,573 | 1,652 | 1,477 | |
| middleearth-limb | 51 | 37 | 75,279 | 67,741 | 1,528 | 1,366 | |
| rickmorty | 36 | 36 | 65,941 | 65,941 | 1,071 | 1,371 | |
| gaming | 39 | 39 | 75,117 | 75,117 | 1,237 | 1,141 | |
| caribbean | 35 | 35 | 56,811 | 56,811 | 1,086 | 1,004 | |
| middleearth | 35 | 35 | 64,751 | 64,751 | 1,075 | 709 | |
| breakingbad | 61 | 61 | 58,951 | 58,951 | 1,228 | 807 | |
| office | 36 | 36 | 50,255 | 50,255 | 934 | 824 | |
| belt | 42 | 42 | 450,949 | 450,949 | 1,491 | 1,595 | |
| maw | 40 | 40 | 103,905 | 103,905 | 344 | 673 | |
| landing-middleearth | 118 | 118 | 144,076 | 144,086 | 977 | 1,797 | 118 and 144,086 again: the engines’ trail |
| station | 72 | 72 | 502,857 | 502,853 | 812 | 1,376 | |
| far-rim | 37 | 37 | 70,265 | 70,237 | 379 | 548 | |
| old-rim | 35 | 39 | 82,207 | 82,917 | 324 | 461 | 35 and 82,215, twice: the engines’ trail |
| above-core | 30 | 33 | 42,905 | 47,386 | 504 | 378 | 30 and 42,905, then 38 and 48,737: traffic in frame, as on `main` |
| expanse-system | 47 | 44 | 207,237 | 206,953 | 956 | 590 | |
| expanse-station | 42 | 38 | 81,627 | 80,913 | 406 | 381 | |

Each rise was measured again with every draw listed (`--draws`), on this code and on `main` (`0e6bad63d`, a scratch worktree under `/dev/shm`) the same hour:

- **The engines’ trail.** `Scene / Group / engines` draws 8 to 22 triangles from run to run on either tree. `landing-middleearth` at 144,086 twice is that: beside `main`’s frame it is the same draw for draw but the trail (20 triangles against 16) and one part of the ship’s model (`nose / mesh_0`, 11,076) that `main`’s counted frame happened not to draw, which the before’s 118 calls did. `old-rim` again was 35 and 82,215 twice, 8 triangles over the before; beside `main`’s it is the same draw for draw but the trail (18 against 10), the ship (its model here, its stand-in there) and a traffic freighter in `main`’s frame (2 ships: 8 calls, 7,484 triangles).
- **Traffic in frame at `above-core`.** Measured three times here: 33 and 47,386, then 30 and 42,905 (the before’s, to the triangle), then 38 and 48,737, the eight calls over a traffic transport pair (5,832 triangles) crossing the frame. On `main` the traffic comes by there too: a probe holding the pose (seven runs here, eight on `main`) found a group within 1,500 of the ship on every run of both trees by the scene’s clock’s 1.02 to 1.07 s, the core’s traffic on `main` and the system round it (`E:0,0:74`, the Star Wars side’s, a group every 4.4 to 10.5 s) here. Served as `universe-check` serves it, `main`’s worktree drew the ship’s stand-in at every count (four runs: 32 calls, 13,250 to 13,262 triangles, no traffic in frame); served with the linked `node_modules` allowed (`--url`), its model, and four runs gave 30 and 42,907, 30 and 42,933, 34 and 45,819 (a traffic transport in frame: 4 calls, 2,916 triangles) and 30 and 42,909. In Node, over the pose’s camera with `traffic.js`’s stand-in models and 400 starts a side, a ship of the core’s traffic was in view at 28 to 45 % of the counts from 2.5 to 4 s of the clock, and of the system’s (`trafficHere` over the ten sectors round the pose, a group every 1.7 to 5.2 s) at 23 to 32 %: this lane’s traffic is in frame no more often than `main`’s.
- **`overview`’s** 93 and 518,661 came on the run after the timed-out one; again, 92 and 518,581.

`middleearth-limb` draws less, as at the first gate: what’s in frame (the planet’s turn, the Ring and the traffic), not this lane. `expanse-system` and `expanse-station` draw fewer calls than the before on both runs, so Task 12’s port lanes hold nothing over the old count there.

#### The events check

`BASE=http://localhost:5191 QUALITY=mid node scripts/events-check.mjs rv`, with this lane’s dev server on 5191, warmed first by one load of the page (the first run’s `page.goto` gave up at 30 s on the cold server, at a load of 13):

| run | load | rift | flare | meteor stream | a bolt pops a rock | one bounty hunter | leviathans | page errors | time |
| --- | --: | --- | --- | --- | --- | --- | --- | --: | --: |
| 2 | 12 to 17 | the clock still 0 | ok | ok, 16 rocks | ok | ok | ok | 0 | 315 s |
| 3 | 2 to 5 | ok, 439 out (by home) | ok | ok, 16 rocks | ok | ok | ok | 0 | 129 s |

Run 2’s rift is the wall’s, as both trees’ first runs at mid were at the first gate: no frame of the scene had run in its 90 s wait. Run 3, on a quieter machine, passed every check.

#### The existing events, forced out in generated space

`node scripts/universe-endless-check.mjs --quality mid --only events --events flare,meteors,leviathan,minefield,escort,eclipse,rift,convoy,bounty --shots lab/universe/gate2-4b2/events-out` (load average 14 to 17): exit 0 in 493 s, no console errors, all nine going on the frame they were forced through `__universeDebug.happen`, every spot `out: true`. The first seven in the system `E:0,0:19` (the Rick and Morty side’s), the eclipse across that generated sun; the rift threw the ship to `E:0,0:82` (the Star Wars side’s) and parked it there, where the convoy (its lead 86 off) and the bounty came.

## PR 4b.3: thirteen new events (Tasks 14 to 20)

### Task 14: signals

Two new events, played by a new player of the events’ contract, `events/playSignals.js` (`createSignalsPlay(deps)`, kinds `stranded` and `treasure`), over pure rules in `events/signals.js`:

- **A distress call** (`stranded`, big, holds the director). A red beacon blinks 600 to 1,500 ahead, inside a cone of `acos(0.7)` round the 3D nose and 120 clear of anything solid past its size (`signalSpot`, eight tries; forced with no room, 600 straight ahead unless that’s inside something, `signalAhead`). Reach it (40) and a ship of the side’s is stranded there (one of traffic’s, on a path of three at 0.01: going nowhere), with two waves of the side’s pirates after it, the second 20 s after the first is down. Each pirate within 30 of it takes 0.012 of its hull a second. Both waves down: saved, a deed (`rescued`) and `EVENT.saved`. Its hull gone: a burst where it went, and the crew’s line for one lost (the escort’s, `escortLost`). Nobody comes in 300 s: the call goes quiet.
- **A treasure signal** (`treasure`, not big, doesn’t hold the director). A gold beacon the same way; reach it and the cache is there (a crate from `kit.js`’s `parts`, in the palette’s grey), with a pirate pack by it three times in ten; open it (25) for five founds and `EVENT.cache`.
- **A beacon followed.** Lane 4a’s planned seam never landed, so this task makes it: `createThingPlay({ …, follow })`. A beacon’s first press a visit hands its row and its lead to `events.follow(row, lead)`, which plays `FOLLOW[lead]` (`distress` → `stranded`, `treasure` → `treasure`: the two leads 4a’s traits give, 214 and 125 of `E:1,0`’s 339 beacons) forced, beside the beacon (`besideBeacon`: twice its size from it toward you, clear of everything but the beacon itself), so the stranded ship or the cache is at the beacon you’re parked by. When it starts, the event’s own note stands for 4a’s line; any other lead, no ship or no room, and 4a’s line is said as ever. Forced on purpose: answering a beacon is the pilot’s own act there, so it starts over a running big one and on a phone over the one event `budget.events` allows (the fourth exception to “never two big ones together”, pinned in `sceneEvents.follow.test.js`).
- **The looks** are made when first wanted and made ready then (the scene’s `sendAndWarm`): a sprite per kind of a glow painted once (`paint`), a fixed size on screen, its colour lifted past the bloom by `hot()` (the palette’s `shot` red, its `sun` gold), blinking (held still with reduced motion); and the crate. No shader: `glsl-sites` stays 610. Each is hidden at rest and on a clear.

`scene.js` stays at 6,304 lines (0): the player’s import in (+1); the player made inline in `createSceneEvents`’ `players` and `follow` on `createThingPlay`’s line (0 each); the two comment lines over the players made one, naming the new player (−1). `things/index.js` gains its optional `follow` (+2 lines of code).

`node scripts/universe-endless-check.mjs --quality mid --only events --events stranded,treasure --shots lab/universe/after-14` (load average 5 to 8, beside lane 5b’s work): exit 0 in 221 s. Both forced where `events.debug.spotFor` puts them (out by `E:0,0:19`, a system the Rick and Morty side holds, with the Falcon’s crew) and registered on the frame they were forced, the stranded call’s beacon 1,386 from the ship and the treasure’s 1,246; in the shots (`lab/universe/after-14/events-<kind>.jpg`, which git leaves out) the red beacon low to starboard and the gold one by the star, Han saying the treasure’s line from `events/lines.js`.

The tests, test first, each seen failing for its own reason (no module; `follow` never called): `signals.test.js` (twelve: the spot over 50 level and pitched ships, the forced spot, the stranded call’s waves, its hull worn away in 1 / (3 × 0.012) s to 0.1 s, its quiet end, the treasure’s cache, its guards three in ten of 1,000, `FOLLOW` over `E:1,0`’s beacons, `besideBeacon`), `playSignals.test.js` (ten, with fakes and a stubbed canvas, as `crashNodes.test.js` has it), `sceneEvents.follow.test.js` (four: beside the beacon in the arrival’s minute, on `low` over a big one, the cache, no other lead or no room; in a file of its own beside `sceneEvents.test.js`, which is 771 lines) and `things/index.test.js`’s new `describe('a beacon followed')` (two). Every existing `it` is unchanged.

After it, on 2026-11-29 (load average 5 to 8, beside lane 5b’s work):

- **`npx vitest run src/components/universe/events src/components/universe/things`:** 18 files, 192 passed.
- **`npx vitest run src/components/universe`:** 271 files, 3,006 passed and 1 skipped, in 156 s.
- **`npm test`:** 1,993 files (1 skipped), 21,740 tests: 21,732 passed and 8 skipped, none failed, in 521 s.
- **`npx eslint`** on the changed files: clean.
- **`node scripts/health.mjs --only glsl-sites,big-files,boundary-breaks,cycles,loops`:** as Task 9 read them: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,305 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58.

### Task 15: a wormhole, and a trader

Two more kinds for the signals’ player (`events/playSignals.js`, now `stranded`, `treasure`, `wormhole` and `trader`), over pure rules in `events/signals.js`:

- **A wormhole** (`wormhole`, not big, doesn’t hold the director). The set pieces’ one rift, asked to be a wormhole: `rift(ship, { solids, life, r, at })` holds `life` and is `r` across (today’s 20 s and 4 unless asked: its own test pins both), at `at` when told, else at `riftSpot`’s with the solids grown by how much larger it is. The wormhole is `WORMHOLE`’s 60 s and 12, opened 120 to 220 along the 3D nose and 24 off it (`wormholeSpot`, eight tries, 18 clear of anything solid past its size): flying on, you pass it by; steer and you dive in. With no room, or a rift already open, no wormhole. Flown into, the scene’s `riftThrough` asks the events where to, and they ask first the player whose own the rift open is (`ownsRift`): the throw is lane 4a’s one rule, `wormholeExit(wormholeFrom(universe, ship, n), universe)` (30 to 80 sectors on, 150 inside one of that sector’s beacons, the same for the same visit’s nth in a sector), the HUD says how far (`EVENT.thrown(n)`, in whole sectors straight across: no raw key), the crew say their `thrown` lines, and where you came in is marked. `riftThrough` then throws you as for any rift, but with no rift’s lines and no rift’s achievement (its two emits wait on an exit, which a wormhole hasn’t). Not flown into, it closes after its minute and is let go; let go any other way (a jump, a clear, 30,000 behind), its rift closes with it.
- **Where you came from.** `events.cameFrom() → { id, name, at, key } | null` and `events.setCameFrom({ id, name, at, sector })` (`key` is `sectorKey(...sector)`), kept till the next: a clear leaves it. It is on `where().cameFrom` for lane 6b and on `__universeDebug.events.cameFrom()`. The wormhole event sets it, and so do lane 4a’s own wormholes, through a new optional dep, `createThingPlay({ …, thrown })`, called with the wormhole’s row as it throws you (+1 line in `things/index.js`).
- **A trader** (`trader`, gentle, doesn’t hold the director). The side’s merchant (Lando for Star Wars, Saul for Breaking Bad; Rick and Morty have none) comes in 14 off your wing, inside its brain’s `NPC.offer` (15), so it parks where it is (no station within its `NPC.station`, 120) and makes its own `offer`. The deal is at the nearest station within 30,000 (`traderPlan`): it’s picked, so J goes there, `EVENT.trader(name, station)` says so, and the trip there docks you, which opens the Hangar on its shipyard tab (lane 3’s dock with `open: true`). It comes only when that pick can be made: the scene’s `pick` says no over a trip or over a place of your own picked, since the page taking the pick from a hand-made place would drop the trip there. Forced with no station near or no merchant, it notes why (`EVENT.noTrader`, a new word) and leaves nothing. It’s over once its merchant has gone (you flew off to the deal) or after the most its row lasts (60 s).

`scene.js` stays at 6,304 lines (0): the player’s new deps (`npcs`, `pieces`, `universe`, `pick`, `setCameFrom`) on its line in `createSceneEvents`’ `players`, `thrown` on `createThingPlay`’s line and `cameFrom` on `where()`’s events line (0 each); `riftThrough`’s two closing emits each guarded by `exit` in place (0).

`node scripts/universe-endless-check.mjs --quality mid --only events --events wormhole,trader --shots lab/universe/after-15` (load average 3 to 4, beside lane 5b’s work): exit 0 in 169 s, no console errors. The check now flies into the wormhole (the ship held at its mouth till it’s thrown) and, for the trader, jumps from 4,000 off to the station picked, as J does, till `__universe().docked` is it.

- **Wormhole:** forced by `E:0,0:19` (the Rick and Morty side’s), registered 150 off the ship along its nose; flown into, thrown 46.6 sectors, from `E:0,0` to sector `[12, 2, -45]`, `cameFrom()` `wormhole:1` (“A wormhole”) with the key of the sector it opened in. In the shots, the swirl open up ahead with the HUD’s note, and after the throw the ship at the exit beacon’s ring with Han’s `thrown` line (“Where are we? Chewie, none of these stars are on the charts.”).
- **Trader:** forced for Star Wars by `E:12,-45,2:176`, out where the wormhole threw it; Lando alongside, `E:12,-45,2:w10176` (Feeheenvu Port) picked; jumped there and docked, the Hangar open on its shipyard tab.

Those legs (and the rift’s, Task 11’s) then moved into `scripts/lib/endless-flown.mjs` (`flownLeg(kind, …)`, 86 lines), as the fights step went into `endless-fights.mjs`, so the check stays under 800 lines (787 before the task, 840 with the legs inline, 774 after). Run again over the three, `--events rift,wormhole,trader` (load average 7 to 8): exit 0 in 277 s; the rift threw the ship to `E:0,0:89`, then the wormhole and the trader as above, to the sector (the same nth wormhole of the same sector throws the same way).

The tests, test first, each seen failing for its own reason (no `wormholeFrom`, `sectorsApart`, `wormholeSpot` or `traderPlan`; the player’s kinds two, no `riftExit`, the trader not starting; `cameFrom()` null and the existing player answering the wormhole’s rift; `thrown` never called; the rift at `riftSpot`’s not where it was told, and a larger one 15.6 off a moon). The one test of the trader’s pick guard was written beside its code and seen failing with the guard taken out.

- `signals.test.js`, two new `describe`s (six): `wormholeFrom` the same for a universe, sector and n and not another’s; its answer 4a’s `wormholeExit` takes, 29.5 to 80.5 sectors on over 40 n, and `sectorsApart` that, rounded; `sectorsApart([1, 0, 0], [41, -3, 7])` 41; `wormholeSpot` over 50 level and pitched ships; `traderPlan` Lando and Saul by `E:1,0`’s first station, 14 off the wing, none for Rick and Morty, 40,000 over the highest station, or with no side or ship.
- `playSignals.test.js`, two new `describe`s (eight), with a fake rift and fake characters: the wormhole’s rift asked for 60 s and 12; flown into, the park at `wormholeExit`’s, `exit: null`, `setCameFrom` once with `wormhole:1`, its name, where it opened and its sector, the note `EVENT.thrown(n)` with n 30 to 80 and no `E:`; no answer for a rift not its own; let go when its rift closes, its rift closed when it’s cleared, none with no room; the trader’s merchant 14 off with `pick` of the station, over when the merchant’s gone or after 60 s, a note and nothing left with no station or no merchant, and none when the pick is refused or its merchant’s about. The existing first `it`’s kinds grow to the four (the plan’s “Task 15 adds two”).
- `sceneEvents.cameFrom.test.js` (three, a file of its own beside `sceneEvents.test.js`, 771 lines): the mark’s shape and its key, through a clear; a wormhole flown into marks it before the clear `riftThrough` makes; the wormhole asked first while the rift is its own, the existing player as ever when it isn’t.
- `things/index.test.js`, a new `describe('a wormhole’s mark')` (one): the throw calls `thrown` once with the wormhole’s row, never mid-trip.
- `setpieces.test.js`, a new `describe('the rift’s life and size')` (three): today’s 20 s and 4 unless asked; asked, 60 s and 12 where it’s told, and closed when asked; a larger one clear of a moon by its own size.

Every other existing `it` is unchanged.

After it, on 2026-11-29 (load average 3 to 8, beside lane 5b’s work):

- **`npx vitest run src/components/universe/events src/components/universe/things`:** 19 files, 210 passed.
- **`npx vitest run src/components/universe`:** 272 files, 3,026 passed, 1 skipped, and 1 failed: `zones.test.js`’s “sweeps 27 sectors in a few milliseconds”, a timing bound, at a load of 8; alone, its file passed (15).
- **`npm test`:** 1,994 files (1 skipped), 21,761 tests: 21,753 passed and 8 skipped, none failed, in 432 s.
- **`npx eslint`** on the changed files, and **`npm run lint`:** clean.
- **`node scripts/health.mjs --only glsl-sites,big-files,boundary-breaks,cycles,loops`:** as before: `glsl-sites` 610 of 613 (the wormhole is the rift’s own mesh), `big-files` 22 of 22 (`scene.js` 6,305 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** exit 0 in 53 s (1.6 GB, deleted after; `public/github.json` put back). **`node scripts/health.mjs --check --skip build`:** within budget, the island’s 169 files and 39 marked rows as they were.

### Task 16: pulled out of a jump, and a smuggler chase

Two more kinds, played by a new player of the events’ contract, `events/playFights.js` (`createFightsPlay(deps)`, kinds `waylay` and `smuggler`), over pure rules in `events/fights.js`:

- **A waylaid jump** (`waylay`, big, holds the director). As a jump spools up the scene’s events tell every player once (`spool(j, ship, ctx)`, with the director’s say in `ctx.director`: `arriving`, `allows(id)`, `noted(id)`). The fights’ player marks it when the roll hits (`waylayChance`: 8 % a jump, 30 % in a pirate system, up to twice that with heat; none in the arrival’s minute or with the shields under half), `canWaylay` allows it (only a jump to a generated place, an `E:` id: never a pilot, the gate, a hop, a hand-made place or a leg on through a portal) and the director would bring one now. The director’s own pick of `waylay` while a jump is going marks it the same way. A check’s `events.markJump()` marks the next jump to spool past the roll, the arrival’s minute and the director, but never one `canWaylay` leaves out; the spool uses it up either way.
- **Where it comes out.** The jump’s own block in `scene.js` asks the events first (`const park = events.outOfJump(j, outOfJump(j))`) and ends with what they say (`emit(events.afterJump(j, park))`); between the two it runs as it did, every clear included. A marked jump comes out 1,500 to 6,000 short of the park on the line to it (never more than 0.6 of the way back, whatever the jump’s length; none for a jump under 4,500), heading on toward it, in the destination’s own sector (`places.sector(key)`, lane 3’s new getter: the loaded or fetched sector, nothing made or asked for), 40 clear of every body read from that sector’s rows (`bodiesOf`: the systems’ stars, planets and moons where they are now, the stations, the extras with a fleet ship by ship and a gargantuan by its keeps, the legacy wonders but nebulae, the lattice’s things) and of every hand-made keep-out. With no sector at hand or no room it comes out at the park as ever. After the clears, the side’s pirates drop in ahead and hold the drive down (`interdict`), lane 3’s `state.arrived` goes (no dock opens), the HUD says so (`EVENT.waylaid`), the director counts it as its last, `waylay` is registered, and the page hears `{ type: 'arrived', id, done: false }`: a trip cut short (no going on through the gate, a tour stopped, no `grandtour`). Forced with no jump going (the dev hook, a check), the jump’s flash where you are and the pirates in ahead. Let go once its pirates have gone.
- **A smuggler chase** (`smuggler`, big, holds the director). A runner of the side’s (its civil kind, one of traffic’s, at 1.8 times its speed) crosses 70 to 120 ahead along the 3D nose on a lane four times laneNear’s width, clear of what’s there (`smugglerLane`), with two or three of the side’s police after it (`hunters.pack(police, …, { prey })`). The runner is an outlaw (`traffic.escort(…, { outlaw: true })`): shot down, its hit says so, and the scene’s `trafficShot` counts it `killPirate` in place of `killCivil` (no crime; a rammed one the same, and it witnesses nothing for the law). The police you shoot are crimes as any are. It ends when the runner’s down, past 900 from where it came in or off the end of its lane, or the police are gone (`smugglerEnd`).

`scene.js` goes from 6,304 lines to 6,303 (−1): the two lines of the jump’s way out changed in place; the player made inline in `createSceneEvents`’ `players` (0); `trafficShot`’s deed in place (0); the three new players’ imports one line from `events/players.js` (re-exports: `createFarPlay`, `createFightsPlay`, `createSignalsPlay`), in place of two (−1), so the players Tasks 17 to 19 add come in on it too.

`node scripts/universe-endless-check.mjs --quality mid --only events --events waylay,smuggler --shots lab/universe/after-16` (load average 5 to 7, beside lane 5b’s checks): exit 0 in about 5 minutes, no console errors. The check’s new legs are in `scripts/lib/endless-flown.mjs`.

- **Waylay, forced** by `E:0,0:19` (the Rick and Morty side’s): registered where the ship is, the pirates in.
- **Waylay, jumped.** The forced one’s pirates cleared, the next jump marked (`events.markJump()`, in the arrival’s minute) and set off for `E:0,0:89:0`, a planet 28,699 off, in one jump: it came out 5,131 short of the park, interdicted; two seconds of the scene’s clock on, still on `#/universe` with nothing docked, no arrival and the waylay registered. In the shot, a Gromflomite of the pirates targeted 22 off.
- **Smuggler** by `E:0,0:89`: a saucer running, three of the Federation’s police after it, the runner seen moving.

The tests, test first, each seen failing for its own reason (no `fights.js`; `places.sector` not a function; the runner’s hit civil, then rammed as a civil ship):

- `fights.test.js` (twelve): the park 1,500 to 6,000 short on the line, heading on, for 10,000, 100,000 and 2,000,000 jumps (200 draws each); never past 0.6 of the way, null under 4,500; a giant of 2,000 on the line 5,500 short (every answer 1,500 to 3,360 short and 2,140 from its middle, 150 or more of 200 found) and one of 4,000 over the whole band (null); a hulk’s spine across the line (every sphere 40 clear); a keep-out across the band, home’s by default, and the sector given; `bodiesOf` of `E:1,0` (a system’s bodies at `t` and its station; a fleet ship by ship, a lattice thing, a gargantuan’s keeps and none past `near`); `waylayChance`; `canWaylay`; `smugglerLane` over 50 level and pitched ships, and null with nothing clear; `smugglerEnd`.
- `playFights.test.js` (nine), playing the jump’s block in its order with fakes: a marked jump to `E:1,0:0:0` over the real sector, short and clear of its bodies, nothing packed till after the clears, then one pack interdicting, no arrival, `noted('waylay')` once and the trip cut short; an unmarked one and one whose sector isn’t at hand as ever; never a pilot, the gate, a hop, a hand-made place, a portal leg, the arrival’s minute or a director that wouldn’t; a check’s mark past the roll and the minute, used up on a jump the rules leave out; the director’s pick and the forced one; the waylay let go; the smuggler’s runner and police, its ends, and what it needs.
- `sceneEvents.jump.test.js` (four, beside `sceneEvents.test.js`, 771 lines): the spool told once a jump with the director’s say (and not with reduced motion), the park and the event as ever with no player to say, and a check’s marked jump pulled up short through the clear between.
- `places/scenePlaces.test.js` (one): `sector(key)`, loaded or fetched, null for any other, nothing asked for. `traffic.test.js` (one): a runner’s hit, its body and its witness, outlaw against an ordinary escort.

Every existing `it` is unchanged.

After it, on 2026-11-29 (load average 5 to 9, beside lane 5b’s work):

- **`npx vitest run src/components/universe`:** 275 files, 3,054 passed and 1 skipped, in 123 s.
- **`npm test`:** 1,997 files (1 skipped), 21,791 tests: 21,781 passed, 8 skipped and 2 failed, in 620 s. Both are timing bounds under the load, and each file passes alone: `events/zones.test.js`’s sweep (2.27 ms against 2; alone, 15 passed) and `middleearth/road/terrain.test.js`’s stage build (386 ms against 250, a file this lane doesn’t touch; alone, 18 passed).
- **`npx eslint`** on the changed files: clean.
- **`node scripts/health.mjs --only glsl-sites,big-files,boundary-breaks,cycles,loops`:** as before: `glsl-sites` 610 of 613 (no look of its own), `big-files` 22 of 22, `boundary-breaks` 473 of 475, `cycles` 5 of 5 (`playFights.js` reading traffic’s `TYPES` and `events/players.js` make none), `loops` 55 of 58. **`node scripts/flight-island.mjs --check`:** ok, 169 files, 39 marked rows.
- **Sizes:** `events/fights.js` 132 lines, `playFights.js` 203, `players.js` 8, `sceneEvents.js` 460 to 508, `traffic.js` 703 to 706, `places/scenePlaces.js` 351 to 356, `scripts/lib/endless-flown.mjs` 86 to 161; the tests `fights.test.js` 217, `playFights.test.js` 282, `sceneEvents.jump.test.js` 113.

### Task 17: a battle you can join, and a derelict wakes

Two more kinds, over pure rules in `events/fights.js`: the battle is played by the far play (`events/playFar.js`, now `kinds: ['battle']`), the derelict by the fights’ player (`events/playFights.js`, now `waylay`, `smuggler` and `derelict`).

- **A battle you can join** (`battle`, big, holds the director). Whose space it is (else the crew’s side) and the next of the three (`battleSides`: Star Wars, then Rick and Morty, then Breaking Bad, round again) fight it out 500 to 1,000 ahead along the 3D nose, two fights 160 either side of a point across the nose, each 60 clear of anything solid (`battlePlan`, eight tries): fight one is the scene’s own skirmish, the first side’s attackers on the other’s freighter and escort; fight two is a second skirmish (`createSkirmishes`, made the first time a battle comes and numbered from two million, so the lock never takes one fight’s hunter for the other’s), the other way round. `EVENT.battle(a, b)` and the crew’s `battle` lines (`sub` `'out'`) as it starts. Two of your hits on one fight’s attackers, and more than on the other’s, put you with the side they attack (`battlePick`, `EVENT.picked`, the crew’s `picked` lines); that side winning its fight is a deed (`helped`) and the crew’s thanks, once. Both fights are listed (`state.fights`: the skirmish, and `'battle'`), fight two’s attackers are a target while nothing’s after you, and a ram on either counts as a hit. Over when both fights are, or after the most its row lasts, half again; left 30,000 behind, both fights go.
- **Your shots into someone else’s fight** now go through the far play: the scene’s `farHit` and `skirmishHelp` moved into it as `strike(from, to, punch)` and `helped(r)`, so a battle’s hunters go through `farHits`, as the skirmish’s always have (a kill, heat, the big one’s charge), whichever fight they’re in.
- **A derelict wakes** (`derelict`, big, holds the director). At a trap sprung (`ctx.at`: the derelict zone there), else the nearest derelict zone within 4,000 past its hull (lane 2’s lattice derelict or legacy one, its own hull; lane 4a’s battle debris, a hulk stood in at its middle), else a hulk stood in 900 ahead along the 3D nose, clear of anything solid by its size (`derelictStandIn`; with no room, nothing). Its lights come on (four sprites of a glow painted once, a fixed size on screen, the palette’s `shot` red lifted past the bloom by `hot()`, blinking; held still with reduced motion) and `EVENT.derelict` is said. Three seconds on it’s awake (`createDerelictGun`): two of the side’s pirates come out of its hull at you (`hunters.pack` with `from`), and every 1.6 to 2.6 s a bolt within 700, led onto where you’ll be (`intercept`), that comes off your shields (6) if it lands within 1.2 of you. The bolts are the scene’s power bolts (`createBolts`’ pool, drawn already), so the derelict adds no draw call but its lights. It’s a target for your guns (`targets`, `hit`, a sphere of 0.8 of its size): 30 of your punch take it down, a burst and a pirate’s deed (`killPirate`); the scene’s new `eventHits` (after `leviathanHits` in `BOLT_HITS`, so the heavy rounds and the skill tree’s arms reach it too) flashes the reticle and blasts a heavy round there, and nothing more. Not with reduced motion (no hunters, no events). The hulk is lane 2’s derelict’s shape (a broken hull), in the palette’s grey; `prepare` warms each look as it’s made.
- **A trapped derelict wakes** (lane 4a’s planned seam never landed, so this task makes it): `createThingPlay({ …, trap })`. Salvaging a lattice derelict whose traits say `trap` calls `trap(row)` after the hold’s stow (or 4a’s own line, with no hold), but never for one the hold says is stripped already (`HOLD.stripped`), and not on a second press. Today, with the market’s hold, 4a’s “Something on it has woken up” was never even said; now it wakes. The scene’s `trap` forces the derelict at the row (`events.happen('derelict', ship, { force: true, at: row.at })`): the pilot’s own act at the wreck, so over the arrival’s minute and on a phone over a big one, as a beacon followed is (pinned in `sceneEvents.wake.test.js`).

`scene.js` goes from 6,303 lines to 6,301 (−2): `farHit` and `skirmishHelp` out (−9, `farHit` now one line over `far.strike`); `eventHits` in (+7, a source of its own: the plan’s “+2 at most” was a one-line source, which the repo’s style doesn’t write); `BOLT_HITS`, the far lock candidates, the sight’s `foeBuf`, `shipHits`’ skirmish source (`far.bodies`), the ram’s `far.helped`, the two players’ deps and `createThingPlay`’s `trap` each changed on their line (0). The events’ `targets` hand back the one empty list while there’s nothing to aim at, so the frame that asks twice makes none.

`node scripts/universe-endless-check.mjs --quality mid --only events --events battle,derelict --shots lab/universe/after-17` (load average 5 to 9, beside lane 5b’s checks), with two new legs in `scripts/lib/endless-flown.mjs`:

- **Battle:** forced by `E:0,0:19` (held by the Rick and Morty side; the Falcon’s crew), registered 657 ahead; fight one four Federation patrols on a Madrigal freighter and its escort of two (`saulcaddy`), fight two’s freighter 308 from fight one’s (320 as they started, both going round), both listed. In the shots the radar’s two red marks ahead, and from 60 off fight one its patrols locked (“Federation patrol, 60”).
- **Derelict**, first run: “never got there”. The events step waited out there for the nearest system to be built and lighting the ship, and a wreck’s spot can be out between the systems (this one 5,568 from the nearest star, past where a system is built), so the wait ran out at 300 s. The step now waits for the star only when the nearest system is within 2,000 past its reach (a spot beside it, as every other kind’s is), and otherwise for what’s round the ship. Run again, `--events derelict` (exit 0 in 250 s): registered at a lattice derelict 2,000 off the spot, out between the systems; from 400 off it woke, two Weequay skiffs came out of it, and a bolt of its took the shields from 100 to 94.5 (its 6, through the ship’s armour). In the shot, the hull with its red lights round it, Han’s “We’re taking hits!”.

The tests, test first, each seen failing for its own reason (no `battleSides`, `battlePlan`, `battlePick`, `createDerelictGun` or `derelictStandIn`; the far play’s kinds `[]`, no `strike` or `helped`; the fights’ kinds two and the derelict not starting; `trap` never called; the events’ empty targets a new list each time; a second skirmish numbered from a million):

- `fights.test.js`, two new `describe`s (six): `battleSides` for each side, the holder’s over the crew’s, by id; `battlePlan` over 50 level and pitched ships, 320 apart and 500 to 1,000 ahead, each side on the other’s, clear of a moon, null with a wall ahead; `battlePick`; a derelict’s gun silent for 3 s then a shot led onto a ship crossing at 30 within 700 (to 1e-6 of `intercept`’s), every 1.6 to 2.6 s, none at 800; down on the hit that takes its last of 30; the stand-in 900 ahead over 50 level and pitched ships, clear of a moon, null in a wall.
- `playFar.test.js`, a new `describe('a battle you can join')` (four), with a fake second fight: both started and said, made once; two hits on fight one’s attackers pick C-137 and its win is `helped` once; a ram counts and the battle’s let go once both are over; none over the scene’s own skirmish, with no room or with reduced motion.
- `playFights.test.js`, a new `describe('a derelict wakes')` (three): the derelict near, the trap’s not the nearer, a hulk stood in with none within 4,000, none in a wall or with reduced motion; awake after 3 s, its pirates out of its hull, its bolt hurting only on you, a target, down after 30 with one deed and one burst; hidden when let go or cleared.
- `sceneEvents.wake.test.js` (two, beside `sceneEvents.test.js`, 771 lines): a trap sprung wakes there in the arrival’s minute, and on `low` over a big one; the derelict a target and downed through the events’ `targets` and `hit`, the idle list the same one.
- `things/index.test.js`, a new `describe('a trapped derelict')` (two), over `E:1,0`’s lattice: woken once with no hold and with a hold that takes it; never stripped, never untrapped (this one passes on the code before: it pins the guard).
- `skirmish.test.js`, a new `describe` (one): a second fight numbered from where it’s told.

Two existing tests describe what this task changes, each replaced in the same commit by its successor, as Task 15 did: `playFar.test.js`’s “plays no event of the director’s yet” is now “plays the battle and nothing else of the director’s” (kinds `['battle']`, still nothing held at rest), and `playFights.test.js`’s smuggler test reads three kinds, not two (the plan’s “Task 17 adds `'derelict'`”). Every other existing `it` is unchanged.

After it, on 2026-11-29 (load average 5 to 9, beside lane 5b’s work):

- **`npx vitest run src/components/universe`:** 276 files, 3,072 passed and 1 skipped, in 131 s.
- **`npm test`:** 1,998 files (1 skipped), 21,809 tests: 21,801 passed and 8 skipped, none failed, in 590 s.
- **`npx eslint`** on the changed files, and **`npm run lint`:** clean.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** exit 0, built in 40 s (66 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back. **`node scripts/health.mjs --check --skip build`:** within budget: `glsl-sites` 610 of 613 (sprites and a `MeshStandardMaterial`, no shader), `big-files` 22 of 22 (`scene.js` 6,302 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5 (`playFar.js` reading `skirmishes.js` and `fights.js`, and `fights.js` reading `sides.js` and `targeting.js`, make none), `loops` 55 of 58; the island ok, 169 files and 39 marked rows.
- **Sizes:** `events/fights.js` 132 to 249 lines, `playFights.js` 203 to 430, `playFar.js` 249 to 364, `sceneEvents.js` 508 to 515, `things/index.js` 155 to 159, `scripts/lib/endless-flown.mjs` 161 to 216, `scripts/universe-endless-check.mjs` 774 to 778; the tests `fights.test.js` 334, `playFights.test.js` 408, `playFar.test.js` 449, `sceneEvents.wake.test.js` 80.

### Task 18: an ion storm front, a comet’s close pass, and a tidal pull

Three more kinds, played by a new player of the events’ contract, `events/playSweeps.js` (`createSweepsPlay(deps)`, kinds `stormfront`, `cometpass` and `tidal`), over pure rules in `events/sweeps.js`. All three hold the director while they run (their rows’ `holds`).

- **An ion storm front** (`stormfront`, big). A slab 3,000 square and 240 thick (`STORM`), its middle 900 along the 3D nose (`noseFrame`), its normal across the nose within 30° of its right, coming across your path at 25 to 45 a second from the side it starts on (`stormFront`, `stormAt`, `inStorm`, `stormPast`). Its near face reaches your path 8 s on (`STORM.lead`), so you see it coming. Inside it the shields drain by lane 4a’s one rule for every ion storm (`things/rules.js`’s `stormDrain`: 4 a second, never under 10) and the regen waits (`state.hitAt`, as after a hit, and as `things/index.js` does for its own storms), with no hit: no laser, no shake, no line of one. The HUD scrambles (`state.static`, 1.2 s, not with reduced motion), and `EVENT.storm` and the crew’s `stormfront` lines come the first time you’re in it. Let go once it has gone past you by twice its depth, or after the most its row lasts. Its look is one box of an added-light `MeshBasicMaterial` wearing soft streaks painted once by `kit.js`’s `paint` (each a glow drawn out long and thin, drawn again a tile over at the edges so the tiles meet unseen), its `offset` scrolled and a flash now and then lifted past the bloom by `hot()`. No shader: one draw call while it runs, none at rest (made when first wanted, given to `prepare`, hidden after). `running()`’s `at` is its middle now, so the map and the checks see it move.
- **A comet’s close pass** (`cometpass`). The set pieces’ own comet on a pass handed to it (`setpieces.js`’s `comet(ship, { pass })`, today’s crossing without one): its way comes within 40 to 90 of your path, at its closest 6 s on (`COMETPASS.at`) beside where you’ll be at cruise, straight across your path or leaning toward you (its nearest your path is still the pass), 30 to 50 a second, clear of anything solid by 12 (`cometPass`, eight tries round the nose). Four seconds short of its closest it sheds a shower of ice along its own way through its closest point (`iceLane`): the meteors’ storm on that lane in ice, 36 shards (24 on a phone), each a hit of 4 as a rock’s is (the scene’s meteor loop takes it off the shields, as ever). Let go once the comet’s gone; a clear ends the comet if it is this one’s (`comet()` now hands back `{ going, end() }`, so a comet the director sets going after it isn’t ended by it). None while a comet’s already going.
- **A black hole’s tidal pull** (`tidal`, big). By the nearest black hole within 6 of its reaches (`holeFor`, over the zones: the Maw, or lane 4a’s holes), for as long as its row lasts: `pull(ship)` gives `tidalPull(hole, ship)`, `min(1, (1.5 reach / d)²)` eased in from its reach and out over its last reach, toward the hole at up to 6 a second (over cruise, under the boost: throttle up and you’re out), shaped as `pullAt`’s answer. It is null at or inside the hole’s reach, where the Maw’s own pull starts, so the two never add, and past 6 reaches. The scene’s pulls take it beside the Maw’s (below). Its player shakes the ship by 0.3 of its k (not with reduced motion), and it drags 24 rocks in along a lane that ends in the hole (the meteors’ storm on that lane, 16 on a phone) and one of the side’s ordinary ships along another, shrinking away at its end as one landing does (`dragLanes`; the traffic’s new `pulled(path, speed, side)`, `dock: 'in'`, 400 at 10 a second). `EVENT.tidal` and the crew’s lines as it starts. Let go after its time or once you’re out of its range. Forced with no black hole near: `EVENT.noHole`, a new word in the glossary (“No black hole near: nothing to pull you in”), and false, with nothing registered.
- **The tide beside the Maw** (`pullScene.js`): `createPulls(parent, { …, tide })`. In `step`, where the Maw’s `pullAt` is null and nothing’s `off`, `tide(ship)` moves the ship by its `v × dt` as the Maw’s does, and `k` (what `state.pull` reads) is the Maw’s, else the tide’s. `maw` stays the Maw’s alone, so the scene’s `if (pulls.maw)` block (its line, its hum, its shake, the capture) is the Maw’s own, untouched.
- **The meteors** (`meteors.js`): `storm(ship, rand, solids, { lane, look, damage, n })`. Handed a lane, it runs that one (the caller’s), `n` of them at most. `look: 'ice'` is pale ice, the belt’s rock shapes in a glossier pale `MeshStandardMaterial` with no pitting, drawn by an `InstancedMesh` of its own beside the rock’s (a material can’t be both). It is made with the rest and drawn only while there are shards: an instanced mesh of none draws nothing. Each rock carries its own `damage`, 8 as ever unless told.

Wiring: the scene’s `createPulls(…)` line gains `tide: (s) => events.pull(s)` (a thunk: `events` is made below it), and the players’ list on `createSceneEvents(…)`’s line gains `createSweepsPlay({ group: map, pieces, meteors, traffic, reduced, state, side: sideHere, emit, note, prepare: sendAndWarm, solids })`, through `events/players.js`. **`scene.js` is 6,301 lines before and after (0).**

Where this differs from the plan, each for a reason:
- `STORM` gains `lead: 8` and a front carries `along` (the nose, its long way). The plan’s front had its middle on your path from the start, so you were inside it at once, and only for half its depth over its speed. `inStorm` needs `along` to measure the slab’s width.
- `COMETPASS` gains `at: 6` (its closest a few seconds on, as the plan says, rather than half its 30 s life), `shed: 4` and `clear: 12`, and `cometPass` hands back `at`. The ice is shed from the comet’s head 4 s short of its closest, not at its start: rocks out of nothing 200 ahead of a comet still 600 off read badly.
- `meteors.storm` takes `damage` and `n` beside the plan’s `lane` and `look` (a shard is `COMETPASS.damage`, 4, not a rock’s 8; the debris is `TIDAL.debris`).
- `TIDAL` gains `lane: 400` and `speed: 10` (the ship dragged in), and the tide is eased out over its last reach (5 to 6), so leaving it isn’t a jolt (the plan’s formula is unchanged inside 5 reaches). `dragLanes` is new: the plan named what is dragged in but no rule for where.
- The traffic had no way to fly a landing group along a lane it’s handed, so it gains `pulled(path, speed, side)`. Its test is a new `traffic.pulled.test.js` beside `traffic.test.js` (792 lines).
- `setpieces.js`’s `comet` hands back `{ going, end() }`, so the pass’s player knows its comet from another and ends only its own.

The tests, test first, each seen failing for its own reason (no `sweeps.js` or `playSweeps.js`; the meteors holding 24, not 36, and no ice mesh; the tide never asked; `comet()` handing back nothing; no `traffic.pulled`):

- `sweeps.test.js` (fourteen): a front 900 along the nose over 50 level and pitched ships, its normal across the nose within 30° of its right, off your path on its way in, not on you at once; a ship flying on at cruise inside it for its depth over its speed (to 0.1 s), then gone past, after its lead; its middle along its way at its speed; no storm past half its width either way across it, nor past half its depth; its static lane 4a’s, and no drain of its own. A pass’s closest 40 to 90 off a level ship’s path and ahead, where its way comes nearest (no point along it nearer), 30 to 50 a second, `at` seconds on; its ice lane within 1 of its closest, the comet’s way; clear of a moon or nothing. The tide toward the hole, its k in 0..1, never over 6 (under the boost, over cruise), a quarter at 3 reaches of its 1.5, under 0.01 at 1.01, null at 0.9 and past 6, eased out by 5.99; null wherever the Maw’s `pullAt` isn’t, over 400 points; `holeFor` the Maw from 3 reaches and not from 7; the debris’s lane ending in the hole from near you, the ship’s toward it and short of its reach, both null in a wall.
- `playSweeps.test.js` (twelve), with fakes and `document` stubbed: nothing shown before a start; in the slab a second the shields 100 to 96 and `hitAt` the clock, the HUD scrambled, the note once, the crew’s line, from 11 down to 10 and no further, `hurt` never called and no laser; with reduced motion no scramble but the same drain; let go once past you, or after its row’s most, or by a clear or a drop, its look hidden each time; the comet on its pass, the ice shed once 4 s short of its closest, along its way through its closest, in ice of 4 a shard and 36 of them, let go when the comet’s gone; none over a comet going, none with no room, and its own comet ended by a clear; the tide at the Maw, its k in 0..1 three reaches off and null inside the Maw’s reach, the debris’s lane ending in the Maw, a ship of the side’s dragged at 10, the shake 0.3 of its k; let go after its time or 6.5 reaches out; forced 100,000 away a note and nothing (unforced, no note); with no traffic and reduced motion, a pull and no shake; a pitched ship pulled the same.
- `pullScene.test.js` (four, new): the tide moves the ship by `v × dt` 3 reaches off the Maw, `k` the tide’s and `maw` null; inside the Maw’s reach the tide never asked, `k` and `maw` the Maw’s; with `off`, nothing; with no tide, or one that gives nothing, today’s. The first fails on the code before; the other three pin today’s Maw beside it.
- `meteors.test.js`, a new `describe` (two): a lane handed run as it is, 36 pale shards in a mesh of their own and none in the rock’s, a shard’s hit 4, rock alongside it in the rock’s, both emptied by a clear and both let go by `dispose`; 24 at most on a phone, a count of rock taken as told, nothing drawn at rest.
- `setpieces.test.js`, a new `describe` (two): the comet on its pass (at its closest at 15 s of a pass 600 long), its own while it goes, over when another takes it, `end()` leaving the other be, gone at its life; today’s crossing 120 to 200 off without one.
- `traffic.pulled.test.js` (two, new): the side’s distress ship on the lane at its speed, `dock: 'in'`, half way at 20 s, shrunk to under half near its end and gone at it; nobody’s with no side.

Every existing `it` is unchanged.

`node scripts/universe-endless-check.mjs --quality mid --only events --events stormfront,cometpass,tidal --shots lab/universe/after-18`, with three new legs in `scripts/lib/endless-flown.mjs` (each run exit 0, no console errors):

- **Storm front**, forced by `E:0,0:19` (the Rick and Morty side’s), registered 960 off (900 along the nose, and off to the side it came from); flown into its middle where it was then, the shields at 99.4 a frame on, the HUD scrambled, the note “An ion storm front: your shields are draining” and Han’s “Ion storm. The shields are draining. Punch through it, Chewie!”. In the shot from inside, the streaks run past on every side.
- **Comet’s close pass**, by the same system: its closest 64.0 off your path and 19.8 ahead, its head 258 off as it started; a few seconds on, its head 147 off and 24 shards of ice shed (the phone’s and mid’s count).
- **Tidal pull**, off the Maw (no hole of lane 4a’s in the sectors loaded at the start, so `spotFor` gave the Maw, as it says): 2,249.3 off it, the scene’s pull at k 0.25 (the tide’s: the Maw’s starts at 750) drawing the ship to 2,248.6 off, 16 rocks and one ship dragged in.
- The first run’s storm streaks were hard-edged bars, blocky from inside the slab, so they are now soft glows drawn long, and the comet’s closest came at 15 s, too late to see in a check’s time; both changed and run again. The tide’s first leg passed on `state.pull` alone, so it now waits for the ship to come in by half a unit too.

After it, on 2026-11-29 (load average 6 to 14, beside lane 5b’s work):

- **`npx vitest run src/components/universe scripts/lib`** (the folders touched), after the last change: 391 files, 4,247 passed and 1 skipped in 214 s, and three timed out at 5 s at a load average of 12 to 14 (`guest-clips.test.mjs`, `foot.test.js`, `places/around.test.js`, none of them this task’s); run again on their own, all three passed (88 tests).
- **`npm test`:** 2,002 files (1 skipped), 21,847 tests: 21,832 passed, 8 skipped and 7 failed in 851 s, every one of the seven a test of its own time (five timed out at 5 s, one hull build over 100 ms, a road stage’s build) at a load average of 14. Run again on their own, five passed together and the other two (`art-mix.test.mjs`, the galaxy’s `blast.test.js`) each passed alone: none is red.
- **`npx eslint`** on the changed files, and **`npm run lint`:** clean.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** exit 0, built in 47 s, 1.6 GB; the folder deleted after, and `public/github.json` put back. **`node scripts/health.mjs --check --skip build`:** within budget: `glsl-sites` 610 of 613 (no shader: a basic material, a standard one and a texture painted once), `big-files` 22 of 22 (`scene.js` 6,302 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5 (`playSweeps.js` reading `things/rules.js`, which imports nothing, makes none), `loops` 55 of 58; the island ok, 169 files and 39 marked rows.
- **Sizes:** `events/sweeps.js` 179 lines, `playSweeps.js` 273, `pullScene.js` 111 to 114, `meteors.js` 174 to 199, `setpieces.js` 623 to 641, `traffic.js` 706 to 717, `scripts/lib/endless-flown.mjs` 216 to 299; the tests `sweeps.test.js` 239, `playSweeps.test.js` 266, `pullScene.test.js` 65, `traffic.pulled.test.js` 76, `meteors.test.js` 70 to 126, `setpieces.test.js` 132 to 179.

### Task 19: a leviathan migration, and a bloom of glowing things

Two more kinds, played by a new player of the events’ contract, `events/playHerds.js` (`createHerdsPlay(deps)`, kinds `migration` and `bloom`), over pure rules in `events/herds.js`. Neither holds the director: they’re sights.

- **A migration** (`migration`). A herd of 10 to 18 purrgil the size of gargantuans, the lead 300 to 1,200 long (`MIGRATION`), crossing your view in 3D on a straight way across the nose (`noseFrame`), its nearest 8 to 14 of the lead’s lengths off (so the lead is at least 3° across there), 6° to 12° off the nose, two and a half times that far long, crossed in 45 to 70 s (`migrationPath`, eight tries round the nose, a big herd far off and a small one near by turns, clear of anything solid by twice its scale past the widest member; null with no room). Members ride in a loose wedge behind the lead, 1.5 of its lengths apart, with a slow bob and nod (none with reduced motion), and grow onto their way and shrink off it, never popping (`herdAt`, `herdPast`). Its look is two `InstancedMesh`es on a purrgil merged to two geometries (`leviathans.js`’s new `purrgilBody()`: the back, and the belly with its four tentacles, the eyes left off), in the pod’s two colours, sharing one set of matrices: two draw calls while it crosses, none at rest. `EVENT.migration`. Forced with no room, `EVENT.noRoom` (a new word, “No room for it here: too much in the way”) and false.
- **A bloom** (`bloom`). 40 to 90 glowing domes (half on a phone) round a middle 140 to 280 ahead, within 160 of it, each with its own slow drift and pulse, fading in and out, for 60 s, the middle clear of anything solid by its spread (`bloomPlan`, `jellyAt`). One `InstancedMesh` of a dome (a sphere’s top half) in an added-light `MeshBasicMaterial`, each its own colour from the engines’ cyan to the nebula’s violet, lifted past the bloom’s threshold by `hot()`. Faded as you leave it, let go 1,200 off. `EVENT.bloom`.
- **`leviathans.js`**: the purrgil’s parts are a module-level table, `PURRGIL` (body, belly, head, tail, flukes, four tentacles and two eyes, each `{ part, geo(seg), mat, at, rot, scale, phase }`), with `PURRGIL_COLOURS`. The pod builds its purrgil from it as before (eleven meshes in three materials, each geometry made once), and `purrgilBody({ small })` merges it by `kit.js`’s `parts`.

Wiring: the players’ list on `createSceneEvents(…)`’s line gains `createHerdsPlay({ group: map, small, reduced, emit, note, prepare: sendAndWarm, solids })`, through `events/players.js`. **`scene.js` is 6,301 lines before and after (0).**

The tests: `herds.test.js` (eleven, over 200 seeded level and pitched ships: the crossing 8 to 14 of its sizes off, 300 to 1,200 long and 3° or more across at its nearest; ahead, inside the camera’s height and across the nose; every member within 5 of its sizes of the lead’s line and inside the far plane, never on top of another; starting just out of view and past once the last is beyond the far end; growing and shrinking, never popping; clear of a solid on the first try’s line by its size and twice the scale, or null; still with reduced motion; a bloom within its spread for 60 s, pulsing and drifting each its own way, fading in and out, never inside a solid). `playHerds.test.js` (eight: nothing made or shown before a start; two instanced meshes on the merged body sharing their matrices, `n` crossing then none; forced with no room a note and nothing; hidden by a clear or a drop, let go at half as long again as its row’s most; the bloom’s one mesh lifted past the threshold, ahead for its life; half on a phone; let go once left behind; no pulse with reduced motion). `leviathans.test.js`, a new `describe` (one): `purrgilBody()`’s two geometries are the pod purrgil’s meshes less its eyes, vertex for vertex and bound for bound, coarser on a phone, and the pod purrgil still eleven meshes in three materials. Every existing `it` is unchanged.

Its browser check (`--events migration,bloom`, two new legs in `scripts/lib/endless-flown.mjs`: the herd’s two meshes on and looked at as it crosses, 4 of the lead’s lengths off or more; the bloom grown in ahead) runs in Task 20’s whole sweep, below.

- **`npx vitest run src/components/universe/events src/components/universe/leviathans.test.js src/lib/words.test.js`:** 23 files, 383 tests passed. **`npx eslint`** on the changed files: clean.
- **Sizes:** `events/herds.js` 242 lines, `playHerds.js` 248, `players.js` 9, `leviathans.js` 373 to 403, `scripts/lib/endless-flown.mjs` 299 to 368; the tests `herds.test.js` 252, `playHerds.test.js` 211, `leviathans.test.js` 37 to 75.

### Task 20: every event forced, the gentle minute, the measure, and the hand-off

Run on 2026-11-29 and 30 from `1661ccd21` (Task 18’s commit), beside lane 5b’s checks (load average 4 to 17). Task 19’s work was found in the checkout uncommitted, its own browser check cut short (its browser closed under it; the log doesn’t say why); its tests and lint passed as it stood, so it went in first, as it was (`8d6652419`), and its two legs ran in this task’s sweep. This task’s first sweep was lost the same way, its renderer killed when a stray test run of mine ran the shell’s memory out (`dmesg`), and was started again.

**The count, pinned.** `events/sceneEvents.kinds.test.js` (new, beside `sceneEvents.test.js`, which is 771 lines) makes the scene’s events with the existing events’ player and every player `events/players.js` lends, over fakes, and pins that `events.debug.kinds()` is the thirty ids of `EVENTS`, each played by exactly one player. With the herds’ player left out of `players.js` it failed on `migration` and `bloom`, as it should.

**The gentle minute, in a browser.** The endless check’s new `arrival` step (`scripts/lib/endless-arrival.mjs`, so `universe-endless-check.mjs` stays under 800 lines: 793 at the end) loads a fresh page with no start link and no saved place, waits for the ship to fly, then for the first event registered, by the scene’s clock: it must come inside 60 s of it and be gentle and not big (`director.js`’s columns). It gives up at 60 s of the scene’s clock or 20 minutes of the wall’s, and is shot (`arrival.jpg`). The events step also fails, on `low`, if anything starts over a forced kind while it runs (one the director started before the force may be there too: the step clears and waits for an empty list before each kind).

At mid the first event of a fresh visit was a bloom, at 34.07 s of the scene’s clock (960 s of the wall’s); at low, a trader’s hail, at 26.52 s (821 s): each inside the minute, gentle and not big, the only one registered. In the mid shot, Han’s line for the bloom (“Yeah, they’re pretty. Glowing things, all over. Just don’t fly into one.”) over the home system.

#### The sweep: every event forced

`node scripts/universe-endless-check.mjs --quality mid` and `--quality low`, each run as its `events` step and then the rest (`--only old-rim,boundary,system,climb,gargantuan,kinds,act,life,fights,travel,dock,pick,link,flat,terminal,arrival`), so a long run’s failure can be run again alone. The check flies the Falcon and never changes ship; each kind is forced at `spotFor`’s place, with its side (`council` as the Rick and Morty side, `trader` as the Star Wars side).

**The events step, at mid.** The first run forced the kinds in `events.kinds()`’s order and every one through the trader was going on the frame it was forced (22 of 30), but the trader’s leg ends docked at its station, and the dock opens the Hangar, which holds the map still: the next kind’s wait for the map’s clock never ended, and the waylay, the smuggler and the derelict “never got there” before the run was stopped. The trader’s leg now shuts the Hangar with Escape once it has its shot (`7b8ec0d99`), and the eight from the waylay on were run again, `--events waylay,smuggler,derelict,stormfront,cometpass,tidal,migration,bloom`: exit 0 in 8 minutes. **At low**, with that fix, one run of all thirty: exit 0 in 23 minutes, no console error, and nothing started over a forced kind (the step’s new rule on `low`). Both tiers: thirty kinds forced through `__universeDebug.happen`, every one registered as it was forced, 28 out in generated space; the Planet Remover beside a hand-made planet, and the tidal pull at the Maw (no black hole of lane 4a’s in the sectors loaded), as the plan’s table says. The shots are `lab/universe/after-4b/sweep-<tier>/` (git leaves them out): one of each kind and one more of each flown leg; the migration crossing, the bloom and the arrival at mid are in this folder (`t20-migration.jpg`, `t20-bloom.jpg`, `t20-arrival-mid.jpg`).

| kind | out there | side | at mid: system, whose space | at low: system, whose space | what its leg saw (mid, then low) |
| --- | --- | --- | --- | --- | --- |
| `hunt` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `destroyer` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `council` | yes | the Rick and Morty side | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `roadblock` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `distress` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `convoy` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `comet` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `supernova` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `flare` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s |  |
| `rift` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:0,0:19, the Rick and Morty side’s | flown into: thrown to the system `E:0,0:11` (`E:0,0:71` at low) |
| `leviathan` | yes | the Falcon’s | E:0,0:11, nobody’s | E:0,0:71, the Star Wars side’s |  |
| `meteors` | yes | the Falcon’s | E:0,0:11, nobody’s | E:0,0:71, the Star Wars side’s |  |
| `bounty` | yes | the Falcon’s | E:0,0:11, nobody’s | E:0,0:71, the Star Wars side’s |  |
| `remover` | no | the Falcon’s | the core (hand-made) | the core (hand-made) |  |
| `minefield` | yes | the Falcon’s | E:1,2:20, nobody’s | E:1,2:20, nobody’s |  |
| `escort` | yes | the Falcon’s | E:1,2:20, nobody’s | E:1,2:20, nobody’s |  |
| `eclipse` | yes | the Falcon’s | E:1,2:20, nobody’s | E:1,2:20, nobody’s |  |
| `battle` | yes | the Falcon’s | E:1,2:20, nobody’s | E:1,2:20, nobody’s | fight one four TIEs on a freighter escorted by two of Birdperson’s, fight two’s freighter 324 off it (326 at low), both listed |
| `stranded` | yes | the Falcon’s | E:1,2:20, nobody’s | E:1,2:20, nobody’s |  |
| `treasure` | yes | the Falcon’s | E:1,2:20, nobody’s | E:1,2:20, nobody’s |  |
| `wormhole` | yes | the Falcon’s | E:1,2:20, nobody’s | E:1,2:20, nobody’s | thrown 41.2 sectors, its mark where you came in from (`wormhole:3`, “A wormhole”) |
| `trader` | yes | the Star Wars side | E:-1,-28,27:166, nobody’s | E:-1,-28,27:166, nobody’s | Oouwi Port picked, jumped to from 4,000 off, docked (and its Hangar shut) |
| `waylay` | yes | the Falcon’s | E:0,0:19, the Rick and Morty side’s | E:-1,-28,27:166, nobody’s | the next jump marked, to a planet 28,690 off, pulled out 4,187 short (5,898 at low, of 27,724), interdicted, still on the map with nothing docked |
| `smuggler` | yes | the Falcon’s | E:0,0:89, the Rick and Morty side’s | E:-1,-29,27:107, nobody’s | a saucer running, three Federation police after it; at low, a transport and two of the ISB |
| `derelict` | yes | the Falcon’s | E:0,0:89, the Rick and Morty side’s | between systems, nobody’s | from 400 off: awake, two bugs out of it, a bolt taking the shields to 94.5; at low the same, two Weequay |
| `stormfront` | yes | the Falcon’s | E:0,0:89, the Rick and Morty side’s | E:-1,-29,27:160, nobody’s | flown into: the shields at 99.4, the HUD scrambled, “An ion storm front: your shields are draining”, at both tiers |
| `cometpass` | yes | the Falcon’s | E:0,0:89, the Rick and Morty side’s | E:-1,-29,27:160, nobody’s | its closest 45.7 off your path and 19.8 ahead (49.5 at low), 24 shards of ice shed |
| `tidal` | no | the Falcon’s | the core (hand-made) | the core (hand-made) | 2,249.3 off the Maw, pulled at k 0.25 to 2,248.6; 16 rocks and a ship dragged in |
| `migration` | yes | the Falcon’s | E:0,0:66, the Star Wars side’s | E:0,0:66, the Star Wars side’s | 14 on their way, up to 647 long (933 at low), the two meshes sharing their matrices, the nearest 6,421 off (14,677) |
| `bloom` | yes | the Falcon’s | E:0,0:66, the Star Wars side’s | E:0,0:66, the Star Wars side’s | 31 glowing things (27 at low), their middle 227 off (169), the first’s colour 2.84 at its brightest (2.71) |

**The rest of the route.** Lane 2’s steps at both tiers: no pop, from 6 places within 9,000 at the start (the nearest 201 off) to 17 at the gargantuan, its arc built 121,046 off. Lane 4a’s eighteen kinds all drawn, and its ion storm drained the shields. At mid lane 3’s travel (super speed to `E:1,0:0`, the jump to `E:2,0:0`, a planet carried 30 s), dock (Mucli Port, its Hangar opened on the shipyard and shut by Escape), pick, link, flat and terminal (the longest task at 4× throttling 296 ms; 271 at low) all passed. What failed:

- **`act`’s salvage** (lane 4a’s), at both tiers: E at debris “never salvaged it”. The step waits for “Salvaged …”, but since the market lane the hold takes a salvage and says its own line (“Into the hold: …”, `things/index.js`’s `press`, the same on `main` at `0e6bad63d`), so it fails on `main` too. Left in the hand-off.
- **`fights`**, at mid: a fight out listed (three, “Fighting near Ciamthuda” the nearest), but no skirmish came at it in the step’s wait. The step comes straight after the life step, whose director had leviathans passing above the core, and a pass holds every far fight off while it lasts (`playFar.js`’s `free`); at low the life step’s director had brought a capital ship there, which does the same. The step now clears the events, hunters and meteors, sends a capital ship away, and waits out a pass before it flies to the fight (`2cfca5d8d`, `2008d8b32`).
- **`life`**, at low: something moved within 20 s at all five places, but at the deep place “no group came once the events had the place”: the place, 9,000 past a held system’s reach, was only just nearer that system than the next, and as the ship flew on till something moved, the next became the nearest, so the step, which checks new groups against the system it picked, never saw one of that system’s. It now picks a deep place where the next system is 3,000 or more further off (`2008d8b32`).
- **`travel`** and **`pick`**, at low (lane 3’s): the jump to `E:2,0:0` never parked, and then Ledex’s point “never held still” for the click.

Run again at low, `--only life,fights,travel,pick`: life and fights passed (a skirmish at “Fighting near Caebi”, the Star Wars side’s in Star Wars space), both systems’ trips parked, but this time the planet leg never parked, and the pick failed again. The pick alone at low (`--only pick`) passed: Ledex tagged, and a click flies there; so it fails there only after a trip that never parked. At mid all three of lane 3’s trips and the pick passed. A jump to a generated place can be waylaid now (the director’s `waylay`, 8 % of such a jump, 30 % in a pirate system, more with heat), and a waylaid trip never parks; which leg fails changing from run to run fits that, but the logs don’t say, so it is left as a finding, below.

**Something moves within 20 s** (the life step, by the scene’s clock: held system, deep space, 50,000 over the core, ten million out, home): at mid 1.1, 5.95, 1.95, 8.95 and 0.1 s (run again, 5.2, 4.35, 3.05, 1.85 and 4.25 s); at low 1.05, 1.85, 2.65, 8.2 and 4.45 s (run again, 1.9, 6.35, 3.7, 0.65 and 1.6 s). Out in a held system and between two, every group that came once the events had the place flew for that system’s side, and at the held one the side was the holder’s.

**The arrival** at both tiers: above.

#### The measure

`node scripts/universe-check.mjs --quality <tier> --frames 3 --out lab/universe/after-4b/<tier>` and `--poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/endless/<tier>`, at mid and low only (the coordinator’s browser budget: `high` is not run). Mid is held to Task 9’s before (`lab/universe/before-4b/`, shot on the code `main` ships); low has no before on this branch, so it is held to the committed baseline (`lab/universe/baseline/low.json`, older than lanes 1 to 6a), and its endless poses are the first. Frame times are the counted frames’ median in software GL, and compare only within a run: these runs shared the machine with lane 5b and with each other.

At mid, beside Task 9’s before (the first run; `station` and `overview` again after the fix, below):

| pose | calls | before | triangles | before | frame p50 (ms) | before |
| --- | --: | --: | --: | --: | --: | --: |
| overview (again, fixed: 92 and 518,581) | 92 | 92 | 518,581 | 518,581 | 1,121 | 1,646 |
| falcon-sun | 75 | 75 | 503,653 | 503,653 | 1,945 | 1,497 |
| middleearth-limb | 39 | 51 | 68,495 | 75,279 | 1,290 | 1,578 |
| rickmorty | 36 | 36 | 65,941 | 65,941 | 1,367 | 1,094 |
| gaming | 39 | 39 | 75,117 | 75,117 | 1,229 | 1,143 |
| caribbean | 35 | 35 | 56,811 | 56,811 | 992 | 947 |
| middleearth | 35 | 35 | 64,751 | 64,751 | 679 | 996 |
| breakingbad | 61 | 61 | 58,951 | 58,951 | 1,054 | 1,221 |
| office | 36 | 36 | 50,255 | 50,255 | 904 | 1,051 |
| belt | 42 | 42 | 450,949 | 450,949 | 1,004 | 1,604 |
| maw | 40 | 40 | 103,907 | 103,905 | 653 | 347 |
| landing-middleearth | 118 | 118 | 144,088 | 144,076 | 1,363 | 990 |
| station (again, fixed: 73 and 502,933) | 73 | 72 | 502,941 | 502,857 | 765 | 803 |
| far-rim | 37 | 37 | 70,237 | 70,265 | 303 | 389 |

The four endless poses at mid, beside Task 9’s before:

| pose | calls | before | triangles | before | frame p50 (ms) | before |
| --- | --: | --: | --: | --: | --: | --: |
| old-rim | 35 | 35 | 82,203 | 82,207 | 1,414 | 326 |
| above-core | 30 | 30 | 42,905 | 42,905 | 845 | 479 |
| expanse-system | 42 | 47 | 158,311 | 207,237 | 1,622 | 916 |
| expanse-station | 36 | 42 | 44,495 | 81,627 | 1,823 | 396 |

At low, beside the committed baseline (no before of this branch’s at low):

| pose | calls | baseline | triangles | baseline | frame p50 (ms) |
| --- | --: | --: | --: | --: | --: |
| overview | 86 | 146 | 518,509 | 1,059,880 | 2,688 |
| falcon-sun | 75 | 143 | 503,621 | 1,123,692 | 2,117 |
| middleearth-limb | 35 | 69 | 64,725 | 286,264 | 2,446 |
| rickmorty | 36 | 57 | 65,877 | 183,596 | 2,452 |
| gaming | 39 | 58 | 75,085 | 188,584 | 1,435 |
| caribbean | 35 | 58 | 56,779 | 266,922 | 1,702 |
| middleearth | 35 | none | 64,719 | none | 784 |
| breakingbad | 61 | none | 58,919 | none | 1,383 |
| office | 36 | none | 50,223 | none | 701 |
| belt | 42 | 80 | 450,919 | 968,370 | 822 |
| maw | 40 | 49 | 103,881 | 137,812 | 774 |
| landing-middleearth | 118 | 92 | 143,760 | 168,948 | 1,239 |
| station | 72 | 120 | 502,821 | 1,137,204 | 1,109 |
| far-rim | 37 | none | 70,213 | none | 626 |

- **Draw calls and triangles, mid:** no pose over its before but `station` (below) and three by a few triangles, the engines’ trail and what the wall clock puts in frame (`maw` +2, `landing-middleearth` +12; PR 4b.2’s gate measured the trail at 8 to 22 triangles from run to run on both trees). `middleearth-limb` draws fewer (39 and 68,495 against 51 and 75,279: the planet’s turn and the traffic in frame, as at PR 4b.2’s gates), and `expanse-system` and `expanse-station` fewer too (42 and 36 calls against 47 and 42), so the port lanes hold nothing over the old count there.
- **Low:** every pose under the committed baseline but `landing-middleearth`, 118 calls against 92, which is `main`’s own (Task 9’s before at mid drew 118 there too). The endless poses at low, the first: `old-rim` 34 and 79,135, `above-core` 30 and 42,873, `expanse-system` 44 and 206,919, `expanse-station` 38 and 80,879, each at or under mid’s before. Listed draw by draw (`--draws`, `lab/universe/after-4b/endless-low-draws.json`): no event’s mesh and no far fight at any of the four (the two `Points` drawn are deep space’s, 1,000 and 267 triangles, as on `main`); the rest is the generated system, deep space, the ship and its engines, a traffic pair at `expanse-system` (2 calls, 35,520 triangles, as `main` draws one at `old-rim`), and `main`’s five empty draws.
- **Frame times:** the fourteen mid poses’ medians are 3 % quicker than the before’s over all (the geometric mean of after over before 0.967), each pose between 0.63 (`belt`) and 1.88 (`maw`) times its before; the endless four were measured beside a re-measure of two poses and lane 5b’s checks (load 12 to 16), 1.8 to 4.6 times their before. Software GL beside another lane’s checks says nothing of a real chip either way: the 2 % the plan holds p50 to wants a real chip’s trace (`perf-probe`), which wasn’t run (no before of it on this branch).

**A rise found, and fixed.** The first mid run had the `station` pose one call over its before (73 against 72, 84 triangles). Its draws listed (`--draws`) beside the lane’s before Task 13 and `main`’s: one draw of none, `Scene / Group / meteors ice`, the ice for the comet’s close pass (Task 18), an instanced mesh of no shards that three still counts and sends. It is hidden now while it has no shards (`bc67583ff`, with its test, which failed first on the ice shown at rest); measured again, `station`’s draws are the lane’s before Task 13’s to the draw (73 calls, 502,933 triangles), and `main`’s own runs of that pose are 72 and 75. `main` itself draws up to five meshes of nothing at a pose (the meteors’ rock, the mines and their lamps, and two unnamed meshes), each a call with no triangles: left as they were.

**Pixels** (`scripts/pixel-measure.mjs`, each mid pose’s shot against Task 9’s before): the luminance median, the 90th percentile, the share under 0.02 and the bright points.

| pose | median, before and after | p90 | under 0.02 | points |
| --- | --- | --- | --- | --- |
| overview | 0 and 0 | 0.129 and 0.117 | 0.86 and 0.867 | 18 and 20 |
| falcon-sun | 0.392 and 0.386 | 0.672 and 0.678 | 0.022 and 0.02 | 40 and 46 |
| middleearth-limb | 0.223 and 0.209 | 0.445 and 0.444 | 0.081 and 0.078 | 17 and 19 |
| rickmorty | 0.219 and 0.211 | 0.475 and 0.47 | 0.005 and 0.063 | 33 and 35 |
| gaming | 0.119 and 0.123 | 0.296 and 0.326 | 0.287 and 0.284 | 1,713 and 2,575 |
| caribbean | 0.094 and 0.094 | 0.278 and 0.371 | 0.339 and 0.339 | 31 and 29 |
| middleearth | 0.321 and 0.314 | 0.474 and 0.469 | 0 and 0.002 | 50 and 64 |
| breakingbad | 0.109 and 0.114 | 0.25 and 0.253 | 0.307 and 0.301 | 28 and 34 |
| office | 0.095 and 0.095 | 0.357 and 0.402 | 0.338 and 0.337 | 24 and 28 |
| belt | 0.125 and 0.143 | 0.292 and 0.305 | 0.217 and 0.156 | 53 and 48 |
| maw | 0.032 and 0.032 | 0.189 and 0.19 | 0.462 and 0.462 | 19 and 14 |
| landing-middleearth | 0.363 and 0.363 | 0.757 and 0.757 | 0.01 and 0.011 | 14 and 13 |
| station | 0.504 and 0.495 | 0.722 and 0.771 | 0 and 0 | 126 and 106 |
| far-rim | 0.034 and 0.034 | 0.145 and 0.145 | 0.45 and 0.449 | 68 and 73 |

`main` has no second run here to set beside these; the lane’s own two runs at PR 4b.2’s gates (`after-4b2` and `gate2-4b2`, no picture changed between them) moved as far: `caribbean`’s p90 0.268 and 0.329, `rickmorty`’s median 0.219 and 0.276, `gaming`’s points 936 and 2,202. Four poses move a little further now (`caribbean`’s p90, `office`’s p90, `belt`’s and `rickmorty`’s dark share), each where the draw list is the before’s to the call and the triangle: side by side, it’s the wall clock, the planet turned to another face and the pose’s ships elsewhere on their loops (`t20-caribbean-before-after.jpg`, `t20-rickmorty-before-after.jpg`, before on the left).

#### The repo’s checks

With this lane’s dev server on 5191 (`BASE=http://localhost:5191`, `PORT=5191` for `flyto-check`), each run twice: first beside the measure and lane 5b’s checks (load average 9 to 17), then on their own after the sweep (load 6 to 10). The rift, flare and meteor failures are the ones `main`’s code had at Task 9 and Task 10 (both sides alike, above): the scene’s clock still 0, or a few seconds of it, when a 30 to 60 s wall wait runs out in software GL.

| check | first run | second run | as on the code before? |
| --- | --- | --- | --- |
| `events-check.mjs rv` (`QUALITY=mid`) | the rift “opened at undefined” (the clock still 0); flare, meteor stream (16 rocks), a bolt pops a rock, one bounty hunter, leviathans all ok; no page error | the same | yes: Task 9’s and Task 10’s runs, both trees |
| `events-check.mjs falcon` | the rift “opened at undefined”, the rest ok | the rift ok (395,682 out, closed behind it), flare ok, the meteor stream 0 rocks and so no rock to pop, bounty hunter and leviathans ok; no page error | yes: the meteor stream’s timeouts are `main`’s (HANDOFF-universe’s “Left”) |
| `flare-check.mjs xwing` (`?quality=high`) | the flare never started | the same | yes: Task 10’s, three runs of five on both trees |
| `universe-npc-check.mjs` | “it sees you out in the open” (467 of 600 frames, 80 % wanted) and “the director’s intensity rose with the fight” (0, in 7 s of the scene’s clock: the 600 × 0.4 s wall budget ran out first) fail; vader comes in, orbits and passes, has a word, the pack’s roles and tail all ok | the same two (478 of 600; 6 s of the clock) | not run before on this branch. The director hears hurt as `main`’s did (the frame’s `state.hurtNow`, every step), so in 6 s with no hit landed its intensity stays 0; on a real chip the loop’s 45 s of the clock come first |
| `navmap-check.mjs` | the nav map’s dialog was up but `waitForSelector('.navmap')` gave up at 60 s | the same; a third run at a load of 4 got as far as `main`’s tree did the same hour, line for line: “it opens at the neighbourhood’s zoom (universe)” fails, then the script throws at `navmap-check.mjs:154` | yes, to the line (and at PR 4b.2’s gate) |
| `flyto-check.mjs --fake` | “it goes by the portal first” fails; the rest ok | not run again | yes: PR 4b.2’s gate, both trees |
| `links-check.mjs` | “nothing at .universe-navmap-btn” (the button shows only once the world is on, `UniverseMap.jsx`’s `on`, and the check waits 2 s after the ship) | the same, twice (the second at a load of 4) | no: on `main`’s tree the same hour the button was there and the check failed later (“the nav map lists the galaxy’s systems (45)”). Timed on each tree (below), the map comes on later here |
| `autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe` | “no dist/ to serve” (the build goes to `/dev/shm`) | built to `/dev/shm` and served through a link at `dist`: the eight flat pages ok in 2 to 5 s; `/` and `/universe` “no canvas: the 3D never started” at 103 s, twice. A probe of the built `/universe` saw the canvas at 97 s, no page error: the smoke waits 90 | yes: `main`’s tree built and served the same way the same hour, the same two routes failed at 103 s |

**The map comes on later here.** Timed from the page’s load (`/?quality=low#/universe`, the links check’s own storage), four times on each tree (both routes the check opens), this lane’s dev server and one of `main`’s at `0e6bad63d` served side by side: the ship is made at 5.3 to 6.1 s on this branch and 6.1 to 6.9 s on `main`, but the nav map’s button (shown once the world is on, its shaders made) comes at 11.8 to 14.5 s here against 10.6 to 12.8 s on `main`, 6.0 to 8.9 s after the ship against 4.6 to 6.4 s. By then this branch has made 175 shader programs to `main`’s 172; the three more are for ship materials (“Main”, “Windows”: a model the traffic flies, which whose space it is can now change). In software GL a shader is the better part of a second; on a real chip, with the parallel compile, it should be little. Left as a finding: the links check’s 2 s after the ship was a race on `main` too.

#### The gates

- **`npm test`**, first beside the measure (before the ice’s fix): 2,005 files, 21,870 tests, 8 failed, every one a 5 s timeout at a load of 11 to 13 in files this lane doesn’t touch; the eight files run again together, six passed, and the other two (`scripts/health/art-mix.test.mjs`, `albuquerque/world/rules.test.js`) each passed alone. **Again on the final code** (load 4): 2,005 files (2,004 passed, 1 skipped), 21,871 tests (21,863 passed, 8 skipped), none failed, in 371 s.
- **`npm run lint`:** clean, exit 0, in 88 s (141 s the first time).
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** exit 0, built in 43.5 s (65 s with the prebuild), 1.6 GB, and twice more for the smoke (33 s); each time the folder deleted after and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, exit 0: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,302 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58 (`lint-disables` 54, `kbd-styles` 66, `renderers` 13, `art-mix` 7); the island ok, 169 files and 39 marked rows.

#### The lane, end to end

- **`scene.js`:** 6,538 lines on `main`; Task 9 6,374, Task 10 6,367, Task 11 6,368, Task 12 6,368, Task 13 6,304 (the reviews 6,304), Task 14 6,304, Task 15 6,304, Task 16 6,303, Task 17 6,301, Task 18 6,301, Task 19 6,301, Task 20 6,301: −237 over the lane.
- **The health budgets**, before (Task 9, `9d7f82416`) and after (this task): `glsl-sites` 610 and 610 of 613, `big-files` 22 and 22 of 22, `boundary-breaks` 473 and 473 of 475, `cycles` 5 and 5 of 5, `loops` 55 and 55 of 58. No shader, no loop and no dependency of this lane’s.
- **Sizes:** every new file under 800 lines: `events/sceneEvents.kinds.test.js` 49, `scripts/lib/endless-arrival.mjs` 75, `scripts/universe-endless-check.mjs` 778 to 793, `scripts/lib/endless-flown.mjs` 368 to 372, `scripts/lib/endless-fights.mjs` 94 to 108, `meteors.js` 199 to 201, `meteors.test.js` 126 to 149.
- **The hand-off** is `HANDOFF-NOTES.md` in this folder, and `docs/superpowers/HANDOFF-universe.md` gains the lane under “Landed” and what it leaves under “Left”.

### PR 4b.3’s gate

Run at `1340fd3bd` (Task 20’s commit) on 2026-11-30, beside lane 5b’s and lane 6b’s checks (load average 2 to 16). Nothing in `src/` has changed since Task 20’s runs but the comet’s ice (`bc67583ff`, which only hides an empty mesh), so its sweep, gentle minute and measure stand for the gate, cited and not run again; the gate ran the repo’s checks, the lane’s steps that changed after Task 20’s runs, and what was red. Two of the lane’s check steps were red at low, each for a reason of the check’s, and each is fixed (`91d1f28ba`, `97072ccd1`); what else was red is red on `main`’s tree the same, run beside it.

- **`node scripts/flight-island.mjs --check`:** ok, 169 files on the island, 39 marked rows, 62 references, in 4 s.
- **`npm run lint`:** clean, exit 0, in 139 s (and `npx eslint` on the two scripts the gate changed, clean).
- **`npm test`:** 2,005 files (2,002 passed, 1 skipped, 2 failed), 21,871 tests: 21,861 passed, 8 skipped and 2 failed, in 891 s at a load of 6 to 16, beside a browser check of the gate’s and lane 6b’s. Both are timing bounds under that load, and each file passes alone (at a load of 15): this lane’s `events/zones.test.js` sweep (2.17 ms against 2, as at PR 4b.1’s and 4b.2’s runs; alone, 15 passed) and lane 3’s `places/around.test.js` gargantuan (5.9 s against the 5 s timeout; alone, 13 passed). No test touches the two scripts the gate changed.
- **`npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`:** built in 43.4 s (64 s with the prebuild), 1.6 GB; the folder deleted after, and `public/github.json` put back from git.
- **`node scripts/health.mjs --check --skip build`:** within budget, exit 0, in 16 s: `glsl-sites` 610 of 613, `big-files` 22 of 22 (`scene.js` 6,302 by its count), `boundary-breaks` 473 of 475, `cycles` 5 of 5, `loops` 55 of 58 (`lint-disables` 54, `kbd-styles` 66, `renderers` 13, `art-mix` 7); the island ok, 169 files.
- **`scene.js`:** 6,538 lines on `main`, 6,304 at PR 4b.2’s end (`971ade875`), 6,301 now (`wc -l`): −3 over the PR (Task 16 −1, Task 17 −2), −237 over the lane. The gate’s fixes don’t touch it.
- **Sizes:** every new file of the PR under 800 lines, the largest `events/playFights.js` 429 and `events/playFights.test.js` 408. Of the files it grew: `events/sceneEvents.js` 438 to 515, `events/playFar.js` 249 to 364, `setpieces.js` 618 to 641, `traffic.js` 703 to 717, `leviathans.js` 373 to 403, `traffic.test.js` 768 to 792, `scripts/universe-endless-check.mjs` 787 to 793, `scripts/lib/endless-fights.mjs` 94 to 114.

#### What stands from Task 20

On the code the gate holds: the events step’s thirty kinds forced at mid and at low, each going on the frame it was forced, 28 out in generated space, and on low nothing started over a forced one; the gentle minute at both tiers (a bloom at 34.07 s of the scene’s clock at mid, a trader’s hail at 26.52 s at low, each gentle and not big, the only one registered); the measure, no pose at mid over Task 9’s before in calls or triangles but by the engines’ trail and the wall clock’s drift (`station` 73 calls and 502,933 triangles after the ice’s fix, the lane’s own before Task 13 to the draw), the low poses under the committed baseline but `landing-middleearth` (118 calls, `main`’s own), and the first endless baselines at mid and low; the repo’s checks, each failing where `main`’s tree failed beside it but `links-check.mjs`, which loses a 2 s race for the nav map’s button that `main`’s tree won (the map comes on later here in software GL, left as a finding). The life and fights steps changed after those runs (`2cfca5d8d`, `2008d8b32`) and had been run again at low only, so the gate ran them at mid, and again at low.

#### The lane’s steps, again

- **`--quality mid --only life,fights`**, at `1340fd3bd`: exit 0 in 658 s. Something moved within 20 s at all five places (held 3.3 s, deep 3.75, 50,000 over the core 5.65, ten million out 0.45 (a supernova), home 2.2), the groups out there their system’s side’s; three fights out listed (the nearest “Fighting near Taelthapha”, 22,634 off), and a skirmish at `fight:E:1,0:48`, the Star Wars side’s (a TIE and two interceptors on two X-wings), listed for the map.
- **`--quality low --only life,fights,travel,pick`**, at `1340fd3bd`, through a copy of the check that prints the scene’s state when a leg gives up (`scripts/.cache/`, not committed): the life step passed (3.85, 5.25, 2.95, 3.55 and 15.2 s), and **the fights step failed**, “something else stayed on”. At 50,000 over the core the director had brought a leviathan pass, and clearing the events lets go of its entry, not its lane: a purrgil pod’s pass is 52 to 66 s of the scene’s clock (`lanes.js` gives it a lane of 100 from each of 2,000 starts in open space, at 2.2 a second, its last whale 14 to 46 behind its lead), while the step waits 30 s of the clock or 120 s of the wall’s, a few seconds of the clock at low under load. The far play holds every fight off while a pass is busy (`playFar.js`’s `free`, as `main`’s skirmishes did), so the step can’t wait it out. With a pass forced just before it (`happen('leviathan')`, `--only fights` at low): “something else stayed on (leviathans)” on the code before (its message naming what held it, added first); after `91d1f28ba`, which steps a pass on past the end of any lane through the leviathans’ own `update`, a skirmish at “Fighting near Caebi”, the Star Wars side’s in its own space, in 171 s.
- **`--quality low --only life,fights`**, after `91d1f28ba`: **the fights step failed again**, “no fight out listed by 120000,0,0”, the events reading the core there. The life step’s last place is home, the ship’s start, which faces the sun from 256 off its face (`ship.js`’s `startAt`), and the step holds the boost there till something moves: 6.6 s of the clock that run. Run again with the state printed, home took 5.75 s and left the ship 77.9 from the sun’s middle (its radius 75), closing at 11.7 a second. A crash into the sun plays on for 2.7 s and then puts the ship back beside it (`scene.js`’s crash), whatever teleport came in between, and with no live ship meanwhile the events work out nothing new: the failing run’s fights step, reading the core 120,000 out, fits that; in the run with the state printed the teleport came before the ship touched the sun, and the step passed. `97072ccd1` heads home’s place out of the home system, away from the sun: nothing solid lies within 1,500 out from any start (40 starts, against `ship.js`’s solids).
- **After both fixes**, `--only life,fights`: at low (the copy, with the fixed code) exit 0 in 506 s, home 0.7 s and the ship flown out from 333 to 393 off the sun’s middle, the other four 3.25, 3.85, 4.8 and 1.05 s (a convoy), and a skirmish at “Fighting near Caebi” (the Star Wars side’s, in its space: two TIEs and two interceptors on two X-wings); at mid exit 0 in 543 s, home 7.5 s (longer than the 5.75 s that took the ship to the sun’s face at low), the rest 4.85, 5.65 (a comet), 1.35 and 3.5 s, and a skirmish at Caebi. And the check itself at low, after both: exit 0 in 602 s, home 7.35 s (longer than the run that failed), the rest 5.2, 5.7 (a convoy), 8.45 and 0.9 s (a comet), and a skirmish at “Fighting near Taelthapha”, the Star Wars side’s, in nobody’s space (three interceptors and a TIE on two X-wings).

#### What was red, and red on `main` the same

Each run beside `main` (`0e6bad63d`, a scratch worktree under `/dev/shm`, removed after) the same hour, under the same load:

- **`act`’s salvage** (lane 4a’s step). `--quality mid --only act` on `main`’s tree: “act: E at debris never salvaged it”, the storm’s drain ok, in 246 s (and eight 403s for fonts, its `node_modules` a link outside it). As Task 20 read it: the hold takes a salvage and says “Into the hold: …”, where the step waits for “Salvaged …”.
- **`travel`’s planet leg at low, and `pick` after it** (lane 3’s steps). `--quality low --only travel,pick` on both trees at once, each through the copy that prints the state (`main`’s served with its linked `node_modules` allowed): super speed to `E:1,0:0` and the jump to `E:2,0:0` parked on both, and the planet leg never parked on both (on `main`’s tree the copy’s print then threw, `main` having no `events` to read, so its `pick` didn’t run). On this branch, when it gave up: at the planet (`E:1,0:0:0`, Lithialsur), arrived, the autopilot off and the ship still, no event, no hunter and nothing waylaid; and the pick after it passed. The leg’s test, the ship within 1 of the planet’s park at the page’s `t`, reads the shared clock a frame ahead of the ship: the scene carries the ship with the planet at the clock the frame before set (`places.carry` in `fly`, then `state.spaceT` later in the frame, on `main` as here), and Lithialsur’s park moves 0.65 a second, so a frame over about 1.5 s (low under load: 1.9 s) leaves the ship more than 1 off at every read. In the gate’s first low run the leg ran out its 300 s of the wall first, the autopilot still settling, and the pick after it found the autopilot flying back to the planet (“Ledex’s point never held still”). No waylay in either run, so Task 20’s guess is not what these were; its one jump to `E:2,0:0` that never parked at low is unexplained.
