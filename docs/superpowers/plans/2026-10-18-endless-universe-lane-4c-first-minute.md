# Endless universe, lane 4c: The first minute and saves. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new visitor with a ship arrives in the Core, parked above the home system's edge, the sun and the six stations of the site's own pages low in the frame, a hand-placed supergiant rising behind them, a column of traffic crossing between, a gentle event coming and one line saying where they are. A returning pilot resumes where they left off, the nav map's Home flies them back to the core, `/universe/<id>` behaves as today, and the no-3D mini-map shows the saved ship. Then the endless check starts at the arrival and runs the spec's whole route once, every tier the coordinator asks for measured, with the contact sheet put in front of the owner.

## Revision of 2026-11-30

This plan was written in October against `cc5e2eaf`, before lanes 3, 4a, 5a and 6a landed as they did, before the flight core and the "ships you can feel" lanes, and before the owner moved the worlds out of the Core. It was checked on 2026-11-30 against the branch's start, `ed6c9bf90` (main `0e6bad63d` with lanes 4b and 5b merged whole), and against lane 6b's plan as revised on `eu/lane-6b` (`git show eu/lane-6b:docs/superpowers/plans/2026-10-18-endless-universe-lane-6b-map-2.md`) with its code committed so far (`charted/known.js`, `charted/pick.js`). The task numbers and titles are as they were. No task is done on `main`. What changed, in one sentence each:

- **The arrival is in the Core, not by a fandom world (Tasks 1, 2, 4 to 7, 10; finding 1).** On 2026-11-18 the owner moved the fandom worlds out to seven neighbourhoods one to three and a half sectors from home and asked that a first visit start at the site's own pages ("when we spawn (first time) we spawn at the résumé and those things", `specs/2026-11-18-universe-neighbourhoods-design.md`, done item 1 and section C), and `ship.js`'s `startAt` does that today; so the arrival is parked above the home system's edge facing the sun and the stations, with the giant behind them, and the four worlds (`ARRIVAL_WORLDS`), their clearings (`ARRIVAL_CLEAR`) and their lines are gone.
- **Task 1:** Tempest stays one hand-placed row in the core's `ARRIVAL_GARGANTUANS`, which lane 4a's `fullSector` already reads in the shared universe's core alone; its size goes from 5,000 to 5,500, so it is about 0.36 of a desktop's open part across (0.33 at 5,000, under Task 2's 0.35); the home system's keep-out (`keepOuts.js`'s `HOME_KEEP`, 8,000) does what the worlds' clearings did, so only the line of sight is cleared; the face is `expanse/shared/gen.js` and its test `gen.test.js` (not `space.js` and `shared.test.js`); `things/clear.test.js` reads only `:w3` rows and skips gargantuans (`near: false`), so it needs no change; `universe-check.mjs` has no `--t` or `--png` and there is no `same-pixels.mjs`, so `station`'s compare is its `--draws` list.
- **Task 1 and the measure:** the giant's far look is lane 4a's far-layer discs in the far layer's one `Points` (`expanse/scene/giants.js`, `discs.js`), no draw call and no triangle, and its mesh is built within `GIANT.near` (30,000) of its edge and gone by 1.2 × that (`giantK`), not lane 4a's planned `nearOf`; so the October "two triangles at every core pose" exception is gone, and calls and triangles stay equal at every pose.
- **Task 2:** the park frames the sun (`SUN`, radius 75) and the six stations' ring round it (`RING`, 140), `fill` 0.3 of the open part, so the ship sits about 920 from the sun on a desktop and 1,520 on a phone held upright, above the home system's edge; `day` is dropped (the arrival faces the sun, as `startAt` does); a desktop with a fine pointer flies with its panel over the map (`universe.css`'s `--panel-over`, read by `scene.js`'s `measure`), so its open part doesn't change with the panel, and the 412 px panel at the side is a wide touch screen's; `easeOut` is at `lib/three/renderer.js:290` with six importers.
- **Task 3:** unchanged in substance; `rt.saves` is `localSaves()` (`runtime/index.js:99`), and lane 5b's take-off and dive hand-ons are named.
- **Task 4:** the arrival row gives `arrivalAt(rand, view)`'s ship (no world drawn); `STARTS` holds the Core's one row now (`'sun'`), and `startAt` stays the fallback.
- **Task 5:** `traffic.js` moved (`convoy` `:622`, `end(g)` `:405`, `setCrew` `:428-438`, `groups` `:704`); the lane is laid in front of the home system.
- **Task 6:** `scene.js`'s lines moved (6,268 lines: `takeArrival` `:100`, the portal arrival `:732-741`, `:4136-4143`, `:5454-5455`, `:6188`; lane 4b's events `:1262`; `const size` and `const state` `:1319-1320`; `emit` `:1874`; `const wall` `:1921`; the spawn `:2332-2343`; the first frame's camera `:4962`; `__universeDebug` `:5732`; `__universe` `:5744`; `dispose` `:6165`); the arrival keeps today's swoop in from the home overview (it is the home system), and only a resume goes straight in; the `portal` step's body goes in a module of its own, since the endless check is 892 lines.
- **Task 7:** the `arrival` pose gets a table of its own (`poses.test.js` pins `POSE_NAMES` to sixteen names) and is named-only in `universe-check.mjs`, as the endless and nebula poses are.
- **Task 8:** there is no `FlatMap.jsx`: the flat map is `UniverseMap.jsx`'s `.universe-flat` `MiniMap`, and `MiniMap` already takes `ship`; so a small `FlatMap.jsx` is made to read the save, and `UniverseMap.jsx` renders it in place of its two lines.
- **Task 9:** `NavMap.jsx`'s `hyper` and `canFly` are at `:149-151`, its status at `:311`; `Universe.jsx`'s `travel` at `:511-512`, NavMap's `onTravel` at `:675`; `HYPER` at `nav.js:85`; the shot numbers follow lane 6b's.
- **Tasks 10 and 11:** the steps are `kinds` (not `things`) and `act`; there are no `ore`, `hazards` or `wormhole` steps; `nebula` is still missing; lane 6b adds the `map` column; every new step's body goes in `scripts/lib/endless-first.mjs` and `scripts/lib/endless-route.mjs`.
- **Task 12:** measured at `mid` and `low` (the coordinator held lanes 4b and 5b to those two; `high` when asked); the checks that are red at the branch's start (the `act` step, `travel`'s planet leg at `low`, the smoke's 90 s, `links-check.mjs`, `navmap-check.mjs`'s `desktop` at its eleventh step) are named as red before.
- **Everywhere:** Chromium is `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`, the dev server is on port 5194, a build goes to `/dev/shm/lane-4c-dist`, and "main" for comparing a failure is the branch's start, `ed6c9bf90`.

## Revision of 2026-11-30, second pass: Tasks 5 to 12 against lane 6b as built

Tasks 5 to 12 were checked again on 2026-11-30 against `eu/lane-4c` at `4f88ff3b6` (where this pass and the first pass's bullets for those tasks differ, this pass wins): `main` with lanes 4b, 5b and 6b whole (lane 6b came on in `4f88ff3b6`; its hand-off is `evidence/endless-universe-lane-6b/HANDOFF-NOTES.md`, its numbers that folder's `README.md`), and this lane's PR 4c.1. Tasks 1 to 4 are built, gated and reviewed (`e1fd07e9c` to `f0b42957b`, the gate `1f51e0bf8`, the review's fixes `6451da7be` and `c3d8461a6`), and their deviations are in this lane's `README.md`. None of Tasks 5 to 12 is done, by this lane or by lane 6b. The task numbers and titles are as they were. What changed, in one sentence each:

- **"Main" for Tasks 5 to 12** is `4f88ff3b6` (lanes 4b, 5b and 6b in, 4c.2 not), checked out in a scratch worktree under `/dev/shm` when a failure is compared and removed after; `boundary-breaks` and `cycles` are 473 and 5 there, as at Task 1's Step 0.
- **The dev server (Browser checks):** this checkout's `node_modules` is a link outside Vite's allow list, and a server started on the project's config answers its fonts and the basis transcoder with 403s, which the endless check counts as console errors (lane 6b's README, Task 8); so every check that judges errors runs against `npx vite --config lab/4c/vite.lab.config.mjs --port 5194 --strictPort` (the project's config with that folder allowed, ignored and never committed), the endless check with `--url http://localhost:5194`.
- **Lane 6b's assumptions, settled (assumption 9):** `createSceneChart(…)` is `{ ready, heard(e), named(ids), rows(q), debug, dispose() }`, made at `scene.js:799`, the line above `createScenePlaces` (`:800`); `named` resolves through `places()?.resolve`, which never builds, and a gargantuan's card ranks it 80, past `KNOWN.least`; `__universeDebug.charted.known()` lists `{ id, how, t }`; `where()` is `whereNow.js`'s `createWhere` (`scene.js:6122`), the last jump `state.hyperAt` on `wall()`'s clock; NavMap's status (`NavMap.jsx:361`) has the holder's line (`:366`); the page hands `<NavMap>` the handle's `chart`, `look` and `fetchPlace` (`Universe.jsx:671-673`); and the endless check's `map` column is lane 6b's `onChart(page)` (`scripts/lib/endless-map.mjs`), called in `step()` and `leg()`.
- **What lane 6b already does that a task meant to do:** the crossing is drawn on the nav map's chart through `traffic.chart` (`traffic.js:711`) with no code of this lane's (Task 5); only steps that end on the universe's page go through `step()` and `leg()`, so the `map` column is already kept to that page (Task 11). Not lane 6b's, but on the branch with it: lanes 4b and 5b's `events.clear()` in the dive's `begin`, the merge's fix (`scene.js:798`, `941511b83`, finding 30). Nothing else: the first minute, the saves, the mini-map's ship, Home and the route are this lane's still. Lane 6b's hand-on "an arrival marks its world visited" doesn't apply, since the arrival's world is the hand-made home system, which the known table doesn't hold; only Tempest is marked, named (Task 6).
- **The endless check is 745 lines,** under 800: lane 6b moved lane 4a's `kinds` and `act` to `scripts/lib/endless-things.mjs` and lane 5b's `gas` to `scripts/lib/endless-gas.mjs`. This lane's steps still go in `scripts/lib/`, one import and one line a step in the check.
- **Task 5:** `traffic.js` is 729 lines (`MAX` `:221`, `end(g)` `:406`, `setCrew` `:429-440`, `convoy` `:623`, `groups` `:705`, lane 6b's `chart` `:711`), and lane 6b's `traffic.chart.test.js` joins the run, with a test that the crossing's lead is on the chart.
- **Task 6:** `scene.js` is 6,248 lines (lane 6b's Task 7 took out `where()`), and every quoted line is moved (listed in the task); `isGoal` leaves the `./ship` import with `startAt`.
- **Task 6, the park made for the measured canvas (assumption 21, settled false):** a page that knows its ship as it loads spawns at the scene's creation (`setShip(props.ship ?? null)`, `scene.js:5631`), before the runtime's first `resize` (`:5929`) has measured the canvas, so the view at the spawn is 1 × 1 and the park `ARRIVAL_FRAME`'s, a desktop's; the first minute takes a `view()` thunk and makes the arrival's park again for the measured view on its first update, with the same jitter, for which `arrivalAt`'s object gains its two draws, `turn` and `near` (`parks.js`, a new `it`).
- **Task 7:** holds as written (`universe-check.mjs`'s `ENDLESS` `:44`, `NEBULA_POSES` `:46`, the `--poses` check `:65`, the `numbers` evaluate `:217`, its return `:264`; `holdPose` `scene.js:5682`).
- **Task 8:** the flat branch is `UniverseMap.jsx:448-449`, and lane 6b's `endless` mode takes `navmap-check`'s shots 19 to 25, so the saved ship is `26-minimap-saved-ship`.
- **Task 9:** NavMap's `hyper` and `canFly` are `:194` and `:196`, the status `:361` (the holder's line `:366`, the jump's `:371-373`), the page's NavMap `onTravel` `Universe.jsx:678`; the last jump's time is `state.hyperAt`; the page's `travel` closes the map as it sends the ship (`setCharting(false)`, `:513`); the shot is `27-home-from-far`.
- **Task 10:** lane 2's recorder is `step()`'s alone (six steps go through it), so its record moves into `record(name, p = page)` for a step on any page; `start` runs on the route's own page first in every run, so the arrival's checks run between the page's load and `step('start')`; the phone's shot runs in a context of its own beside the route's page, which `quiet` would park; `resume` reaches its system through lane 6b's `toSystem` (`scripts/lib/navmap.mjs`); `freshPage` takes a context's options.
- **Task 11:** every step's row comes through `record`, on the page it ran on; `--route` brings the route's page back (`inSpace`) after a step that parked it or left it, and puts the ship back at `E:1,0` before `life` and `fights` (lane 6b found the whole run stopping at `life` after `events`' wormhole); `workBudget` is read from `budget.js`, which imports nothing, since lane 2's recorder keeps none; lane 1's `nebula-measure.mjs` lends `largestBlob` too.
- **Task 12:** its befores are `4f88ff3b6`'s, taken side by side at `mid` and `low` (Task 1's Step 0 took `mid` alone, before lane 6b), and the checks known red there are lane 6b's list (`fights` after the leviathan pass is fixed on the branch, `91d1f28ba`; `links-check.mjs` reads `BASE` now).

**Architecture:**
- **The arrival is in the Core.** Spec C parks a new visitor "on the day side of one of three or four chosen fandom worlds". The owner's later design puts every new pilot in the Core, at the home system's edge facing the stations, and the worlds one to three and a half sectors out (finding 1). So the arrival is the home system's: the sun and the six stations low in the frame, the giant above and behind them. The rest of spec C's arrival stays as it was: a gargantuan placed by hand behind it beyond 20,000, traffic crossing between, a gentle event and one line naming where they are.
- **One giant, in the core.** Lane 4a holds the core to one arrival gargantuan (`ARRIVAL_MAX = 1`), read from `ARRIVAL_GARGANTUANS` in the shared universe's core alone. So this lane hand-places one supergiant, Tempest, 54,000 out to the west of home and a little below the disc. Its row goes in lane 4a's `ARRIVAL_GARGANTUANS`. From then on lane 4a draws it (far: its discs in the far layer, no draw call; near: a mesh), lane 3 cards and parks it and lane 6b charts it.
  - The core's generated content keeps 8,000 off home already (`keepOuts.js`'s `HOME_KEEP`). It also keeps off the line of sight from the home system to the giant: a chain of spheres along it (Task 1). So nothing generated stands between a park and the giant's disc.
  - Every core pose and every park is 52,000 or more from the giant, past where its mesh is built (41,500 from its middle). So at the arrival, as at every baseline pose, it is the far layer's discs at its true angular size.
- **Pure first** (PR group 4c.1), in a new folder `src/components/universe/arrival/`:
  - `parks.js`: where the arrival parks for the screen the visitor arrives on, and what the chase camera sees from there. The scene's view is centred in the part of the canvas the panel, the phone's sheet, the thumbs' grid and the site's bar leave open (`flight.js`'s `cover`, `scene.js`'s `measure`). So the park is made for that open part: the sun fills its share of it, low in it, the stations' ring whole across it, whatever the shape.
  - `where.js`: the saved position, `tp-universe-where`, read and written through `rt.saves`. "Start over" (`lib/restart.js`) forgets it with the visit's other keys.
  - `start.js`: where a new ship starts. A link or a pick wins, then the save, then the arrival, then `ship.js`'s `startAt` as the fallback.
  - None of them reaches three.js. `flight.js`, which they take `FOV`, `CHASE` and `cover` from, imports `easeOut` from `lib/three/renderer.js`. Task 2 moves `easeOut` to `lib/ease.js`, and the renderer lends it on.
- **Wired** (PR group 4c.2):
  - `arrival/firstMinute.js` holds the scene's side. It does:
    - the start, and a resume's settle: the pilot's offset from a moving place kept, and a generated body that has moved onto the spot parked off
    - the line, from the first frame the canvas is shown
    - the giant marked as named, once its sector is at hand (lane 6b's `charted.named`)
    - the crossing, tried again until it flies (no crew yet, or a change of crew that cleared it), and never at a held pose
    - the gentle minute (lane 4b's `events.arrive()`, which moves here from the spawn)
    - the saves, on a cadence and as the page goes, and none once the site is starting over
    - the cockpit's portal arrival, which moves out of `scene.js` with it
  - `scene.js` gets wiring only and ends about 20 lines shorter. The first minute is made after lane 4b's `const events = createSceneEvents(…)` (`:1265`) and lane 6b's `const charted = createSceneChart(…)` (`:799`, the line above `createScenePlaces`, `:800`), above the scene's `const size` and `const state` (`:1322-1323`), `emit` (`:1877`) and `const wall` (`:1924`), so making it calls none of its thunks. (Lines at `4f88ff3b6`.)
  - The flat map reads the save for its ship, and the nav map gains one press for Home.
- **The route** (PR group 4c.3): `scripts/universe-endless-check.mjs` starts at the arrival, on a desktop and a phone, and gains `resume` (with Start over), `home` and `mini` steps, beside Task 6's `portal`, each step's body in `scripts/lib/endless-first.mjs`. A pure route table (`scripts/lib/endless-route.mjs`) runs every lane's steps in the spec's order and prints the spec's checklist. The last task measures once and writes the hand-off.
- **Three PR groups on the one branch.** The coordinator merges every lane, so this plan opens no pull request. Its tasks end in commits.
  - 4c.1 (Tasks 1–4): built now, on `eu/lane-4c` from `ed6c9bf90`, and needing nothing of lane 6b's. The giant appears on the sky (Task 1). Nothing else on screen changes. "Start over" forgets the saved position, which nothing writes yet.
  - 4c.2 (Tasks 5–9): after lane 6b, which came onto the branch in `4f88ff3b6`; re-checked against its code (the second pass, above). The arrival, the resume, the mini-map's ship and Home. From Task 6 every fresh page with a ship, and so every `universe-check` pose, starts at the arrival. A held pose ends the crossing, so what a pose measures doesn't hang on how long the page took to draw.
  - 4c.3 (Tasks 10–12): the check, the route, the measure and the hand-off.

**Tech Stack:**
- React 19
- three.js 0.186 (only through lanes 2 and 4a's drawing; this lane adds no material, shader or mesh)
- Vitest (Node; `renderToStaticMarkup` for the components, as lane 6a's tests do)
- the Playwright check scripts under `scripts/`

**Spec:** `docs/superpowers/specs/2026-10-18-endless-universe-design.md`, with `docs/superpowers/specs/2026-11-18-universe-neighbourhoods-design.md` (the owner's later design: the Core, where every new pilot starts, and the neighbourhoods). This lane is:
- section C's "The first minute", whole, in the Core
- section G, the saved position (the known-places table is lane 6b's Task 2; this lane consumes it)
- done item 8, and the arrival's and the saves' share of done item 9
- lane 6a's hand-on: the mini-map's `ship` from the saved position (`HANDOFF-universe.md`: "The mini-map's `ship` prop waits for lane 4c's saved position")
- the index plan's "the arrival (4c)" step of the whole-route check, and, as the last lane, the run of the spec's whole checklist and the contact sheet

The index plan is `docs/superpowers/plans/2026-10-18-endless-universe.md`. Every earlier lane's hand-off notes are this lane's input: `docs/superpowers/evidence/endless-universe-lane-{3,4a,4b,5b,6b}/HANDOFF-NOTES.md`, lane 6a's `README.md` and lane 6b's `README.md` (its numbers and deviations, task by task), with lane 6b's plan.

**Depends on:** PR 4c.1 (Tasks 1–4) on the branch's start, `ed6c9bf90`: lanes 1, 2, 3, 4a, 5a and 6a on `main`, and lanes 4b and 5b merged whole. Tasks 5–12 also on lane 6b (the known-places table and its scene chart, `where()` moved to `whereNow.js`, the nav map's holder line, the endless check's `map` column), which came onto the branch in `4f88ff3b6` and against whose code they were re-checked (the second pass, above). Line numbers in Tasks 1–4 are from `ed6c9bf90`, and in Tasks 5–12 from `4f88ff3b6`; find the code again by the quoted text if it has moved. Where this plan changes another lane's file, it names the function, and the behaviour it asks for wins over its guess at that file's code.

## Global Constraints

**Process (HANDOFF-universe's owner's rules and the index's Global Constraints, all of them):**
- Nothing a visitor can do is lost. Every key, save, route, dev hook and test works after as before, and no test is loosened.
  - One assertion of lane 4a's describes the empty table this lane is told to fill: `gargantuans.test.js`'s `expect(fullSector(UNIVERSE, 0, 0, 0, { lattice: false }).extras.arrival).toEqual([])` (`:81`, in "holds the arrival's at w4…"). Task 1 replaces it with a test of the row that fills it, and its commit names both.
  - Lane 4a's `things/clear.test.js` needs no change: it holds only the generated giants (`r.id.endsWith(':w3')`) to the far plane and their size, and skips every gargantuan form in its near-thing rule (`catalogue.js`'s `near: false` for them). Checked on `ed6c9bf90`.
  - `ship.test.js`'s `STARTS` and `startAt` tests (`ship.test.js:700-805`) stay as they are. `startAt` is the arrival's fallback, unchanged.
  - `poses.test.js`'s pinned `POSE_NAMES` (sixteen names) stays as it is: the `arrival` pose has a table of its own (Task 7).
  - Every other existing test stays as it is. New tests go in new files, new `describe`s or new `it`s: `restart.test.js` (Task 3), `ease.test.js` (Task 2), `gen.test.js`'s pinned list (Task 1) and lane 3's `places/weight.test.js` (Tasks 1–4 and 8) each gain new ones beside what they hold.
- **Pure first.** `arrival/{parks,where,start}.js` and `expanse/gen/arrivalGiant.js` reach no React, no DOM and no three.js, directly or through anything they import. `scripts/lib/endless-route.mjs` imports nothing. Each has its Node test before its drawing half.
  - `flight.js` (for `FOV`, `CHASE` and `cover`) reaches three.js through `lib/three/renderer.js`'s `easeOut` (`flight.js:15`). Task 2 moves `easeOut` to `lib/ease.js`.
  - A new `describe` in `places/weight.test.js` walks the four files' static imports and finds no `three` and no `react` package (Tasks 1–4).
- **A changed picture is on purpose.** Task 1's Step 0 takes the before, before any code of this lane, at `mid` and `low` (and `high` if the coordinator asks), for the fourteen baseline poses and the endless and nebula poses alike.
- **Draw calls and triangles** are no higher than this lane's own before (`before-4c/<tier>` and `before-4c/endless-<tier>`, Task 1's Step 0) at every measured tier and every pose of both lists. The giant's far look is discs in the far layer's one `Points`, so it adds no call and no triangle anywhere; its mesh is never built at a pose (Task 2 pins it). Calls and triangles move by traffic and hunters between runs (lane 3's notes: 2 to 16 calls), so a pose that differs is run three times a side and compared by its `--draws` list without those ships. Say the numbers.
- Before the lane is done: `npm run lint`, `npm test`, `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` (then delete that folder, and `git checkout -- public/github.json` if the prebuild rewrote it), `node scripts/health.mjs --check --skip build`, and `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe` (known to time out at 90 s in software GL on the branch's start: lanes 4b, 5b and 6b; a timeout there is compared with `ed6c9bf90` for Tasks 1–4 and `4f88ff3b6` from Task 5 on, not counted red). The smoke serves `dist/`: the build in `/dev/shm` is served through a link at `dist`, removed after, as lane 6b ran it.
- Every commit is one plain sentence in the repo's voice (British spelling). Its body says why and gives the numbers, and it ends, after a blank line, with the attribution lines the session's harness gives. This plan writes the first line only, with no model names.
- The hand-off goes in `docs/superpowers/evidence/endless-universe-lane-4c/HANDOFF-NOTES.md`, not `HANDOFF-universe.md`, which the coordinator folds. Evidence goes in that folder too, each picture under 1 MB (element shots, or JPEG at 80). `lab/universe/*` is ignored but for `baseline/`, so measured JSON is copied into the evidence folder, as lane 5b does.
- Never push, open a pull request or merge: each task stops at a clean commit, and the coordinator pushes.

**Code shape:**
- `src/components/universe/scene.js` doesn't grow. Task 6 adds 7 lines and moves out 27: the spawn block's folded lines, the cockpit's portal arrival and its `takeArrival` import line. Every task that touches it says its `wc -l` before and after.
- New files stay under 800 lines. `NavMap.jsx`, `UniverseMap.jsx` and `traffic.js` stay under 800 or don't grow. `scripts/universe-endless-check.mjs` is 745 lines at `4f88ff3b6` (892 at `ed6c9bf90`; lane 6b moved `kinds`, `act` and `gas` out to `scripts/lib/endless-things.mjs` and `endless-gas.mjs`): this lane's steps go in `scripts/lib/endless-first.mjs` (new) and the route in `scripts/lib/endless-route.mjs` (new), the check keeping one import each and one line a step, as lane 4b's `endless-fights.mjs` and `endless-arrival.mjs` and lane 6b's `endless-map.mjs`, `endless-things.mjs` and `endless-gas.mjs` do, so it stays under 800. Each task that touches it says its `wc -l` before and after.
- **Islands.** The universe reaches the generator only through `expanse/shared/` (`gen.js`, the pure face; `space.js`, the drawn Expanse; `orbits.js`, the light face; `levels.js`), and the generator reaches the universe only through `universe/shared/space.js`. `boundary-breaks` and `cycles` don't rise: each task's last run step is `node scripts/health.mjs --only boundary-breaks,cycles`, with both numbers equal to Task 1's Step 0 (lane 4b ended at 473 and 5, and `4f88ff3b6` is 473 and 5).
- **Weight.** The flat map and the nav map read the save, so `arrival/where.js` imports only `lib/space/address.js`, lane 3's `places/ids.js`, `layout.js`, `maw.js`, `ship.js` and `runtime/saves.js`, and nothing from the generator, `places/resolve.js` or `places/cards.js`.
  - Lane 3's `places/weight.test.js` holds it with a new `it.each` that walks `arrival/where.js` (Task 3) and `FlatMap.jsx` (Task 8) and finds no `GENERATOR` file.
  - It is a new `it.each`, not two more lines in lane 3's `LOADS_NAV`, because that one also asserts that each entry reaches `nav.js`, and `where.js` doesn't.
  - Lane 6b's Task 8 added `charted/(pick|sceneChart).js` to `GENERATOR` and `NavMap.jsx` to `LOADS_NAV` (`weight.test.js:29`, `:33`); nothing here clashes with it. `NavMap.jsx` reaching `chart/home.js` and `arrival/where.js` (Task 9) keeps it off the generator, which `LOADS_NAV` holds.
- No `requestAnimationFrame`, no `onBeforeCompile`, no GLSL, no new dependency, no new asset. `WORLD_MB['/universe']` stays.
- **Generated content is never stored.** `tp-universe-where` holds a sector, a place in it, a heading, an id and a time on the shared clock, nothing more.

**Words and UI (`docs/health/RULES.md`, "UI" and "One word per thing"):**
- Every new on-screen word goes into `src/components/universe/words.js` (the map's glossary) first: `ARRIVAL_WORDS` (new) and four keys added to `NAV`.
- British spelling, sentence case, curly quotes, no Oxford comma, no retired word (`src/lib/words.js`'s `RETIRED`: "world", never "fandom").
- The Home button is the house `.btn`, with no new CSS rule. The nav map's stylesheet is words only.

**Numbers the spec pins:**
- **The arrival:**
  - for a new visitor with a ship: no link, no pick and no saved position
  - in the Core, facing the home system's stations (the neighbourhoods design's done item 1), near enough that the home system fills a good part of the frame (spec C)
  - a gargantuan placed by hand behind it, beyond 20,000, big enough to own the sky
  - traffic crossing between, a gentle event (lane 4b's: never an ambush) and one line naming where they are
- `startAt`'s other starts stay as the arrival's fallback.
- **A returning pilot** resumes where they left off: `tp-universe-where` in `rt.saves`, holding the sector, the position, the heading and the place they were at.
- **The map's Home** takes them back to the core.
- **`/universe/<id>`** behaves as today, a take-off's `/universe/E:…` included (lane 5b).
- **The known places** are ids only, a few thousand at most, oldest dropped: lane 6b's table (`KNOWN.cap` 2,000, in its own database `tp-universe`).
- **Gargantuans:** 20 to 200 times a planet's size, world-anchored, discs far and a mesh near, with a name, a card and a parking spot. A sector holds at most one; the core holds the arrival's only (lane 4a's rule, and spec C's "at most one a sector"); none within 20,000 of home but the arrival's.

**Numbers this plan picks (each pinned by a test, so it can be tuned):**
- **The giant,** `ARRIVAL_GIANT`, lane 4a's `giant` form:

  | field | value |
  |---|---|
  | `name` | `'Tempest'` |
  | `at` | `[-50000, -3500, -20000]` (53,965 from home; whole inside the core's cube, `CUBE_HALF` 56,000, with 500 to spare at 5,500) |
  | `size`, `body` | 5,500 (101.8 planets across). The mesh is whole within `GIANT.near` (30,000) of its edge and gone by 36,000 (`giantK`): built only within 41,500 of its middle |
  | `axis` | unit `[0.2, 1, 0.15]` |
  | `light` | `[0.798, 0.301, -0.522]` |
  | `colors` | `[hexOf(tint('sun', 0.1)), hexOf(tint('shot', 0.3))]`: amber bands, a red storm |
  | `seed` | `hash64(UNIVERSE, 'arrival')` |
- **The sight,** `ARRIVAL_SIGHT = { from: 0.8, widen: 0.01745, pad: 600 }`. Along the line from the sun's middle (home, `[0, 0, 0]`) to the giant's, from `from × HOME_KEEP` (6,400) out, a sphere every half radius, the one `s` out of radius `s × tan(asin(size / D) + widen) + pad` (`D` is home's distance to the giant). The core's generated systems, lattice and lists keep off them, so nothing generated stands between a park and the giant's disc. A park is at most `dist × sin(sep)` off that line (about 330 at a phone's furthest), which `pad` covers; Task 2's sight test over the seeded core says whether it does.
- **The view,** `ARRIVAL_VIEW = { fill: 0.3, low: 0.66, open: 0.5, turn: 0.3491, near: [0.92, 1.08], lane: { at: 0.2, span: 1.1, lift: 0.5, speed: 6 } }`, and `ARRIVAL_FRAME = { w: 1280, h: 720, rect: cover({ w: 1280, h: 720, top: 76 }) }`, a desktop under the site's bar, for a park made before the scene has measured its canvas and for the `arrival` pose:
  - `fill`: the sun's disc (`SUN.r`, 75) is 0.3 of the open part's height. That puts the ship about 920 from the sun on a desktop and about 1,520 on a phone held upright: past the home system's edge (`HOME_RADIUS`, 332), with the six stations' ring (`RING`, 140) whole across the open part. (A world's park was 0.42; the sun at that share would leave the stations' ring off a phone's sides.)
  - `low`: the sun's middle is 0.66 of the way down the open part. The giant's place on screen isn't a number this plan picks. It is where the giant is and the chase camera's 12° tilt (`CHASE.tilt`, 0.21). The park is about a thousand off the sun and the giant 54,000 away, so where the ship parks can't move it, and the sun is put under it by turning the ship's line to the sun down from the giant's (`sep`, worked out per screen: about 13.3° on a desktop, 11.2° on a phone held upright).
  - `open`: the least share of the canvas's height a park is made for. A phone held upright with its sheet up leaves 0.54. An open part under half the canvas's height parks as for half, so no park leaves the home keep-out.
  - `turn` and `near`: each arrival is turned up to 20° round the sun-to-giant line and moved 8% nearer or further, so pilots arriving together seldom share a spot (the neighbourhoods design's "on a side of their own")
  - `lane`: the crossing column flies 0.2 of the way to the sun, from just off one side of the open part to just off the other, half the sun's radius above its middle. Its speed is at the ship's pace, as every traffic speed is: 6 × `PACE` (0.6, `ship.js:106`), 3.6 units a second. Lane 4b's convoy flies at `3.6 * PACE`, 2.16. Its ships' size on screen and how long it takes to cross are measured in Task 5 and written in the README.
- **The composition, from a scratch run of these formulas on 2026-11-30 (to be measured by Task 2's own test, which wins):** on a desktop, the sun 0.3 of the open part across, its middle 0.63–0.66 down; the giant's middle 0.24 down and 0.42–0.58 across, about 0.36 of the height across; the stations 0.36–0.63 across. On a phone held upright, sheet up or put away: the sun's middle 0.62–0.66 down; the giant's middle 0.06–0.08 down and 0.26–0.74 across, about 0.6 of the height across (its top past the bar: finding 22); the stations 0.18–0.80 across.
- **The saves,** `WHERE = { key: 'tp-universe-where', version: 1, every: 5, moved: 20, settle: 10, air: 1.25, maw: 20, far: 54000, sectors: 8000 }`:
  - a write at most every 5 s of wall clock, and only after 20 units of flight or a change of place
  - a resume by a generated place settled within 10 s of the scene's clock, if the stick hasn't been touched
  - never saved or resumed inside 1.25 radii of a solid, or within the Maw's reach plus 20
  - Home offered past 54,000 from home (`SECTORS.main.edge`, the Core's edge). Every fandom world is past it now, in its neighbourhood.
  - a save's sector at most 8,000 out on each axis: 9.6 × 10^8 units, inside lane 2's pinned 10^9 (its "draws a body 10^9 out within a pixel"), and well inside lane 3's `FURTHEST` (2^26)
- **The first minute,** `FIRST = { line: 6, cross: 1, crossBy: 20, name: 60 }`:
  - the line shows for 6 s of wall clock from the first frame the canvas is shown (the host's `data-gl` is `'on'`), not from the spawn: in software GL, and on a slow phone, the canvas is held behind the loading veil for seconds to a minute after the scene starts
  - the crossing is asked for 1 s of the scene's clock after the spawn, and never at a held pose. Until it is halfway across, it is asked again whenever none of it flies, up to 20 s: `traffic.cross` had no lane, or a change of crew (`setCrew`, which clears every group) took it away.
  - the giant is marked named as soon as its sector is at hand, tried each frame for up to 60 s of the scene's clock

**Browser checks:**
- Headless Chromium draws in software here at a frame or two a second, and `universe-check` takes 2 to 4 minutes a pose and tier. A task's browser check runs at `--quality mid` only, on the poses or steps it changes, with `--frames 3`. Task 12 runs the measure once. Long checks run in the background with a generous timeout; every wait is on a condition.
- Every browser command runs with `CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` in front of it.
- `BASE` below is the fourteen baseline poses, `overview,falcon-sun,middleearth-limb,rickmorty,gaming,caribbean,middleearth,breakingbad,office,belt,maw,landing-middleearth,station,far-rim`: `universe-check`'s default list. The endless poses (`old-rim,above-core,expanse-system,expanse-station`), the nebula poses (`in-nebula,veil-side`) and, from Task 7, `arrival` are taken only when named with `--poses`. No pose is measured twice.
- `universe-check`, `universe-endless-check`, `autopilot-check` and `perf-probe` can start their own server. `navmap-check`, `sector-check`, `flyto-check`, `links-check`, `wonders-check` and the other repo checks need one first. This checkout's `node_modules` is a link to the main checkout's, outside Vite's allow list, and a server on the project's own config answers what comes from it (fonts, the basis transcoder) with 403s, which the endless check and `navmap-check` count as console or page errors (lane 6b's README, Task 8; lanes 4b and 5b found the same). So from Task 5 on every check that judges errors runs against this server, the endless check with `--url http://localhost:5194` (`universe-check` records page errors only, and may start its own):
  1. Start `npx vite --config lab/4c/vite.lab.config.mjs --port 5194 --strictPort` in the background (a free port if 5194 is taken). The config is the project's `vite.config.js` with `server.fs.allow` taking the main checkout's `node_modules` too, made once under `lab/` (ignored) and never committed, as lanes 5b and 6b served their checks.
  2. Wait until `curl --noproxy '*' -sf -o /dev/null http://localhost:5194/` succeeds, in an until-loop on that condition, giving up after 60 s.
  3. Run the checks (with `BASE=http://localhost:5194` or `PORT=5194`, as each takes it), then stop the server. Leave no background process running.
- Every wait is on a condition, never a sleep. A wait for game time reads the scene's own clock (`__universeDebug.state.clock`) and is capped at 30 s of it and 120 s of wall, whichever comes first. A wait for wall time (the line, a jump) is capped at 120 s.
- **Frame time is noisy here.** Each `perf-probe` measure is three runs, before and after alike. The after passes when, for every phase but `load`, its median p50 is at most the before's median p50 plus the larger of 2% and the before's spread (lane 6b's rule).
- **The machine is shared by two lanes.** A test that times out in the full suite is run again alone before it counts as red.

## Review Focus

1. **A save that can't be trusted.** An older or hand-edited `tp-universe-where`, or one written in a private window that then failed. That covers junk, a string, `NaN`, a sector 10^8 out or just past 8,000 (where lane 2 pins no drawing), a place in the cube past its walls, an unknown place id, a wrapper with no data, a position inside the Maw's pull or inside a planet's air. Expected:
   - it never throws
   - the ship resumes only where it's safe, else arrives, else takes `startAt`
   - a bad place id is dropped and the position kept

   Pinned in Task 3 (`readWhere`, `clearToResume`, `readSaved` over a broken store) and Task 4 (`startPlan` on each).
2. **A link with a save behind it.** `/universe/marvel` (a pick), `/universe/aurelia` (a wonder), `/universe/E:…` (lane 3, and lane 5b's take-off back) each start where the link says, even with a save. `/universe` alone resumes. Pinned in Task 4 and Task 10's `link` re-run with a save present.
3. **Saving where it shouldn't.** A held pose (`universe-check`), a dive, on foot, a crash, the jump's flash, the Shipyard over the map, a ship in a planet's air or the Maw's pull.
   - None of these writes. The next visit never starts inside an air, which would swap at once to that world's page, or in the Maw.
   - A write an event asks for (a dock, an arrival) skips the 5 s cadence but keeps every one of these guards.
   - A dive into a generated planet writes that planet as the place, with the ship where the dive began (lane 5b's hand-on: "`tp-universe-where` should say the planet you were at as you dived"). That is the one write from `lastShip`, the last ship that passed the guards.
   - A storage event from another tab after the spawn moves nothing.
   - **Start over gives the arrival.** "Start over" (`restartSite`, from the panel, the bar, ⌘K, the footer or the terminal) forgets `tp-universe-where` with the visit's other keys. On the universe page, the reload it makes fires `pagehide`, which would write the save straight back. So `restartSite` says it is starting over (`RESTARTING`, a window event) before it forgets anything, and the first minute writes nothing after hearing it, not as the page goes and not in `dispose`. The next visit is a first visit's arrival.

   Pinned in Task 3 (`restart.test.js`), Task 6 and Task 10's `resume`, round 3.
4. **A first visit on a phone held upright, a desktop, a wide touch screen with its panel open, and many at once.** The scene's view is centred in the open part, the canvas less the bar along the top, the panel down the right side where it pushes the view, and the phone's sheet or the thumbs' grid over the foot (`scene.js`'s `measure`, `flight.js`'s `cover`). So every share below is of the open part, never of the bare canvas:
   - The open parts: a desktop at 1280 × 720 under its 76 px bar, the same with its panel open or put away (flying with a fine pointer, the panel lies over the map: `universe.css`'s `--panel-over`); a wide touch screen at 1280 × 720 with the 400 px panel open (412 px with its margin) and put away; a phone at 390 × 844 under its 68 px bar, with its sheet resting (38svh, 321 px) and, once it has flown, put away with the thumbs' grid over the foot (336 px). The launch tucks the sheet on a phone (`Universe.jsx:428`).
   - The park is made for the open part at the spawn, or, where the spawn comes before the canvas is measured (a page that knows its ship as it loads), made again for the measured one on the first update, before the first frame is shown (Task 6). It is then checked under the other open part of its screen too, since the visitor opens or puts away the panel after arriving.
   - At every extreme of the jitter:
     - the sun fills its share of the open part, low in it, its whole disc clear of the panel, the sheet, the buttons and the bar, and the six stations are inside the open part
     - the giant's middle is in the open part above the sun, and the sun doesn't hide it
     - the crossing passes in front of the home system, from off one side of the open part to off the other
   - On a phone held upright the giant is bigger than half the open part, about 0.6 of its height. Its middle sits in the open part's top sixth, and its top is past the bar. Its place on screen is the giant's own and the chase camera's tilt, so no park can lower it (finding 22).
   - Two visitors seldom share a spot.

   Pinned in Task 2 (every open part, every extreme, a park made for one seen at the other, the spread), Task 5 (the lane in front of the home system on every open part) and Task 10's `start` (one shot at 390 × 844 with touch, the scene's own `state.rect` read against Task 2's).
5. **A returning pilot far out, with 3D off.** The mini-map shows the saved ship pinned to its edge, or none with no save. The nav map offers Home only when the ship can fly (not on foot, not in a crash) and is far. Home always jumps: pressed while the jump charges or is jammed, it waits for it and says so, never falling back to minutes or hours of super speed. It leaves the drive the visitor picked as it was. In a pocket universe nothing is read or written. Pinned in Tasks 3, 8 and 9.
6. **A resume by a generated place.** Lane 3's `here()` names the system whenever the ship is in the system's zone and near none of its planets, and that zone reaches out to its park ring, past the planets' bands. So a pilot who saved between the planets has the system as the place. Expected:
   - a place that stays put (a system, a station, a fixed thing) resumes exactly at the saved spot and is never moved
   - a planet or a moon, which has gone on round its orbit, takes the ship with it: the pilot's offset from the body at the save is put back on the body where it is now
   - a generated body that has moved onto the saved spot, which `startPlan` can't see (it knows only the hand-made `SOLIDS`), has the ship parked off it once the body is built
   - none of it once the stick is taken or after 10 s of the scene's clock

   Pinned in Task 3 (`inTheWay`), Task 6 and Task 10's `resume`, at a system and at a planet.
7. **The first minute on a slow first frame, and at a held pose.**
   - The line runs its 6 s from the first frame the visitor can see, so a phone that shows the canvas seconds late still reads it.
   - A held pose (`universe-check`) ends the arrival's crossing and starts none. `holdPose` clears hunters, meteors, mines and lane 4b's events, but not traffic (`scene.js:5682-5697` at `4f88ff3b6`). The poses' calls, triangles and pictures don't hang on how long the page took to draw, and the `arrival` pose is measured without its crossing.

   Pinned in Task 6 (`shown`, `debug.line()`, `state.held`), Task 7 (`crossing: null` at every pose) and Task 10's `start`.
8. **The first minute is made before the scene's clock is.** `createFirstMinute` is made after lane 4b's `const events` (`:1265`), above `const size` and `const state` (`:1322-1323`), `emit` (`:1877`) and `const wall` (`:1924`) (lines at `4f88ff3b6`). A thunk called while it's made throws a `ReferenceError` (a `const` in its temporal dead zone), and the universe scene doesn't build.
   - Making it calls none of its thunks. It reads `takeArrival` (lib/arrival.js's), adds its own listeners, and nothing more.
   - The portal's 12 s are stamped on the first `update` or `portalDue` after it. The flow at risk is the cockpit's launch of Rick's cruiser through his portal, whose `tp-arrive-sector` is fresh as the scene is made.

   Pinned in Task 6 (a test whose thunks all throw until it allows them, and the `portal` step in the browser, the key seeded before the page loads).

Also pinned, beside these:
- Rick's cruiser out of the cockpit's portal still comes out in his dimension; the arrival gives way (Task 6, and its `portal` step).
- The giant's mesh is never built at a baseline pose or at a park, and the baseline pictures that show it are named (Task 2).
- No generated system, planet, thing or list row stands between any park and the giant's disc (Task 1's sight, Task 2's test over the seeded core).
- Every park meets lane 2's density targets (Task 2), as the home system's stations make sure.
- The giant is known by name once the core's sector lands, however late (Task 6).

## Files

| File | Responsibility | Task |
|---|---|---|
| `src/components/expanse/gen/arrivalGiant.js` (new), test | the giant's row and its line of sight | 1 |
| `src/components/expanse/gen/gargantuans.js`, test (lane 4a's) | `ARRIVAL_GARGANTUANS = [ARRIVAL_GIANT]`; the one replaced assertion | 1 |
| `src/components/expanse/gen/space.js` (lanes 2 and 4a's) | `fullSector`'s `clearings` option | 1 |
| `src/components/expanse/shared/gen.js`, `gen.test.js` (lane 3's pure face) | lends `ARRIVAL_GIANT`, `ARRIVAL_SIGHT`, `arrivalClearings` and `HOME_KEEP` | 1 |
| `src/components/universe/places/weight.test.js` (lane 3's) | new: the arrival's pure half reaches no three.js or React; `where.js` and `FlatMap.jsx` reach no generator | 1, 2, 3, 4, 8 |
| `src/lib/ease.js`, `ease.test.js`; `src/lib/three/renderer.js`; `src/components/universe/flight.js` | `easeOut` moved to `lib/ease.js` and lent on by the renderer, so `flight.js` reaches no three.js | 2 |
| `src/components/universe/arrival/parks.js` (new), test | the arrival's park for the visitor's screen, what the camera sees, the crossing's lane; `arrivalAt`'s `turn` and `near` | 2, 5, 6 |
| `src/components/universe/words.js` | `ARRIVAL_WORDS`; `NAV.home`, `NAV.homeTitle`, `NAV.homeWait`, `NAV.homeJammed` | 2 |
| `src/components/universe/arrival/where.js` (new), test | `tp-universe-where`: read, write, check, resume, far from home | 3 |
| `src/lib/restart.js`, `restart.test.js` | "Start over" forgets `tp-universe-where`, and says it is starting over (`RESTARTING`) first | 3 |
| `src/components/universe/arrival/start.js` (new), test | where a new ship starts | 4 |
| `src/components/universe/traffic.js`, `traffic.test.js` (lane 4b's) | `cross(pts, …)`: a column on a given lane; `progress(id)`: how far a group is; `end(id)`: one group ended | 5 |
| `src/components/universe/arrival/firstMinute.js` (new), test | the scene's first minute and saves; the cockpit's portal arrival | 6 |
| `src/components/universe/scene.js` | wiring only, smaller after | 6 |
| `src/components/universe/poses.js`, `poses.test.js`; `scripts/universe-check.mjs` | the `arrival` pose (named only); each pose's `crossing` recorded | 7 |
| `src/components/universe/FlatMap.jsx` (new), `FlatMap.test.jsx` (new); `UniverseMap.jsx` (its flat branch) | the saved ship on the flat map | 8 |
| `src/components/universe/chart/home.js` (new), test; `chart/HomeOffer.jsx` (new), test; `NavMap.jsx`; `src/pages/Universe.jsx` (`travel`'s `keep`) | one press for Home, always the jump | 9 |
| `scripts/navmap-check.mjs` | the flat map's ship; Home from far out | 8, 9 |
| `scripts/universe-endless-check.mjs`, `scripts/lib/endless-first.mjs` (new) | the arrival at `start`, and its phone shot; `portal`; `resume` (with Start over), `home`, `mini`; `link` with a save; `record(name, p)` (out of `step()`), `read(p)`, `freshPage(more, opts)` | 6, 10 |
| `scripts/lib/endless-route.mjs` (new), test; `scripts/universe-endless-check.mjs` (and one line each in lane 3's `link` and lane 4b's `scripts/lib/endless-arrival.mjs`) | the spec's route and checklist, as data; `--route`; every step's row; the `page`, `frameMs`, `next` and `workBudget` columns; lane 1's `nebula` step | 11 |
| a repo check whose own steps assumed where a fresh ship starts, if any | a start seeded in its init script | 12 |
| `docs/superpowers/evidence/endless-universe-lane-4c/` (new) | README, before and after, the contact sheet, HANDOFF-NOTES | 1, 12 |

---

## PR 4c.1: The pure half

### Task 1: The arrival's giant in the core, and room round its worlds

(Its "worlds" are now the home system: the core keeps 8,000 off it already, so the room this task makes is the home system's line of sight to the giant.)

**Files:**
- Create: `src/components/expanse/gen/arrivalGiant.js`, `src/components/expanse/gen/arrivalGiant.test.js`
- Modify: lane 4a's `src/components/expanse/gen/gargantuans.js`: `ARRIVAL_GARGANTUANS = Object.freeze([ARRIVAL_GIANT])`, imported from `./arrivalGiant`, and its header's `ARRIVAL_GARGANTUANS` line ("[] until it comes") says it has come. `arrivalGiant.js` imports nothing from `gargantuans.js`, so there's no cycle.
- Modify: lane 4a's `src/components/expanse/gen/gargantuans.test.js`, the one assertion named in Global Constraints
- Modify: `src/components/expanse/gen/space.js` (`fullSector`). It gains the option `clearings`, which defaults to `arrivalClearings()` in the shared universe's core sector and `[]` everywhere else, under the same condition as lane 4a's `arrivals` (`core && universe === UNIVERSE`). Every clearing row joins:
  - the spheres appended systems keep out of, by their reach, beside lane 4a's `big` (`appendSystems(sector, [...outs, ...big rows, ...clearings])`)
  - `ctx.keeps`: the lattice by `(THING_NEAR + 1) × size` (`things.js`'s `cell`), the lists by size and extent, through lane 4a's `roomFor` (`extras/place.js`)
  - the header's `fullSector` lines name it
- Modify: lane 3's `src/components/expanse/shared/gen.js` (the generator's pure face) and its test `gen.test.js`. The face lends `ARRIVAL_GIANT`, `ARRIVAL_SIGHT` and `arrivalClearings` (from `../gen/arrivalGiant`) and `HOME_KEEP` (from `../gen/keepOuts`, beside `clearOfKeepOuts`), its header names them, and `gen.test.js`'s `GEN` list gains the four names and its `FACE` row gains `arrivalGiant`'s module.
- Modify: lane 3's `src/components/universe/places/weight.test.js`: a `packages(entry)` helper beside its `reach`, and a new `describe` for the arrival's pure half, with `arrivalGiant.js` its first entry (Step 1)
- Create: `docs/superpowers/evidence/endless-universe-lane-4c/README.md`

**Interfaces:**
- Consumes:
  - lane 4a's `checkGargantuan`, `gargantuanKeeps`, `ARRIVAL_BASE`, `GARGANTUAN` (`home`, 20,000), `PLANET_SIZE` and `hexOf` (`gen/catalogue.js`), `CUBE_HALF` (`gen/cube.js`)
  - `universe/shared/space.js`'s `tint`
  - `gen/seed.js`'s `hash64` and `UNIVERSE`
  - `gen/keepOuts.js`'s `HOME_KEEP`, `KEEP_OUTS` and `clearOfKeepOuts`; lanes 2 and 4a's `fullSector`
  - in the test only: `expanse/scene/giants.js`'s `giantK` (the generator's own world, so no island is crossed)
  - in `weight.test.js` only: lane 3's `reach`, `ROOT` and `scripts/health/graph.mjs`'s `FROM`, `SIDE_EFFECT` and `uncomment`
- Produces:
  - **`ARRIVAL_GIANT`**: the row in Global Constraints' table, with `kind: 'giant'` and `gargantuan: true`, frozen
  - **`ARRIVAL_SIGHT = { from: 0.8, widen: 0.01745, pad: 600 }`**
  - **`arrivalClearings() → [{ id: 'arrival:sight', at, r }]`**, made once and frozen. With `D` home's distance to the giant's middle, `u` the unit towards it and `θ = asin(ARRIVAL_GIANT.size / D) + ARRIVAL_SIGHT.widen`, the rows are centred at `u × s` (home is `[0, 0, 0]`). The first `s` is `ARRIVAL_SIGHT.from × HOME_KEEP`. Each `r = s × tan(θ) + ARRIVAL_SIGHT.pad`, and the next `s` is half that `r` further, while `s < D`.
  - **`fullSector(universe, sx, sy, sz, { …, clearings })`**: lane 4a's, with the option above
  - The core's `E:0,0:w4` is the giant (lane 4a's `arrival` list), so lane 3 resolves, cards and parks it, lane 4a draws it, lane 6b charts it and the endless check's `gargantuan` step counts it among "the nearest in the 3 × 3 × 3", with no code of this lane's.

- [ ] **Step 0: Take the before, on the branch as it stands.** Run these with no code of this lane's in yet, each in the background, waiting on its exit:
  - **The fourteen baseline poses,** one run a tier, for `<tier>` each of `mid` and `low` (and `high` if the coordinator asks): `node scripts/universe-check.mjs --quality <tier> --frames 3 --poses "$BASE" --out lab/universe/before-4c/<tier>`.
  - **The endless and nebula poses,** one run a tier, all of them in that one run (lane 3 found that a shorter list drops the others from `<out>.json`): `node scripts/universe-check.mjs --quality <tier> --frames 3 --poses old-rim,above-core,expanse-system,expanse-station,in-nebula,veil-side --out lab/universe/before-4c/endless-<tier>`, for each tier.
  - **`station`'s draws,** three runs: `node scripts/universe-check.mjs --quality mid --frames 3 --poses station --draws --out lab/universe/before-4c/station-draws-<n>`, for `<n>` 1, 2 and 3. (`universe-check.mjs` has no `--t` or `--png` and the branch has no `same-pixels.mjs`, so Step 5 compares the draw lists without traffic and hunters, as lane 3's notes say.)
  - **Frame time,** three runs a tier: `OUT=lab/perf/4c-before-<tier>-<n> QUALITY=<tier> node scripts/perf-probe.mjs universe`, for `<tier>` `mid` and `low` and `<n>` 1, 2 and 3.
  - `node scripts/health.mjs --only boundary-breaks,cycles`. Write both numbers down.

  Copy the universe-check JSONs and the perf-probe reports into `docs/superpowers/evidence/endless-universe-lane-4c/before/`, keeping their tier in the name. Copy the shots of `overview`, `falcon-sun`, `belt`, `far-rim` and `station` there too, as JPEG at 80. Start the README with the date, the branch's commit, the commands and these numbers. Task 12 compares its after with these files, tier by tier.
- [ ] **Step 1: Write the failing tests** in `arrivalGiant.test.js`, the core sector made once in a `beforeAll`:

```js
import { beforeAll, describe, expect, it } from 'vitest';
import { spaceId } from '../../../lib/space/address.js';
import { giantK } from '../scene/giants';
import { CUBE_HALF } from './cube';
import { PLANET_SIZE } from './catalogue';
import { ARRIVAL_BASE, GARGANTUAN, checkGargantuan, gargantuanKeeps } from './gargantuans';
import { HOME_KEEP, clearOfKeepOuts } from './keepOuts';
import { UNIVERSE, universeOf } from './seed';
import { fullSector } from './space';
import { ARRIVAL_GIANT, ARRIVAL_SIGHT, arrivalClearings } from './arrivalGiant';

const HOME = [0, 0, 0]; // (the sun's middle, layout.js's SUN.at, and the home keep-out's)
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a, b = HOME) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
let core;
beforeAll(() => {
  core = fullSector(UNIVERSE, 0, 0, 0);
});

describe('the arrival’s giant', () => {
  it('is one hand-placed supergiant the gargantuan rules take', () => {
    expect(checkGargantuan(ARRIVAL_GIANT)).toBe(ARRIVAL_GIANT);
    expect(ARRIVAL_GIANT).toMatchObject({ kind: 'giant', gargantuan: true, name: 'Tempest', at: [-50000, -3500, -20000], size: 5500 });
    expect(ARRIVAL_GIANT.size / PLANET_SIZE).toBeGreaterThanOrEqual(20);
    expect(ARRIVAL_GIANT.size / PLANET_SIZE).toBeLessThanOrEqual(200);
    for (const v of [ARRIVAL_GIANT.axis, ARRIVAL_GIANT.light]) expect(len(v)).toBeCloseTo(1, 9);
    expect(typeof ARRIVAL_GIANT.seed).toBe('bigint');
  });
  it('sits whole inside the core’s cube, clear of every hand-made place, past 20,000 from home', () => {
    for (let a = 0; a < 3; a++) expect(Math.abs(ARRIVAL_GIANT.at[a]) + ARRIVAL_GIANT.size).toBeLessThanOrEqual(CUBE_HALF);
    for (const k of gargantuanKeeps(ARRIVAL_GIANT)) expect(clearOfKeepOuts(k.at, k.r)).toBe(true);
    expect(len(ARRIVAL_GIANT.at)).toBeGreaterThan(GARGANTUAN.home);
  });
  it('is far from the whole home system: discs only, no mesh, within 3,000 of the sun', () => {
    // (lane 4a's giantK: the mesh whole within GIANT.near of its edge, gone by 1.2 × that)
    expect(giantK(len(ARRIVAL_GIANT.at) - 3000, ARRIVAL_GIANT)).toEqual({ mesh: 0, disc: 1 });
  });
  it('is the core’s w4 in the shared universe, and in no pocket’s', () => {
    expect(fullSector(UNIVERSE, 0, 0, 0, { lattice: false }).extras.arrival).toEqual([
      expect.objectContaining({ id: spaceId([0, 0, 0], { wonder: ARRIVAL_BASE }), name: 'Tempest', at: ARRIVAL_GIANT.at }),
    ]);
    expect(fullSector(universeOf('marble'), 0, 0, 0, { lattice: false }).extras.arrival).toEqual([]);
  });
  it('keeps the home system’s line of sight to the giant clear, from inside its keep-out to the giant’s middle', () => {
    const sight = arrivalClearings();
    expect(sight.every((c) => c.id === 'arrival:sight')).toBe(true);
    const D = len(ARRIVAL_GIANT.at);
    const u = ARRIVAL_GIANT.at.map((v) => v / D);
    const theta = Math.asin(ARRIVAL_GIANT.size / D) + ARRIVAL_SIGHT.widen;
    expect(sight.length).toBeGreaterThan(10);
    let last = null;
    for (const c of sight) {
      const s = dot(c.at, u);
      expect(len(c.at.map((v, k) => v - u[k] * s))).toBeLessThan(1e-4); // (on the line)
      expect(c.r).toBeCloseTo(s * Math.tan(theta) + ARRIVAL_SIGHT.pad, 3);
      if (last) expect(s - last.s).toBeCloseTo(last.r / 2, 3); // (each half a radius on from the one before)
      else expect(s).toBeCloseTo(ARRIVAL_SIGHT.from * HOME_KEEP, 3); // (the first inside the home keep-out)
      last = { s, r: c.r };
    }
    expect(last.s).toBeLessThan(D);
    expect(last.s + last.r / 2).toBeGreaterThanOrEqual(D); // (the next would be past the giant's middle)
  });
  it('keeps the core’s generated places out of every sphere of the sight', () => {
    const clear = arrivalClearings();
    const bad = []; // (gathered, then one expect: every sphere against every system, thing and list row)
    for (const s of core.systems) for (const c of clear) if (len(s.at, c.at) < c.r + s.reach) bad.push(`${s.id} in ${c.id}`);
    for (let i = 0; i < core.things.count; i++) {
      const at = [0, 1, 2].map((k) => core.origin[k] + core.things.at[3 * i + k]);
      for (const c of clear) if (len(at, c.at) < c.r + 9 * core.things.size[i]) bad.push(`thing ${i} in ${c.id}`);
    }
    // (a list row by its size and its extent, as lane 4a's roomFor keeps them: a comet's whole path, a storm's loop.
    // A mover is measured from its path's middle, as lane 4a's own clearance tests do: its extent is its reach from there)
    for (const [list, rows] of Object.entries(core.extras)) {
      if (list === 'arrival') continue;
      for (const row of rows) {
        const mid = row.path?.focus ?? row.path?.centre ?? row.at;
        for (const c of clear) if (len(mid, c.at) < c.r + row.size + (row.extent ?? 0)) bad.push(`${row.id} in ${c.id}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('changes no other sector, nor a pocket’s core', () => {
    for (const [u, c] of [[UNIVERSE, [1, 0, 0]], [UNIVERSE, [0, 1, 0]], [universeOf('marble'), [0, 0, 0]]]) {
      expect(fullSector(u, ...c)).toEqual(fullSector(u, ...c, { clearings: [] }));
    }
  });
});
```

  In lane 4a's `gargantuans.test.js`, its "holds the arrival’s at w4…" `it`, the line `expect(fullSector(UNIVERSE, 0, 0, 0, { lattice: false }).extras.arrival).toEqual([]);` (`:81`) becomes `expect(fullSector(UNIVERSE, 0, 0, 0, { lattice: false }).extras.arrival.map((r) => r.name)).toEqual([ARRIVAL_GIANT.name]);`, with `ARRIVAL_GIANT` imported from `./arrivalGiant`. Its other lines pass `arrivals` explicitly and stay as they are.

  In `gen.test.js`, `GEN` gains `'ARRIVAL_GIANT', 'ARRIVAL_SIGHT', 'arrivalClearings', 'HOME_KEEP'`, and the face's source list gains `import * as arrivalGiant from '../gen/arrivalGiant';`.

  In lane 3's `places/weight.test.js`, beside its `reach` and `GENERATOR`, a helper and a new `describe`. It reads files and imports none, as the file's own tests do (`FROM`, `SIDE_EFFECT` and `uncomment` are imported there already; `resolve` too):

```js
// the packages a source reaches by static imports ('three' for 'three/examples/…', '@scope/name' whole)
async function packages(entry) {
  const out = new Set();
  for (const f of await reach(entry)) {
    const text = uncomment(readFileSync(ROOT + f, 'utf8'));
    for (const m of [...text.matchAll(FROM), ...text.matchAll(SIDE_EFFECT)]) {
      const spec = m[2];
      if (spec.startsWith('.') || spec.startsWith('/')) continue;
      out.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
    }
  }
  return [...out];
}

describe('the arrival’s pure half reaches no three.js and no React', () => {
  // (lane 4c: each runs in Node, and its test runs before its drawing half)
  it.each([
    'src/components/expanse/gen/arrivalGiant.js',
  ])('%s', async (entry) => {
    expect((await packages(entry)).filter((p) => p === 'three' || p === 'react' || p.startsWith('react-'))).toEqual([]);
  });
});
```

- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/expanse/gen/arrivalGiant.test.js src/components/expanse/gen/gargantuans.test.js src/components/expanse/shared/gen.test.js src/components/universe/places/weight.test.js`. Expected: FAIL (`arrivalGiant` not found, so `gen.test.js`'s import and the new `it.each` fail with it; the replaced line fails on today's empty table).
- [ ] **Step 3: Implement.**
  - The row, the sight, `fullSector`'s `clearings` and the face's names.
  - `arrivalGiant.js`'s header says:
    - why there is one giant, in the core: lane 4a's `ARRIVAL_MAX` and its core-only list, spec C's "at most one a sector", and the owner's start in the Core (the neighbourhoods design)
    - why it is where it is: past 20,000 from home (lane 4a's `GARGANTUAN.home`), whole in the core's cube, and past its mesh reach from the whole home system, so every core pose and every park sees its discs and none builds its mesh
    - why the sight: the giant is the frame's backdrop, and anything generated between a park and it would stand on its disc; the home keep-out (8,000) holds the rest
- [ ] **Step 4: Run them and see them pass.** Run `npm test` (the whole suite: the core's appended systems may move, below; a test that times out is run again alone), then `node scripts/health.mjs --only boundary-breaks,cycles`. Expected: PASS.
  - Lane 2's fingerprint (`makeSector`'s, untouched), density and speed tests are unchanged and pass, and so does every test of lanes 3, 4a, 4b, 5a, 5b and 6a but the one line replaced. `things/clear.test.js` passes unchanged. The two health numbers are Step 0's.
  - **The core's appended systems may move as a whole.** `appendSystems` (`expanse/gen/space.js`) throws every system's darts from one `rng` (`rngOf(hash64(seed, 'more'))`, in turn). A dart that the giant's keep (`size + GARGANTUAN.systems`, lane 4a's) or a sphere of the sight now turns away moves every later dart of the core, and with it every later system's place and index. Count the core's appended systems and lattice things with and without `clearings: []` and lane 4a's `arrivals: []`, and how many of the systems are where they were. Write the numbers in the README. Nothing in a visitor's browser names a core system yet: lane 6b's known-places table, which will, ships in the same deploy as this lane. Say so in the README for the coordinator.
  - If lane 2's density test fails at a sample point inside the sight's cone, narrow `pad` or `widen` (Task 2's sight test says how far they can go), never the test.
- [ ] **Step 5: See it on the sky.** Run `node scripts/universe-check.mjs --quality mid --frames 3 --poses overview,falcon-sun,belt,far-rim,station --out lab/universe/after-4c-1/mid`, then the three `station --draws` runs of Step 0 into `after-4c-1/station-draws-<n>`. Expected:
  - Tempest on the sky where Task 2's `sees` will name it: at `falcon-sun` and `belt` by a scratch run of that rule on 2026-11-30 (the October plan had `far-rim` too, which today's pose no longer sees), not at `far-rim` or `station`, and at `overview` as its shot shows (the rule needs an eye, and the overview has none)
  - calls and triangles equal to Step 0's `mid` at all five (the giant's far look is discs in the far layer's one `Points`); a pose that differs is run three times a side and its `--draws` lists compared without `traffic-*`, the interceptor and the hunters
  - `station`'s draw lists equal to Step 0's but for those ships

  Put the before and after of the poses that show it in the README.
- [ ] **Step 6: Commit.** `git commit -m "The arrival's giant, Tempest, in the core: one supergiant behind the home system, its line of sight from home kept clear"`. The body:
  - gives the five poses' numbers
  - names lane 4a's replaced line, and says `things/clear.test.js` needed no change and why
  - says the core's appended layout may shift as a whole, why (one `rng` for all the darts) and whether it did, with Step 4's counts

### Task 2: The arrival's parks, and what the camera sees from them

**Files:**
- Create: `src/components/universe/arrival/parks.js`, `src/components/universe/arrival/parks.test.js`
- Modify: `src/components/universe/words.js` (`ARRIVAL_WORDS`; `NAV.home`, `NAV.homeTitle`, `NAV.homeWait`, `NAV.homeJammed`), and its test if it lists the exports
- Modify: `src/lib/ease.js` (`easeOut`, moved here unchanged), `src/lib/ease.test.js` (a new `it`)
- Modify: `src/lib/three/renderer.js`: `export const easeOut = …` (`renderer.js:290`) becomes `export { easeOut } from '../ease';` under the same comment (0). Its six importers (`scene.js`, `flight.js`, `cartridges/scene.js`, `plane/scene.js`, `globe3d/scene.js`, `motif3d/stage.js`) are unchanged.
- Modify: `src/components/universe/flight.js`: `import { easeOut } from '../../lib/three/renderer';` (`flight.js:15`) becomes `import { easeOut } from '../../lib/ease';` (0)
- Modify: lane 3's `src/components/universe/places/weight.test.js`: `parks.js` joins Task 1's pure `it.each`, as a new line

**Interfaces:**
- Consumes:
  - through the generator's pure face (`expanse/shared/gen.js`): `ARRIVAL_GIANT`, `ARRIVAL_SIGHT`, `HOME_KEEP`, `arrivalClearings` and lane 4a's `ARRIVAL_BASE`; in the test only, `fullSector`, `UNIVERSE` and `orbitAt`
  - `SUN`, `RING`, `ORDER`, `POSITIONS` and `REACH` (`layout.js`), `byId` (`universes.js`), `SOLIDS` and `headingTo` (`ship.js`), `MAW` (`maw.js`)
  - `FOV`, `CHASE`, `cover` and `project` (`flight.js`)
  - `spaceId` (`lib/space/address.js`)
  - in the test only: `giantK` (`expanse/shared/levels.js`, lane 4a's face for the mesh's reach), `poseFor` (`poses.js`) and `PLACES` (`deep.js`)
- Produces:
  - **`ARRIVAL_VIEW`**, as in Global Constraints
  - **`ARRIVAL_FRAME = { w: 1280, h: 720, rect: cover({ w: 1280, h: 720, top: 76 }) }`**: a desktop under the site's bar
  - **`View = { w, h, rect }`**: the canvas's size in CSS px and `cover`'s open part, as `scene.js`'s `measure` makes `state.rect`. A view with no `rect`, or `w` or `h` under 2 (the canvas not measured yet), is `ARRIVAL_FRAME`.
  - **`ARRIVAL_ID = spaceId([0, 0, 0], { wonder: ARRIVAL_BASE })`**, which is `'E:0,0:w4'`
  - **`STATIONS`**: the six core stations' ids (`ORDER` filtered to `byId(id).kind === 'core'`)
  - **`arrivalPark({ turn = 0, near = 1, view = ARRIVAL_FRAME } = {}) → { world: [x, y, z], r, dist, sep, toWorld: [x, y, z], ship: { x, y, z, heading } }`**, the "world" being the home system's sun (`SUN.at`, `SUN.r`). With `T = tan(FOV / 2)`:
    - `k = max(ARRIVAL_VIEW.open, rect.h / h)`, the open part's share of the canvas's height. The open part is centred on the camera's axis (the lens shift `cover` gives does that), so it spans `±k` of the half-height either way.
    - `dist = near × r / sin(atan(fill × k × T))`: the sun's disc is `fill` of the open part's height at `near` 1.
    - `g` is the unit from the sun to the giant, and `side = unit(g × [0, 1, 0])`.
    - `sep = (asin(g.y) + CHASE.tilt) − atan(k × (1 − 2 × low) × T)`: from the giant's angle above the axis, which the ship can't change (Global Constraints), down to where the sun's middle should be, `low` of the way down the open part.
    - `toWorld` (from the ship to the sun) is `g` rotated by `−sep` about `side`, then by `turn` about `g` (Rodrigues' formula both times).
    - `ship = world − toWorld × dist`, level, with `heading = headingTo(toWorld[0], toWorld[2])`: facing the sun and the stations, as `startAt` faces them.
  - **`arrivalAt(rand = Math.random, view = ARRIVAL_FRAME) → { ...arrivalPark({ turn, near, view }), giant: ARRIVAL_ID }`**: two draws, `turn` in `±ARRIVAL_VIEW.turn`, then `near` in `ARRIVAL_VIEW.near`.
  - **`arrivalShot(park, view = ARRIVAL_FRAME) → { world: { x, y, r }, giant: { x, y, r }, stations: [{ id, x, y, r }], open: rect }`**, in CSS px on the whole canvas, y down, as the chase camera sees the sun (radius `park.r`), the giant and each station (radius its `REACH`) from `park.ship`:
    - The camera sits at the ship, turned to `heading`, looking `CHASE.tilt` down, with a vertical `FOV` on a `w × h` canvas, and the lens shift `{ sx: rect.sx, sy: rect.sy }` (flight.js's `project` maths: the open part's middle is the canvas's middle moved by `sx`, `sy`). Its real place, `CHASE.dist` (1.1) behind, is under two parts in a thousand of the park's distance.
    - A sphere's disc has `r = h / 2 · tan(asin(min(1, R / d))) / tan(FOV / 2)`.
    - The test reads every share against `open`: `(x − open.x) / open.w`, `(y − open.y) / open.h`.
  - **`ARRIVAL_WORDS`**, the line for a new pilot and the line for a returning one:

    ```js
    export const ARRIVAL_WORDS = {
      giant: 'Tempest', // (the arrival's supergiant: expanse/gen/arrivalGiant.js's row says the same)
      // (where a new pilot arrives: arrival/parks.js, in the Core, facing the stations)
      here: 'The home system: my pages round the sun, with Tempest rising behind them',
      back: (name) => (name ? `Back where you left off: ${name}` : 'Back where you left off'),
    };
    ```

    `NAV` gains four keys, for Task 9's one press, which is always the jump:
    - `home: 'Fly home'`
    - `homeTitle: 'Jump back to the home system'`
    - `homeWait: (s) => \`Jumping home in ${s} s\``, pressed while the jump charges
    - `homeJammed: 'Jumping home once you’re clear of the jammer'`, pressed while it's jammed
  - **`easeOut`** in `lib/ease.js`, the same function, lent on by `lib/three/renderer.js`

- [ ] **Step 1: Write the failing tests.** In `parks.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { ARRIVAL_GIANT, HOME_KEEP, UNIVERSE, arrivalClearings, fullSector, orbitAt } from '../../expanse/shared/gen';
import { giantK } from '../../expanse/shared/levels';
import { PLACES } from '../deep';
import { FOV, cover } from '../flight';
import { HOME_RADIUS } from '../layout';
import { MAW } from '../maw';
import { poseFor } from '../poses';
import { SOLIDS } from '../ship';
import { ARRIVAL_WORDS } from '../words';
import { ARRIVAL_FRAME, ARRIVAL_ID, ARRIVAL_VIEW, STATIONS, arrivalAt, arrivalPark, arrivalShot } from './parks';

// The open parts the scene centres its view in (scene.js's measure, flight.js's cover), on the screens a first visit comes on:
// - a desktop (a fine pointer, 768 px wide and up) under its 76 px bar. Flying, its panel lies over the map
//   (universe.css's --panel-over, which measure() reads), so the open part is this whether the panel is open or not
// - a touch screen as wide, its 400 px panel open (412 with its margin: side = box.right − panel.left) and put away
// - a phone held upright under its 68 px bar, the sheet resting (universe.css's 38svh: 321 px) and, once flown, put away
//   (Universe.jsx tucks it at the launch) with the thumbs' grid over the foot. Upright the grid has four rows
//   (thumbs.css: 52 + 52 + 52 + 76 and three gaps of 8: 256), 12 over the tucked sheet, and measure() adds 12 more: 336.
//   (A pick's card makes the sheet 46svh; the arrival has no pick, so no card.)
const VIEWS = {
  desk: { w: 1280, h: 720, rect: cover({ w: 1280, h: 720, top: 76, panel: 412 }) },
  wide: { w: 1280, h: 720, rect: cover({ w: 1280, h: 720, top: 76 }) },
  phone: { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 321 }) },
  thumbs: { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 336 }) },
};
const SCREENS = [['desk', 'wide'], ['phone', 'thumbs']];
const HALF = { w: 390, h: 844, rect: { ...cover({ w: 390, h: 844 }), h: 422 } };
const BASELINE = ['overview', 'falcon-sun', 'middleearth-limb', 'rickmorty', 'gaming', 'caribbean', 'middleearth', 'breakingbad', 'office', 'belt', 'maw', 'landing-middleearth', 'station', 'far-rim'];
// (the baseline pictures that show the giant, on purpose: falcon-sun and belt, by a scratch run of this rule on
// 2026-11-30 at Task 1's row; the October plan had far-rim too. Each is checked by its shot in Task 1's Step 5, and
// the README names them. A change to the giant's row that moves this list says so in its commit)
const SEEN = ['falcon-sun', 'belt'];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const unit = (a) => a.map((v) => v / len(a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const at = (s) => [s.x, s.y, s.z];
// every extreme of the jitter, made for one view; and for them all
const edges = (view) => [-1, 0, 1].flatMap((k) => ARRIVAL_VIEW.near.map((near) => arrivalPark({ turn: k * ARRIVAL_VIEW.turn, near, view })));
const EDGES = Object.values(VIEWS).flatMap(edges);
// a disc's middle and radius as shares of the open part
const inOpen = ({ x, y, r }, rect) => ({ x: (x - rect.x) / rect.w, y: (y - rect.y) / rect.h, rw: r / rect.w, rh: r / rect.h });
// a pose's eye, looking at its look with y up (flight.js's project), sees the giant's disc in a 1280 × 720 frame
const sees = (p, w = 1280, h = 720) => {
  if (!p.eye) return false; // (the overview: no eye, judged by its shot)
  const f = unit(sub(p.look, p.eye));
  const r = unit(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const d = sub(ARRIVAL_GIANT.at, p.eye);
  const z = dot(d, f);
  if (z <= 0) return false;
  const t = Math.tan((FOV * Math.PI) / 360);
  const rad = Math.tan(Math.asin(Math.min(1, ARRIVAL_GIANT.size / len(d)))) / t;
  return Math.abs(dot(d, r) / (z * t * (w / h))) < 1 + (rad * h) / w && Math.abs(dot(d, u) / (z * t)) < 1 + rad;
};
// the seeded core: what lane 2's density.test.js counts (every system and its planets at t 0, every thing, every
// list row, every hand-made place and wonder), and what could stand on the giant's disc (a system by its reach, which
// holds its planets' whole orbits; a list row by its size and extent, from a mover's path's middle; a thing by its size;
// a hand-made place outside the home system by its reach: the home system's own are the composition's)
const CORE = fullSector(UNIVERSE, 0, 0, 0);
const THINGS = Array.from({ length: CORE.things.count }, (_, i) => ({ id: `thing ${CORE.things.slot[i]}`, at: [0, 1, 2].map((k) => CORE.origin[k] + CORE.things.at[3 * i + k]), r: CORE.things.size[i] }));
const ROWS = Object.entries(CORE.extras).filter(([list]) => list !== 'arrival').flatMap(([, rows]) => rows.map((row) => ({ id: row.id, at: row.path?.focus ?? row.path?.centre ?? row.at, r: row.size + (row.extent ?? 0) })));
const COUNTED = [...PLACES.map((p) => p.at), ...CORE.systems.flatMap((s) => [s.at, ...s.planets.map((p) => orbitAt(p, 0))]), ...THINGS.map((t) => t.at), ...Object.values(CORE.extras).flatMap((rows) => rows.map((r) => r.at))];
const HAND = PLACES.filter((p) => len(p.at) > HOME_RADIUS).map((p) => ({ id: p.id, at: p.at, r: p.reach }));
const SOLID_ROWS = [...CORE.systems.map((s) => ({ id: s.id, at: s.at, r: s.reach })), ...ROWS, ...THINGS, ...HAND];

describe('the arrival', () => {
  it('frames the home system low in the open part, the giant above and behind it, on the screen it arrives on and as the panel opens or goes away', () => {
    for (const pair of SCREENS) for (const made of pair) for (const p of edges(VIEWS[made])) for (const seen of pair) {
      const v = VIEWS[seen];
      const shot = arrivalShot(p, v);
      expect(shot.open).toEqual(v.rect);
      const w = inOpen(shot.world, v.rect);
      const g = inOpen(shot.giant, v.rect);
      const where = `made for ${made}, seen at ${seen}`;
      expect(2 * w.rh, where).toBeGreaterThanOrEqual(0.22); // (a good part of the frame)
      expect(2 * w.rh, where).toBeLessThanOrEqual(0.4);
      expect(w.y, where).toBeGreaterThanOrEqual(0.55); // (low in it)
      expect(w.y, where).toBeLessThanOrEqual(0.75);
      expect(w.y - w.rh, where).toBeGreaterThanOrEqual(0.05); // (the sun's whole disc in the open part: not under the bar, the sheet, the buttons or the panel)
      expect(w.y + w.rh, where).toBeLessThanOrEqual(0.95);
      expect(w.x - w.rw, where).toBeGreaterThanOrEqual(0.02);
      expect(w.x + w.rw, where).toBeLessThanOrEqual(0.98);
      expect(shot.stations.map((s) => s.id).sort()).toEqual([...STATIONS].sort());
      for (const s of shot.stations) {
        const q = inOpen(s, v.rect);
        expect(q.x, `${s.id} ${where}`).toBeGreaterThanOrEqual(0.02); // (every one of the site's pages in view)
        expect(q.x, `${s.id} ${where}`).toBeLessThanOrEqual(0.98);
        expect(q.y, `${s.id} ${where}`).toBeGreaterThanOrEqual(0.05);
        expect(q.y, `${s.id} ${where}`).toBeLessThanOrEqual(0.95);
      }
      expect(g.x, where).toBeGreaterThanOrEqual(0.15); // (the giant's middle in the open part, above the sun)
      expect(g.x, where).toBeLessThanOrEqual(0.85);
      expect(g.y, where).toBeGreaterThanOrEqual(0.03);
      expect(g.y, where).toBeLessThanOrEqual(0.45);
      expect(2 * g.rh, where).toBeGreaterThanOrEqual(0.35); // (it owns the sky)
      expect(Math.hypot(shot.giant.x - shot.world.x, shot.giant.y - shot.world.y), where).toBeGreaterThanOrEqual(shot.world.r + 0.3 * shot.giant.r); // (behind it, not hidden by it)
    }
  });
  it('parks as for half the height on a shorter view, and as for a desktop before the canvas is measured', () => {
    const short = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 600 }) };
    expect(arrivalPark({ view: short }).dist).toBeCloseTo(arrivalPark({ view: HALF }).dist, 9);
    expect(arrivalPark({ view: { w: 1, h: 1 } })).toEqual(arrivalPark());
    expect(arrivalPark({ view: { w: 1280, h: 720 } })).toEqual(arrivalPark({ view: ARRIVAL_FRAME }));
  });
  it('parks past the home system’s edge, inside its keep-out, clear of everything solid and out of the Maw’s pull', () => {
    for (const p of [...EDGES, ...edges(HALF)]) {
      const ship = at(p.ship);
      expect(len(ship)).toBeGreaterThan(HOME_RADIUS); // (the whole home system in front of it)
      expect(len(ship)).toBeLessThanOrEqual(HOME_KEEP - 1000); // (nothing generated nearer than its keep-out, on the shortest view too)
      expect(len(ship)).toBeLessThan(len(arrivalClearings()[0].at)); // (the sight's first sphere is further out than every park)
      for (const o of SOLIDS) expect(len(sub(ship, o.at)), o.id).toBeGreaterThan(o.reach + 14);
      expect(len(sub(ship, MAW.at))).toBeGreaterThan(MAW.reach + 20);
    }
  });
  it('arrives somewhere populated: lane 2’s three within 9,000 and the nearest within 6,000, at every park', () => {
    for (const p of EDGES) {
      const d = COUNTED.map((a) => len(sub(a, at(p.ship))));
      expect(d.filter((x) => x <= 9000).length).toBeGreaterThanOrEqual(3);
      expect(Math.min(...d)).toBeLessThanOrEqual(6000);
    }
  });
  it('sees the giant clear: nothing generated, and no hand-made place past the home system, stands between a park and its disc', () => {
    for (const p of EDGES) {
      const toG = sub(ARRIVAL_GIANT.at, at(p.ship));
      const dg = len(toG);
      const rho = Math.asin(ARRIVAL_GIANT.size / dg);
      const over = (o) => {
        const to = sub(o.at, at(p.ship));
        const d = len(to);
        return d < dg && Math.acos(Math.min(1, dot(to, toG) / (d * dg))) < rho + Math.asin(Math.min(1, o.r / d));
      };
      expect(SOLID_ROWS.filter(over).map((o) => o.id)).toEqual([]);
    }
  });
  it('keeps the giant past 20,000 and its mesh unbuilt at every park, a terminator in view', () => {
    for (const p of EDGES) {
      const d = len(sub(ARRIVAL_GIANT.at, at(p.ship)));
      expect(d).toBeGreaterThan(20000);
      expect(giantK(d, ARRIVAL_GIANT).mesh).toBe(0); // (its discs in the far layer: no draw call)
      const phase = (Math.acos(dot(ARRIVAL_GIANT.light, unit(sub(at(p.ship), ARRIVAL_GIANT.at)))) * 180) / Math.PI;
      expect(phase).toBeGreaterThanOrEqual(20);
      expect(phase).toBeLessThanOrEqual(100);
    }
  });
  it('never builds the giant at a baseline pose, and names the pictures it shows in', () => {
    for (const name of BASELINE) {
      const p = poseFor(name);
      for (const q of [p.at, p.eye].filter(Boolean)) expect(giantK(len(sub(ARRIVAL_GIANT.at, q)), ARRIVAL_GIANT).mesh, name).toBe(0);
    }
    expect(BASELINE.filter((name) => sees(poseFor(name)))).toEqual(SEEN);
  });
  it('spreads visitors: two seldom share a spot', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const got = Array.from({ length: 400 }, () => arrivalAt(rand));
    let close = 0;
    let pairs = 0;
    for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) {
      pairs++;
      if (len(sub(at(got[i].ship), at(got[j].ship))) < 2) close++;
    }
    expect(close / pairs).toBeLessThan(0.01);
    expect(got[0]).toMatchObject({ giant: ARRIVAL_ID });
    expect(ARRIVAL_ID).toBe('E:0,0:w4');
  });
  it('names where you are, and the giant as the generator does', () => {
    expect(ARRIVAL_WORDS.giant).toBe(ARRIVAL_GIANT.name);
    expect(ARRIVAL_WORDS.here).toContain('home system');
    expect(ARRIVAL_WORDS.here).toContain(ARRIVAL_GIANT.name);
    expect(ARRIVAL_WORDS.back('Hogwarts')).toBe('Back where you left off: Hogwarts');
    expect(ARRIVAL_WORDS.back(null)).toBe('Back where you left off');
  });
});
```

  In `ease.test.js`, a new `it`:

```js
  it('eases out as the site’s CSS does, from nought to one', () => {
    expect([easeOut(-1), easeOut(0), easeOut(0.5), easeOut(1), easeOut(2)]).toEqual([0, 0, 1 - 2 ** -5, 1, 1]);
  });
```

  (with `easeOut` added to the file's import line). In `places/weight.test.js`'s pure `it.each`, the line `'src/components/universe/arrival/parks.js',`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/arrival/parks.test.js src/lib/ease.test.js src/lib/words.test.js src/components/universe/places/weight.test.js`. Expected: FAIL (module not found; `easeOut` is not exported by `ease.js`; `parks.js` can't be read).
- [ ] **Step 3: Implement.**
  - Move `easeOut` (its body unchanged) and lend it on from the renderer, then point `flight.js` at `lib/ease.js`. `ease.js`'s header list gains its line.
  - `parks.js`'s header says:
    - the composition: the home system low in the open part, the giant above and behind it, both on the nose's line; the ship faces the sun and the stations, as `startAt` does
    - why it is in the Core: the owner's start at the site's own pages (the neighbourhoods design), where spec C had a fandom world
    - why the park is made for the open part: the scene centres its view there, so a park made for the bare canvas puts a phone's home system under its sheet
    - why the giant's place on screen isn't the park's to choose, and why on a phone held upright its middle is in the top sixth
    - why the ship sits 13° to 17° above the sun's middle as seen: the chase camera looks 12° down
  - If the frame test fails, tune `fill`, `low` and the giant's `size` within Task 1's rules (whole in the core's cube, its mesh never within 3,000 of the sun), never a bound. Say which in the commit.
  - If the sight test names a row, Task 1's `ARRIVAL_SIGHT` (`pad`, `widen`) is too thin for that park: widen it, re-run Task 1's test and say so in the commit.
- [ ] **Step 4: Run them and see them pass.** Same command. Expected: PASS, and in `weight.test.js` `parks.js` reaches no `three`. Write each screen's ranges in the README, measured from the test's own numbers, not copied from Global Constraints: the sun's share and middle, the stations' spread across, the giant's middle and share, `sep`, the park's distance from the sun, and the baseline pictures `SEEN` names. Then `node scripts/health.mjs --only boundary-breaks,cycles`, at Task 1's numbers.
- [ ] **Step 5: Commit.** `git commit -m "The arrival's park, made for the part of the screen the view is drawn in: the home system low in it, Tempest rising behind, on a phone as on a desktop"`. The body says that `easeOut` moved to `lib/ease.js` so `flight.js` reaches no three.js, that the arrival is in the Core because the owner's start is, and gives the two screens' ranges.

### Task 3: Where you were: `tp-universe-where`

**Files:**
- Create: `src/components/universe/arrival/where.js`, `src/components/universe/arrival/where.test.js`
- Modify: `src/lib/restart.js` and `src/lib/restart.test.js` (a new `it`; its three are unchanged)
- Modify: lane 3's `src/components/universe/places/weight.test.js`: `where.js` joins Task 1's pure `it.each`, as a new line, and a new `it.each` holds it off the generator

**Interfaces:**
- Consumes:
  - `lib/space/address.js`'s `SECTOR`, `sectorAt`, `sectorCentre` and `sectorKey`
  - lane 3's `canonicalPlace` and `isPlaceId` (`places/ids.js`, light: no generator behind it)
  - `isGoal`, `SOLIDS` and `SHIP` (`ship.js`; `SHIP.radius` 0.15), `MAW` (`maw.js`), `SECTORS` and `mapSectorOf` (`layout.js`)
  - `runtime/saves.js`'s `createSaves` (its `register`, `get` and `set`). `rt.saves` is `runtime/local.js`'s `localSaves()` (`runtime/index.js:99`), and writes the key as it is (`saves.js`'s `write`: `store.setItem(key, …)`), so "Start over"'s `removeItem('tp-universe-where')` forgets it.
  - in `weight.test.js` only: lane 3's `reach` and `GENERATOR`
- Produces:
  - **In `lib/restart.js`:**
    - `VISIT_KEYS` gains `'tp-universe-where', // where the ship was left on the map (universe/arrival/where.js)`, after `'tp-universe-ship'`
    - **`RESTARTING = 'tp:restart'`**: the window event `restartSite` sends before it forgets anything, so a page that saves as it goes (Task 6's first minute, on `pagehide`) can stop first. `restartSite` gains `window.dispatchEvent(new Event(RESTARTING));` as its first line (a listener that throws is reported, never thrown on).
    - The header says why: the reload fires `pagehide` after the keys are gone, and a save written then would resume the pilot out in the Expanse after the welcome, the crawl and the cockpit.
    - Lane 6b's known places (`tp-universe`, IndexedDB) are not a `localStorage` key, so `VISIT_KEYS` leaves them (finding 24).
  - **In `arrival/where.js`:**
  - **`WHERE`**, as in Global Constraints
  - **`Where = { sector: [sx, sy, sz], at: [x, y, z], heading, place: string | null, t }`**
    - `at` is from the sector's centre, rounded to hundredths.
    - `heading` is wrapped to (−π, π].
    - `place` is a hand-made goal's id (`isGoal`) or a canonical place id (`canonicalPlace`), else null.
    - `t` is the shared clock's seconds at the save: the scene's `state.spaceT` (lane 3's `spaceTime(Date.now())`, `Date.now() / 1000`, or 0 when held or under reduced motion). It is the clock the place was drawn at, so Task 6 can find where a moving place was then. It is never the page's `wall()`, which starts again on each page.
  - **`whereOf(ship, { place = null, t }) → Where | null`**: null for a missing or non-finite ship
  - **`readWhere(value) → Where | null`**. It gives null for:
    - anything that isn't a plain object
    - a `sector` that isn't three integers within ±`WHERE.sectors` (8,000)
    - an `at` that isn't three finite numbers within `SECTOR / 2 + 1000` of the centre
    - a non-finite `heading`

    A bad `place` becomes null and the rest is kept. Unknown keys are dropped. A non-finite `t` becomes 0.
  - **`shipOfWhere(where) → { x, y, z, heading }`**: the absolute position, in doubles
  - **`inTheWay({ x, y, z }, ...lists) → { id, at, r } | null`**: what a ship there would sit in. That is the Maw's row, within `MAW.reach + WHERE.maw` of it, or the first solid of `SOLIDS` or of any further list (each `[{ id, at, r }]`) with the ship within `WHERE.air × r + SHIP.radius` of its middle (in its air). Else null.
  - **`clearToResume(p, ...lists) → boolean`**: `inTheWay(p, ...lists) === null`. With no lists it knows the hand-made `SOLIDS` (the fandom worlds in their neighbourhoods among them) and the Maw. Task 6 passes the generated bodies (lane 2's `expanse.solids()`) and the stations (lane 3's `places.solids()`).
  - **`readSaved(saves) → Where | null`**: registers `{ key: WHERE.key, version: WHERE.version }` (idempotent: `register` only sets a map entry), then gives `readWhere(saves.get(WHERE.key))`. It never throws.
  - **`writeSaved(saves, where) → boolean`**: `saves.set(WHERE.key, where)` after the same `register`. False for a null `where`.
  - **`farFromHome(ship) → boolean`**: past `WHERE.far` from home in 3D, and not in the Rick and Morty pocket (`mapSectorOf(...) === 'rickmorty'` gives false; the pocket's way home is its portal)

- [ ] **Step 1: Write the failing tests:**

```js
import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { POSITIONS, SECTORS } from '../layout';
import { MAW } from '../maw';
import { parkFor } from '../nav';
import { byId } from '../universes';
import { WHERE, clearToResume, farFromHome, inTheWay, readSaved, readWhere, shipOfWhere, whereOf, writeSaved } from './where';

const store = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('where you were', () => {
  it('keeps the sector, where in it, the heading and the place, and gives the ship back', () => {
    const w = whereOf({ x: 125000.456, y: -70000, z: 3.2, heading: 7 }, { place: 'e:1,0,-1:3:2', t: 1.76e9 });
    expect(w).toEqual({ sector: [1, -1, 0], at: [5000.46, 50000, 3.2], heading: expect.closeTo(7 - 2 * Math.PI, 9), place: 'E:1,0,-1:3:2', t: 1.76e9 });
    const back = shipOfWhere(w);
    expect([back.x, back.y, back.z]).toEqual([expect.closeTo(125000.46, 6), -70000, expect.closeTo(3.2, 9)]);
    expect(back.heading).toBe(w.heading);
    const far = shipOfWhere(whereOf({ x: 9.6e6 + 0.37, y: 2, z: -3, heading: 0 }, { t: 0 }));
    expect(far.x).toBeCloseTo(9.6e6 + 0.37, 2);
    expect(whereOf({ x: NaN, y: 0, z: 0, heading: 0 }, { t: 0 })).toBeNull();
    expect(whereOf(null, { t: 0 })).toBeNull();
  });
  it('keeps a hand-made place, and drops one it can’t read', () => {
    expect(whereOf({ x: 0, y: 0, z: 0, heading: 0 }, { place: 'marvel', t: 1 }).place).toBe('marvel');
    expect(readWhere({ sector: [0, 0, 0], at: [1, 2, 3], heading: 0, place: 'nonsense', t: 1 })).toMatchObject({ at: [1, 2, 3], place: null });
  });
  it('reads nothing it can’t trust, and never throws', () => {
    for (const bad of [null, 'x', 7, [], {}, { sector: [1, 0], at: [0, 0, 0], heading: 0 }, { sector: [1e8, 0, 0], at: [0, 0, 0], heading: 0 }, { sector: [0, 0, WHERE.sectors + 1], at: [0, 0, 0], heading: 0 }, { sector: [0, 0, 0], at: [NaN, 0, 0], heading: 0 }, { sector: [0, 0, 0], at: [70000, 0, 0], heading: 0 }, { sector: [0, 0, 0], at: [0, 0, 0], heading: 'n' }]) {
      expect(readWhere(bad), JSON.stringify(bad)).toBeNull();
    }
    // (the furthest sector lane 2 pins drawing for: 8,000 × 120,000 = 9.6e8, inside its 10^9)
    expect(readWhere({ sector: [-WHERE.sectors, 0, WHERE.sectors], at: [0, 0, 0], heading: 0 })).not.toBeNull();
  });
  it('lasts between visits through rt.saves, whoever reads it first, and survives a broken store', () => {
    const local = store();
    const w = whereOf({ x: 10, y: 20, z: 30, heading: 1 }, { place: null, t: 5 });
    expect(writeSaved(createSaves({ local }), w)).toBe(true);
    expect(JSON.parse(local.m.get(WHERE.key))).toEqual({ v: 1, data: w });
    expect(readSaved(createSaves({ local }))).toEqual(w); // (a fresh page, the flat map's, reading first)
    local.m.set(WHERE.key, JSON.stringify(w)); // (an unwrapped value, written by hand)
    expect(readSaved(createSaves({ local }))).toEqual(w);
    local.m.set(WHERE.key, '{oops');
    expect(readSaved(createSaves({ local }))).toBeNull();
    const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); }, removeItem() {} };
    expect(readSaved(createSaves({ local: broken }))).toBeNull();
    expect(() => writeSaved(createSaves({ local: broken }), w)).not.toThrow();
    expect(writeSaved(createSaves({ local }), null)).toBe(false);
  });
  it('resumes only where it’s safe: never in the Maw’s pull or a planet’s air', () => {
    const k = parkFor('marvel', [0, 0]);
    expect(clearToResume(k)).toBe(true);
    const [x, y, z] = POSITIONS.marvel; // (out in Hero Reach since the neighbourhoods)
    expect(clearToResume({ x: x + byId('marvel').size * 1.1, y, z })).toBe(false);
    expect(clearToResume({ x: MAW.at[0] + MAW.reach, y: MAW.at[1], z: MAW.at[2] })).toBe(false);
    expect(clearToResume({ x: 0, y: 50000, z: 0 })).toBe(true);
    // (a generated body that has come round onto the spot: only a list passed in knows it)
    const body = { id: 'E:1,0:3:2', at: [130000, 0, 0], r: 40 };
    const on = { x: 130000 + 45, y: 0, z: 0 };
    expect(clearToResume(on)).toBe(true);
    expect(inTheWay(on, [], [body])).toBe(body);
    expect(clearToResume(on, [body])).toBe(false);
    expect(clearToResume({ x: 130000 + 60, y: 0, z: 0 }, [body])).toBe(true);
    expect(inTheWay({ x: x + byId('marvel').size * 1.1, y, z })?.id).toBe('marvel');
  });
  it('says when the ship is far enough from home to offer the way back', () => {
    expect(farFromHome({ x: 0, y: 0, z: 0 })).toBe(false);
    expect(farFromHome({ x: 0, y: 50000, z: 0 })).toBe(false);
    expect(farFromHome({ x: 60000, y: 0, z: 0 })).toBe(true);
    expect(farFromHome({ x: 9.6e6, y: 0, z: 0 })).toBe(true);
    const [mx, my, mz] = POSITIONS.marvel;
    expect(farFromHome({ x: mx, y: my, z: mz })).toBe(true); // (every world is out in its neighbourhood)
    const o = SECTORS.rickmorty.origin;
    expect(farFromHome({ x: o[0], y: o[1], z: o[2] })).toBe(false);
  });
});
```

  In `src/lib/restart.test.js`, a new `it` in its `describe`, with `RESTARTING` and `restartSite` added to the import line and `vi` to vitest's:

```js
  it('forgets where the ship was left, and says it is starting over before it forgets anything', () => {
    const s = storage({ 'tp-universe-where': '{"v":1,"data":{}}', 'tp-universe-ship': '"cruiser"', 'tp-achievements': '["konami"]' });
    forgetVisit(s);
    expect(s.keys()).toEqual(['tp-achievements']);
    expect(VISIT_KEYS).toContain('tp-universe-where');
    const log = [];
    const local = { removeItem: (k) => log.push(`forget ${k}`) };
    vi.stubGlobal('window', {
      localStorage: local,
      dispatchEvent: (e) => log.push(`said ${e.type}`),
      history: { replaceState: () => log.push('home') },
      location: { pathname: '/', search: '', reload: () => log.push('reload') },
    });
    vi.stubGlobal('document', { documentElement: { dataset: {} } });
    try {
      restartSite();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(RESTARTING).toBe('tp:restart');
    expect(log[0]).toBe('said tp:restart');
    expect(log).toContain('forget tp-universe-where');
    expect(log.at(-1)).toBe('reload');
  });
```

  In `places/weight.test.js`: the line `'src/components/universe/arrival/where.js',` in Task 1's pure `it.each`, and a new `describe`:

```js
describe('the saved position reaches no generator, so the pages that read it load none', () => {
  // (lane 4c: the flat map and the nav map's Home read where the ship was left. Not lane 3's it.each above,
  // which also holds that each entry reaches nav.js: where.js doesn't)
  it.each([
    'src/components/universe/arrival/where.js',
  ])('%s reaches none of it', async (entry) => {
    expect((await reach(entry)).filter((f) => GENERATOR.test(f))).toEqual([]);
  });
});
```

- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/arrival/where.test.js src/lib/restart.test.js src/components/universe/places/weight.test.js`. Expected: FAIL (module not found; `RESTARTING` isn't exported; `where.js` can't be read). `restart.test.js`'s three old `it`s pass.
- [ ] **Step 3: Implement.** `where.js`'s header says:
  - what's kept and why only that (spec G: seeds and deltas only)
  - why a place and the shared clock's `t` are kept beside the position: a generated planet or moon goes on round its orbit while you're away, so the resume finds where it was at `t` and puts the pilot back at the same offset from where it is now (Task 6). A place that stays put needs neither, and is never moved.
  - why the sector is bounded at 8,000: past that, nothing of lane 2's pins the drawing
  - that the scene writes and the flat map only reads, and that "Start over" forgets it (`lib/restart.js`)
- [ ] **Step 4: Run them and see them pass.** Same command, then `node scripts/health.mjs --only boundary-breaks,cycles`. Expected: PASS: `where.js` reaches no generator file and no `three` or `react`, `restart.test.js`'s four `it`s pass, and the two numbers are Task 1's.
- [ ] **Step 5: Commit.** `git commit -m "Where you were, kept between visits: the sector, the place in it, the heading and where you were at, read only where it's safe, and forgotten when you start over"`. The body says why `t` is on the shared clock, why the sector stops at 8,000, and why `restartSite` says it is starting over before it forgets.

### Task 4: Where a new ship starts

**Files:**
- Create: `src/components/universe/arrival/start.js`, `src/components/universe/arrival/start.test.js`
- Modify: lane 3's `src/components/universe/places/weight.test.js`: `start.js` joins Task 1's pure `it.each`, as a new line

**Interfaces:**
- Consumes: Task 2's `arrivalAt` and `View`; Task 3's `shipOfWhere` and `clearToResume`; `ship.js`'s `startAt` and `isGoal`; `nav.js`'s `parkFor` (`parkFor(id, from, { park })`: a hand-made goal needs no lookup); `MAW` (`maw.js`); lane 3's `isPlaceId` (`places/ids.js`).
- Produces: **`startPlan({ sel, link, saved, shared, view, rand = Math.random, places }) → Plan`**, pure. `view` is Task 2's `View`, the canvas and its open part at the spawn (or none yet: Task 2 parks as for `ARRIVAL_FRAME`). `places` is `{ park(id, from) → Park | null, missing(id) → boolean }` (lane 3's `scenePlaces`; a fake in the test). The rules, in order:

  | When | `kind` | `ship` | also |
  |---|---|---|---|
  | `sel` (the page's pick) | `'sel'` | `startAt(rand)`, what today passes: `spawn` parks at the pick when it's a planet and ignores this | |
  | `link`, not the Maw, a hand-made goal | `'link'` | `parkFor(link, [0, 0])` | |
  | `link`, a place id (lane 3's links, lane 5b's take-off back) | `'link'` | `places.park(link, [0, 0]) ?? startAt(rand)` | `travel: places.missing(link)`, lane 3's jump once its sector lands |
  | `link` the Maw, or any other link | `'link'` | `startAt(rand)`, as today | |
  | `saved` and `shared` | `'resume'` | `shipOfWhere(saved)` when `clearToResume` (the hand-made `SOLIDS` and the Maw: nothing generated is known yet), else `parkFor(saved.place, …)` for a hand-made place | `saved`, `place: saved.place`, and `settle: isPlaceId(saved.place)` (Task 6 settles a generated place once its sector is at hand) |
  | `shared` | `'arrival'` | `arrivalAt(rand, view).ship` | `arrival` (Task 2's object) |
  | otherwise (a pocket universe) | `'fallback'` | `startAt(rand)` | |

  - A saved position that isn't clear, with no hand-made place to fall back on, goes on to the arrival.
  - `Park` and `Start` are `{ x, y, z, heading }`, the shape `spawn(id, start)` takes.
  - `Plan` is `{ kind, ship, place?, settle?, saved?, travel?, arrival? }`, with each optional field only on the rows above that name it.
  - The arrival and `startAt` both start in the Core today (`STARTS` is the one row `'sun'`); `startAt` stays exactly as it is, the fallback.

- [ ] **Step 1: Write the failing tests** in `start.test.js`, with a fake `places` whose `park` and `missing` answer from a table:
  - A pick wins over a link, a save and the arrival: `kind: 'sel'`, its `ship` `startAt`'s for the same `rand` stream, and the save isn't read.
  - `link: 'aurelia'` gives `parkFor('aurelia', [0, 0])` with a save present. `link: 'maw'` gives `startAt`'s answer for the same `rand`.
  - `link: 'E:1,0:3'`:
    - with `park` answering, it is that park and `travel: false`
    - with `park` null and `missing` true, it is `startAt`'s answer and `travel: true`
    - with a save present too (lane 5b's take-off back to `/universe/E:…`): the link, never the save
  - A clear save resumes at `shipOfWhere`'s position, even with an arrival to be had, and the plan carries `saved` as read. With `place: 'E:1,0:3'` it has `settle: true`; with `place: 'marvel'` it has `settle: false`.
  - A save inside Marvel's air with `place: 'marvel'` resumes at `parkFor('marvel', …)`. One in the Maw's pull with no place gives `'arrival'`.
  - No save in the shared universe gives `'arrival'`, its ship within 1 of `arrivalAt(rand, view)`'s for the same `rand` stream and view, at Task 2's `phone` view and with no view (`ARRIVAL_FRAME`'s); the two parks differ. In a pocket (`shared: false`), it gives `'fallback'`, and a save there is never read (`saved` passed but `shared: false` gives `'fallback'`).
  - Every `ship` it gives has finite `x`, `y`, `z` and `heading`.
  - In `places/weight.test.js`'s pure `it.each`, the line `'src/components/universe/arrival/start.js',`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/arrival/start.test.js src/components/universe/places/weight.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and see them pass.** Same command, then `npx vitest run src/components/universe/ship.test.js` and `node scripts/health.mjs --only boundary-breaks,cycles`. Expected: PASS, with `ship.test.js` unchanged, `start.js` reaching no `three` or `react`, and the two numbers Task 1's.
- [ ] **Step 5: Commit.** `git commit -m "Where a new ship starts: a link or a pick, then where you left off, then the arrival, then the home system's edge as before"`

---

## PR 4c.2: The first minute, wired

(After lane 6b, which came onto the branch in `4f88ff3b6`. Each task's quoted lines were checked against lane 6b's code on 2026-11-30, the second pass: it moved `where()` out of `scene.js` into `whereNow.js` (`createWhere`), made `createSceneChart` the line above `createScenePlaces` (`scene.js:799-800`), added the holder's line to `NavMap.jsx`'s status (`:366`) and `chart`, `look` and `fetchPlace` to the page's map handle (`Universe.jsx:671-673`), drew every traffic group on the chart (`traffic.js`'s `chart`), and added the endless check's `map` column (`onChart`, in `step()` and `leg()`) and `map` step through `scripts/lib/endless-map.mjs`. The lines below are `4f88ff3b6`'s.)

### Task 5: Traffic crossing the arrival

**Files:**
- Modify: `src/components/universe/arrival/parks.js`, `parks.test.js` (`arrivalLane`)
- Modify: lane 4b's `src/components/universe/traffic.js` (`cross` beside `convoy`, `traffic.js:623`; `progress` and `end` beside `groups`, `:705`, and lane 6b's `chart` getter, `:711`), `src/components/universe/traffic.test.js` (a new `describe`). Lane 6b's `traffic.chart.test.js` is run beside them and isn't changed.

**Interfaces:**
- Consumes: `lanes.js`'s `clearance(pts, solids = SOLIDS)`; Task 2's `arrivalPark`, `View`, `ARRIVAL_FRAME` and `arrivalShot`'s camera; `ship.js`'s `PACE` (in the test); `sides.js`'s `SIDES` and `sideFor`.
- Produces:
  - **`arrivalLane(park, view = ARRIVAL_FRAME) → [p0, p1, p2] | null`**, in `parks.js`. `park` is Task 2's object, and `view` the one it was made for.
    - The middle point `q` is on the line to the sun at `lane.at × dist`, raised by `lane.lift × r × lane.at`, so it passes in front of the home system's upper half, outside the stations' ring.
    - `p0` and `p2` are `q` moved along the camera's right (level) to where they project `lane.span` times the open part's half-width off its middle, one each side. With `z` the depth of `q`, that is `lane.span × (rect.w / h) × tan(FOV / 2) × z` each way.
    - `p1 = (p0 + p2) / 2`, pushed 10 along the nose.
    - It is null when `clearance(pts) ≤ 2` against `SOLIDS` (the sun and the six stations among them).
  - **`traffic.cross(pts, { kinds = null, speed, event = 'arrival' } = {}) → group id | null`**, a column on the given lane, at `speed` units a second as given, as `escort(path, speed)` takes it. The first minute passes `ARRIVAL_VIEW.lane.speed × PACE` (3.6), so `traffic.js` imports nothing of the arrival's.
    - With no `kinds`, it flies three of the crew's side's `civil` and its `convoy.escort` in the middle, as `convoy` picks them.
    - With no side (no crew yet, or a ship of no side), four of every side's `civil` ships, drawn as `convoy` draws (`Object.values(SIDES).flatMap((s) => s.civil)`), with no escort. So it never waits on the crew.
    - It takes a slot past `MAX` (`traffic.js:221`), as lane 4b's convoy does: `convoy` calls the file's `spawn` (`:281`) with no `MAX` test, which only the everyday traffic's spawns make (`:456-457`).
    - It is null only for no `pts`.
    - Its group is listed by `traffic.groups` with `event: 'arrival'`, and drawn on the nav map's chart like any group: lane 6b's `chart` getter (`traffic.js:711`, each live group by its lead) is what `whereNow.js` hands the nav map as `traffic`, so the crossing is on the chart with no code of this lane's.
  - **`traffic.progress(id) → number | null`**: the live group's `t`, 0 to 1 along its lane, or null when no group with that id flies (ended, run its course, or cleared by `setCrew`). It reads one group, not `groups`, which maps every group's ships each call.
  - **`traffic.end(id) → boolean`**: ends the live group with that id, through the file's own `end(g)` (`traffic.js:406`, which `clear()` (`:691`), `setCrew` (`:429-440`) and `dispose()` loop over), so its members go back to the pool and its slot is freed. False for an id that isn't flying. Task 6 ends the crossing with it at a held pose, and leaves every other group as it was.

- [ ] **Step 1: Write the failing tests.**
  - In `parks.test.js`, a new `it`, for every view of `VIEWS` and every park of `edges(view)`, with `arrivalLane(park, view)`:
    - the lane is not null
    - `q` projects inside the sun's disc or above it within the stations' ring as seen, within 0.6 of the sun's radius of its middle across
    - `p0` and `p2` project off the open part's sides, past them by 0.03 of its width or more
    - `q`'s depth is under `dist`
    - the lane is 40 to 160 long, so at `ARRIVAL_VIEW.lane.speed × PACE` it crosses in 10 to 45 s
  - In `traffic.test.js`, a new `describe('a column across the arrival')`, with the file's own `fakeFleet()` and seeded `Math.random`, and a level lane `pts` 100 long:
    - `cross(pts, { speed: 3.6 })` with the Star Wars crew spawns one group on `pts`, with `event: 'arrival'`, four members and its escort in the middle, at 3.6, even with `MAX` groups already flying
    - with no crew it spawns four of every side's `civil` kinds (each member's kind is one of them) and no escort, and gives its id
    - `cross(null)` gives null and spawns nothing
    - `progress(id)` is 0 at the spawn, grows over updates, and is null once the group has ended; it is null for an unknown id
    - `setCrew` to another side clears it: `progress(id)` is then null
    - `end(id)` of the crossing's group gives true and drops it from `groups`, leaving a convoy flying beside it in `groups` as it was; a second `end(id)` and an unknown id give false
    - while it flies its lead is in `traffic.chart` under its id (lane 6b's getter), and once `end(id)` has ended it, it isn't
    - the existing `describe`s (lane 4b's convoy, the convoy between ports, the pulled, the life here; lane 6b's `traffic.chart.test.js`) are unchanged
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/arrival/parks.test.js src/components/universe/traffic.test.js src/components/universe/traffic.pulled.test.js src/components/universe/traffic.chart.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** `traffic.js`'s header's interface line (`:40-45`) gains `cross(pts, { kinds, speed, event })`, `progress(id)` and `end(id)`. `traffic.js` is 729 lines at `4f88ff3b6`: if the three push it past 800, the column's picking moves to `trafficKit.js` (406 lines) beside its kin. Say its `wc -l` before and after.
- [ ] **Step 4: Run them and see them pass.** Same command. Expected: PASS, every existing traffic test unchanged. Write the lane's length range and its crossing time in the README, and the column's ships' length in px at a desktop and a phone (from `arrivalShot`'s camera and `traffic.js`'s `TYPES` sizes).
- [ ] **Step 5: Commit.** `git commit -m "A column of traffic crosses in front of the home system at the arrival, on a lane laid across the open part of the view, whoever the crew, and can be followed and ended on its own"`

### Task 6: The scene's first minute, and its saves

**Files:**
- Create: `src/components/universe/arrival/firstMinute.js`, `src/components/universe/arrival/firstMinute.test.js`
- Modify: `src/components/universe/arrival/parks.js` and `parks.test.js` (Task 2's): `arrivalAt`'s object gains its two draws, `turn` and `near`, beside `arrivalPark`'s fields and `giant`, so the first minute can make the same park again for the measured canvas (below); a new `it` holds that `arrivalPark({ turn, near, view })` is its park to 1e-12. Its header's `arrivalAt` line says so.
- Modify `src/components/universe/scene.js` (6,248 lines at `4f88ff3b6`: lane 6b's Task 7 took `where()` out to `whereNow.js`, and its Task 8 put the chart's wiring in, three lines for three), in place. Each change says its lines:
  - **The imports.** `import { createFirstMinute } from './arrival/firstMinute';` (+1).
    - `startAt` and `isGoal` leave the `./ship` import line (`:133`), which stays for its other names: the spawn is their only reader (0). `parkFor` stays on `./nav`'s line (`:148`), read at `:4032`.
    - `import { takeArrival } from '../../lib/arrival';` (`:100`) goes whole: `takeArrive` (`:739`) is its only reader (−1). If a lane before this one gave it another reader, the line stays and the count says so; lint's `no-unused-vars` decides.
  - **The cockpit's portal arrival moves out** (−21, +1):
    - the comment, `let arriving` and `takeArrive` (`:734-743`, 10 lines)
    - `window.addEventListener('tp:arrive', takeArrive);` and `takeArrive();` (`:5457-5458`), and the removal (`:6167`)
    - in `fly()`, the block from `// out of the cockpit through Rick's portal` to its closing brace (`:4140-4147`, 8 lines), which becomes `if (first.portalDue(state)) gunThrough();` (+1)
  - **Created.** `const first = createFirstMinute({ … })` (+1), its deps on one line, on the line after the last of its values to be made: lane 4b's `const events = createSceneEvents(…)` (`:1265`), which comes after lane 6b's `const charted = createSceneChart(…)` (`:799`, the line above `createScenePlaces`, `:800`) and `traffic` (`:1010`).
    - That is above `const size` (`:1322`), `const state` (`:1323`), `emit` (`:1877`) and `const wall` (`:1924`), each a `const` in its temporal dead zone while the line runs. So every dep made below the line is a thunk, and **making it calls none of its thunks**: it reads `takeArrival` (lib/arrival.js's own) and adds its own listeners, nothing more.
    - Calling `wall()` there would throw a `ReferenceError` and the universe scene wouldn't build. That happens whenever `tp-arrive-sector` is fresh, which is the cockpit's launch of Rick's cruiser through his portal (finding 25).
    - `emit` is made below the line and calls `first.heard`, so nothing emits before `first` exists. (Lane 3's places emit through `(e) => { charted.heard(e); emit(e); }`, `:800`, so `first.heard` hears their `'arrive'` and `'dock'` too.)
  - **The spawn** (`if (!state.ship) {` at `:2335`, with lane 3's start expression and its `places.missing` line, and lane 4b's `if (!props.startAt) events.arrive();`). It becomes:

    ```js
    if (!state.ship) {
      state.ship = spawn(state.sel, first.start({ sel: state.sel, link: props.startAt }));
      camQOn = false;
      state.at = state.sel && orbiting(state.ship, null) === state.sel ? state.sel : null;
      state.yaw = -state.ship.heading;
      first.started(state.ship);
    }
    ```

    The four comment lines, lane 3's `travel` line and lane 4b's `arrive` line go into `firstMinute.js`, and `first.started` comes in: 12 lines (`:2335-2346`) become 7 (−5). The view is the first minute's own `view()` dep (below), read by `start` at the spawn.
  - **Every frame.** In `render()`, on the line after lane 3's `places.update(…)` (`:5153`): `first.update(dt, state);` (+1).
  - **Heard.** In `emit` (`:1877`), first line: `first.heard(e);` (+1).
  - **The first frame's camera.** `if (!state.cam && !state.sel && !reduced && state.overview) {` (`:4965`) gains `&& !first.straightIn()` (0). A resume starts straight in behind the ship, as a pick does: from 9.6 million out the 1.8 s swoop from the home overview would cross the universe in a blur. The arrival keeps today's swoop: it is the home system, which the overview frames. A wonder's or a place's link keeps it too.
  - **Gone.** In `dispose()` (`:6144`), after `disposed = true;` (`:6145`): `first.dispose();` (+1). It saves first.
  - **Dev hooks.** `__universeDebug` (`:5735`) gains `first: first.debug,` on its line, beside lane 6b's `charted: charted.debug` (0). `__universe()` (`:5747`) gains `start: first.debug.plan()?.kind ?? null,` beside lane 3's `place:` (`:5748`) (+1).

  That is +7 (the import, the creation, the portal's line, `update`, `heard`, `dispose` and `start`) and −27 (21 of the portal arrival, 1 of the `takeArrival` import, 5 of the spawn): −20 in all, 6,248 to 6,228 by `wc -l`. `holdPose` (`:5682`) isn't touched: the first minute reads `state.held` itself.
  - Lane 4b's hand-on ("any code that moves the ship away at once calls `events.clear()`") doesn't reach here: the spawn moves no ship that was flying, the park made again for the measured canvas moves it before the first frame is shown, and a settle moves it a few hundred units at most, inside the place it was at.
- Create: `scripts/lib/endless-first.mjs`, with `portalStep({ freshPage, quiet, base, quality, fail, shots })` (Step 5). Modify: `scripts/universe-endless-check.mjs` (745 lines at `4f88ff3b6`): one import, `if (runs('portal')) await portalStep({ freshPage, quiet, base, quality: QUALITY, fail, shots: SHOTS });` after lane 3's `terminal` (`:730`), a page of its own as `terminal`'s is (`dive` brings the route's page back after, `inSpace`), and `read()`'s return (`:176`) gains `start: window.__universe().start ?? null`, so every row prints the plan's kind on the line it had (+2 lines in all: the import and the step's).

**Interfaces:**
- Consumes:
  - Tasks 2–5 (`View`, `arrivalPark` and `arrivalLane` from Tasks 2 and 5, and `arrivalAt`'s `turn` and `near` from this task; `inTheWay` and `clearToResume` from Task 3; `startPlan` from Task 4; `traffic.cross`, `traffic.progress` and `traffic.end` from Task 5)
  - Task 3's `RESTARTING` (`lib/restart.js`), and `ship.js`'s `PACE`
  - `nav.js`'s `destinationById`, for a hand-made place's name
  - lane 3's `places` (`park`, `find`, `fetch`, `missing`, `here`, `resolve`, `solids`) and its light `atTime` and `isPlaceId` (`places/ids.js`)
  - `lib/space/address.js`'s `parseSpaceId`
  - lane 2's `expanse.solids()`: the built generated bodies, `[{ id, at, r }]`, one array reused every frame (`expanse/scene/expanse.js:362`)
  - lane 4b's `events.arrive()` (`events/sceneEvents.js:399`)
  - lane 5b's `{ type: 'land', what: 'hand', id }`, emitted as the dive hands over to `/fly` (`landing/sceneLanding.js:371`; `'turned'` `:264`, `'cancel'` `:400`)
  - lane 6b's `createSceneChart(…)` (`scene.js:799`): `{ ready, heard(e), named(ids), rows(q), debug, dispose() }`. Its `named(ids)` takes a place's canonical id, skips one known already, resolves it through `places()?.resolve` (which never builds), and adds it as `'named'` when `knowable` (`charted/known.js`: a card's chart priority of `KNOWN.least`, 20, or more for a thing or a list row; a gargantuan's is 80), its system with it. Its `heard(e)` records a place arrived or docked at as `'visited'`, through `canonicalPlace`, so the hand-made home system the arrival parks by is never in the table: lane 6b's hand-on "an arrival marks its world visited" has nothing to mark here, and only Tempest is marked, named.
  - `lib/arrival.js`'s `takeArrival` (`FRESH` 20 s)
  - `MAX_DT`'s scene clock (`state.clock`), lane 3's shared clock (`state.spaceT`) and `wall()`
- Produces: **`createFirstMinute(deps) → FirstMinute`**.
  - `deps`:
    - values, each made above the creation line and never reassigned: `saves` (`ctx.rt.saves`), `shared` (`universe === UNIVERSE`), `places`, `traffic` (null under reduced motion), `events`, `charted`
    - thunks, each declared below the creation line or reassigned, and none called while it's made:
      - `note(text, seconds)`: the scene's `state.note` with `wall()`
      - `invalidate()`: `ctx.invalidate()`, as today's `takeArrive` asks for a frame when the flash's sector comes in
      - `travel(id, drive)`
      - `bodies()`: `expanse.solids()`
      - `onFoot()`, `frozen()` (`props.frozen`)
      - `here()`: `places.here()?.id ?? null`
      - `shown()`: `canvas.parentElement?.dataset.gl === 'on'`. `canvas` is `create(canvas, ctx)`'s own, the renderer's `domElement`. Its host is the box `runtime/useWorld.js` marks `'on'` at the world's first frame drawn and shown; until then the runtime holds the canvas at opacity 0 behind the loading veil (`universe-check.mjs` waits on the same thing).
      - `wall()`: the page's clock, for the cadence, the line and the portal's 12 s
      - `now()`: `state.spaceT`, the shared clock a save's `t` is on (Task 3)
      - `view()`: `{ w: size.w, h: size.h, rect: state.rectTo ?? state.rect }`, Task 2's `View`: the canvas and the open part `measure` (`scene.js:1446`) has it easing to. It is 1 × 1, `cover({ w: 1, h: 1 })`, until the runtime's first `resize` (`:5929`) measures the canvas, which Task 2 parks as `ARRIVAL_FRAME`. Called first by `start`, at the spawn.
    - optional, for the test: `rand = Math.random`, `win = window`, `doc = document`, and `takeArrival = takeArrival` (`lib/arrival.js` reads the global `window.sessionStorage`, so a Node test passes its own rather than mocking the module)

    ```
    FirstMinute = {
      start({ sel, link }) → Start | undefined,   // spawn's second argument: Task 4's plan's ship
      started(ship),                              // after the spawn: the plan's follow-ups
      update(dt, state),                          // every frame
      heard(e),                                   // every event the scene emits
      straightIn() → boolean,                     // the camera starts behind the ship, no swoop from the overview
      portalDue(state) → boolean,                 // the cockpit's portal arrival, once, for the cruiser
      save(reason) → boolean,                     // write now, if every guard lets it
      debug: { plan(), arrival(), saved(), lane(), line(), offset(), save(reason) },
      dispose(),
    }
    ```

    - `debug.plan()` is Task 4's `Plan` with `settled` added, or null before the spawn. `settled` is null until a resume by a generated place has resolved it, then:
      - `'kept'`: the place stays put, and the ship wasn't moved
      - `'moved'`: a planet, a moon or a moving thing, and the ship was moved with it
      - `'parked'`: a generated body was in the way, and the ship was parked off it

      A resume by a hand-made place, or none, keeps `settled: null`.
    - `arrival()` is Task 2's object (with this task's `turn` and `near`) or null: the park made at the spawn, then the one made again for the measured canvas.
    - `saved()` is `readSaved(saves)`.
    - `lane()` is the crossing group's id while it flies (`traffic.progress(id) !== null`), else null.
    - `line()` is `{ text, from, until }` on `wall()`'s clock once the line has been noted, else null.
    - `offset()` is the ship less the current place's position now (`atTime(places.resolve(id), now())`, or the hand-made place's `at`), or null with no place or one not at hand. Task 10's `resume` compares it across a reload.

  - **`start`:** reads `readSaved(saves)` (only when `shared`) and `view()`, and gives `startPlan({ sel, link, saved, shared, view: view(), rand, places })`'s `ship`. It keeps the view for the crossing's lane: the park was made for it.
    - For a resumed generated place, it also asks `places.fetch(place)` straight away (one worker build), so the sector is at hand soon.
    - **The spawn comes before the canvas is measured** (assumption 21, checked at `4f88ff3b6`: false). A page that knows its ship as it loads, the usual first visit with a ship and every check's, spawns as the scene is made (`setShip(props.ship ?? null)`, `scene.js:5631`), before the runtime's first `resize`. So `view()` is 1 × 1 there and the park is `ARRIVAL_FRAME`'s, a desktop's, wherever the visitor is; `update` makes it again for the measured view (below). A ship picked after the page is up spawns with the canvas measured.
  - **`started`:**
    - `link` with `travel`: `travel(link, 'hyper')` (lane 3's line)
    - no link: `events.arrive()` (lane 4b's line), for a resume and the arrival alike
    - `'arrival'`, unless a portal arrival is pending (`portalDue` below):
      - the giant's naming armed (below)
      - the crossing armed for `FIRST.cross` s of the scene's clock on
      - the line armed
  - **`update`:**
    - **The arrival made for the measured canvas, once.** On the first update whose `view()` is measured (`w` and `h` 2 or more, as Task 2 reads a view), for an `'arrival'` plan made from an unmeasured one, unless `state.flown`, `state.held` or a portal arrival is pending, and while the ship is within 1 of the park it was given: `park = arrivalPark({ turn, near, view: view() })` with the plan's own `turn` and `near`, `state.ship = { ...state.ship, ...park.ship }` and `state.yaw = -park.ship.heading`; `debug.arrival()` is then that park, and the crossing's lane is laid for that view. The first update comes after the runtime's `resize` and before the first frame is shown, so the visitor never sees the desktop's park on a phone. A plan made from a measured view, a resume, a link and a pick are never moved by it.
    - **The line.** On the first update with `shown()` true: `note(ARRIVAL_WORDS.here, FIRST.line)`, or for a resume `note(ARRIVAL_WORDS.back(name), FIRST.line)`, `name` the place's (`destinationById(place)?.name` for a hand-made one, `places.resolve(place)?.name` for a generated one, else none). Once. `debug.line()` is then `{ text, from: wall(), until: wall() + FIRST.line }`. Not for a link, a pick or the portal.
    - **The giant named.** For an arrival, each update until `places.resolve(ARRIVAL_ID)` answers: then `charted.named([ARRIVAL_ID])`, once. `named` resolves through `places()?.resolve` (`charted/sceneChart.js`'s `named`), which never builds, so a call before `E:0,0` is at hand would do nothing; and a gargantuan's card ranks it 80 (`things/cards.js`'s `giant`), past `KNOWN.least` (20), so it is knowable by name. Lane 3's tags don't name it on their own: a place by the nose is tagged only within 45,000 ship-lengths, about 11,700 units (`scenePlaces.js`'s `TAG_FAR`), and Tempest is 54,000 off. The tries stop after `FIRST.name` s of the scene's clock past the spawn; a miss costs one `Map` lookup.
    - **The crossing.** From `FIRST.cross` to `FIRST.crossBy` s of the scene's clock past the spawn, at most once an update: when none of it flies (`lane` null, or `traffic.progress(lane)` null) and it hasn't yet been seen halfway across, `lane = traffic?.cross(arrivalLane(park, view), { speed: ARRIVAL_VIEW.lane.speed * PACE }) ?? null`, `park` and `view` the arrival's as they are then.
      - So a crossing that a change of crew took away (`setCrew` clears every group, `traffic.js:429-440`) is asked for again. One that has passed in front of the home system (`traffic.progress(lane) ≥ 0.5`, seen on any update) is done, and its end isn't followed by another.
      - `cross` no longer waits on the crew (Task 5), so a ship with no side still gets its column.
      - None, then or later, if `state.held` (a pose is held), if the stick was taken first (`state.flown`), if the ship has moved over 200 from the park, or if a portal arrival is pending.
    - **A held pose.** While `state.held`, if the crossing's group still flies (`traffic.progress(lane) !== null`), `traffic.end(lane)`, once. No crossing starts after. `state.held` is never cleared, so a held page never has one again.
    - **The resume's settle.** For a generated place (`settle`), before `WHERE.settle` s of the scene's clock and while `!state.flown`:
      1. **The shift, once.** When `d = places.find(place)` first answers: if the place moves, `shift = atTime(d, now()) − atTime(d, saved.t)` is added to the ship's `x`, `y` and `z`, heading kept, and `settled` is `'moved'`. Else the ship isn't touched, and `settled` is `'kept'`.
         - A place moves when its id has a planet part (`parseSpaceId(place).planet !== undefined`, a planet or a moon) or its row carries a `move` (lane 4a's comets).
         - A system, a station or a fixed thing never moves the ship. That is the case lane 3's `here()` gives most often: a pilot between the planets is in the system's zone, which reaches out to the park ring past the planets' bands. Parking them at `places.park(system)` would take them back out to that ring.
         - A place its sector, once at hand, doesn't hold (`find` null and `!places.missing(place)`) leaves the ship where it is, `'kept'`.
      2. **What's in the way, every update of the window.** `const hit = inTheWay(ship, bodies(), places.solids())`. A generated `hit` (`isPlaceId(hit.id)`): `state.ship = { ...state.ship, ...places.park(hit.id, [x, z]) }`, once, and `settled` is `'parked'`. `startPlan` could only see the hand-made `SOLIDS`; a planet or a moon that has come round onto the saved spot is known here from the frame its system is built.

      After the window, or once flown, nothing more. A parked ship that a body reaches meanwhile is pushed to its surface by `ship.js`'s `step`, with no crash at no speed, and is then parked off by step 2.
    - **The cadence.** Not while any guard holds:
      - `state.held`, `state.dive` (set by lane 5b's landing from the dive's start), `onFoot()`, `state.crash`, `state.jump` or `frozen()`
      - `!clearToResume(ship, bodies(), places.solids())`

      Then it writes `whereOf(ship, { place: here() ?? state.at, t: now() })` when `here() ?? state.at` differs from the last write's place, or when `WHERE.every` s of `wall()` have passed since it and the ship has moved `WHERE.moved` or more.
    - It keeps the last ship that passed every guard (`lastShip`) for the dive's write.
  - **`heard`.** A write an event asks for skips the cadence's time and distance, never its guards:
    - `{ type: 'land', what: 'hand', id }` (lane 5b's hand-off to the flight): writes `whereOf(lastShip, { place: id, t: now() })` at once. It is the one write from `lastShip`: by then `state.dive` is set and the ship is in the air, so the ship as it is can't pass. `'turned'` and `'cancel'` write nothing.
    - `{ type: 'place', what: 'arrive' | 'dock' }` (lane 3): writes the ship as it is at once, if every guard passes, else nothing. A ship docked inside a station's air is not written.
  - **The page going.** It listens itself (removed in `dispose`) for `pagehide` on `win` and `visibilitychange` on `doc` (when `doc.hidden`), and calls `save('hidden')`. `dispose` saves, then removes them. `save` keeps every guard too.
  - **Starting over.** It listens on `win` for `RESTARTING` (Task 3's `restartSite` sends it before it forgets the visit's keys). From then on nothing is written: not by the cadence, an event, `save`, `pagehide`, `visibilitychange` or `dispose`. The reload `restartSite` makes fires `pagehide` after the key is gone, and a write then would undo "Start over".
  - **`portalDue(state)`:** the cockpit's portal arrival, as today's `takeArrive` and `fly()`'s block have it:
    - At creation it calls the `takeArrival` dep and keeps the sector as `{ sector, until: null }`: no `wall()`, which is in its dead zone then. The first `update` or `portalDue` after stamps `until = wall() + 12`.
    - Its own `tp:arrive` listener on `win` reads `takeArrival` again, stamps `until = wall() + 12` at once (the scene is made by then) and calls `invalidate()`.
    - True once when `state.kind === 'cruiser'`, with a ship, not jumping and not held, and the ship isn't in that sector already (`mapSectorOf`). The sector is dropped then either way, or once `wall()` passes `until`.
    - It says nothing and arms nothing of the arrival's while it's pending at the spawn: the arrival gives way to Rick's portal.
  - **`straightIn()`:** true for a `'resume'` plan, and false otherwise, so the arrival and every link frame as today.

- [ ] **Step 1: Write the failing tests** in `firstMinute.test.js`, over fakes:
  - `saves`: `createSaves({ local })` over a `Map`
  - `places`: `park`, `find`, `fetch`, `missing`, `here`, `resolve` and `solids` from a table. For the settle's tests, `find` and `resolve` answer real Destinations from lane 3's `resolvePlace(id, { t })` (`places/resolve.js`, in the test only), so `atTime` reads a real orbit.
  - `traffic` records `cross` and `end`, and answers `progress(id)` from a table the test sets; `events` records `arrive`; `charted` records `named`
  - `bodies`, `shown` and `view` as `vi.fn`s the test sets (`view` 1 × 1 until it says otherwise, as at a page's load); `now` and `wall` as counters the test moves; `invalidate` as a `vi.fn`
  - a `note` spy; `win` and `doc` as `EventTarget`s; `takeArrival` as a `vi.fn`
  - `state` as a plain object, with a `clock`

  The tests:
  - **Made before the scene's clock.** Every thunk dep (`note`, `invalidate`, `travel`, `bodies`, `onFoot`, `frozen`, `here`, `shown`, `wall`, `now` and `view`) is a `vi.fn` that throws a `ReferenceError` until the test sets `allowed`. `takeArrival` answers `'rickmorty'`. Then:
    - `createFirstMinute(deps)` doesn't throw, and none of the thunks was called
    - once allowed, the first `update` stamps the sector's 12 s from that update's `wall()`. With the cruiser flying 11.9 s of `wall()` after it, `portalDue` is true. In a second run, where the cruiser first flies 12.1 s after it, `portalDue` is false.
  - **The arrival.** With no save and `view()` at Task 2's `phone` view, `start({})` gives `arrivalPark`'s park for that view and the plan's `turn` and `near`, and `started` calls `events.arrive()` once. One `cross` comes once the clock passes `FIRST.cross`, with `arrivalLane(park, view)`'s points and `{ speed: ARRIVAL_VIEW.lane.speed * PACE }`, and no second while `progress` answers.
  - **Made again for the measured canvas.** With `view()` 1 × 1 at `start`, the ship is `arrivalPark({ turn, near })`'s, `ARRIVAL_FRAME`'s, for the plan's `turn` and `near`. On the first update with `view()` at `phone`, `state.ship` is `arrivalPark({ turn, near, view: phone }).ship` to 1e-9 and `state.yaw` its `−heading`, `debug.arrival()` is that park, and the crossing that comes is on `arrivalLane(that park, phone)`. Later updates, and `view()` changed to `thumbs` after, move nothing. With `state.flown` or `state.held` set before that first update, the ship moved 2 off its park, a pending portal arrival, a resume, a link or a pick, nothing moves. With `view()` at `phone` at `start`, the first update moves nothing.
  - **The crossing, asked for again.**
    - With `progress(id)` answering 0.1, then null from the third update (a change of crew cleared it), a second `cross` comes on that update, and `debug.lane()` is the new id.
    - With `progress` answering 0.6 before it goes null (it passed in front of the home system), no second `cross` comes.
    - With every `cross` answering null, it is asked once an update until `FIRST.crossBy` s of the clock past the spawn, and never after.
  - **The line waits for the canvas.** With `shown()` false over 40 updates and 30 s of `wall()`, nothing is noted and `debug.line()` is null. On the first update with `shown()` true, `note(ARRIVAL_WORDS.here, FIRST.line)` once, and `debug.line()` is `{ text: ARRIVAL_WORDS.here, from: w, until: w + FIRST.line }` with `w` that update's `wall()`. Later updates note nothing.
  - **The giant named, once its sector lands.** With `places.resolve('E:0,0:w4')` null for two updates and answering on the third, `charted.named` isn't called on the first two and is called once with `['E:0,0:w4']` on the third, and never again. With `resolve` never answering, the tries stop after `FIRST.name` s of the clock: a spy on `resolve` counts no call after that.
  - **No crossing after the stick.** With `state.flown` set before `FIRST.cross`, there is no `cross`.
  - **No crossing at a held pose.**
    - With `state.held` set before `FIRST.cross`, there is no `cross`, then or after.
    - With the crossing flying (`debug.lane()` is its id), `state.held` set makes the next update call `traffic.end(id)` once. `debug.lane()` is then null (`progress` answers null after the `end`), and no second `cross` comes over 60 s of the clock.
  - **A resume.**
    - With a save written by `writeSaved`, `start({})` gives `shipOfWhere`'s position, and a measured `view()` on the first update moves nothing. There's no `named` and no `cross`. `arrive` is called, and the line is `ARRIVAL_WORDS.back('Avengers HQ')` for `place: 'marvel'` (`destinationById('marvel').name`) once `shown()` is true.
    - With `place: 'E:1,0:3'`, `fetch` is asked at `start`.
  - **A resume between the planets stays put.** A save inside `E:1,0:3`'s zone, between its planets, with `place: 'E:1,0:3'` (the system, as lane 3's `here()` gives it there). `find` answers on the third update. Over 40 updates and the whole `WHERE.settle`, the ship stays at `shipOfWhere`'s position to 1e-9, `places.park` is never called, and `debug.plan().settled` is `'kept'`.
  - **A resume by a planet keeps the pilot's offset.** A save 300 units off `E:1,0:3:2` (its `atTime` at `t0 = 1.76e9`, the shared clock), with `place: 'E:1,0:3:2'`, `t: t0`, and `now()` at `t0 + 600`. When `find` answers on the third update, the ship is `atTime(d, t0 + 600)` plus the saved offset, to 1e-6, once. `settled` is `'moved'`, and `debug.offset()` equals the saved offset to 1e-6. With `state.flown` before that, or the clock past `WHERE.settle`, the ship isn't moved.
  - **A generated body in the way.** A save with `place: 'E:1,0:3'` where, from the fourth update, `bodies()` holds `{ id: 'E:1,0:3:1', at: <beside the ship>, r: 40 }` with the ship inside 1.25 of its radius. The ship is set to `places.park('E:1,0:3:1', [x, z])`'s answer once, and `settled` is `'parked'`. The same body appearing after `WHERE.settle` moves nothing.
  - **A link wins.** With a save and `link: 'aurelia'`, the ship is parked at `aurelia`. There's no line, no `cross`, no `arrive` (lane 4b's rule), and the save is unchanged until the cadence writes. The same with `link: 'E:1,0:3:2'` (lane 5b's take-off back).
  - **A pocket** (`shared: false`): nothing is read or written over a whole flight of updates, and the start is `startAt`'s.
  - **The cadence.**
    - Flying 25 units over 6 s writes once, with `t` the `now()` of that update. 10 units over 60 s writes nothing.
    - A new `here()` writes at once.
    - Each of `state.held`, `state.dive`, `onFoot()`, `state.crash`, `state.jump` and `frozen()` writes nothing over 30 s of moving.
    - So does a ship inside a generated body's air (`bodies()`), inside a station's (`places.solids()`) and in the Maw's pull.
  - **An event's write keeps the guards.**
    - `heard({ type: 'place', what: 'dock' })` writes at once, inside the 5 s, with the ship clear.
    - The same with `state.held` set, with `frozen()` true, or with the ship inside a fake station's 1.25 radii (`places.solids()`), writes nothing.
    - `'arrive'` does the same.
  - **The dive.** Updates flying to `P`, then `state.dive` set and the ship moved on, then `heard({ type: 'land', what: 'hand', id: 'E:1,0:3:2' })`: the save is at `P`, with `place: 'E:1,0:3:2'`. A `'turned'` or `'cancel'` writes nothing.
  - **The page going.** A `pagehide` writes; `dispose()` writes and then removes its listeners (a later `pagehide` writes nothing). A `visibilitychange` with `doc.hidden` true writes. A `pagehide` with `state.held` set writes nothing.
  - **Starting over.** After `win.dispatchEvent(new Event(RESTARTING))`, nothing writes: 30 s of flying 25 units every 6 s, `heard({ type: 'place', what: 'dock' })`, `save('check')`, a `pagehide`, a `visibilitychange` with `doc.hidden`, and `dispose()`. The store's `tp-universe-where`, removed by the test as `forgetVisit` would, stays gone.
  - **Another tab.** A `storage` event or a `saves.set` from elsewhere after `start` changes nothing of the ship's.
  - **The cockpit's portal** (moved, so its behaviour is pinned here). With the `takeArrival` dep answering `'rickmorty'` once, then null, `portalDue` is false until the ship exists and `kind` is `'cruiser'`, then true once, and false after 12 s of wall. A `tp:arrive` on `win` reads `takeArrival` again, stamps its 12 s from that `wall()` and calls `invalidate` once. For any other kind it's never true. With the ship already in that sector it's false, and the sector is dropped. When pending at the spawn, `started` notes no line and arms no crossing.
  - **`straightIn`:** true for a resume; false for `'arrival'`, `'sel'`, `'link'` and `'fallback'`.
  - In `parks.test.js`, the new `it`: for `rand` streams that give each extreme, `arrivalAt(rand, view)` carries `turn` and `near` within the jitter's bounds, and `arrivalPark({ turn, near, view })` is its park to 1e-12, at every view of `VIEWS` and with none.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/arrival/firstMinute.test.js src/components/universe/arrival/parks.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement and wire.**
  - Count `scene.js`'s lines before and after (6,248 before).
  - Then run `grep -n "let arriving\|arriving &&\|takeArrive\b\|takeArrival\|startAt()\|isGoal(" src/components/universe/scene.js`. Expected: nothing. (The word `arriving` stays in comments and in the remover's `'arriving'` phase, none of which is this.)
- [ ] **Step 4: Run them and see them pass.** Run `npm test` and `npm run lint`. Expected: PASS.
- [ ] **Step 5: See it in the browser.** First add the `portal` step, in `scripts/lib/endless-first.mjs`, in a context of its own (`freshPage`, after `quiet()` has parked the route's page, as lane 4b's `arrival` step does):
  - Its init script sets `localStorage['tp-universe-ship']` to `"cruiser"` and `sessionStorage['tp-arrive-sector']` to `JSON.stringify({ sector: 'rickmorty', at: Date.now() + 600000 })`. `lib/arrival.js` keeps the sector 20 s (`FRESH`), and in software GL the scene is made a minute or more after the page starts. An `at` ten minutes ahead keeps it fresh however long that takes, so the scene reads it as it's made, the path at risk.
  - It opens `#/universe` and waits for the ship and its model, as lane 2's `start` does. Then `__universeDebug.first.plan().kind` is `'arrival'` (no link, no save).
  - It waits (wall, 120 s at most) until the ship is in Rick's dimension: `(await import('/src/components/universe/layout.js')).mapSectorOf(x, y, z) === 'rickmorty'`, read in the page (the check's dev server serves the source).
  - `first.debug.line()` and `first.debug.lane()` stay null throughout: the arrival gave way.
  - The page had no errors. A `ReferenceError` as the scene is made shows as one, and as no `__universeDebug` at all: the wait for the ship fails, naming it.
  - It shoots `portal.jpg`.

  Then, with the dev server of Browser checks up on 5194, run `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --only start,portal` in the background, waiting on its exit. Expected:
  - exit 0. The `start` row's `start` reads `arrival`, and the `portal` line is in Rick's dimension.
  - no console errors on either
  - shoot `arrival-first.jpg` into the evidence folder, with `portal.jpg`
  - say the endless check's `wc -l` before (745) and after
- [ ] **Step 6: Commit.** `git commit -m "A new pilot arrives above the home system with the giant behind it, a returning one resumes where they were, and both are saved as they fly"`. The body:
  - has `scene.js`'s two counts (6,248 and 6,228 if the plan's count holds)
  - says why the arrival's park is made again on the first update (the spawn comes before the canvas is measured), and that `arrivalAt` now carries its `turn` and `near`
  - says lane 3's link line and lane 4b's gentle-minute line moved into the first minute unchanged
  - says why the line waits for the canvas, why the crossing ends at a held pose and is asked for again until it has crossed, why a resume by a system is never moved, why making it calls no thunk, and why nothing is written once the site is starting over

### Task 7: The arrival as a pose

(Checked at `4f88ff3b6`, and as written: `universe-check.mjs`'s `ENDLESS` is `:44`, `NEBULA_POSES` `:46` and the `--poses` check `:65`; `poses.js`'s `ENDLESS_POSES` is `:63` and `poseFor` `:115`; `holdPose` is `scene.js:5682`. Lane 6b touched none of them.)

**Files:**
- Modify: `src/components/universe/poses.js` (`FIRST_POSES = { arrival: { first: true } }`, a table of its own beside `ENDLESS_POSES`, with `FIRST_POSE_NAMES`, built in `poseFor`'s own branch), `src/components/universe/poses.test.js` (a new `describe`; the pinned `POSE_NAMES` and `ENDLESS_POSE_NAMES` stay as they are)
- Modify: `scripts/universe-check.mjs`:
  - a named-only list `FIRST = ['arrival']` beside `ENDLESS` and `NEBULA_POSES` (`:44-46`), accepted by the `--poses` check (`:65`), never in the default fourteen
  - each pose's record gains `crossing`: `window.__universeDebug.first?.lane?.() ?? null`. It is read in the `numbers` evaluate (`const numbers = await page.evaluate(async ([n, wantDraws]) => {`, `:217`) after the frames are counted, and returned beside its other numbers (`return { calls, triangles, …, frameMs: …, frameMsMedian: …, memory: … }`, `:264`). A pose with a crossing still flying fails, naming it.

**Interfaces:**
- Consumes: Task 2's `arrivalPark`, `arrivalShot` and `ARRIVAL_FRAME`; `FOV` and `CHASE` (`flight.js`); Task 6's `first.debug.lane()`.
- Produces: **`poseFor('arrival')`**:
  - `{ name, arrival: true, at, heading }` from `arrivalPark({ view: ARRIVAL_FRAME })` (no turn, `near` 1): a desktop's park, as `universe-check` runs at 1280 × 720
  - `eye = at + (−f · cos(tilt) + up · sin(tilt)) × CHASE.dist` and `look = eye + (f · cos(tilt) − up · sin(tilt)) × 40`, where `f` is the heading's forward and `tilt` is `CHASE.tilt`
  - so `holdPose` frames it as the chase camera does. Nothing is made at `poses.js`'s top level (`parks.js` reaches the generator's face, which `poses.js` imports already).
- **Measured without its crossing.** From Task 6 every pose's page starts at the arrival, and it draws for a minute or more in software GL before `universe-check` holds the pose. By then the crossing (1 s of the scene's clock in) is flying. The hold ends it (Task 6), so every pose, `arrival` included, is measured with no crossing. Its place and its framing are fixed by `arrivalPark()`, so the picture is the same however long the page took. The crossing's own picture is Task 10's `start` step's (`arrival.jpg`), flown, not held.

- [ ] **Step 1: Write the failing test.**
  - `poseFor('arrival').at` is within 1e-9 of `arrivalPark({ view: ARRIVAL_FRAME }).ship`.
  - Projected from its `eye` toward its `look` (flight.js's `project` maths, at `ARRIVAL_FRAME`'s 1280 × 720 and with its lens shift), the sun's and the giant's centres are within 2% of the open part of `arrivalShot(arrivalPark({ view: ARRIVAL_FRAME }), ARRIVAL_FRAME)`'s.
  - `FIRST_POSES.arrival` holds no array or object of rows, and `POSE_NAMES` and `ENDLESS_POSE_NAMES` don't contain `'arrival'`.
- [ ] **Step 2: Run it and see it fail.** Run `npx vitest run src/components/universe/poses.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, and add the named-only list to `universe-check.mjs`.
- [ ] **Step 4: Run it and see it pass.** Same command. Expected: PASS, the existing `describe`s unchanged.
- [ ] **Step 5: Measure it.** Run `node scripts/universe-check.mjs --quality mid --frames 3 --poses arrival,overview,falcon-sun --out lab/universe/after-4c-7/mid` (the arrival, and the two baseline poses the crossing would most likely have shown in). Expected:
  - the shot shows the home system low in the frame, the stations round the sun, with Tempest above and behind it, and no column crossing it
  - `crossing: null` at all three
  - `overview`'s and `falcon-sun`'s calls and triangles equal to Task 1's Step 5 and the review's `review-4c-1/` runs (lane 6b draws nothing of its own at any pose: its README's Task 12), or, where traffic moved them, equal by their `--draws` lists without the ships; a pose that still differs is run at `4f88ff3b6` beside it, in its scratch worktree
  - no errors
  - `frameMsMedian` at most 1.15 times the median of the six planet poses' in Task 1's Step 0 (`middleearth-limb`, `rickmorty`, `gaming`, `caribbean`, `middleearth`, `breakingbad`), at mid: a first look, taken hours apart on a shared machine; Task 12 measures it in the same hour as the planet poses, which is the one that counts

  Copy the shot and JSON to the evidence folder.
- [ ] **Step 6: Commit.** `git commit -m "The arrival as a pose, measured as the chase camera frames it, with no crossing at any held pose"`

### Task 8: The flat map shows the saved ship

There is no `FlatMap.jsx` on the branch: the flat map (3D off) is `UniverseMap.jsx`'s `<div className="universe-flat"><MiniMap selected={selected} onSelect={onSelect} interactive /></div>` (`UniverseMap.jsx:448-449` at `4f88ff3b6`, the file's one reader of `MiniMap`, imported at `:12`), and lane 6a's `MiniMap` already takes `ship` (`MiniMap.jsx:35`, drawn by `placeShip`, `g.minimap-ship` with `data-edge` when pinned, `:90`; `MiniMap.test.jsx` tests it). Nothing passes one yet: lane 6b left it for this lane (its notes' "Left": "The mini-map's `ship` prop still waits for its saved position; with 3D off no scene runs, so the mini-map shows no generated or known place"). So this task makes a small `FlatMap.jsx` that reads the save, and the page's flat branch renders it.

**Files:**
- Create: `src/components/universe/FlatMap.jsx`, `src/components/universe/FlatMap.test.jsx`
- Modify: `src/components/universe/UniverseMap.jsx` (454 lines): the flat branch's `<MiniMap … interactive />` (`:449`) becomes `<FlatMap selected={selected} onSelect={onSelect} />`, and the `MiniMap` import (`:12`) becomes `FlatMap`'s, nothing else in the file reading it (0 lines)
- Modify: lane 3's `src/components/universe/places/weight.test.js`: `FlatMap.jsx` joins Task 3's "the saved position reaches no generator" `it.each`, as a new line
- Modify: `scripts/navmap-check.mjs` (its `minimap` mode)

**Interfaces:**
- Consumes: Task 3's `readSaved` and `shipOfWhere`; `runtime/local.js`'s `localSaves` (imported from `runtime/local.js` itself, not the runtime's index); lane 6a's `MiniMap` (`ship`).
- Produces: **`FlatMap({ selected, onSelect, saves = localSaves() })`**.
  - It reads `readSaved(saves)` once (a `useState` initialiser) and renders `<MiniMap selected={selected} onSelect={onSelect} interactive ship={…} />` with `shipOfWhere(…)` or null.
  - The flat map's tools (`ChartTools` with zoom and fit) are unchanged: "Back to the ship" is the nav map's, not the flat map's, and isn't added here.
  - Home's teaser (`MiniMap kind="fandom"`, `Interests.jsx`) is untouched, and shows no ship.

- [ ] **Step 1: Write the failing test** (`renderToStaticMarkup`, a fake `saves` over `createSaves`):
  - With a save at `[1, 2, 3]` from home, the markup has a `g.minimap-ship` without `data-edge`.
  - With a save 9.6 million out, it has `data-edge`.
  - With no save, a broken one, or a store that throws, there's no `minimap-ship`.
  - Lane 6a's `MiniMap.test.jsx` is unchanged and passes.
  - In `places/weight.test.js`, the line `'src/components/universe/FlatMap.jsx',` in Task 3's `it.each`. It pins that reading the save brings no generator into the flat map.
- [ ] **Step 2: Run it and see it fail.** Run `npx vitest run src/components/universe/FlatMap.test.jsx src/components/universe/places/weight.test.js`. Expected: FAIL (`FlatMap.jsx` not found).
- [ ] **Step 3: Implement.** `FlatMap.jsx`'s header says where its ship comes from (`tp-universe-where`, arrival/where.js), and that it reads the save once.
- [ ] **Step 4: Run it and see it pass.** Run `npx vitest run src/components/universe src/lib/words.test.js`. Expected: PASS, and `FlatMap.jsx` reaches no `GENERATOR` file.
- [ ] **Step 5: Check it in the browser.** The `minimap` mode gains a step:
  - An init script sets `tp-3d` to `off` (raw) and `tp-universe-where` to `{"v":1,"data":{"sector":[80,0,0],"at":[10,0,0],"heading":0,"place":null,"t":1}}`.
  - Open `#/universe`, wait for `.universe-flat .minimap-ship[data-edge]`, and shoot it with the check's `jpg` (`navmap-check.mjs:62`, JPEG at 80) as `26-minimap-saved-ship`: the next free number, lane 6b's `endless` mode taking 19 to 25 (`scripts/lib/navmap-endless.mjs`). The mode's two shots before it (`12`, `13`) are as they were: their context has no save.

  Run `OUT=docs/superpowers/evidence/endless-universe-lane-4c/navmap BASE=http://localhost:5194 node scripts/navmap-check.mjs minimap` (the dev server of Browser checks). Expected: `all ok`, no page errors. Say `navmap-check.mjs`'s `wc -l` before (468) and after.
- [ ] **Step 6: Commit.** `git commit -m "With 3D off, the flat map shows where you left your ship"`

### Task 9: One press for Home

Home is always the jump. From 9.6 million out, the drive the visitor picked would be hours: super speed (900 units a second) is about 3 h, and cruise about 9 h; from the furthest neighbourhood, a few minutes. The scene's `travel(id, 'hyper')` falls back to super speed at once when the jump isn't ready (charging for 5 s after a jump, `HYPER.recharge` at `nav.js:85`, or jammed). So a press while it isn't ready waits for it, in the open nav map, and says so.

**Files:**
- Create: `src/components/universe/chart/home.js`, `src/components/universe/chart/home.test.js` (the rule, pure)
- Create: `src/components/universe/chart/HomeOffer.jsx`, `src/components/universe/chart/HomeOffer.test.jsx`
- Modify: `src/components/universe/NavMap.jsx` (491 lines at `4f88ff3b6`): one import, and `<HomeOffer … />` in the status block (`navmap-status`, `:361`), in its `flying` branch after the jump's line (`:371-373`), below lane 6b's holder line (`:366`) (+2). Lane 6b's code has no Home press (its notes leave "a one-press Home on the map" to this lane or the owner); the chart's "Home system" chip still only moves the chart. `src/lib/words.test.js`'s `FILES` already reads `chart/*.jsx` (`:25`), so it isn't touched.
- Modify: `src/pages/Universe.jsx`, three lines in place, so Home leaves the drive picked as it was:
  - `travel`'s options (`:511`): `{ tour: onTour = false } = {}` becomes `{ tour: onTour = false, keep = false } = {}` (0)
  - `setDrive(d);` (`:512`) becomes `if (!keep) setDrive(d);` (0)
  - NavMap's `onTravel={(id, d) => travel(id, d)}` (`:678`, under lane 6b's `chart`, `look` and `fetchPlace`, `:671-673`) becomes `onTravel={(id, d, o) => travel(id, d, o)}` (0). NavMap's other calls (`:209`, `:232`, `:342`) pass no third argument, so they set the drive as today.
- Modify: `scripts/navmap-check.mjs` (its `far` mode)

**Interfaces:**
- Consumes: Task 3's `farFromHome`; `NAV.home`, `NAV.homeTitle`, `NAV.homeWait` and `NAV.homeJammed` (`words.js:33-36`: the last reads "Jumping home once you’ve shaken off the hunters", Task 2's deviation); NavMap's own `hyper` (`now?.hyper ?? { ready: true, wait: 0, why: null }`, `:194`) and `canFly` (`flying && !now?.foot && !now?.crashed`, `:196`); `now.ship`, `where()`'s `{ x, y, z, heading, speed }` (`whereNow.js`'s `createWhere`, lane 6b's); `nav.js`'s `hyperState` (`:91`; `why`: `'interdicted'` or `'charging'`), which `where()` hands `last: state.hyperAt` and `now: wall()`.
- Produces:
  - **`homeOffer({ ship, canFly, hyper, asked }) → { show, label, title, disabled, go }`**, in `chart/home.js`, pure:
    - `show`: `canFly && ship && farFromHome(ship)`. Not on foot, not in a crash, not near home, not in the Curve.
    - not `asked`: `label: NAV.home`, `title: NAV.homeTitle`, `disabled: false`, `go: false`
    - `asked` and `hyper.ready`: `go: true`, so the jump is asked now
    - `asked` and charging: `label: NAV.homeWait(Math.ceil(hyper.wait))`, `disabled: true`, `go: false`
    - `asked` and jammed (`hyper.why === 'interdicted'`): `label: NAV.homeJammed`, `disabled: true`, `go: false`
  - **`HomeOffer({ ship, canFly, hyper, onHome })`**: a `button.btn.navmap-home` from `homeOffer`, or null when `!show`.
    - A press with the jump ready calls `onHome()` at once, inside the press, so the jump can sound (the page's `audioContext()`).
    - A press otherwise sets `asked` (`useState`). An effect calls `onHome()` once `homeOffer(…).go`, then clears `asked`.
    - Closing the map (the offer unmounts) drops a waiting press. A press again does it again.
  - **In `NavMap`:** `<HomeOffer ship={now?.ship ?? null} canFly={canFly} hyper={hyper} onHome={() => onTravel('home', 'hyper', { keep: true })} />`. The trip is lane 3's, to the Home station, by the jump, at any distance.

- [ ] **Step 1: Write the failing tests.**
  - In `home.test.js`:
    - a ship 9.6 million out, `canFly`, the jump ready: shown, `Fly home`, titled `Jump back to the home system`, not disabled, no `go`
    - the same `asked`: `go`
    - **The jump charging** (`{ ready: false, wait: 3.2, why: 'charging' }`) and `asked`: `Jumping home in 4 s`, disabled, no `go`. The same with `ready: true` next: `go`. Not asked while charging, it reads `Fly home`, enabled: the press is what waits.
    - jammed and `asked`: `NAV.homeJammed`, disabled, no `go`
    - a ship at Marvel in Hero Reach: shown (every world is past the Core's edge now)
    - not shown: a ship at home, one 50,000 above it, one in the Curve, no ship, and a far ship with `canFly` false (on foot, or crashed)
  - In `HomeOffer.test.jsx` (`renderToStaticMarkup`): a far ship with `canFly` gives one `button.btn.navmap-home` reading `Fly home` with that title; `canFly` false gives `''`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/chart/home.test.js src/components/universe/chart/HomeOffer.test.jsx`. Expected: FAIL.
- [ ] **Step 3: Implement**, render it in `NavMap`, and give the page's `travel` its `keep`.
- [ ] **Step 4: Run them and see them pass.** Run `npx vitest run src/components/universe src/lib/words.test.js src/pages`. Expected: PASS.
- [ ] **Step 5: Check it in the browser.** The `far` mode (`navmap-check.mjs:429`), after its pinned-ship shot (`16-far-ship-pinned`, `:458`), its ship 250,000 out:
  1. Pick cruise (`.navmap-drive[data-drive="cruise"]`).
  2. **Charging.** `__universeDebug.state.hyperAt = performance.now() / 1000`: the jump just used. `state.hyperAt` is the scene's own name for the last jump's time, which `whereNow.js` hands `hyperState` as `last`, on the scene's `wall()` (`performance.now() / 1000`, `scene.js:1924`), with `HYPER.recharge` (5 s) times `state.stats.jump` to wait. Wait for `.navmap-home`, click it, and check it reads `Jumping home in` and is disabled.
  3. Wait (wall, 120 s at most) until `window.__universe().at === 'home'`. The trip was the jump: `__universeDebug.state.jump` was set on the way, polled with the wait.
  4. `.navmap-drive[aria-checked="true"]` is still cruise.
  5. `.navmap` is gone: the page's `travel` closes the nav map as it sends the ship (`setCharting(false)`, `Universe.jsx:513`). Shoot `27-home-from-far` with the check's `jpg`, the number after Task 8's.

  Run `OUT=docs/superpowers/evidence/endless-universe-lane-4c/navmap BASE=http://localhost:5194 QUALITY=mid node scripts/navmap-check.mjs far` (the dev server of Browser checks). Expected: `all ok`, no page errors. Say `NavMap.jsx`'s and `Universe.jsx`'s `wc -l` before (491 and 717) and after.
- [ ] **Step 6: Commit.** `git commit -m "The nav map jumps you home in one press when you're far out, waiting out the charge, and leaves your drive as it was"`

---

## PR 4c.3: The route

### Task 10: The endless check starts at the arrival, resumes, and goes home

**Files:**
- Modify: `scripts/lib/endless-first.mjs` (Task 6's): the steps' bodies, `startArrival`, `resumeStep`, `homeStep`, `miniStep` and `linkWithSave`, each handed the check's own helpers (`page`, `freshPage`, `quiet`, `step`, `record`, `fail`, `until`, `waitOn`, `base`, `quality`, `shots`) and lane 6b's `toSystem` (`scripts/lib/navmap.mjs`, imported there)
- Modify: `scripts/universe-endless-check.mjs` (lane 2's, with lanes 3, 4a, 4b, 5b and 6b's steps; 745 lines at `4f88ff3b6`), a few lines each, in place:
  - one import, one call into `startArrival` before lane 2's `start` record (`:661`), and one line a new step (`if (runs('resume')) await resumeStep(…)`, and so on): `home` after lane 3's `pick` (`:727`), on the route's own page before anything parks it; `resume`, `mini` and the `link` re-run after `portal` (Task 6's, after `terminal`), each on a page of its own with the route's page parked (`quiet`, `:327`), as lane 3's fresh-page steps are; `dive` brings the route's page back after (`inSpace`, `:637`)
  - **The recorder, for any page.** Lane 2's recorder is `step()`'s alone (`:178-193`): it reads the far layer's pops to count from there (`:179`), waits, then `read()` (`:162`) and lane 6b's `onChart(page)`, prints the row and judges its pops, `within9` and `nearest`; only `start`, `old-rim`, `boundary`, `system`, `climb` and `gargantuan` go through it, and every other step prints its own lines. Its record (`:184-192`) moves out as `record(name, p = page)`, which `step()` calls, with `read(p = page)` taking the page; so a step on a page of its own (`resume`'s reloads, `start`'s phone, `portal`) records its row there, before it closes it (−0: the lines move, `step()` keeps its wait)
  - `freshPage(more = {}, opts = {})` (`:302`) spreads `opts` into its context's options (a phone's viewport and touch), its storage as it was
  - the route's init script (`:139-146`) starts a 250 ms interval in a universe page that keeps `window.__glOff` (Step 1's item 4)

  Say its `wc -l` before and after: under 800.

**Interfaces:**
- Consumes:
  - `__universeDebug.first` (Task 6's `debug`: `first.plan()`, `first.arrival()`, `first.line()` and so on below), `.places.screen(id)` (lane 3: where a place shows, or null; `scenePlaces.js`'s `debug.screen`, from the rows drawn round the camera), `.traffic.groups`, `.charted.known()` (lane 6b's rows, `{ id, how, t }`), `.teleport` (lane 2), `.travel(id, drive)`, `.state.rect` and `.state.rectTo` (`scene.js`'s `measure`), `.camera`
  - Task 2's `arrivalShot`, imported in the page from the check's dev server (`await import('/src/components/universe/arrival/parks.js')`)
  - `__universe().start` (Task 6), `.place`, `.at`
  - lane 6b's `onChart(page)` (`scripts/lib/endless-map.mjs`: `{ map, why, … }`, lane 6a's `shipOnChart` under it) and `toSystem(page, id, { inside })` (`scripts/lib/navmap.mjs`: the ship taken to a generated system anywhere, its sector loaded first, `inside` half its span in)
  - Task 2's `ARRIVAL_WORDS`, read in the page from the dev server (`await import('/src/components/universe/words.js')`)
- Produces: the steps below, each recording its row through `record` on the page it ran on (lane 2's columns: pops, `workMs`, calls and triangles, things within 9,000, the nearest, errors; and lane 6b's `map`), but `mini`'s, which has no scene.

- [ ] **Step 1: Extend lane 2's `start` step.** `start` runs on the route's own page (`:661`), first in every run (`--only` runs `start` and then the steps named), in the run's one context (`:138`), which is new and holds no `tp-universe-where`. `startArrival` runs once the page is up (the ship and its model, `:658-659`), before `step('start', …)` records, so the nav map that `record` opens with M (`onChart`) comes after the arrival's checks and its shot; and only when `start` is asked for (no `--only`, or `--only` naming it), so a run of other steps waits on none of it:
  - **Hands off.** The step touches no key, control or stick until item 5 has seen the crossing. Any flight key before `FIRST.cross` sets `state.flown` (`takeover`, `scene.js:2386`), which calls the crossing off; M isn't one (`KEYS`, `:304`).
  1. `__universeDebug.first.plan().kind` is `'arrival'`.
  2. The ship is within 1 of `first.arrival().ship` (the park made again for the measured canvas, Task 6), and in the Core (`mapSectorOf` is `'main'`).
  3. The giant's place on screen: `__universeDebug.places.screen('E:0,0:w4')` where lane 3's rows hold it, else Tempest's `at` projected by the page's own camera through the map group's frame (as `toScreen` does). It is inside the open part (`__universeDebug.state.rect`), in its upper half.
  4. **The line, from when it could be seen.** The page is loaded before any step runs, so the poll is the page's own from its start: the route's init script's 250 ms interval keeps `window.__glOff`, the page's `performance.now() / 1000` at the last tick that found the host (`[data-gl]`, the box `__universeDebug.renderer.domElement.parentElement` is) not yet `'on'`, and the step reads it as `tOff`. Wait (wall, 120 s at most) until `first.line()` isn't null. Then:
     - its `text` is `ARRIVAL_WORDS.here`, and `until − from` is 6 (`FIRST.line`)
     - its `from` is at or after `tOff`: the line began only once the canvas could be seen
     - if `performance.now() / 1000 < until` when read, `.universe-prompt`'s text is that `text` (`UniverseMap.jsx:374`, where the scene's `placePrompt` draws `state.note`, `scene.js:4626`). The DOM is checked while the line is live, never raced for after.
  5. Wait (the scene's clock, 30 s at most) until `traffic.groups` has a group with `event: 'arrival'` and a member alive, and `first.lane()` is its id.
  6. Wait (the scene's clock, 30 s at most) until `__universeDebug.charted.known().some((k) => k.id === 'E:0,0:w4' && k.how === 'named')`.
  7. Shoot `arrival.jpg` into the evidence folder (lane 4b's `arrival` step shoots its own `arrival.jpg` into `--shots`, `lab/universe/endless-events/`: another folder).
  8. **On a phone held upright.** Through `freshPage({}, { viewport: { width: 390, height: 844 }, hasTouch: true })` (`entry-check.mjs:38`'s phone, at the check's `deviceScaleFactor` of 1), at mid, with no save, beside the route's page, which waits meanwhile: `quiet` would park it, and the steps after `start` need it (two scenes draw at once, so this takes longer in software GL). Wait for the ship, its model and `data-gl` `'on'`. Then:
     - `__universeDebug.state.rect` is Task 2's `phone` rect (the sheet up) within 8 px on each of `y`, `h` and `sy`, or its `thumbs` rect if the sheet is already put away. If it is neither, Task 2's `VIEWS` take the measured rect, Task 2's test runs again with it, and the commit says so.
     - `first.arrival()` is the park made again for the measured canvas (Task 6), not `ARRIVAL_FRAME`'s: the ship within 1 of its `ship`
     - `arrivalShot(first.arrival(), { w: innerWidth, h: innerHeight, rect: state.rect })`, run in the page, puts the sun's whole disc, the six stations and the giant's middle inside the open part
     - shoot `arrival-phone.jpg`, copy `state.rect` into the README, and close the context

  Lane 4b's `arrival` step (the gentle event in the first 60 s, `scripts/lib/endless-arrival.mjs`) stays as it is, after this one.
- [ ] **Step 2: Add the `resume` step.** Three rounds on a page of its own, the route's page parked (`quiet`): `freshPage()`, whose init script seeds no `tp-universe-where`, so the save a reload finds is the scene's own write. Each round is a save, a reload in the same context (so the save stays) and checks, and each reload's page records its row (`record('resume', p)`) once the round's checks are done.
  - **Round 1, between the planets.** `toSystem(p, 'E:1,0:0', { inside: true })` (lane 6b's: its sector loaded first, the ship half the system's span in, where lane 3's `here()` names the system), and wait until its bodies are built.
    1. `__universe().place` is the system's id (lane 3's `here()` there), not a planet's. If the system's bands leave no gap, take the next system (`E:1,0:1` and on), up to five, as lane 5b's `dive` does.
    2. Read `first.offset()` (`off0`) and the ship's position. Call `first.save('check')` and read `localStorage['tp-universe-where']`.
    3. Reload. Once the ship and its model are there, `plan().kind` is `'resume'`, and the ship is within 1 of `shipOfWhere(saved)`.
    4. Wait (the scene's clock, 30 s at most) until `plan().settled` isn't null. It is `'kept'`, and the ship is still within 1 of where it resumed: it was never moved, not to the system's park ring nor anywhere else.
    5. No `traffic.groups` entry has `event: 'arrival'`.
    6. `first.line().text` is `ARRIVAL_WORDS.back(name)`, `name` the system's (with the same live-DOM rule as Step 1's line).
    7. Shoot `resume.jpg`.
  - **Round 2, at a planet.** `__universeDebug.travel('<the system's first planet>', 'hyper')` and wait for `__universe().place` to be its id. Then:
    1. Read `off0 = first.offset()`, the ship less the planet now. Save, and reload.
    2. Wait (the scene's clock, 30 s at most) until `plan().settled` isn't null. It is `'moved'` (the planet has gone on round its orbit over the reload's minute), and `first.offset()` is within 1 of `off0`: the pilot is where they were, by the planet.
    3. Shoot `resume-planet.jpg`.
  - **Round 3, starting over.** With round 2's save in `localStorage`:
    1. Press the panel's "Start over" (`UniversePanel.jsx:141`, the `button.universe-back` reading "Start over", titled "The welcome, the crawl and the cockpit again"), and wait for the reload's `load`.
    2. `localStorage.getItem('tp-universe-where')` is null. The reload's `pagehide` wrote nothing back (Task 6).
    3. Open `#/universe` again (the context's init script sets the ship and the intro seen again on every page, as it did at the first, and no save) and wait for the ship. `plan().kind` is `'arrival'`.
    4. Shoot `start-over.jpg`, and close the context.
- [ ] **Step 3: Add the `home` step**, on the route's own page.
  1. `teleport` to `[3 × 120000, 0, 0]`, and wait for its 27 sectors.
  2. Press M and wait for `.navmap-home`. Then `step('home', go, () => window.__universe().at === 'home' && !window.__universeDebug.state.jump)`: `go` clicks `.navmap-home` in the page and sets going a 250 ms interval that keeps `window.__sawJump` once `__universeDebug.state.jump` is set, so the trip is seen to be the jump; `step()`'s own wait is 240 s, and it records the row at home. Then `window.__sawJump` is true, and the nav map is closed (Task 9).
  3. Shoot `home.jpg`.
- [ ] **Step 4: Add the `mini` step.**
  1. In a context of its own with `tp-3d` off and Task 8's far save, open `#/universe` and wait for `.universe-flat .minimap-ship[data-edge]`.
  2. Again with a save at `[0, 0, 0]`'s `[100, 0, 100]`: `.minimap-ship` without `data-edge`.
  3. Shoot `mini.jpg`.

  It has no scene, so it records no row of lane 2's: it prints its own line, `map: —`, as lane 3's `flat` and `terminal` print theirs. Lane 6b's `onChart` is called only by `step()` and `leg()`, which no step off the universe's page goes through, so that is the rule already; Task 11 keeps it in `record`.
- [ ] **Step 5: Re-run lane 3's `link` step with a save behind it** (`linkWithSave`, on pages of their own, the route's page parked):
  - Seed `tp-universe-where` with Step 2's value (`freshPage({ 'tp-universe-where': … })`), or, with `resume` not run, a save 100 off `E:1,0`'s centre with no place.
  - `#/universe/marvel`: the ship parks at Marvel (`__universe().at === 'marvel'`), and `start` is `'sel'`.
  - `#/universe/aurelia`: `start` is `'link'`, and the ship is within `reach + 20` of Aurelia.
  - `#/universe/E:1,0:0:0`: `start` is `'link'`, and lane 3's own checks hold. This is also the page lane 5b's take-off goes back to.
  - No resume happens in any of them.
- [ ] **Step 6: Run them.** With the dev server of Browser checks up on 5194, run `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --only start,system,home,resume,mini,link` in the background, waiting on its exit. Expected:
  - exit 0, and every row `map: ok` but `mini`'s `—`
  - no console errors
  - the shots named above in the evidence folder: `arrival`, `arrival-phone`, `resume`, `resume-planet`, `start-over`, `home` and `mini`
- [ ] **Step 7: Commit.** `git commit -m "The endless check starts at the arrival on a desktop and a phone, resumes after a reload by a system and by a planet, starts over as a first visit, jumps home in one press, and finds the saved ship with 3D off"`

### Task 11: The whole route, in the spec's order, and its checklist

**Files:**
- Create: `scripts/lib/endless-route.mjs`, `scripts/lib/endless-route.test.mjs`
- Modify: `scripts/universe-endless-check.mjs` (a few lines each; anything longer goes in `scripts/lib/endless-route.mjs` or `endless-first.mjs`; its `wc -l` before and after, under 800):
  - `--route`, and the checklist printed at the end of any run
  - every step's row, through Task 10's `record`, and `record`'s `page`, `frameMs` and `next` columns, and `workBudget` beside lane 2's `workMs`
  - the `map` column on the universe's page alone. Lane 6b's `onChart` is called by `step()` and `leg()` only (`:185`, `:223`), and only steps that end on the universe's page go through them, so the rule is there already: `record` keeps it, calling `onChart` only where `pageOf(step)` is `'universe'`
  - lane 1's `nebula` step, which no lane has added (it isn't in the check at `4f88ff3b6`): its body in `scripts/lib/endless-first.mjs`
- Modify: lane 3's `linkStep` (`:332`) and lane 4b's `scripts/lib/endless-arrival.mjs` (`arrivalStep`), one line each: `await record(name, p)` before their page's context closes, `record` handed in as their other helpers are

**Interfaces:**
- Consumes: Task 10's `record` (lane 2's `read()`: `pops`, `workMs`, calls and triangles, `around.count` as `within9`, `around.nearest` as `nearest`; and lane 6b's `map`); the page errors the check gathers (`errors`, `:148`) and its `fail` count (`failed`, `:152`); `universe/budget.js`'s `universeBudget` (it imports nothing, so Node loads it: `'../src/components/universe/budget.js'`); lane 1's `scripts/lib/nebula-measure.mjs` (`diffMask`, `centroid`, `bestRotation`, `largestBlob`) and its poses `veil-side` and `in-nebula`; `__universe().frames(n)` (`scene.js:5789`); the check's `inSpace` (`:637`) and `quiet` (`:327`); `ship.js`'s `SHIP.pulse` (300), in the test only.
- Produces, in `endless-route.mjs`, which imports nothing:
  - **`ROUTE`**: the spec's nine legs in order, each `{ leg, says, steps }`. `says` quotes the spec's words. Every name in `steps` is a step of the script.

    | leg | the spec's words | steps |
    |---|---|---|
    | `arrival` | "starts at the arrival" | `start`, `arrival` |
    | `rim` | "crosses the old rim" | `old-rim` |
    | `boundary` | "crosses a sector boundary" | `boundary` |
    | `system` | "enters a generated system" | `system` |
    | `nebula` | "flies into a nebula" | `nebula` |
    | `gargantuan` | "reaches a gargantuan" | `gargantuan` |
    | `climb` | "climbs 50,000 units straight up" | `climb` |
    | `land` | "lands on a generated planet" | `dive`, `ground` |
    | `return` | "returns" | `back` |
  - **`SWEEPS`**: `[{ leg: 'things', says: 'forces every kind of thing … once', steps: ['kinds'] }, { leg: 'events', says: '… and every event once', steps: ['events'] }]` (lane 4a's sweep of every kind drawn near is the step `kinds`)
  - **`EXTRAS`**: every other step, run after, in this order: `portal`, `resume`, `home`, `mini`, `act`, `link`, `flat`, `travel`, `dock`, `pick`, `terminal`, `life`, `fights`, `gas`, `map`. `weigh` runs only when named. The checklist judges them as one more leg, `extras`, after the spec's. (The October list's `ore`, `hazards` and `wormhole` are no steps of the check: lane 4a's actions are `act`, and lane 4b's wormhole is one of `events`' kinds.)
  - **`PAGE`** and **`pageOf(step) → 'universe' | 'fly' | 'flat' | 'terminal'`**: where a step's row is recorded. `PAGE = { dive: 'fly', ground: 'fly', weigh: 'fly', mini: 'flat', flat: 'flat', terminal: 'terminal' }`, and every other step is `'universe'`.
    - `dive` ends on `/fly` (lane 5b's step waits for `#/fly/e:…`), and `ground` walks there. Neither has `__universeDebug.expanse` or a nav map.
    - `back` is on the universe's page again, at the planet's park, and carries every universe measure.
    - `mini` and `flat` run with `tp-3d` off: no scene. `terminal` is its own page.
  - **`NEXT_SPEED = 300`**: `SHIP.pulse`, the speed the time to the next place is measured at. The test pins it to `ship.js`'s, so the script (Node, which can't load `ship.js`'s extensionless imports) needn't import it.
  - **`MEASURES`**: what a row carries, where it's judged, and the bound each fails on. A measure is judged only on the pages it names; elsewhere it's left unjudged and the table prints `—`.

    | measure | bound | judged on |
    |---|---|---|
    | `errors` | 0 | every page |
    | `pops` | ≤ 4 px | `universe` |
    | `workMs` | ≤ the row's `workBudget` (`universe/budget.js`'s `expanseMs` at the step's tier and quality step) | `universe` |
    | `map` | `'ok'` | `universe` |
    | `frameMs` | a finite number, recorded | `universe` |
    | `within9` | ≥ 3 | `universe` |
    | `nearest` | ≤ 6,000 | `universe` |
    | `next` | a finite number, recorded: `nearest / NEXT_SPEED`, in seconds | `universe` |
    | `parallax` | `{ predicted, measured }`: `predicted ≥ 100` px and `|measured − predicted| ≤ max(8, 0.1 × predicted)` (lane 1's) | the `nebula` step |
    | `roll` | `{ stars, cloud }`: `|stars − 30| ≤ 3`° and `|cloud − stars| ≤ 3`° (lane 1's) | the `nebula` step |
    | `inside` | ≥ 0.6 of the frame (lane 1's) | the `nebula` step |

    So `ground` and `dive` carry `errors` alone, as do `mini`, `flat` and `terminal`.
  - **`order(only = null) → string[]`**: the route, then the sweeps, then the extras, cut to `only` when given, in this order whatever `only`'s.
  - **`checklist(rows, { only = null } = {}) → { legs: [{ leg, says, ok, why }], ok }`**. `rows` is `{ step, ok, ...measures }[]`. For each leg of `ROUTE`, `SWEEPS` and `extras`:
    - **Cut.** Its steps that `only` names (all of them with no `only`) are the ones judged. With none, the leg is `{ ok: null, why: 'not run' }`. It doesn't fail, and the table prints `not run`.
    - **Judged.** It fails when a judged step has no row, has `ok: false`, or breaks a bound of a measure judged on its page, a missing measure included. Its `why` names the step and the measure, with the value. A step `only` cut from a leg that ran is named in `why` as `not run`, and doesn't fail it.
    - **Overall,** `ok` is true when at least one leg ran and every leg that ran is ok.
- **`--route`** runs `order()` in one context where the steps allow. The steps that need their own open theirs: `start`'s phone shot, `arrival`, `portal`, `resume`, `mini`, `link`, `flat`, `terminal`, and `nebula` (it holds poses, and a held pose stays held). At the end it prints `checklist(rows, { only })` as a table under the per-step table, and exits 1 unless `ok`. Every other run prints the checklist too, cut the same way, and exits as it did.
  - **Between steps** it puts the route's own page where the next step can start, and changes no step's body: back up with `inSpace` (`#/universe` again, the ship at 61,000, `E:1,0`'s 27 sectors in) before a step on it that follows one which parked it (`quiet`) or left the universe's page (`dive`, `ground`); and the same teleport and wait before `life` and `fights`, which read the systems round wherever the ship is. Lane 6b found the whole run stopping at `life` after `events`, whose wormhole throws the ship 62 sectors out, with no system held by a side round it (its notes' "Left"). A run without `--route` keeps the script's own order and stops there as it did at `4f88ff3b6`.
  - **Each step's row** is `record(step, p)`: on the route's page after each step that ends there (`step()`'s six, and the runner's after `kinds`, `act`, `events`, `life`, `fights`, `travel`, `dock`, `pick`, `home`, `map`, `back` and `gas`), and on a step's own page before it closes it (`start`'s phone, `portal`, `resume`, `nebula`, lane 3's `link` and lane 4b's `arrival`). `flat`, `terminal` and `mini` record `{ step, ok, page, errors }` alone, and `dive`, `ground` and `weigh` the same from the flight's page. A row's `ok` is whether `failed` rose while the step ran, and its `errors` the page errors pushed meanwhile; the runner reads `farStars.pops()` as each step begins, as `step()` does (`:179`), so a row's pops are its own step's.

- [ ] **Step 1: Write the failing tests:**

```js
import { describe, expect, it } from 'vitest';
import { SHIP } from '../../src/components/universe/ship';
import { EXTRAS, MEASURES, NEXT_SPEED, ROUTE, SWEEPS, checklist, order, pageOf } from './endless-route.mjs';

const nebula = { parallax: { predicted: 140, measured: 133 }, roll: { stars: 30.4, cloud: 29.1 }, inside: 0.82 };
const row = (step, more = {}) => {
  if (pageOf(step) !== 'universe') return { step, ok: true, errors: 0, ...more };
  return { step, ok: true, pops: 0, workMs: 0.6, workBudget: 1.5, errors: 0, map: 'ok', frameMs: 900, within9: 5, nearest: 2000, next: 6.7, ...(step === 'nebula' ? nebula : {}), ...more };
};
const all = () => order().map((s) => row(s));
const leg = (out, name) => out.legs.find((l) => l.leg === name);

describe('the spec’s route', () => {
  it('is the nine legs in the spec’s order, then every thing and event', () => {
    expect(ROUTE.map((r) => r.leg)).toEqual(['arrival', 'rim', 'boundary', 'system', 'nebula', 'gargantuan', 'climb', 'land', 'return']);
    expect(SWEEPS.map((r) => r.leg)).toEqual(['things', 'events']);
    expect(SWEEPS.map((r) => r.steps)).toEqual([['kinds'], ['events']]);
    for (const r of [...ROUTE, ...SWEEPS]) expect(r.steps.length, r.leg).toBeGreaterThan(0);
    expect(order().slice(0, 2)).toEqual(['start', 'arrival']);
    expect(order(['map', 'start'])).toEqual(['start', 'map']);
    expect(new Set(order()).size).toBe(order().length);
    expect(order()).not.toContain('weigh');
    expect(EXTRAS.slice(0, 2)).toEqual(['portal', 'resume']);
  });
  it('passes a clean run, and says which leg failed and why', () => {
    expect(checklist(all()).ok).toBe(true);
    const missing = all().filter((r) => r.step !== 'nebula');
    expect(leg(checklist(missing), 'nebula')).toMatchObject({ ok: false, why: expect.stringContaining('nebula') });
    expect(checklist(missing).ok).toBe(false);
    const popped = all().map((r) => (r.step === 'boundary' ? { ...r, pops: 6 } : r));
    expect(leg(checklist(popped), 'boundary').why).toMatch(/pops/);
    const lost = all().map((r) => (r.step === 'climb' ? { ...r, map: 'FAIL' } : r));
    expect(checklist(lost).ok).toBe(false);
    const sparse = all().map((r) => (r.step === 'system' ? { ...r, nearest: 6500 } : r));
    expect(leg(checklist(sparse), 'system').ok).toBe(false);
    const slow = all().map((r) => (r.step === 'old-rim' ? { ...r, workMs: 2.1 } : r));
    expect(leg(checklist(slow), 'rim').why).toMatch(/workMs/);
    const untimed = all().map((r) => (r.step === 'climb' ? { ...r, frameMs: undefined } : r));
    expect(leg(checklist(untimed), 'climb').why).toMatch(/frameMs/);
    const flat = all().map((r) => (r.step === 'nebula' ? { ...r, parallax: { predicted: 140, measured: 60 } } : r));
    expect(leg(checklist(flat), 'nebula').why).toMatch(/parallax/);
    const extra = all().map((r) => (r.step === 'home' ? { ...r, errors: 1 } : r));
    expect(leg(checklist(extra), 'extras')).toMatchObject({ ok: false, why: expect.stringContaining('home') });
  });
  it('tells a step cut by --only from a missing one', () => {
    const only = order().filter((s) => s !== 'nebula');
    const cut = checklist(all().filter((r) => r.step !== 'nebula'), { only });
    expect(leg(cut, 'nebula')).toMatchObject({ ok: null, why: 'not run' });
    expect(cut.ok).toBe(true);
    const short = ['start', 'old-rim', 'boundary'];
    const run = checklist(short.map((s) => row(s)), { only: short });
    expect(run.ok).toBe(true);
    expect(run.legs.filter((l) => l.ok === true).map((l) => l.leg)).toEqual(['arrival', 'rim', 'boundary']);
    expect(leg(run, 'arrival')).toMatchObject({ ok: true, why: expect.stringContaining('arrival not run') });
    expect(leg(run, 'climb')).toMatchObject({ ok: null, why: 'not run' });
    expect(checklist(short.slice(1).map((s) => row(s)), { only: short }).ok).toBe(false); // (start was asked for and has no row)
    expect(checklist([], { only: [] }).ok).toBe(false); // (nothing ran)
  });
  it('judges a step only on what its page can carry', () => {
    expect(['dive', 'ground', 'mini', 'flat', 'terminal'].map(pageOf)).toEqual(['fly', 'fly', 'flat', 'flat', 'terminal']);
    expect(pageOf('back')).toBe('universe');
    const ground = all().map((r) => (r.step === 'ground' ? { step: 'ground', ok: true, errors: 0 } : r));
    expect(leg(checklist(ground), 'land').ok).toBe(true);
    const broke = all().map((r) => (r.step === 'ground' ? { ...r, errors: 2 } : r));
    expect(leg(checklist(broke), 'land').why).toMatch(/ground.*errors/);
    expect(MEASURES.pops.on).toEqual(['universe']);
    expect(MEASURES.errors.on).toEqual(['universe', 'fly', 'flat', 'terminal']);
  });
  it('names a bound for every measure, and the time to the next place at the pulse drive', () => {
    for (const m of ['errors', 'pops', 'workMs', 'map', 'frameMs', 'within9', 'nearest', 'next', 'parallax', 'roll', 'inside']) expect(MEASURES[m], m).toBeDefined();
    expect(NEXT_SPEED).toBe(SHIP.pulse);
  });
});
```

- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run scripts/lib/endless-route.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement**, and wire the script.
  - **`--route` and the checklist**, as above, with its return to `E:1,0` between steps.
  - **Every step's row**, through `record`, as above: the runner's calls after the steps that end on the route's page, and the one line in lane 3's `link` and lane 4b's `arrival`.
  - **Every name in `order()` must be a step the script knows.** The script exits 1 at start, naming any that isn't, so a step a lane renamed is found before the run, not hours into it.
  - **The `nebula` step**, which no lane has added (lane 1's Task 10 Step 6 left it to "whichever lane merges second", and lane 2's plan doesn't add it):
    - in a context of its own (it holds poses), open `#/universe` as `scripts/nebula-check.mjs` does, with the same storage keys and its two waits
    - run nebula-check's three measures through `scripts/lib/nebula-measure.mjs`: parallax and roll at `veil-side`, inside at `in-nebula`
    - record them on the row as `parallax: { predicted, measured }`, `roll: { stars, cloud }` and `inside`, with lane 2's columns beside them
    - shoot `nebula.jpg`

    Any other missing route step stops the run at start (above), naming the lane whose plan owns it.
  - **`record`'s new columns**, after each step, beside lane 2's:
    - `page`: `pageOf(step)`
    - `frameMs`, on the universe's page: the median of 10 frames' wall time, each `performance.now()` taken either side of `await __universe().frames(1)` in the page. That is `universe-check`'s own measure (its `numbers` evaluate, returning `frameMsMedian: r1(sorted[Math.floor(n / 2)])`), over 10 frames, not 20: the step's end isn't a held pose, and in software GL each frame is half a second to a second.
    - `next`, on the universe's page: `nearest / NEXT_SPEED`, to 0.1 s
    - `workBudget`: `universe/budget.js`'s `expanseMs` at the run's tier (`universeBudget`'s, low 1, mid 1.5, high 2), the figure lane 2's header names (`:80`). Lane 2's recorder keeps none: `read()` gives `workMs` alone, printed and not judged.
  - **The map's column where there's no map.** Settled at `4f88ff3b6`: lane 6b calls `onChart` in `step()` and `leg()` alone, and no step off the universe's page goes through them. `record` keeps that rule: `onChart` runs only where `pageOf(step)` is `'universe'`, elsewhere `map` is `'—'`, and the checklist doesn't judge it there.
- [ ] **Step 4: Run them and see them pass.** Run `npx vitest run scripts/lib/endless-route.test.mjs`, then, with the dev server of Browser checks up on 5194, `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route --only start,old-rim,boundary` in the background. Expected:
  - PASS
  - the short run exits 0
  - it prints `rim` and `boundary` `ok`, `arrival` `ok` with `arrival not run` in its `why`, and every other leg `not run`
  - its three rows carry `page`, `frameMs` and `next`
- [ ] **Step 5: Commit.** `git commit -m "The endless check runs the spec's route in its order and prints the spec's checklist, leg by leg, judging each step on what its page can carry"`. The body names the `nebula` step added here, the rows every step now records, and why `--route` puts the ship back before `life` and `fights`.

### Task 12: The full measure, the whole route, the contact sheet, and the hand-off notes

**Files:**
- Create: `docs/superpowers/evidence/endless-universe-lane-4c/HANDOFF-NOTES.md`
- Modify: `docs/superpowers/evidence/endless-universe-lane-4c/README.md`; add `before-4c2/` (Step 0's, at `4f88ff3b6`), `after/`, `endless/`, `contact/`

- [ ] **Step 0: The befores, at `4f88ff3b6`.** Task 1's Step 0 took `mid` alone, at `7d3fb31e4`, before lane 6b came onto the branch, and PR 4c.1's gate measured its frame time at `mid` only (this lane's README). So this task's befores are `4f88ff3b6`'s (lanes 4b, 5b and 6b and PR 4c.1 in, 4c.2 not), each taken beside its after the same hour on the same load: a scratch worktree under `/dev/shm` (`git worktree add /dev/shm/lane-4c-before 4f88ff3b6`, its `node_modules` a link to the main checkout's, its own Vite cache and its own dev server on a free port with the lab config), removed after (`git worktree remove`). Every command of Steps 1 and 2 runs on both sides, the before's from the scratch worktree into `lab/universe/before-4c2/…` and `lab/perf/4c-before2-…`, copied into the evidence folder's `before-4c2/`. Task 1's `before/` and the gate's runs stay the record of what PR 4c.1 alone moved.
- [ ] **Step 1: The scene's numbers, once a side, at `mid` and `low`.** Run these in the background and wait on their exits:
  - **The fourteen baseline poses,** `node scripts/universe-check.mjs --quality <tier> --frames 3 --poses "$BASE" --out lab/universe/after-4c/<tier>`, for each of `mid` and `low` (and `high` if the coordinator asks: one run a tier, since `--out` is ignored when more than one tier runs)
  - **The endless and nebula poses with the arrival**, one run a tier: `--quality <tier> --frames 3 --poses old-rim,above-core,expanse-system,expanse-station,in-nebula,veil-side,arrival --out lab/universe/endless/<tier>` (the before without `arrival`, which isn't a pose there). Copy each to the evidence folder's `endless/<tier>.json` for the next reader.

  Expected, each tier against its own before (`before-4c2/<tier>.json` and `before-4c2/endless-<tier>.json`, Step 0):
  - `crossing: null` at every pose of both lists (Task 7): no pose measures the arrival's crossing, whatever the page's start took.
  - Calls and triangles equal to the before at every pose of both lists. Where traffic or hunters moved them, three runs a side and the `--draws` lists without those ships say they are equal.
  - `arrival` new, its own baseline, measured without its crossing.
  - The pictures are the before's: Tempest is in both, and a held pose has no crossing. Against Task 1's `before/` (`mid`, before the lane), they changed only where Task 2's `SEEN` and the endless poses' skies show the giant, and where lane 6b's or the traffic's draws came and went (lane 6b's README, Task 12). Name those.
- [ ] **Step 2: Frame time, three runs each.** `OUT=lab/perf/4c-after-<tier>-<n> QUALITY=<tier> node scripts/perf-probe.mjs universe`, for `<tier>` `mid` and `low` and `<n>` 1, 2 and 3, against `4f88ff3b6`'s three a tier (Step 0), the order flipped each round as PR 4c.1's gate did, by Global Constraints' noise rule. The `universe` journey started at the home system's edge before and starts at the arrival, above it, after: both in the Core, nearly the same picture. Also give the arrival pose's `frameMsMedian` at `low` and `mid`, each at most 1.15 times the six planet poses' median at that tier (done item 10).
- [ ] **Step 3: The whole route, at mid and at low.** Run `node scripts/universe-endless-check.mjs --quality mid --url http://localhost:5194 --route`, then `--quality low`, against the dev server of Browser checks. This is every lane's steps in the spec's order. Expected:
  - exit 0 both times, or red only where `4f88ff3b6` is red the same, named, each re-run alone before it counts and compared with `4f88ff3b6`'s (lanes 4b, 5b and 6b found: lane 4a's `act` failing "never salvaged it" since the market's hold took the salvage line, `main`'s; lane 3's `travel` planet leg not parking at `low` in software GL; and, without `--route`, the run stopping at `life` after `events`' wormhole, which Task 11's route puts right between the steps. The `fights` step's "something else stayed on" after the leviathan pass is fixed on the branch, lane 4b's `91d1f28ba`.)
  - every leg of the checklist `ok` but those, `extras` included
  - on every universe row: `map: ok`, pops at most 4 px, `workMs` within its budget, `within9` and `nearest` inside the spec's numbers, `frameMs` and `next` recorded
  - no console errors on any row
  - lane 1's parallax, roll and inside within their bounds
  - lane 4a's every kind and lane 4b's every event forced and shot

  Copy both tables and the checklist into the README. In software GL this takes hours: run it in the background with a generous timeout and wait on its exit.
- [ ] **Step 4: The repo's checks.** With the dev server of Browser checks up on 5194 (`BASE=http://localhost:5194` for `navmap-check`, `sector-check`, `links-check`, `wonders-check`, `events-check`, `flare-check` and `entry-check`, which read `BASE`; `PORT=5194` for `flyto-check`, `landing-check` and `online-check`, which read `PORT`):
  - `navmap-check.mjs` (all modes: `desktop`, `phone`, `minimap`, `far` and lane 6b's `endless`), `sector-check.mjs`, `flyto-check.mjs --fake`, `links-check.mjs`, `wonders-check.mjs`, `events-check.mjs rv`, `flare-check.mjs xwing`, `entry-check.mjs`, `landing-check.mjs`, `tour-check.mjs` and `online-check.mjs --fake`
  - then, without it, `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe,/fly`, the build served from `/dev/shm` through a link at `dist`, removed after
  - `tour-check.mjs` serves `dist/` itself (`vite preview`) and runs `vite build` into the checkout's `dist/` when it is older than the source (`tour-check.mjs:86-96`): a 1.6 GB build where the session forbids one. So it runs while that link is in place, the build made after the last change to the source, and prints `dist/ is up to date`; or with `--no-build` against the link

  Expected: each as at `4f88ff3b6`, a check that fails run there too the same hour. Known red there (lanes 4b, 5b and 6b's notes): `navmap-check.mjs desktop` at its eleventh step, "it opens at the neighbourhood's zoom" (lane 6b's finding 23); `sector-check.mjs`'s waits on the wall's clock (2.5 s after M, 400 s back through the portal, 1,200 s home); `flyto-check.mjs --fake`'s "it goes by the portal first"; `links-check.mjs` and `wonders-check.mjs` looking for `.universe-navmap-btn` 2 s after the ship, which comes once the world is on, 6 to 9 s here (both read `BASE` now); the smoke's 90 s for a canvas on `/` and `/universe`; and `landing-check.mjs`'s crews more than its two minutes under load. One that failed then is noted, not fixed here.

  Each that loads `#/universe` in a fresh context now starts at the arrival, above the home system rather than at its edge. The owner's rule is that every check works after as before. So a check that fails now because its own steps assumed where the ship starts (at the home system's edge, with no gentle event, with no column crossing) is fixed here, not left as a finding:
  - give it the start it assumed in its own init script, as the checks already set `tp-universe-ship`: a link (`#/universe/<id>`, which starts as today) or a `tp-universe-where` save at the spot it needs
  - never loosen what it checks
  - name each one, and why, in a commit of its own, `git commit -m "<check> starts where it always assumed, now a new pilot arrives above the home system"`, before Step 8's
- [ ] **Step 5: The contact sheet, in front of the owner.**
  - Run `node scripts/planet-contact-sheet.mjs` (lane 5a's). Expected: it prints `<out>: N planets` (24 when the October plan was written; lane 5b's README has the last count).
  - Copy `sheet.png` as JPEG at 80, under 1 MB, to `contact/sheet.jpg`.
  - Look at it as lane 5a's Task 13 says: no two neighbours alike, land and sea where the type has them, no flat plane, the orbit's colours the ground's (since lane 5b, a landable planet's map from orbit is baked from its real ground). Write what you see in the README in a sentence.
- [ ] **Step 6: The spec's ten, checked.** The README gets a table, one row per "What done looks like" item. Each row says where it's checked: the pure test by file, the route's leg, the repo's check, or the shot for the owner to judge. It says pass, fail or for the owner:
  - 1, no end, no edge, no ceiling: `climb`, `old-rim`, `boundary`; lane 2's no-ceiling test
  - 2, populated: lane 2's `density.test.js`; every row's `within9` and `nearest`; lane 4b's `life`
  - 3, more than planets: lane 4a's catalogue test (32 kinds) and `kinds`; lane 4b's pacing test (30 events, three in ten minutes) and `events`
  - 4, every place you see: lane 3's tests and `travel`, `pick`, `dock`
  - 5, nebulae stay put: lane 1's `nebula` (parallax, roll, inside); lane 4a's gargantuan parallax
  - 6, unique and landed: lane 5a's tests, `dive`, `ground`, `back`, and the contact sheet
  - 7, the map: lanes 6a and 6b's tests, `map` and `mini`
  - 8, the first minute: Tasks 1–6 here, `start` (a desktop and a phone held upright), `portal` and `arrival`, and `arrival.jpg` and `arrival-phone.jpg` for the owner. It is in the Core, beside the site's own pages (finding 1).
  - 9, nothing lost: `npm test`, the repo's checks in Step 4, the replaced assertions listed by each lane (this lane's: `gargantuans.test.js`'s one line), and "Start over" giving a first visit again (`resume`'s round 3)
  - 10, phones fly: the `low` route and Step 2

  Every row that isn't a pass says why, in a sentence.
- [ ] **Step 7: The hand-off notes.**
  - **"Landed":**
    - every module above by path, with its interface in one line
    - `tp-universe-where`'s shape, its `t` on the shared clock and its sector bound, and that "Start over" forgets it (`VISIT_KEYS`) after saying so (`RESTARTING`)
    - `easeOut`'s move to `lib/ease.js` (the renderer lends it on), so `flight.js` reaches no three.js
    - the arrival in the Core, its park made for the open part of the visitor's screen, the sight to the giant
    - Tempest, the core's one arrival giant, far discs at every core pose and park
    - the `arrival` pose (named only), measured without its crossing, and `universe-check`'s new `crossing` field
    - the steps `start` (the arrival), `portal`, `resume`, `home`, `mini`, `nebula` and `--route` (and its return to `E:1,0` between steps), `endless-route.mjs` with its `page` rule, `record(name, p)` and the row every step now records, and `scripts/lib/endless-first.mjs`
    - the crossing on the nav map's chart through lane 6b's `traffic.chart`, with no code of this lane's
    - any repo check given a start in Step 4, and why
    - where the endless baselines are now (`endless/<tier>.json` here)
  - **"Left":**
    - **For the owner:** `arrival.jpg`, `arrival-phone.jpg` and the contact sheet, to judge "a wow" and "unique" by eye; the giant on the home system's sky in the pictures `SEEN` names (finding 2); the arrival in the Core rather than by a world (finding 1).
    - **For the coordinator's PR body:** the README's ten-row table, the full route's checklist, and the before and after of the poses that show the giant and of `arrival`.
    - **`HANDOFF-universe.md`, when folded:** the save key `tp-universe-where` joins the owner's list of keys that must never be lost or reshaped, and `lib/restart.js`'s `VISIT_KEYS` holds it. `tp-universe` is lane 6b's database, which "Start over" leaves as it is (finding 24). The "after lane 2" bullet's 4c items (the arrival's gargantuan, a take-off over a save, the dive's place) are done.
    - **For the owner, on a phone held upright:** `arrival-phone.jpg`. The giant is bigger than half the open part, its middle in the top sixth (finding 22).
    - Any finding from the measure.
- [ ] **Step 8: Run the gates and commit.** Run `npm run lint`, `npm test`, `npm run build -- --outDir /dev/shm/lane-4c-dist --emptyOutDir` (then `rm -rf /dev/shm/lane-4c-dist` and `git checkout -- public/github.json` if the prebuild rewrote it) and `node scripts/health.mjs --check --skip build`. Expected: all green, within budget, with `boundary-breaks` and `cycles` at Task 1's numbers. Then `git add docs/superpowers/evidence/endless-universe-lane-4c && git commit -m "Lane 4c measured, the whole route run in the spec's order, the contact sheet, and the hand-off notes"`. Nothing under `lab/` is added (it's ignored).

---

## What later lanes consume

This is the last lane. These are what the coordinator's PR, and any later work, reads.

| Name | From | For |
|---|---|---|
| `ARRIVAL_GIANT`, `ARRIVAL_SIGHT`, `arrivalClearings()` (the sight's spheres), `HOME_KEEP`; `fullSector(universe, sx, sy, sz, { clearings })` | `expanse/gen/arrivalGiant.js`, via `expanse/shared/gen.js` | a change to the arrival's giant |
| `ARRIVAL_VIEW`, `ARRIVAL_FRAME`, `View = { w, h, rect }`, `ARRIVAL_ID`, `STATIONS`, `arrivalPark({ turn, near, view })`, `arrivalAt(rand, view)` (with its `turn` and `near`), `arrivalShot(park, view)`, `arrivalLane(park, view)` | `universe/arrival/parks.js` | anything that frames or moves the arrival |
| `WHERE`, `whereOf`, `readWhere`, `shipOfWhere`, `inTheWay`, `clearToResume`, `readSaved`, `writeSaved`, `farFromHome` | `universe/arrival/where.js` | anything that reads where the pilot left their ship (the flat map, a future "continue" button) |
| `RESTARTING` (`'tp:restart'`, sent by `restartSite` before it forgets); `VISIT_KEYS` with `tp-universe-where` | `lib/restart.js` | anything that saves as the page goes, which must stop when the site starts over |
| `easeOut` | `lib/ease.js` (the renderer lends it on) | a pure module that needs it without three.js |
| `startPlan({ sel, link, saved, shared, view, rand, places })` | `universe/arrival/start.js` | any new way into the map |
| `createFirstMinute` (its deps' `view()` the canvas and its open part): `start({ sel, link })`, `started`, `update`, `heard`, `straightIn`, `portalDue`, `save`, `debug` (`plan`, `arrival`, `saved`, `lane`, `line`, `offset`, `save`), `dispose`; `__universeDebug.first`; `__universe().start` | `universe/arrival/firstMinute.js`, `scene.js` | the checks |
| `traffic.cross(pts, { kinds, speed, event })`, `traffic.progress(id)`, `traffic.end(id)` | `traffic.js` | a column on any lane, following one group and ending it |
| `ARRIVAL_WORDS` (`giant`, `here`, `back(name)`); `NAV.home`, `NAV.homeTitle`, `NAV.homeWait`, `NAV.homeJammed` | `words.js` | |
| `FlatMap({ selected, onSelect, saves })` | `universe/FlatMap.jsx` | the flat map's ship |
| `homeOffer`, `HomeOffer`; the page's `travel(id, drive, { keep })` | `chart/home.js`, `chart/HomeOffer.jsx`, `pages/Universe.jsx` | any press that shouldn't change the drive picked |
| `FIRST_POSES`, `poseFor('arrival')`; `universe-check`'s named-only `arrival` and per-pose `crossing` | `poses.js`, `scripts/universe-check.mjs` | every later measure |
| `ROUTE`, `SWEEPS`, `EXTRAS`, `PAGE`, `pageOf`, `NEXT_SPEED`, `MEASURES`, `order`, `checklist(rows, { only })`; `--route`; `record(name, p)`, a row for every step on the page it ran on; the `page`, `frameMs`, `next` and `workBudget` columns; the steps `start` (the arrival, and its phone shot), `portal`, `resume` (with Start over), `home`, `mini`, `nebula` | `scripts/lib/endless-route.mjs`, `scripts/lib/endless-first.mjs`, `scripts/universe-endless-check.mjs` | every later lane's whole-route run |
| `packages(entry)` and the arrival's two `describe`s | `universe/places/weight.test.js` | any later pure module of the arrival's, or page that reads the save |

## Assumptions about other lanes' work, checked on 2026-11-30

Each was checked against `ed6c9bf90` (and lane 6b's plan on `eu/lane-6b`), and those Tasks 5 to 12 read were checked again against `4f88ff3b6`, with lane 6b's code in (the second pass). Where one is false, the task above follows the code and keeps the behaviour this plan asks for.

1. **Lane 4a's `gargantuans.js`** exports `ARRIVAL_BASE` (4), `ARRIVAL_MAX` (1), `ARRIVAL_GARGANTUANS` (`[]`), `checkGargantuan`, `gargantuanKeeps` and `GARGANTUAN` (`{ far: 45000, tries: 200, home: 20000, systems: 2000 }`). `fullSector`'s `arrivals` defaults to `ARRIVAL_GARGANTUANS` in the shared universe's core alone, and more than one throws. The `giant` form's row carries `size`, `body`, `axis`, `light` and `colors`, and its keep is one sphere of `size × 1.05`. **Holds.**
2. **Lane 4a's `fullSector`** keeps appended systems off a list of spheres by their reach and passes `ctx.keeps` to the lattice and `roomFor`. A list row carries `extent` (0 or absent for a row that stays put). **Holds.**
3. **Lane 4a's mesh reach** was planned as `gargantuans/rules.js`'s `nearOf`, with `createGargantuans(…).debug.rows()` and `screen(id)`. **Changed:** the mesh's weight is `expanse/scene/giants.js`'s `giantK(dist, row)` (lent by `expanse/shared/levels.js`: whole within `GIANT.near`, 30,000, of its edge, gone by 1.2 × that), the far look is `giantParts` discs in the far layer, and there is no gargantuans debug on `__universeDebug`. Tasks 1, 2 and 10 read `giantK`, the expanse's sectors and lane 3's `places.screen`.
4. **Lane 4a's `things/clear.test.js`** reads only the generated giants (`:w3`) and skips the gargantuans' forms in its near rule. **Holds:** nothing to narrow.
5. **Lane 4a's `hexOf`** is `gen/catalogue.js`'s, and `universe/shared/space.js` lends `tint` and `PALETTE`. **Holds.**
6. **Lane 3's face** is `expanse/shared/gen.js` (the pure one) with `gen.test.js` pinning its names (`GEN`); `expanse/shared/space.js` is lane 2's drawn Expanse with three.js. **Changed** from the plan's `space.js`/`shared.test.js`. `places/ids.js` has `canonicalPlace`, `isPlaceId`, `FURTHEST` and `atTime(place, t, out)`. `scenePlaces` has `park(id, from)`, `find`, `fetch`, `missing`, `here()` (`{ id, place } | null`), `resolve(id)`, `solids()`, `screen(id)` and `look`. Its start expression and `places.missing(props.startAt)` line sit in the spawn block (`scene.js:2337-2338`), and `/universe/<E: id>` starts parked at the place. The scene keeps `state.spaceT`. **Holds.**
7. **Lane 4b's `createSceneEvents`** has `arrive()`, and its spawn line `if (!props.startAt) events.arrive();` is in the spawn block (`scene.js:2345` at `4f88ff3b6`). `traffic.js` is lane 4b's, with `convoy(ship, side, { ports, solids })` (`:623`), `MAX` (`:221`), the file's own `end(g)` (`:406`) that `clear()` and `setCrew` use, `escort`, `pulled`, `groups` (`:705`) and, since lane 6b, `chart` (`:711`). Its `arrival` step is in the endless check (`scripts/lib/endless-arrival.mjs`). `holdPose` calls `events.clear()`. **Holds.**
8. **Lane 5b's landing** emits `{ type: 'land', what: 'hand' | 'turned' | 'cancel', id, … }` through the scene's `emit`, and `state.dive` is set from the dive's start (the landing's `begin`). A take-off returns to `/universe/E:…`. **Holds.** Its `events.clear()` in the dive's `begin` (lanes 4b and 5b's notes: "whichever merges second") wasn't in `scene.js` at `ed6c9bf90`. **Landed since:** it is in the dive's `begin` at `scene.js:798` (`941511b83`), on the branch at `4f88ff3b6`.
9. **Lane 6b's `createSceneChart`** returns `{ ready, heard(e), named(ids), rows(q), debug, dispose() }`; `named` resolves through `places().resolve`, which never builds, and adds a knowable id (a gargantuan's card ranks it 80, over `KNOWN.least`, 20); `__universeDebug.charted.known()` lists the table. `where()` moves to `whereNow.js`, and NavMap's status gains the holder's line. **Holds at `4f88ff3b6`:** `createSceneChart` is made at `scene.js:799`, the line above `createScenePlaces` (`:800`), whose `emit` calls `charted.heard` and whose `named` dep is `charted.named`; `named` resolves through `places()?.resolve?.(id)` and adds `'named'` when `knowable` (`things/cards.js`'s `giant` chart is priority 80); `heard` records through `canonicalPlace`, so a hand-made place is never in the table; `debug.known()` is `[{ id, how, t }]`, at `__universeDebug.charted` (`:5735`); `where()` is `whereNow.js`'s `createWhere`, made at `:6122`; the holder's line is `NavMap.jsx:366`; and the page hands `<NavMap>` the handle's `chart`, `look` and `fetchPlace` (`Universe.jsx:671-673`). Lane 3's tags hand `named` the ids newly shown (`scenePlaces.js`'s `tell`), but only within 45,000 ship-lengths of the nose, about 11,700 units, so Tempest, 54,000 out, still needs Task 6's call.
10. **Lane 6a's `FlatMap.jsx`** was planned. **Changed:** there is none. The flat map is `UniverseMap.jsx`'s `MiniMap`, which takes `ship` (`g.minimap-ship`, `data-edge` when pinned) but not `useChartView`'s `ship`. `scripts/lib/navmap.mjs` has `shipOnChart`, and since lane 6b `toSystem`, `sectorStop` and `systemStop`; `navmap-check.mjs` has `desktop`, `phone`, `minimap`, `far` and lane 6b's `endless` (`scripts/lib/navmap-endless.mjs`, its shots 19 to 25). `NavMap.jsx` keeps `hyper` and `canFly` (`:194`, `:196` at `4f88ff3b6`) and its status block (`:361`).
11. **Lane 2's `scripts/universe-endless-check.mjs`** has named steps, `--only`, a per-step recorder (`pops`, `workMs`, calls and triangles, `within9`, `nearest`, errors), `__universeDebug.teleport(x, y, z, heading, pitch)`, and a `start` step that loads `#/universe` with `tp-universe-ship` set to `"falcon"`. Its steps are `start`, `old-rim`, `boundary`, `system`, `climb`, `gargantuan`, `kinds`, `act`, `events`, `life`, `fights`, `travel`, `dock`, `pick`, `link`, `flat`, `terminal`, `dive`, `ground`, `back`, `weigh`, `gas` and `arrival`. **Changed:** the sweep of things is `kinds`, and there are no `ore`, `hazards` or `wormhole` steps; lane 6b added `map`. It records no `frameMs` and no `next`; Task 11 adds them. It was 892 lines at `ed6c9bf90` and is 745 at `4f88ff3b6` (lane 6b moved `kinds` and `act` to `scripts/lib/endless-things.mjs` and `gas` to `scripts/lib/endless-gas.mjs`, and added the `map` column and step).
    - **The recorder is `step()`'s alone** (checked at `4f88ff3b6`): `read()` and lane 6b's `onChart`, after `start`, `old-rim`, `boundary`, `system`, `climb` and `gargantuan`; every other step prints its own lines and leaves no row, and `start` runs first in every run, outside `runs()`. Tasks 10 and 11 give every step a row through `record`.
    - **Lane 1's `nebula` step is missing.** Task 11 adds it.
12. **The scene** has the spawn block, `takeArrive` and `let arriving`, `fly()`'s portal block reading `arriving` and calling `gunThrough()`, `emit`, `render()`'s first-frame camera blend testing `!state.sel`, `onHidden`, `dispose()` and the two dev hooks, at the lines Task 6 gives. `holdPose` (`:5682`) clears hunters, meteors, mines and events but not traffic, and sets `state.held` for good. **Holds** at `4f88ff3b6`'s lines, which Task 6 gives.
13. **`ctx.rt.saves`** is `runtime/local.js`'s `localSaves()` (`runtime/index.js:99`), the same object the flat map gets from `localSaves()`, so a key registered by one reads unwrapped for both. **Holds.**
14. **`universe` in the scene** is the bigint `ctx.universe` or `UNIVERSE`, and a pocket universe's differs from `UNIVERSE` (`pocket: universe !== UNIVERSE` is what lane 5b's landing is handed). **Holds.**
15. **No lane before this one** wrote `tp-universe-where`, or changed `spawn`. **Holds.** The neighbourhoods lane (main, 2026-11-18) changed `STARTS` to the Core's one row (`'sun'`), and `startAt` no longer picks a far world; `ship.test.js` pins it.
16. **Lane 2's `expanse.solids()`** gives the built generated bodies, `[{ id, at, r }]`, one array reused every frame. **Holds** (`expanse/scene/expanse.js:323-362`).
17. **Lane 4a's `--t` and `--png`** on `universe-check.mjs`, and `scripts/same-pixels.mjs`, were planned. **Changed:** neither is on the branch. Task 1 compares `station` by its `--draws` lists.
18. **`src/pages/Universe.jsx`**'s `travel(id, d, { tour })` starts with `setDrive(d)` (`:511-512`), and NavMap's `onTravel` is `(id, d) => travel(id, d)` (`:678` at `4f88ff3b6`). **Holds**; lane 6b changed the page's map handle and NavMap's props (`:671-673`), not these. `travel` closes the nav map (`setCharting(false)`, `:513`).
19. **Lane 4a's `ctx.keeps`** is a list of plain `{ at, r }` spheres, which the lattice keeps clear of by `(THING_NEAR + 1) × size` and `roomFor` by a row's size and extent, and appended systems keep off the same spheres as `big`'s by their reach. **Holds.**
20. **The universe page's layout at a first visit** (`index.css`, `universe.css`, `thumbs.css`, `UniversePanel.jsx`): `--nav-h` is 68, and 76 from 768 px wide. **Changed:** flying with a fine pointer from 768 px wide, the panel lies over the map (`--panel-over: 1`), so `measure()` gives no side and a desktop's open part doesn't change with the panel; a touch screen keeps the side panel. A phone held upright (`pointer: coarse`, 767 px wide at most, 501 px tall at least) has the sheet at 38svh, and the thumbs' grid of four rows (52, 52, 52 and 76, gaps of 8) hidden until the sheet is put away, which the launch does (`Universe.jsx:428`). The panel's "Start over" is `UniversePanel.jsx:141`.
21. **`measure()` has run before the spawn**, so `size` and `state.rect` are the canvas's. If not, `first.start` is handed a view with `w` under 2 and the park is `ARRIVAL_FRAME`'s (Task 2 pins that). **False** at `4f88ff3b6`: a page that knows its ship as it loads spawns as the scene is made (`setShip(props.ship ?? null)`, `scene.js:5631`), and `measure` first runs in the runtime's `resize` (`:5929`), after; so at the spawn `size` is `{ w: 1, h: 1 }` (`:1322`) and `state.rect` `cover({ w: 1, h: 1 })` (`:1337`). Task 6 makes the arrival's park again for the measured view on its first update.
22. **The endless check runs on Vite's dev server**, as `universe-check` does, so a step can `import('/src/…')` in the page. `__universeDebug.state` is the scene's `state`. **Holds.**
23. **`easeOut`** is defined only in `lib/three/renderer.js` (`:290`), and nothing takes it from `flight.js`. **Holds** (six importers of the renderer's).
24. **Lane 3's `places/weight.test.js`** has `reach`, `GENERATOR`, `LOADS_NAV` and `ROOT`, and imports `readFileSync`, `FROM`, `SIDE_EFFECT`, `resolve` and `uncomment`. **Holds.**
25. **Lane 4b's traffic** keeps a group's `t` running 0 to 1 along its lane, its `id` from `nextGroup`, and `setCrew`'s clear of every group on a change of side (`traffic.js:429-440` at `4f88ff3b6`). **Holds.**
26. **The worlds' places** (new): every fandom world is in a neighbourhood one to three and a half sectors out (`neighbourhoods.js`), none in the core sector, and the Core holds the sun, the six stations and the wonders round them (Aurelia, Glacia, the Maw, the Wanderer, the Graveyard). **Holds**, and is why the arrival is the Core's.
27. **Lane 6b's hand-ons to this lane** (its notes' "Left", second pass). An arrival marks its world visited, through `charted.heard` or the table: **not here**, since the arrival's world is the hand-made home system, which the table doesn't hold; Tempest is marked named (Task 6). Its `kinds`, `act` and `gas` steps are edited in `scripts/lib/endless-things.mjs` and `endless-gas.mjs`, not in the check: this lane edits neither. A second table in `tp-universe` would take that database to version 2: this lane adds none (`tp-universe-where` is in `rt.saves`). `holderLine` (`chart/navList.js`) is there for an arrival's card: the arrival has no pick, so no card, and the nav map's status already shows the holder. The mini-map's `ship` waits for the save: Task 8. **Holds.**
28. **The check's dev server** (second pass). A server on the project's own config refuses what comes from this checkout's linked `node_modules` (its fonts, the basis transcoder) with 403s, which the endless check counts as console errors; lane 6b ran against one with that folder allowed (`server.fs.allow`). **Holds**: Browser checks has this lane's.

## Findings for the coordinator (spec against code)

1. **The arrival is in the Core (revised).** Spec C parks a new visitor "on the day side of one of three or four chosen fandom worlds" with "a gargantuan placed by hand behind it". On 2026-11-18 the owner moved the worlds out to seven neighbourhoods one to three and a half sectors away and asked that a first visit start at the site's own pages ("when we spawn (first time) we spawn at the résumé and those things", the neighbourhoods design's done item 1 and section C); `ship.js`'s `startAt` does that today. So this plan arrives above the home system's edge, facing the sun and the stations, with Tempest behind them, and keeps the rest of spec C's arrival.
   - The other reading, for the owner: arrive by a world out in its neighbourhood, 200,000 to 460,000 from home. Spec C's "a gargantuan placed by hand behind it" would then be one giant a world, each in a sector of its own: the universe's residues are `(1, 1, 0)` (`residuesOf(UNIVERSE)`), so no sector at `sy` 0 holds a generated gargantuan, and "at most one a sector" holds. A scratch run on 2026-11-30 put a giant about 34,000 behind each of Hero Reach's three worlds (Marvel, Invincible, Transformers, round their sun Ember) and the Stage's Music, each on its world's night side so a park on the day side sees it behind the world (day dot 0.91 to 0.99): none would build its mesh at a baseline pose (Music's only at `in-nebula`, unless 40,000 behind); Transformers' would be in no measured pose's 3 × 3 × 3 and Invincible's only in the `expanse-*` poses'; Marvel's falls in sector (1, 0, −1), beside the Core, and Music's beside Earthside, so each could show on those baseline poses' skies. Earthside's Travel and the Old Roads' Hogwarts share a neighbourhood with baseline poses, whose giants would build their meshes there. That reading also needs `fullSector` to read arrival rows outside the core and Task 2's parks back on the worlds' day sides. The owner's call; this plan builds the Core.
2. **The giant is on the home system's sky, at no draw cost (revised).** Its far look is lane 4a's discs in the far layer's one `Points`, so it adds no call and no triangle at any pose; its mesh is built only within 41,500 of its middle, and every core pose and park is 52,000 or more away. The pictures it shows in (`falcon-sun` and `belt` by a scratch run on 2026-11-30; no endless or nebula pose) change on purpose; Task 2 names them. With the far layer's disc budget full, the giant's discs take room first (`discs.js`), so one far body's disc may give way at such a pose; the README says whether any did.
3. **Lane 4a's clearance for generated giants** (the far plane and their size from every baseline point) reads only `:w3`, and Tempest is held to its purpose (no mesh at a baseline pose) by Task 2's pose test. Nothing of lane 4a's changes.
4. **"Generated traffic crossing between."** The arrival is in the hand-made core, where lane 4b's traffic is the crew side's, as today. The crossing is a column from the traffic system laid across the view (`traffic.cross`), so "generated" is read as "the traffic system's", not a generated system's.
5. **Spec G's "`rt.store` table `universe-known`"** is lane 6b's table in a database of its own (`tp-universe`, lane 6b's finding 2). This lane only marks the giant named at the arrival. Spec G's other row, `tp-universe-where`, is in `rt.saves`, as the spec says.
6. **Pocket universes neither arrive nor resume.** There is no giant in a pocket's core, and the save is the shared universe's. A pocket starts by `startAt`, as today, which is the spec's "fallback".
7. **A returning pilot gets a line too** ("Back where you left off: …"). The spec asks a line only of the arrival; a pilot resumed 9 million out is helped by one. My call.
8. **"The map's Home"** is read as one press that flies you to the Home station (lane 6b's finding 13 left it to this lane). The chart's "Home system" chip still only moves the chart.
9. **The core's generated content keeps off the home system and its line of sight to the giant (revised).** The home keep-out (8,000) already holds every park; the sight's spheres keep every generated system, planet, thing and list row off the giant's disc from every park, which Task 2 pins over the seeded core. One `rng` throws all the core's darts, so a system turned away moves every later one; nothing stored names a core system, since every lane ships together.
10. **The first frame's camera** for a resume is straight in behind the ship, as for a pick, not the 1.8 s swoop from the home overview: from 9.6 million out that swoop would cross the universe in a blur. The arrival keeps the swoop (revised): it is the home system, which the overview frames. Links keep today's framing.
11. **The cockpit's portal arrival moved** into the first minute's module, its behaviour pinned by a test. It was the only other code deciding where a new ship comes out.
12. **"A wow" isn't a test.** Composition is pinned: the home system's share, the stations in view, the giant's place and size and the crossing, on a desktop, a wide touch screen with its panel open and put away, and a phone held upright with its sheet up and put away. Whether it is a wow is the owner's eye on `arrival.jpg` and `arrival-phone.jpg`.
13. **`perf-probe`'s `universe` journey (revised)** starts in the Core before and after: at the home system's edge (`startAt`), then at the arrival above it. The arrival pose's own frame time is still the measure of done item 10 here (Task 12, Step 2).
14. **Lane 3's `here()` names the system between its planets.** A system's zone is its park in the gap past its planets' bands, so a pilot exploring between the planets is "at" the system. A resume that re-parked at the save's place would carry them out to the system's park ring, often. So the resume never parks by place: it keeps the pilot's offset from the place, which moves the ship only for a planet, a moon or a moving thing (Task 6).
15. **The saved spot can't be checked against generated bodies at the start.** `startPlan` runs before any generated sector is at hand, so it knows only the hand-made `SOLIDS`. A planet or a moon that has come round onto the saved spot is found by the settle once its system is built (lane 2's `expanse.solids()`), and the ship is parked off it. Until then a parked ship it reaches is pushed to its surface by `step`, with no crash at no speed.
16. **The canvas is shown long after the scene starts in software GL** (a minute or more here), and seconds later on a slow phone. A line timed from the spawn could be over before anyone sees it. The line runs from the first frame the host's `data-gl` is `'on'`.
17. **`holdPose` clears hunters, meteors, mines and events, but not traffic** (`scene.js:5682-5697` at `4f88ff3b6`). From this lane every pose's page starts at the arrival, and the crossing has started by the time a pose is held. The first minute ends its own crossing at a held pose and starts none; other traffic at a pose is as it was before this lane. `universe-check` records `crossing` at every pose and fails on one.
18. **The endless check's rows aren't all on the universe's page.** `dive` ends on `/fly`, `ground` walks there, and `mini`, `flat` and `terminal` have no scene. The spec's records (pop-ins, the places in view, the map's marker) can't be read there. Each row is judged on what its page can carry (Task 11), and no measure is dropped where it can be read. Lane 2's recorder had no frame time and no time to the next place; Task 11 adds both.
19. **The page's `travel` sets the drive picked** (`Universe.jsx:512`). Home always jumps, so a press would otherwise change a pilot's chosen drive to the jump for every later trip. Home passes `{ keep: true }`, a new option of the page's `travel`; every other press sets the drive as today.
20. **Home always jumps, at any distance.** From 9.6 million out, the drive picked could be hours (super speed about 3 h, cruise about 9 h), and from the furthest neighbourhood a few minutes; `travel(id, 'hyper')` falls back to super speed at once while the jump charges or is jammed. Home waits for the jump in the open map and says so. Closing the map drops the wait.
21. **`tp-universe-where`'s `t` is the shared clock** (`state.spaceT`, `Date.now() / 1000`, or 0 under reduced motion), not the page's `wall()`, which starts again on each page. The settle needs where the place was when the pilot left it.
22. **On a phone held upright the giant can't be lowered by the park.** Its place on screen is where it is and the chase camera's 12° tilt. The park is about a thousand off the sun and the giant 54,000 away, so where the ship parks moves the giant by under a degree. On a phone its middle is in the open part's top sixth and its top is past the bar; on a desktop it sits about a quarter of the way down, whole. Lowering Tempest would push a desktop's home system to the foot of its open part. The owner's call, on `arrival-phone.jpg`.
23. **The open part (revised).** The view is centred in the open part (`measure()`, `cover()`), and a park made for the bare canvas puts a phone's home system under the sheet. Since the flight core's HUD, a desktop flying with a fine pointer lies its panel over the map (`--panel-over`), so its open part doesn't change with the panel; a touch screen's still does. Upright, the thumbs' grid has four rows (336 px as a sheet), hidden while the sheet is up, and a first visit has the sheet up (321 px) until the launch tucks it. A fixed park can't fill both a phone's open part (0.54 of the canvas's height) and a desktop's (0.89) within one range, so the park is made for the open part at the spawn (Task 2).
24. **"Start over" and the saved position.** "Start over" (`restartSite`) forgets the visit's keys and reloads, and on the universe page the reload fires `pagehide`, which saved the position straight back. `VISIT_KEYS` now holds `tp-universe-where`, and `restartSite` sends `RESTARTING` first, after which the first minute writes nothing.
    - Lane 6b's known places (`tp-universe`, IndexedDB) aren't in `VISIT_KEYS`, which reads `localStorage` only. A pilot who starts over keeps the places they had come to know: the owner's call whether that is part of "as on a first visit".
25. **The first minute is made where the scene's clock doesn't exist yet.** It is made after lane 4b's events, above `const size`, `const state` and `const wall`, so a thunk called while it's made throws. Making it calls none of them, and the portal's 12 s are stamped on its first `update` (Task 6).
26. **The portal arrival's key is fresh for 20 s only** (`lib/arrival.js`'s `FRESH`), and in software GL the scene is made a minute or more after the page starts. So the `portal` step seeds it with an `at` ten minutes ahead. On a real phone the cockpit's launch hands over within a second or two.
27. **`flight.js` reached three.js** through `lib/three/renderer.js`'s `easeOut`, so anything pure that took `FOV` or `cover` from it did too. `easeOut` moves to `lib/ease.js`, and the renderer lends it on unchanged to its six importers.
28. **The crossing's lane** is 0.2 of the way to the sun at the ship's pace (6 × `PACE`), so its ships read as ships and it crosses in well under a minute; Task 5 measures both on today's park.
29. **The arrival parks further out than the home system's edge** (new). The neighbourhoods design starts a new pilot "at the home system's edge (`HOME_RADIUS + 1.5` from the sun)", where the sun is 26° across and overflows the top of the frame, leaving no room for a giant above it. The arrival parks about 920 from the sun on a desktop and 1,520 on a phone, a few hundred above the disc, so the six stations and the sun sit low in the frame and the giant above. `startAt`, the fallback, keeps the edge.
30. **Lanes 4b and 5b's `events.clear()` in the dive's `begin`** (new) isn't in `scene.js` at `ed6c9bf90` (both lanes' notes leave it to "whichever merges second"). It is the coordinator's for the merge. **Settled** (second pass): it is in the dive's `begin` at `scene.js:798` (`941511b83`), on the branch at `4f88ff3b6`.
31. **The arrival is parked before the canvas is measured** (new, second pass). A first visit with a ship spawns as the scene is made, before the runtime's first `resize` measures the canvas, so a park made then is a desktop's on a phone too. The first minute makes it again on its first update, which comes after the `resize` and before the first frame is shown, with the same turn and nearness (Task 6). Nothing of Task 2's composition changes.
32. **The whole route stops at `life` after `events`** (new, second pass: lane 6b's notes). Lane 4b's `events` step ends on the wormhole's throw, 62 sectors out, and its `life` step finds no system held by a side round the ship and throws. Task 11's `--route` puts the ship back at `E:1,0` before `life` and `fights`, changing neither step; a run in the script's own order stops there as before, lane 4b's or the coordinator's to settle in the steps.

## Spec coverage

- **Done item 8, "The first minute is a wow":**
  - beside the site's own pages (the owner's start in the Core), filling a good part of the frame: Task 2, measured in the part of the screen the view is drawn in, on a desktop and a phone held upright
  - a gargantuan placed by hand behind it, beyond 20,000, big enough to own the sky: Tasks 1 and 2
  - traffic moving through: Task 5
  - a gentle event: lane 4b's rule, called from Task 6, checked by lane 4b's `arrival` step
  - one line naming where they are: Tasks 2 and 6, shown from the first frame the visitor can see it
  - all of it in the browser: Task 10's `start`, at 1280 × 720 and at 390 × 844 with touch, and `arrival.jpg` and `arrival-phone.jpg` for the owner (Task 12)
  - nothing generated between the park and the giant, and the park in a populated place: Tasks 1 and 2
- **Section C, the first minute:**
  - "a new visitor with a ship (`startAt` with no saved position)": Task 4
  - "`startAt`'s other starts stay for the arrival's fallback": Task 4 (`'fallback'`), with `ship.js` untouched
  - "a returning pilot resumes where they left off": Tasks 3, 4, 6, and Task 10's `resume`, between the planets (never moved) and by a planet (the offset kept). "Start over" makes them a new visitor again (Tasks 3 and 6, `resume`'s round 3).
  - "the map's Home takes them back to the core": Task 9 (always the jump, waiting out a charge), and Task 10's `home`
  - "`/universe/<id>` behaves as today": Task 4's order, and Task 10's `link` with a save, lane 5b's take-off included
- **Section G:**
  - `tp-universe-where` (sector, position, heading, the place) in `rt.saves`: Task 3, written by Task 6, with the shared clock's `t` beside them for a moving place
  - the known-places table (ids only, 2,000 at most, oldest dropped): lane 6b's Task 2. This lane marks the giant named (Task 6).
- **Lane 6a's hand-on:** the mini-map's `ship` from the saved position: Task 8, and Task 10's `mini`.
- **Lane 5b's hand-ons:** a take-off's `/universe/E:…` over a save starts at the planet (Tasks 4 and 10), and the save names the planet dived at (Task 6's `land` write).
- **The whole-route check** (the index's "the arrival (4c)", and this lane's ownership of the run):
  - the route's start: Task 10
  - the spec's order, its nine legs and two sweeps, and its records (pop-ins, frame time, places in view and the time to the next, the nebula's parallax and roll, the map's marker, console errors): Task 11, each judged on the pages that can carry it, with frame time and the time to the next added to the recorder, and lane 1's step added
  - one run at `mid` and `low`: Task 12
- **The contact sheet in front of the owner:** Task 12, Step 5.
- **Done item 9:**
  - every existing test unchanged but lane 4a's one line, which this lane fills (Task 1)
  - "Start over" replays the site as on a first visit, the arrival included (Tasks 3 and 6)
  - the cockpit's portal launch of Rick's cruiser, moved, still comes out in his dimension (Task 6's test and `portal` step)
  - `startAt`, `STARTS` and their tests as they were
  - every route as before (Tasks 4 and 10)
  - every dev hook kept, `__universeDebug.director` included (Task 6 touches none)
  - the repo's checks rerun, and any the arrival broke given back the start it assumed (Task 12)
  - the drive a pilot picked kept through Home (Task 9)
- **Done item 10:**
  - the arrival measured at `low` and `mid` against the planet poses (Tasks 7 and 12)
  - no material, shader or mesh added by this lane, and no draw call for the giant at any measured pose
  - one traffic group at the arrival, in a slot of its own, and none at a held pose
  - writes at most every 5 s
- **The spec's counts:**
  - at least 20 kinds of thing (lane 4a's 32) and 15 kinds of event (lane 4b's 30) are pinned by their lanes, and swept once in Task 12's route
  - the density targets (three within 9,000, the nearest within 6,000) are lane 2's test. Every arrival park meets them (Task 2, over the seeded core), and this lane's route fails a row that breaks them (Task 11)
  - the pacing (three different events in ten minutes, never two big ones together, the gentle first minute) is lane 4b's, checked in Task 12

## Self-review

- **Types:**
  - `Where` is defined in Task 3. `startPlan` (Task 4) reads it, and `firstMinute` (Task 6) writes it and reads it back.
  - `Plan.kind`'s five values match Task 6's `straightIn` and the check's `start` column.
  - `arrivalPark`'s object is what `arrivalShot` (`world`, `r`, `ship`), `arrivalLane` (Task 5), `poseFor('arrival')` (Task 7) and `arrivalAt` (Task 4's `'arrival'` row) take.
  - `View = { w, h, rect }` is defined in Task 2. `startPlan` (Task 4), `first.start` (Task 6, from its `view()` dep: `size` and `state.rectTo ?? state.rect`, 1 × 1 at a page's spawn, and measured by its first update, which makes the arrival's park again), `arrivalLane` (Task 5) and Task 10's phone check pass it. `ARRIVAL_FRAME` stands in where there is none, and for the `arrival` pose (Task 7).
  - `ARRIVAL_WORDS.here` is one line, read by Tasks 6 and 10.
  - `ARRIVAL_ID` is `'E:0,0:w4'`, lane 4a's `ARRIVAL_BASE` in the core, everywhere it's named.
  - `Where.t` is the shared clock in Task 3's definition, Task 6's writes (`now()`) and Task 6's settle (`atTime(d, saved.t)`).
  - `inTheWay` and `clearToResume` (Task 3) take further lists of `{ id, at, r }`. Task 6 passes `bodies()` and `places.solids()`, and parks off a `hit` by its `id`.
  - `debug.plan().settled` (`'kept'`, `'moved'`, `'parked'` or null), `debug.line()` and `debug.offset()` are defined in Task 6 and read by Task 10's `start` and `resume`. `debug.lane()` is read by Task 7's `crossing` and Task 10's `start`.
  - `homeOffer`'s `hyper` is NavMap's own `hyper` object, `{ ready, wait, why }` (`nav.js`'s `hyperState`).
  - `pageOf` and `MEASURES[m].on` use the same four page names.
  - `traffic.progress(id)` (Task 5) is what Task 6's `lane()`, its retry and its held-pose end read. `traffic.cross` takes `speed` as given, and Task 6 passes `ARRIVAL_VIEW.lane.speed * PACE`.
  - `RESTARTING` is defined in Task 3 and heard in Task 6.
  - `giantK` (lane 4a's) is the one rule for "no mesh here" in Tasks 1 and 2.
- **Line counts:** `scene.js` gains 7 lines and loses 27 (Task 6), −20 in all, 6,248 to 6,228 from `4f88ff3b6`; the view is the first minute's `view()` dep, on its creation line. No other task touches it. `Universe.jsx` changes three lines in place (Task 9), `NavMap.jsx` gains two (an import and the offer), `UniverseMap.jsx` its flat branch's two lines in place (Task 8), and `traffic.js` (729) gains the three methods, under 800 (Task 5). `renderer.js` and `flight.js` change one line each in place (Task 2), and `restart.js` gains three (Task 3). `universe-endless-check.mjs` (745 at `4f88ff3b6`) gains an import and a line a step, `record` moved out of `step()` and a few lines for `--route`; the bodies are in `scripts/lib/`, and it stays under 800.
- **Review Focus lines and their tests:**
  - 1: Tasks 3 and 4
  - 2: Tasks 4 and 10
  - 3: Tasks 3, 6 and 10
  - 4: Tasks 2, 5 and 10
  - 5: Tasks 3, 8 and 9
  - 6: Tasks 3, 6 and 10
  - 7: Tasks 6, 7 and 10
  - 8: Task 6
