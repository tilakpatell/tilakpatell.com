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
