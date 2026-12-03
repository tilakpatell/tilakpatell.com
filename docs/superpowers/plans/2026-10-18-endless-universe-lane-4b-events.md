# Endless universe, lane 4b: Events and life. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every event can happen anywhere in the endless universe, not only in the hand-made core. The director knows what is round the ship (the nearest generated system, its faction, its traffic and hazard, a station, a derelict, a black hole) and paces thirty kinds of event: the seventeen it has, working out there, and thirteen new ones. Traffic, hunters and the law read the faction of the space you're in, and far fights burn in generated sectors in every direction.

**Architecture:**
- **Pure first.** A new folder `src/components/universe/events/` holds the rules, each with its Node test:
  - `holder.js`: whose space it is, from a generated system's faction, with hysteresis
  - `zones.js`: what is round the ship, from lane 2's sectors, and what the director may bring there
  - `life.js`: the traffic a system keeps, by its density and faction
  - `fightsOut.js`: far fights seeded at generated systems on the shared clock
  - `signals.js`, `fights.js`, `sweeps.js`, `herds.js`: the thirteen new events' rules
  - `lines.js`: the crews' words for the new events
- **The director** (`director.js`) keeps its shape and its tests. Its table gains four columns (`big`, `gentle`, `holds`, `lasts`) and thirteen rows; it learns the arrival's gentle minute, never starts a big event over another, and tilts by a system's hazard. A side alone never meets a new row, so every existing test picks exactly as before.
- **Wiring.** The scene's `happen` and its escort, eclipse, director and far-fight blocks move out of `scene.js` into `events/playExisting.js` and `events/sceneEvents.js`, so `scene.js` shrinks by about 240 lines over the lane. Every event, old and new, is played by a `Player` (one contract, below) and registered while it runs, so the director, the map (lane 6b) and the browser check all read one list. Every place that ends what's going on today (the jump's way out, the rift, a portal, the ship change, the Maw, a crash, a held pose) calls `events.clear()`, so nothing registered outlives the place it was in. Lane 4a's things reach the events through three optional deps this lane adds to its `createThingPlay` (`things/index.js`): a beacon followed, a derelict's trap and a wormhole's throw (4a's notes list the first two as not done, and its `cameFrom` mark never landed).
- **Three numbered PR groups on the one branch.** The coordinator merges every lane; this plan opens no pull request.
  - **4b.1, the pure half** (Tasks 1–8). Nothing on screen changes.
  - **4b.2, life out there** (Tasks 9–13). Traffic, hunters, the law, far fights and the existing events in generated space.
  - **4b.3, thirteen new events** (Tasks 14–20), then the sweep of every event and the full measure.
  - Nothing waits. Lanes 1, 2, 3, 4a, 5a and 6a are all on `main` (`0e6bad63d`, 2026-11-29), with the flight core and the "ships you can feel" lanes after them, and this branch is `main` and the lanes' plans. "What PR 4b.2 and 4b.3 take from main" (after Task 8) says what each task reads, and what lane 4a left undone that this lane takes on.

**Tech Stack:**
- three.js 0.186 on the GLSL path (`universe/module.js` is `'glsl'`), with no new shader
- Vitest (Node; `three` imports fine in Node, as `farStars.test.js` does)
- the Playwright check scripts under `scripts/`

**Spec:** `docs/superpowers/specs/2026-10-18-endless-universe-design.md`. This lane is:
- section B's "Places with life": traffic from the nearest system's density and faction, hunters and the law reading the faction, far fights in generated sectors in every direction
- section C's "Events: at least 15 kinds, everywhere" and "Event pacing", whole
- done item 2's third line ("Something moves within 20 seconds of flying anywhere"), done item 3's event lines (at least 15 kinds, three different in 10 minutes, every event forced by a dev hook), and done item 8's "a gentle event" as a director rule that lane 4c's arrival calls

The index plan is `docs/superpowers/plans/2026-10-18-endless-universe.md`. Its Global Constraints and the wave-1 and lane 3 plans' "What later lanes consume" tables are this lane's inputs.

**Depends on:** `main` at `0e6bad63d`, where every lane this one reads has landed, each in its own pull requests and some differently from its plan. This revision (2026-11-29) checked each name below against the code there:
- **Lane 2** (one space): `fullSector` and the sector shape, `systemReach`, `bodiesAt`, `orbitAt`, `KEEP_OUTS` and `clearOfKeepOuts` (`expanse/gen/keepOuts.js`, lent on no face), `universeBudget` and `BUDGET` (`universe/budget.js`: `events` is in every row and no step lowers it), and the drawn Expanse, `createExpanse(…)` → `sectors()` (a `Map` from sector id to sector, made fresh each call), `loaded()`, `nearestSystem(at)`, `stars()`, `solids()`, `setStep(step, floor)`; `__universeDebug.teleport(x, y, z, heading, pitch)`, `scripts/universe-endless-check.mjs` with `--only`, and the poses `old-rim`, `above-core` and `expanse-system`.
- **Lane 3** (places you can go): the generator's face `expanse/shared/gen.js` (pinned name by name in `gen.test.js`'s `GEN`); `universe/trips.js` (`outOfJump(j)` sets `state.arrived`; a jump past the hyperdrive's range goes in hops, each a jump to `hop:<id>`, the explore lane's `explore/route.js`); `places/scenePlaces.js` (`park(id, from)`, `docked()`, `here()`, `solids()`, `look`, `resolve`, `fetch`, `missing`, `setStep`); `state.spaceT` (`spaceTime(state.held || reduced ? 0 : Date.now())`); `places.look` in `fightGoal`; `places/ids.js`'s `isPlaceId`; a dock with `open: true` opening the Hangar on its shipyard tab; the pose `expanse-station`.
- **Lane 4a** (things and gargantuans): its eight lattice kinds in `THING_KINDS` and sixteen lists in `SECTOR_EXTRAS` (its rigs, fleets and shipyards carry their system's id in `system`), and on the face `wormholeExit({ seed, sector }, universe)`, `rowSolids`, `solidOf`, `gargantuanKeeps`, `gargantuanSectors`, `rowAt`, `thingRow`, `traitsOf`, `nearestOfKind` and `kindsIn`. What it plays is `things/index.js`'s `createThingPlay({ sectors, pay, say, travelling, universe, reduced, stow })` over `things/rules.js`'s `act` (a beacon's `leads`, `'distress'` or `'treasure'`; a derelict's `trap`) and `stormDrain`. Its plan's seams with this lane did **not** land (its notes put "a beacon's lead starting lane 4b's event" and "a derelict's trap waking" under "Not done"): there is no `createThings` with `happen`, `soon`, `follow`, `throwTo` or `drain` deps, no `throwTo` (the rift's `riftThrough` is whole), no scene `drain(n, floor)`, no `things.setCameFrom` or `where().cameFrom`, no `LEADS` or `leadEvent`, and neither of the two `things/rules.test.js` assertions the October plan flipped; nor the poses `at-gargantuan` and `in-field`, nor any committed endless baseline (`lab/universe/endless/` doesn't exist). Tasks 9, 14, 15, 17 and 18 take each on, as they say.
- **What else landed since October** (the one arsenal, the two great portals, the flight core and the ships lanes): a shot resolves through one list of hit sources (`BOLT_HITS`, which `guns.strike` takes for a heavy round too: Task 17); the Maw's pull is `pullScene.js`'s (`createPulls`: Task 18); `targeting.js` and `orient.js` re-export `lib/combat/flight/targeting.js` and `lib/flight/orient.js`; the market's hold takes a salvage before 4a's own line is said (Task 17).
- **Lanes 1, 5a and 6a**: no interface of theirs is called. Lane 1 gives the Veil and the Cradle a `cloud` (how far the gas spreads) beside their `r` (Task 2 reads it); lane 6a's `chart/` line is in `src/lib/words.test.js` already.

Line numbers are from `main` at `0e6bad63d` (`scene.js` is 6,538 lines there), where every quote below was checked again (the October plan checked them against `eu/lane-4b` at `b6b9f0a4`). Find the code by the quoted text.

## Global Constraints

**Process (HANDOFF-universe's owner's rules and the index's Global Constraints, all of them):**
- Nothing a visitor can do is lost. Every key, save, route, dev hook and test works after as before, and no test is loosened.
  - `director.test.js`, `sides.test.js`, `crews.test.js`, `lanes.test.js`, `hunterRules.test.js`, `skirmish.test.js`, `farFights.test.js`, `nav.test.js`, `budget.test.js`, `traffic.test.js` and the galaxy's `roamRules.test.js` keep every existing `it`. New tests go in new `describe`s.
  - **The galaxy reads the director's table.** `galaxy/roamRules.js:39`'s `ROAM_EVENTS` takes `EVENTS.hunt`, `.destroyer` and `.bounty`, and one row of its own (`escort`) with none of Task 3's new columns. A column it lacks reads as false, and the galaxy never calls `arrive()` nor passes `big`, `hazard` or `near`, so its director picks exactly as today. Task 3's tests run `roamRules.test.js` and `galaxy/lines.test.js` to show it.
  - One existing assertion describes a bound the spec removes: `protocol.test.js:464`'s `x: 90000` (hunters clamped to the authored map). Task 8 replaces it with a test of what replaces it and says so in its commit.
  - Lane 4a's tests (`things/rules.test.js`, `things/index.test.js`) keep every `it`. The October plan expected two of their assertions to flip (`leadEvent('trap', EVENTS)`, `leadEvent('treasure', EVENTS)`); neither exists on `main`, where 4a landed no table of leads, so nothing of 4a's changes but `index.test.js`'s new `describe`s for the three optional deps (Tasks 14, 15 and 17). No other test changes.
- Pure first. `events/{holder,zones,life,fightsOut,signals,fights,sweeps,herds,lines}.js`, `director.js` and `lanes.js` import no React, no DOM and no three.js. Each has its Node test before its drawing half.
- A changed picture is on purpose. The before shots come first (Task 9), at `--quality mid`.
- Draw calls and triangles are no higher at any pose in `lab/universe/baseline/<tier>.json`, nor at the four endless poses on `main` (`old-rim`, `above-core`, `expanse-system`, `expanse-station`: 4a never made `at-gargantuan` or `in-field`, and nobody committed an endless baseline, so Task 9's before is theirs). Calls drift by one and triangles by tens between runs with the wall clock, on `main` as on a branch (4a's README): a rise inside that is measured again before it counts. Every event's mesh is invisible at rest, so a held pose draws none; and no far fight out (Task 7's, drawn by `farFights`' pool) is shown while a pose is held or in the core (Task 13). Say the numbers.
- Before the lane is done: `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build` and `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe`.
  - **In this container** (two lanes build at once, and disk is short): build with `npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir`, read what's needed, delete that folder, and `git checkout -- public/github.json` if the prebuild rewrote it. A test that times out in the full suite is re-run alone before it counts as red. `node_modules` is a link to the main checkout's: never `npm install` or `npm ci`. Nothing is pushed: each task stops at a clean commit, and the coordinator pushes and opens the pull request.
- Every commit is one plain sentence in the repo's voice. The body says why and gives the numbers, and ends with the attribution lines the session's harness gives (`.claude/skills/autopilot/SKILL.md`, "Commit"). This plan writes the first line only, with no model names.
- The hand-off goes in `docs/superpowers/evidence/endless-universe-lane-4b/HANDOFF-NOTES.md`, not in `HANDOFF-universe.md`, which the coordinator folds. Evidence goes in the same folder, each picture under 1 MB (element shots, or JPEG at 80).

**Code shape and the repo's budgets** (`docs/health/budgets.json`; `node scripts/health.mjs --only glsl-sites,big-files,boundary-breaks,cycles,loops` on `main` at `0e6bad63d`: `big-files` 22 of 22, `boundary-breaks` 473 of 475, `cycles` 5 of 5, `glsl-sites` 610 of 613, `loops` 55 of 58; Task 9's Step 0 reads them again into the README before PR 4b.2, and the lane ends no higher than that read):
- `src/components/universe/scene.js` (6,538 lines on `main`) doesn't grow. Task 9 moves about 175 lines out and Task 13 about 60; Task 10 nets about −7, Task 11 adds 1 (`riftThrough` asks the events first), and Tasks 14–20 add at most 10 between them (3 as planned: Task 15's wormhole line in `riftThrough`, Task 17's hit source of two lines; the beacon, the trap, the wormhole's mark and the tide each ride a deps line that's there). Each task says the lines it moves out and adds, by `wc -l` before and after.
- New files stay under 800 lines. `hunterRules.js` is 1,412 lines: its edits here are net +40 at most, so it never crosses 1,500 (`big-files` is at its budget, 22 of 22, so no file may cross it).
- `glsl-sites` is 610 of 613 on `main`. This lane adds no `ShaderMaterial`, `RawShaderMaterial` or `onBeforeCompile`. Its looks are `MeshBasicMaterial`, `MeshStandardMaterial`, `SpriteMaterial` and `InstancedMesh`es, with textures painted by `kit.js`'s `paint` and glows by `canvasTexture.js`'s `hot`; the wormhole is the rift's own mesh and the comet the set piece's.
- `loops` is 55 of 58, and this lane adds none: no `requestAnimationFrame`. Everything runs in the scene's frame.
- `boundary-breaks` and `cycles` (5 of 5) don't rise. The universe's pure files reach the generator only through lane 3's face, **`src/components/expanse/shared/gen.js`**, pinned name by name in `expanse/shared/gen.test.js`'s `GEN` list. Lane 2's own face, `expanse/shared/space.js` (`createExpanse`, `sectorPools`, `UNIVERSE`), is the drawn Expanse: it reaches three.js, so nothing pure of this lane imports it, and `scene.js` takes it as it does now. `gen.js` lends every name of 4a's this lane takes (`wormholeExit`, `rowSolids`, `gargantuanKeeps`, `gargantuanSectors`, `rowAt`, `thingRow`, `traitsOf`, `nearestOfKind`), but none of `rngOf`, `hash64` and `clearOfKeepOuts`, which this lane needs (Tasks 7, 15 and 16), so Task 4 adds the three to it (re-exports, their names in `GEN`, and `../gen/keepOuts` among the test's sources). `director.js` imports nothing from `events/`, and `lanes.js` nothing from `events/` (`life.js` imports `lanes.js`: the other way would be a sixth cycle). `nav.js` imports nothing new: it loads with ⌘K and the home page, and lane 3 kept its imports light (`places/weight.test.js` keeps the generator off it).
- **A nav lookup is always both halves.** Where this lane calls `nav.js` with a generated id (`destinationById`, `parkFor`, `tripTime`, `distanceTo`), it passes lane 3's whole lookup: `places.look` in the scene, `lookupOf(opts)` (`places/resolve.js`) in a test. `parkFor` and `tripTime` call its `park(id, from)` as well as its `place(id)`, so a `{ place }` alone gives a generated place no park. `from` is `[x, z]`, as `nav.js` and `places.park(id, from)` take it.
- No new dependency and no new asset. `WORLD_MB['/universe']` is unchanged.
- Generated content is never stored: no `localStorage`, `rt.saves` or `rt.store` row in this lane. Far fights are a pure function of a system's seed and the shared clock.

**Ids and space:**
- Ids are Task 0's (`src/lib/space/address.js`) and lane 3's canonical form, upper-case `E:`.
- Space is 3D. Every lane, spot, entry point and sweep in this lane is placed along the ship's 3D nose (`ship.js`'s `noseOf`), and for a level ship it lands exactly where today's does.

**Numbers the spec pins:**
- At least 15 kinds of event, the director's existing ones included. This lane has 30: today's 17 and 13 new.
- The existing events that must work out there: the flare, the meteor stream, leviathans, the minefield, the escort, the eclipse, the rift, the convoy (given a column of its own), bounties and far fights.
- In 10 minutes of free flight a pilot meets at least three different events: a pure test over 100 seeded starts.
- Two big events never land on top of each other.
- The arrival's first minute gets a gentle one, never an ambush.
- Every event can be forced with `__universeDebug.happen(kind)`.
- Something moves within 20 seconds of flying anywhere.
- Traffic from the nearest system's density and faction; hunters and the law read the faction; far fights in generated sectors in every direction.
- Lane 2's tier table (`universe/budget.js`): `traffic` groups 2, 4, 6, 8 and `events` at once 1, 2, 3, 3 (low to ultra), lowered by the quality steps. Lane 2 steps `traffic` and lane 3 `tags`, each rounded and never below 1 (`universeBudget` floors every stepped count at 1, so `mid`'s step 3 floor gives `traffic` 1, not the 0 the October plan read); Task 4 adds `events` to the stepped fields the same way (spec H: "the quality steps lower these further"), and Task 10 reads it.

**Numbers this plan picks (pinned by tests, so they can be tuned):**
- **Whose space:** a system holds you within its reach + 2,600 (regions.js's `LINK`) and lets go past its reach + 5,200; between systems the last one's law holds. In a hand-made region nobody's does (today's).
- **Zones:** gathered within 30,000 of the ship, refreshed once a second of the scene's clock or after 2,000 units of flight; at most 64 lattice things.
- **What the director may bring:** a station within 30,000 for the trader; a derelict within 4,000; a black hole within 6 of its reaches.
- **The arrival:** a gentle window of 60 s; its first event 20 to 40 s in.
- **Hazards:** a pirate system doubles distress, stranded and waylay and takes escort and smuggler up by half; a storm system triples the ion storm front; a minefield system triples the minefield.
- **Far fights out:** a system's fight is on for 240 s of every 900, phase from its seed; a pirate system has one 45 % of the time, a storm or minefield system 12 %, the rest 6 %. The three nearest past `FAR` are drawn.
- **Each new event's numbers** are in its task (`SIGNAL`, `STRANDED`, `TREASURE`, `WORMHOLE`, `TRADER`, `WAYLAY`, `SMUGGLER`, `DERELICT`, `BATTLE`, `STORM`, `COMETPASS`, `TIDAL`, `MIGRATION`, `BLOOM`).

**Boundaries:**
- **This lane owns:** `director.js`, its event files (`setpieces.js`, `leviathans.js`, `meteors.js`, `lanes.js`, `minefield.js`, `mines.js`, `escort.js`, `eclipse.js`, `supernova.js`), `traffic.js`, `hunters.js`, `hunterRules.js`, `farFights.js`, `skirmish.js`, `skirmishes.js` and the new `universe/events/`. It also makes the two fixes lane 2 handed on: `online/protocol.js`'s `readPack` and `online/client.js`'s pack read.
- **Small edits elsewhere, each named in its task:** `sides.js` (`sideAt`, `crewAt`, `lawAt`), `nav.js` (`riftSpot`'s solids and nose), `crews.js` (`linesFor` reads `EVENT_LINES`), `words.js` (`EVENT`), `src/lib/words.test.js` (scans `events/`), lane 2's `universe/budget.js` and `budget.test.js` (`events` joins the stepped fields, Task 4), lane 3's face `expanse/shared/gen.js` and `gen.test.js` (three re-exports, Task 4), lane 3's `places/scenePlaces.js` (one getter, `sector(key)`, Task 16), lane 4a's `things/index.js` and `index.test.js` (three optional deps on `createThingPlay`: `follow`, Task 14; `thrown`, Task 15; `trap`, Task 17), `pullScene.js` (an optional `tide`, Task 18) with a new `pullScene.test.js`, `scripts/events-check.mjs`, `flare-check.mjs` and `links-check.mjs` (each reads `BASE`, as `navmap-check.mjs` does, Task 9), `scripts/universe-endless-check.mjs`.
- **Not touched:** `NavMap.jsx`, `MiniMap.jsx`, `chart/*` (6a and 6b); `places/*` but that getter, and `trips.js` (lane 3: read only); `expanse/*` but the face `gen.js` (lane 2: read only; lane 2's own face `shared/space.js` is left alone); `universe/things/` but the three deps in `index.js`, and `universe/gargantuans/` (4a: read only); `law.js` and `wanted.js` (their tests gain a `describe`; the code reads a new side through the `side` thunk it already takes); `galaxy/roamRules.js` (it reads `EVENTS`, unchanged for it); `market/*` (an event's shortage through `market.shock` is the layout session's, the ships spec says: Findings 27); `entry.js`, `footScene.js`, `lib/land/*`, `expanse/flight/*` (5b); `ship.js` (4c's `startAt`, and it is over 800 lines already).

**Words and UI (`docs/health/RULES.md`, "UI"):**
- Every new on-screen word goes into `src/components/universe/words.js` first, as `EVENT`. The crews' lines go in `events/lines.js`.
- British spelling, sentence case, curly quotes, no Oxford comma, no retired word (`src/lib/words.js`'s `RETIRED`; mind "hyperdrive").
- No new NPC conversation: the trader is the existing merchant's own `offer` line; the crews' lines are comms, as every event has.

**The `Player` contract.** Every event, old and new, is played by one of these (Tasks 9, 10, 14–19):

```
Player = {
  kinds: string[],                            // the event ids it plays
  start(id, ship, ctx) → boolean,             // false: it couldn't (and nothing is left half made)
  update(dt, t, live, ctx) → moving,          // live: the flying ship, or null; moving: something of it is on screen and moving
  running() → Running[],                      // what of it is going on now
  busy: boolean,                              // whether it holds the director
  targets?: Target[], hit?(from, to, punch) → hit | null,   // only if your guns can hit it
  pull?(ship) → { v, k } | null,              // only the tidal pull, k in 0..1
  drop(id),                                   // let go of that one running event and hide its looks (Task 10)
  clear(), dispose(),                         // clear: let go of everything running, hide every look
}
Running = { id: '<kind>:<n>', kind, name, at: [x, y, z], big, from: [x, y, z] }   // name: EVENT.name[kind] (Task 3); from: the ship where it started
ctx = { side, here: { system, holder, core }, zones, solids, force, rand, budget, at }   // at: where to play it when the caller says (a beacon's place, Task 14), else null
```

`ctx.side` is the side the event plays for: the holder-aware `sideHere()`, or the side a check names (`happen(id, ship, { side })`, Task 10). Every player reads its side from `ctx.side`, never from the scene on its own. `ctx.here.core` is Task 10's `core` (a hand-made region or the Rick and Morty pocket).

`update`'s `moving` is what `adventure`'s `busy` is today (`let busy = pieces.update(…)`, `scene.js:3931-4029`: true while something animates, so the frame loop keeps drawing), as the escort's and the eclipse's `busy = true` are. It is not the director's `busy`, which is the getter.

**Browser checks:**
- Headless Chromium draws in software here at a frame or two a second, and `universe-check` takes 2 to 4 minutes a pose and tier. A task's browser check runs at `--quality mid` only, on the steps or poses it changes, and `universe-check` runs with `--frames 3` (its default is 20). Task 20 runs the full all-tier measure once. A long check runs in the background with a generous timeout and is waited on by its exit; nothing is left running.
- Every browser command runs with `CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` exported: `universe-check`, `universe-endless-check` and `autopilot-check` find their browser through `CHROMIUM` (`scripts/lib/chromium.mjs`), `events-check`, `flare-check` and `navmap-check` through `CHROME`.
- **This lane's dev server is on port 5191** (or another free port: two lanes share the machine, and the other may hold 5173). Start `npx vite --port 5191 --strictPort` in the background, wait until `curl --noproxy '*' -sf -o /dev/null http://localhost:5191/` succeeds in an until-loop (giving up after 60 s), run the checks, then kill it. `navmap-check` and `universe-npc-check` read `BASE` and `flyto-check` `PORT`; `events-check`, `flare-check` and `links-check` open `localhost:5173` as written, so Task 9 teaches each to read `BASE` as `navmap-check` does (one line each, the default unchanged), and every run of them here has `BASE=http://localhost:5191` in front. `universe-check`, `universe-endless-check`, `autopilot-check` and `perf-probe` start their own server on a free port.
- **Main's committed numbers are not this lane's before.** `lab/universe/baseline/<tier>.json` is older than lanes 1 to 6a, and the endless poses have no committed numbers at all. So Task 9 shoots its own before on `main` as it stands, before any code of 4b.2, and compares the committed baseline only to say what the earlier lanes changed. PR 4b.1 changes no picture and shoots none.
- Every wait is on a condition, never a sleep. A wait for game time reads the scene's own clock (`__universeDebug.state.clock`), never the wall's. The scene's clock moves at most `MAX_DT` (0.05 s, `src/runtime/runtime.js:62`) a frame, so at a frame or two a second each wait for a forced event is capped at 30 s of the scene's clock and 120 s of the wall's, whichever comes first.
- The endless check's `events` step takes its kinds from a flag of its own, `--events a,b,c`, because lane 3's `--only a,b` splits on commas into step names. So `--only events --events flare,meteors` runs the one step for those two kinds, and `--only events` alone (or a run with no `--only`) forces every kind `events.debug.kinds()` lists.
- What a check reads: `__universe()` (`scene.js:6015-6082`) has no far fights and no interdiction (lane 3 gave it `t`, `place` and `docked`). Those are on `__universeDebug.state` (`fights`, `interdicted`, `arrived`).

## Review Focus

1. **A waylaid jump.** A jump can go any distance, and the bodies near where it's cut short (stars, planets, stations, 4a's things and its gargantuans, 20 to 200 planets across) aren't in the frame's `solidsNow` until their sectors load. So the waylay sets you down only 1,500 to 6,000 short of the park, inside the destination's own sector, clear of that sector's bodies read from its pure rows (lane 3 has the sector at hand for any jump to an `E:` id) and of the keep-outs. It must never set you down inside a solid, never on a jump to a pilot, a portal leg, the gate or a tour leg, never in the arrival's first minute (but for a check's `markJump`, which still keeps the other rules), and never say you got there. The jump's own way out runs right after lane 3's `outOfJump(j)` (in `fly`, `scene.js:4396-4412`): `arriveAt(park); hunters?.clear(); … state.interdicted = false; …` and then `emit({ type: 'jumped', id: j.id })`, which the page reads as a finished trip (`pages/Universe.jsx:409-437`: on through the gate to `/galaxy`, the tour's next leg, `grandtour` on the last). A jump past the hyperdrive's range goes in hops (`hop:<id>`, the explore lane's), and the scene chains the next only while the ship is within 60 of where the last came out, so a hop is never waylaid: only the last leg, to the `E:` id itself. So `events.outOfJump` only shortens the park and arms the waylay; the pirates are packed by `events.afterJump`, which takes the place of the block's `emit` after every clear and returns `{ type: 'arrived', id, done: false }` for a waylaid jump; lane 3's `state.arrived` goes null there, so no dock opens; and only a jump to a generated place (an `E:` id) is ever waylaid. Pinned in Task 16 (`waylayPark` 1,500 to 6,000 short on a 100,000 jump, clear of a gargantuan row on the jump line or null, in the destination's sector, null for a short jump; no waylay when the destination's sector isn't at hand; a fake block that clears between the two calls still ends with the pirates packed; the event is `arrived` and not done; a pilot, a portal leg, a hop and a hand-made id are never marked) and its endless-check run (the page is still on `/universe`, nothing docked).
2. **The line between two holders.** Sitting on the edge of an Empire system next to a Federation one must not flicker whose space it is. Wanted stars must not reset every frame, traffic already flying must not vanish (a pop), and hunters already on you must stay. Pinned in Task 1 (hysteresis, 200 updates on the line, no flip), Task 12 (a group spawned under one side flies on under the next) and Task 13 (the law's side changes twice over a crossing out and back, not every step).
3. **An event forced where its thing isn't.** `happen('derelict')` in the void, `happen('trader')` with no station near, `happen('tidal')` far from any black hole, or any event with no ship. Each plays a stand-in where one makes sense (a derelict hulk, a beacon) or returns false with a note saying why, and never throws or leaves half an event registered. Pinned in Tasks 14–19 (each play's `start` with `force` and no zone) and Task 20 (the sweep, every kind).
4. **A phone.** On `low`, `budget.events` is 1: never two events running at once (the director's picks and the law's bounty both wait; only a check's force (`soon`, `markJump`, the dev hook), a thing's trap and a beacon followed start over one, Findings 18), no event left registered after you've gone (one beacon left behind would hold the director for five minutes), no event mesh visible at rest and no far fight out shown at a held pose or in the core (no draw call of this lane's at a held pose but traffic's), three different events in ten minutes all the same, and the quality steps lower the traffic cap and the events cap with the rest. Pinned in Task 4 (the ten-minute flight at `BUDGET.low.events`), Task 10 (`running().length ≤ budget.events` over a scripted run; `events.clear()` at a jump and the 30,000 let-go; `setStep` through lane 2's `budget.js`, which Task 4 teaches to step `events`), Task 12 (traffic cap by tier and step), Task 13 (`fights()` holds no out-fight while held or in the core) and Task 20 (the low-tier measure).
5. **A pocket universe and the Rick and Morty pocket.** In `/universe?seed=word` the zones are the pocket's own sectors, and far fights are seeded from the pocket's systems. Inside the Rick and Morty pocket its own side wins over any holder, and its law stays the crew's, as today. `regionAt` knows only the main sector's places (`regions.js:37`), and the pocket's keep-out is only its radius plus 4,000 (`keepOuts.js:31-35`), so generated systems sit just outside its wall: without care, the last system's holder would follow you in. So the scene's `core` is `Boolean(regionAt(...at)) || mapSectorOf(...at) === 'rickmorty'` wherever it's passed (`createHere`, `trafficHere`, the pacing flight). Pinned in Task 1 (`sideAt`'s order, `lawAt` with no holder), Task 2 (zones from a pocket's `fullSector`), Task 7 (fights from a pocket's systems differ from the shared one's) and Task 10 (a ship carried from an Empire system into the pocket has holder null, `life()` null and the crew's own law).

## Files

| File | Responsibility | Task |
|---|---|---|
| `src/components/universe/events/holder.js` (new) | whose space: `holderOf`, `createHere` | 1 |
| `src/components/universe/sides.js` | `sideAt`, `crewAt` take a holder; `lawAt` | 1 |
| `src/components/universe/events/zones.js` (new) | what's round the ship; what the director may bring there, over 4a's real kinds and lists | 2 |
| `src/components/universe/director.js` | `zoneOf` reads generated systems; the table's columns and thirteen rows; arrival, big, hazard | 2, 3 |
| `src/components/universe/events/lines.js` (new) | the crews' lines for the new events | 3 |
| `src/components/universe/crews.js` | `linesFor` reads `EVENT_LINES` | 3 |
| `src/components/universe/words.js` | `EVENT` (with `EVENT.name`, every kind's name for the registry) | 3 |
| `src/components/universe/things/index.js`, `index.test.js` (lane 4a's) | three optional deps on `createThingPlay`: `follow` (a beacon), `thrown` (a wormhole's mark), `trap` (a derelict) | 14, 15, 17 |
| `src/components/universe/events/pacing.test.js` (new) | ten minutes from 100 seeded starts, on a phone's budget | 4 |
| `src/components/expanse/shared/gen.js`, `gen.test.js` (lane 3's face) | lends `rngOf`, `hash64`, `clearOfKeepOuts` too | 4 |
| `src/components/universe/budget.js`, `budget.test.js` (lane 2's) | `events` stepped with `traffic`, never below 1 | 4 |
| `src/components/universe/lanes.js` | `noseFrame`; every lane along the 3D nose (a pitched ship) and clear of what's passed; `portLane`, `PORT_NEAR` | 5, 6 |
| `src/components/universe/fixtures/lanes-level.json` (new) | today's level lanes, written once from unchanged code | 5 |
| `src/components/universe/nav.js` | `riftSpot` takes solids and the 3D nose | 5 |
| `src/components/universe/hunterRules.js` | `entryPoint` along the 3D nose; the stale ceiling comment | 5 |
| `src/components/universe/events/life.js` (new) | the traffic a system keeps; its test over 4a's real rigs | 6 |
| `src/components/universe/events/fightsOut.js` (new) | far fights at generated systems on the shared clock | 7 |
| `src/components/universe/farFights.js` | `fightLabel` names a generated system | 7 |
| `src/components/universe/online/protocol.js`, `online/client.js` | the pack anywhere, kept near its pilot | 8 |
| `src/components/universe/events/playExisting.js` (new) | today's `happen`, escort and eclipse, moved out and taught generated space | 9, 11 |
| `scripts/events-check.mjs`, `flare-check.mjs`, `links-check.mjs` | each reads `BASE`, as `navmap-check.mjs` does | 9 |
| `src/components/universe/events/sceneEvents.js` (new) | the scene's events: zones, holder, director, players, registry, debug, `cameFrom` | 10–19 |
| `src/components/universe/traffic.js`, `traffic.test.js` (it exists: new `describe`s) | traffic reads the nearest system; the convoy's own column | 11, 12 |
| `src/components/universe/fixtures/traffic-core.json` (new) | today's traffic with `here` null, written once from unchanged code | 12 |
| `src/components/universe/law.test.js` | a new `describe`: whose law it is | 13 |
| `src/components/universe/setpieces.js`, `meteors.js`, `mines.js`, `leviathans.js` | spots and lanes clear of what's there; the rift's life and size; ice | 11, 15, 18 |
| `src/components/universe/events/playFar.js` (new) | skirmishes, far fights out, the battle | 13, 17 |
| `src/components/universe/events/signals.js`, `playSignals.js` (new) | stranded, treasure (and a beacon followed), wormhole (on 4a's `wormholeExit`), trader | 14, 15 |
| `src/components/universe/pullScene.js`, `pullScene.test.js` (new) | an optional `tide`: the tidal pull beside the Maw's | 18 |
| `src/components/universe/events/fights.js`, `playFights.js` (new) | waylay (and the bodies round where it sets you down), smuggler, derelict, battle's rules | 16, 17 |
| `src/components/universe/places/scenePlaces.js` (lane 3's) | `sector(key)`: a loaded or fetched sector, for the waylay | 16 |
| `src/components/universe/events/sweeps.js`, `playSweeps.js` (new) | ion storm front, comet fly-by, tidal pull | 18 |
| `src/components/universe/events/herds.js`, `playHerds.js` (new) | leviathan migration, bloom | 19 |
| `src/components/universe/leviathans.js` | `purrgilBody()`: a purrgil merged to two geometries | 19 |
| `src/components/universe/scene.js` | wiring only, smaller after (with `createThingPlay`'s three new deps, Tasks 14, 15 and 17, and `createPulls`' one, Task 18) | 9–20 |
| `scripts/universe-endless-check.mjs` | the `life`, `fights`, `events` and `arrival` steps | 11–20 |

---

## PR 4b.1: The pure half

### Task 1: Whose space it is

**Files:**
- Create: `src/components/universe/events/holder.js`, `src/components/universe/events/holder.test.js`
- Modify: `src/components/universe/sides.js:285-290` (`SECTOR_SIDES`, `sideAt`, `crewAt`; `lawAt` beside them), `src/components/universe/sides.test.js` (a new `describe`)

**Interfaces:**
- Consumes: `SIDES`, `sideFor`, `SECTOR_SIDES` (`sides.js`); the generator's faction rows, `{ id, name }` on each system (`expanse/gen/tables.js:93-121`'s `FACTIONS`: `empire`, `federation`, `dea`, `independent`, and a generated faction's `'<sector id>:f<k>'` from `systems.js`'s `localFactions`). Near home (`E:1,0`) the 276 systems are 105 Empire, 96 Federation, 49 DEA and 26 independent; far out (`E:40,12,-7`) only independents and factions of their own.
- Produces:
  - **`HOLDERS = { empire: 'starwars', federation: 'rickmorty', dea: 'breakingbad' }`**
  - **`holderOf(faction) → Holder | null`**, `Holder = { id, name, side, lawful, own }`:
    - a `HOLDERS` id: its side, `lawful: true`, `own: false`
    - `'independent'`: `side: null, lawful: false` (nobody's law: no inspectors, no police, no spotting)
    - any other id, a faction of its own: `side: null, lawful: true, own: true` (the crew's side's ships and law fly there, as today)
    - `null` or `undefined`: `null`
  - **`HERE = { in: LINK, out: 2 * LINK }`** (`LINK = 2600`, `regions.js`)
  - **`createHere() → { update(systems, at, { core = false } = {}) → { system, holder }, system, holder, reset() }`**. `systems` are Task 2's zones with `what: 'system'` (`at`, `reach`, `faction`).
    - **Core.** With `core` (the scene passes `Boolean(regionAt(...at)) || mapSectorOf(...at) === 'rickmorty'`: a hand-made region, or inside the Rick and Morty pocket, which `regionAt` doesn't know), it gives `{ system: null, holder: null }` and forgets the last holder.
    - **Staying.** The current system stays while `|at − system.at| ≤ system.reach + HERE.out`.
    - **Taking over.** Otherwise the nearest system with `|at − system.at| ≤ system.reach + HERE.in` takes over, else `system` is null.
    - **The holder** is the current system's `holderOf(faction)`. With no system it is the last one's: deep space between systems keeps the law of the last system you were in. It is the same object while the system is the same, so `===` tells a change.
  - **In `sides.js`:**
    - `sideAt(crewId, sector = 'main', holder = null)`: `SIDES[SECTOR_SIDES[sector]] ?? SIDES[holder?.side] ?? sideFor(crewId)`
    - `crewAt(crewId, sector = 'main', holder = null)`: the crew itself where `sideAt` gives its own side, else that side's first crew
    - `lawAt(crewId, holder = null)`: `null` when `holder && !holder.lawful`; `SIDES[holder.side]` when it has one; else `sideFor(crewId)`. The Rick and Morty pocket's law stays the crew's, as `law.js` has it today (`createLaw`'s `side`, `scene.js:1173`).

- [ ] **Step 1: Write the failing tests.** `holder.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { HERE, createHere, holderOf } from './holder';
import { SIDES, crewAt, lawAt, sideAt, sideFor } from '../sides';

const sys = (id, at, faction, reach = 1000) => ({ id, what: 'system', at, reach, faction });

describe('whose space it is', () => {
  it('knows the authored sides’ factions, the independents and a faction of its own', () => {
    expect(holderOf({ id: 'empire', name: 'The Galactic Empire' })).toMatchObject({ side: 'starwars', lawful: true, own: false });
    expect(holderOf({ id: 'federation', name: 'The Galactic Federation' })).toMatchObject({ side: 'rickmorty', lawful: true });
    expect(holderOf({ id: 'dea', name: 'The DEA' })).toMatchObject({ side: 'breakingbad', lawful: true });
    expect(holderOf({ id: 'independent', name: 'Independent' })).toMatchObject({ side: null, lawful: false });
    expect(holderOf({ id: 'E:3,-2:f1', name: 'Vega Compact' })).toMatchObject({ side: null, lawful: true, own: true, name: 'Vega Compact' });
    expect(holderOf(null)).toBeNull();
  });
  it('gives a held system its side’s hunters and traffic; the Rick and Morty pocket keeps its own; elsewhere the crew’s', () => {
    const empire = holderOf({ id: 'empire' });
    expect(sideAt('rv', 'main', empire)).toBe(SIDES.starwars);
    expect(sideAt('rv', 'rickmorty', empire)).toBe(SIDES.rickmorty);
    expect(sideAt('rv', 'main', holderOf({ id: 'independent' }))).toBe(sideFor('rv'));
    expect(sideAt('rv', 'main')).toBe(sideFor('rv'));
    expect(crewAt('rv', 'main', empire)).toBe(SIDES.starwars.crews[0]);
    expect(crewAt('xwing', 'main', empire)).toBe('xwing');
  });
  it('puts a lawful holder’s law on you, none in an independent system, and the crew’s own with no holder', () => {
    expect(lawAt('rv', holderOf({ id: 'federation' }))).toBe(SIDES.rickmorty);
    expect(lawAt('rv', holderOf({ id: 'independent' }))).toBeNull();
    expect(lawAt('rv', holderOf({ id: 'E:3,-2:f1' }))).toBe(sideFor('rv'));
    expect(lawAt('cruiser', null)).toBe(sideFor('cruiser'));
  });
  it('takes the system you fly into, keeps it till you are well out, and keeps its law between systems', () => {
    const a = sys('E:1,0:0', [0, 0, 0], { id: 'empire' });
    const b = sys('E:1,0:1', [20000, 0, 0], { id: 'federation' });
    const here = createHere();
    expect(here.update([a, b], [a.reach + HERE.in - 1, 0, 0]).system.id).toBe(a.id);
    expect(here.update([a, b], [a.reach + HERE.out - 1, 0, 0]).system.id).toBe(a.id);
    const out = here.update([a, b], [a.reach + HERE.out + 1, 0, 0]);
    expect(out.system).toBeNull();
    expect(out.holder.side).toBe('starwars');
    expect(here.update([a, b], [20000 - b.reach - HERE.in + 1, 0, 0]).holder.side).toBe('rickmorty');
  });
  it('never flickers on the line between in and out', () => {
    const b = sys('E:1,0:1', [20000, 0, 0], { id: 'federation' });
    const here = createHere();
    here.update([b], [20000 - b.reach - HERE.in + 1, 0, 0]);
    const held = here.holder;
    for (let i = 0; i < 200; i++) expect(here.update([b], [20000 - b.reach - HERE.in - (i % 2 ? 300 : -300), 0, 0]).holder).toBe(held);
  });
  it('is nobody’s among the hand-made regions, and forgets the last system there', () => {
    const here = createHere();
    const a = sys('E:0,0:5', [30000, 0, 0], { id: 'empire' });
    here.update([a], [30000, 0, 0]);
    expect(here.update([a], [30000, 0, 0], { core: true })).toEqual({ system: null, holder: null });
    expect(here.update([], [90000, 0, 0]).holder).toBeNull();
  });
});
```

  `sides.test.js` gains a `describe('sides with a holder')` asserting that every existing `sideAt(crew, sector)` and `crewAt(crew, sector)` call over the four crews and both sectors equals the same call with `holder: null`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/holder.test.js src/components/universe/sides.test.js`. Expected: FAIL (`./holder` not found; `lawAt` not exported).
- [ ] **Step 3: Implement** `holder.js` and the three `sides.js` functions.
- [ ] **Step 4: Run them and see them pass.** Same command. Expected: PASS, with every existing `sides.test.js` test unchanged.
- [ ] **Step 5: Commit.** `git commit -m "Whose space it is: a generated system's faction holds it, with room to cross the line"`

### Task 2: Zones: what is round the ship

**Files:**
- Create: `src/components/universe/events/zones.js`, `src/components/universe/events/zones.test.js`
- Modify: `src/components/universe/director.js:92` (`zoneOf`), `src/components/universe/director.test.js` (a new `describe`)

**Interfaces:**
- Consumes: lane 3's face `src/components/expanse/shared/gen.js` (`UNIVERSE`, `universeOf`, `fullSector`, `THING_KINDS`, `SECTOR_EXTRAS`, `WONDER_KINDS`); a sector's `systems` (each with `reach`, `faction`, `traffic`, `hazard`, `seed`, `name`), `things` (`count`, `kind`, `at` from `origin`, `size`), `wonders` (the middle layer's legacy wonders, `{ kind, at, size }`, `size` its radius: `things.js`'s header), `extras` (4a's sixteen lists, each row with its `kind`, `at` and `size`, and `system` for those round a system) and `stations` (lane 3's: `{ id, kind: 'station', i, system, name, at, size, faction, seed }`); `MAW` (`maw.js`), `WONDERS` (`deep.js`); `LINK` (`regions.js`); `SECTOR` (`lib/space/address.js`); `visitorsOf` (`npcs/index.js`).
- **Not lane 3's `placesAround`.** That list is what the disc layer draws (every system, planet, moon and thing within the far plane, up to the far layer's room, four times a second), and its rows carry no faction, traffic or hazard. The director wants every system, station and derelict within 30,000 with whose it is, once a second. So zones are their own sweep, over the same sectors.
- Produces:
  - **`ZONE = { near: 30000, things: 64 }`**
  - **`WHAT_OF: { [thing kind]: what | null }`.** Lane 2's four are `rock: 'field'`, `ice: 'field'`, `derelict: 'derelict'`, `rogue: null`, and lane 4a's four, on `main` by the names its plan gave them, `outpost: null`, `beacon: 'beacon'`, `relay: null`, `monolith: null`. The `what`s this lane reads are `'derelict'` (wrecks and battle debris too), `'field'`, `'blackhole'`, `'nebula'`, `'beacon'`, `'port'` (mining rigs, shipyards, fleets at anchor), `'storm'` and `'wormhole'`. The test fails on a kind with no row, so a later lane's new kind is given one.
  - **`WONDER_WHAT: { [wonder kind]: what | null }`**, one for each of `WONDER_KINDS`: `nebula: 'nebula'`, `derelict: 'derelict'`, `pulsar: null`, `rogue: null`. A legacy wonder is the biggest derelict there is (300 to 900), and a legacy nebula is the bloom's.
  - **`EXTRA_WHAT: { [extras list]: (row) → what | null }`**. `SECTOR_EXTRAS` holds 4a's sixteen lists on `main`, by the names its plan gave them: `field: 'field'`, `rig`, `fleet` and `shipyard: 'port'`, `storm: 'storm'`, `remnant` and `pocket: 'nebula'`, `debris: 'derelict'`, `wormhole: 'wormhole'`, `comet`, `swarm`, `herd`, `pulsar` and `protostar: null`, and `gargantuan` and `arrival`: `'blackhole'` for a row of kind `'hole'`, else null (the `field` list holds `field` and `icefield` rows alike). The test fails on a list with no entry, as for `WHAT_OF`.
  - **`HANDMADE: Zone[]`**: the Maw (`'blackhole'`, `MAW.at`, `MAW.reach`) and the nebula wonders of `deep.js`'s `WONDERS` (`'nebula'`: the Veil and the Cradle, their `reach` lane 1's `cloud`, how far the gas spreads, 5,500 and 6,000: their `r`, 700 and 600, is where their names and keep-outs are reckoned from, and inside the gas is inside the nebula).
  - **`Zone = { id, what, src, at: [x, y, z], reach, name, gap, faction?, traffic?, hazard?, system?, row }`**, with `gap = max(0, |at − p| − reach)` and `src` one of `'system'`, `'station'`, `'thing'`, `'wonder'`, `'extra'`, `'handmade'`. `system` is the id of the system a station or an extras row belongs to (the row's own `system` field: lane 3's stations carry one, and so do 4a's fields, comets, rigs, fleets and shipyards), else null.
  - **`zonesAround(sectors, p, { near = ZONE.near, t = 0, rowAt = null } = {}) → Zone[]`**, nearest `gap` first. `sectors` is a `Map` or any iterable of sectors. Only a sector whose cube comes within `near` of `p` is swept. It lists, each with `gap ≤ near`:
    - every system, with `reach` its own (lane 2's `reach` field, `systemReach`'s) and its `faction`, `traffic` and `hazard`
    - every station (`what: 'station'`, `reach: 1.5 × size`, `system`: its system's id)
    - lattice things whose kind has a non-null `WHAT_OF`, at most `ZONE.things` nearest, swept from the typed arrays with no object made for one it rejects
    - legacy wonders by `WONDER_WHAT` (`reach` their `size`)
    - extras by `EXTRA_WHAT` (`reach` the row's `size`), each at `rowAt(row, t)` when the caller passes `rowAt` (4a's movers, comets, storms, herds and swarms, on the shared clock), else at `row.at`
    - `HANDMADE`
  - **`systemAt(zones, p, pad = LINK) → Zone | null`**: the nearest system whose `reach + pad` holds `p`
  - **`nearestOf(zones, what, p) → Zone | null`**
  - **`NEED_NEAR = { station: 30000, derelict: 4000, blackhole: 6 }`** (the black hole's is in its reaches)
  - **`whereFor({ zones, ship, side, sun = false, station = false, gate = false, docked = false, jumping = false }) → { sun, station, gate, near }`**: `withWhere`'s options (Task 3). `near` lists:
    - `'open'` unless `docked`, `station` or `gate`
    - `'jump'` while `jumping`
    - `'station'`, `'derelict'` or `'blackhole'` when one is within its `NEED_NEAR`
    - `'nebula'` when the ship is inside a nebula zone (`gap` 0): no row needs it; Task 3's `NEAR_TILT` weights the bloom by it
    - `'merchant'` when the side has a visitor whose brain is `'merchant'`
    - `'police'` when the side has `police`
  - **`zoneOf(s, { regionAt, systemAt = null })`** in `director.js`: `'place'` when `regionAt(s.x, s.y ?? 0, s.z)` or `systemAt?.(s.x, s.y ?? 0, s.z)` holds the point, else `'void'`.

- [ ] **Step 1: Write the failing tests.** `zones.test.js` (on `main` `E:1,0` has 276 systems, 87 stations and 7,962 lattice things; building the 27 round home takes about 2 s here, so they're built once, in a `beforeAll` with a long timeout, as lane 2's `density.test.js` does):

```js
import { beforeAll, describe, expect, it } from 'vitest';
import { SECTOR_EXTRAS, THING_KINDS, UNIVERSE, WONDER_KINDS, fullSector, gargantuanSectors, rowAt, universeOf } from '../../expanse/shared/gen';
import { MAW } from '../maw';
import { SIDES } from '../sides';
import { EXTRA_WHAT, HANDMADE, NEED_NEAR, WHAT_OF, WONDER_WHAT, ZONE, nearestOf, systemAt, whereFor, zonesAround } from './zones';

const s = fullSector(UNIVERSE, 1, 0, 0);
const sectors = new Map([[s.id, s]]);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const home = new Map();
beforeAll(() => {
  for (let sx = -1; sx <= 1; sx++) for (let sy = -1; sy <= 1; sy++) for (let sz = -1; sz <= 1; sz++) {
    const x = fullSector(UNIVERSE, sx, sy, sz);
    home.set(x.id, x);
  }
}, 120000);

describe('what is round the ship', () => {
  it('has a row for every kind of thing, wonder and list there is', () => {
    for (const row of THING_KINDS) expect(Object.hasOwn(WHAT_OF, row.kind), row.kind).toBe(true);
    for (const kind of WONDER_KINDS) expect(Object.hasOwn(WONDER_WHAT, kind), kind).toBe(true);
    for (const e of SECTOR_EXTRAS) expect(typeof EXTRA_WHAT[e.list], e.list).toBe('function');
  });
  it('lists every system within reach, with its faction, traffic and hazard, nearest first', () => {
    const p = [s.systems[3].at[0] + 4000, s.systems[3].at[1], s.systems[3].at[2]];
    const zones = zonesAround(sectors, p);
    const want = s.systems.filter((x) => len(x.at, p) - x.reach <= ZONE.near).map((x) => x.id).sort();
    expect(zones.filter((z) => z.what === 'system').map((z) => z.id).sort()).toEqual(want);
    expect(zones.find((z) => z.id === s.systems[3].id)).toMatchObject({ reach: s.systems[3].reach, faction: s.systems[3].faction, traffic: s.systems[3].traffic, hazard: s.systems[3].hazard });
    for (let i = 1; i < zones.length; i++) expect(zones[i].gap).toBeGreaterThanOrEqual(zones[i - 1].gap);
  });
  it('lists the stations and the derelicts near enough, and no more lattice things than its cap', () => {
    const st = s.stations[0];
    const zones = zonesAround(sectors, st.at);
    expect(zones.find((z) => z.id === st.id)).toMatchObject({ what: 'station', system: st.system });
    expect(zones.filter((z) => z.src === 'thing').length).toBeLessThanOrEqual(ZONE.things);
    expect(zones.filter((z) => z.src === 'thing').every((z) => z.what === WHAT_OF[z.row.kind])).toBe(true);
  });
  it('lists a legacy wonder by its kind', () => {
    const w = s.wonders.find((x) => WONDER_WHAT[x.kind]) ?? [...home.values()].flatMap((x) => x.wonders).find((x) => WONDER_WHAT[x.kind]);
    expect(zonesAround(home, w.at).find((z) => z.src === 'wonder' && z.row === w)).toMatchObject({ what: WONDER_WHAT[w.kind], reach: w.size, gap: 0 });
  });
  it('knows the Maw for a black hole, in the core', () => {
    expect(HANDMADE.find((z) => z.what === 'blackhole')).toMatchObject({ at: MAW.at, reach: MAW.reach });
    expect(nearestOf(zonesAround(new Map(), MAW.at), 'blackhole', MAW.at)?.at).toEqual(MAW.at);
  });
  it('says which system holds a point, by its reach and the link past it', () => {
    const sys = s.systems[0];
    const zones = zonesAround(sectors, sys.at);
    expect(systemAt(zones, [sys.at[0] + sys.reach + 2000, sys.at[1], sys.at[2]])?.id).toBe(sys.id);
    expect(systemAt(zones, [sys.at[0] + sys.reach + 99999, sys.at[1], sys.at[2]])).toBeNull();
  });
  it('reads a pocket universe’s own sectors', () => {
    const pocket = fullSector(universeOf('marble'), 1, 0, 0);
    const zones = zonesAround(new Map([[pocket.id, pocket]]), pocket.systems[0].at);
    expect(zones.find((z) => z.what === 'system').name).toBe(pocket.systems[0].name);
  });
  it('tells the director what may happen here', () => {
    const st = s.stations[0];
    const zones = zonesAround(sectors, st.at);
    const ship = { x: st.at[0] + 100, y: st.at[1], z: st.at[2] };
    expect(whereFor({ zones, ship, side: SIDES.starwars }).near).toEqual(expect.arrayContaining(['open', 'station', 'merchant', 'police']));
    expect(whereFor({ zones, ship, side: SIDES.rickmorty }).near).not.toContain('merchant');
    expect(whereFor({ zones, ship, side: SIDES.starwars, docked: true }).near).not.toContain('open');
    expect(whereFor({ zones, ship, side: SIDES.starwars, jumping: true }).near).toContain('jump');
    expect(whereFor({ zones: [], ship, side: SIDES.starwars }).near).not.toContain('station');
    expect(NEED_NEAR.derelict).toBe(4000);
    const cloud = { id: 'n', what: 'nebula', src: 'handmade', at: [0, 0, 0], reach: 500, gap: 0 };
    expect(whereFor({ zones: [cloud], ship: { x: 10, y: 0, z: 0 }, side: SIDES.starwars }).near).toContain('nebula');
    expect(whereFor({ zones: [{ ...cloud, gap: 20 }], ship: { x: 520, y: 0, z: 0 }, side: SIDES.starwars }).near).not.toContain('nebula');
  });
  it('gives a rig its system’s id, though it lies past the system’s reach, puts a mover where it is now, and knows a black hole', () => {
    // (4a's real rows: its rigs sit at a field, 1.2 to 1.4 of the system's reach out on E:1,0)
    const rig = s.extras.rig[0];
    const sys = s.systems.find((x) => x.id === rig.system);
    expect(len(rig.at, sys.at)).toBeGreaterThan(sys.reach);
    expect(zonesAround(sectors, rig.at).find((z) => z.row === rig)).toMatchObject({ what: 'port', src: 'extra', system: rig.system });
    const storm = s.extras.storm[0]; // (on a loop: rowAt moves it)
    expect(zonesAround(sectors, rowAt(storm, 500), { t: 500, rowAt }).find((z) => z.row === storm).at).toEqual(rowAt(storm, 500));
    // (no hole is in the 3 × 3 × 3 round home on main: the nearest is three sectors off)
    const [hx, hy, hz] = gargantuanSectors(UNIVERSE, [0, 0, 0], { form: 'hole' })[0];
    const hs = fullSector(UNIVERSE, hx, hy, hz, { lattice: false });
    const hole = hs.extras.gargantuan[0];
    expect(zonesAround(new Map([[hs.id, hs]]), hole.at).find((z) => z.row === hole)).toMatchObject({ what: 'blackhole', src: 'extra', reach: hole.size });
  });
  it('sweeps 27 sectors in a few milliseconds', () => { /* zonesAround over `home` from 20 seeded points, warmed: mean under 2 ms; say the number in the commit */ });
});
```

  `director.test.js` gains a `describe('a place out there')`: `zoneOf({ x, y, z }, { regionAt, systemAt: () => null })` equals `zoneOf(…, { regionAt })` for every point of today's "knows a place and the void" test, and a point only `systemAt` holds is `'place'`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/zones.test.js src/components/universe/director.test.js`. Expected: `zones.test.js` FAILS (module not found); the new director `describe` FAILS; the rest passes.
- [ ] **Step 3: Implement** `zones.js` and `zoneOf`'s `systemAt`.
- [ ] **Step 4: Run them and see them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "What is round the ship, from the generated sectors, and what the director may bring there"`

### Task 3: The director's table: thirty kinds, how big each is, and the gentle minute

**Files:**
- Modify: `src/components/universe/director.js:57-189` (the doc comment, `EVENTS`, `canHave`, `withWhere`, `createDirector`), `src/components/universe/director.test.js` (new `describe`s)
- Create: `src/components/universe/events/lines.js`, `src/components/universe/events/lines.test.js`
- Modify: `src/components/universe/crews.js:3166-3171` (`linesFor`'s `'event'` branch: `crew.events?.[id] ?? EVENT_LINES[crew.id]?.[id]`, and its import; `crews.js` imports nothing today, and `events/lines.js` imports nothing, so no cycle), `src/components/universe/words.js` (`EVENT`), `src/lib/words.test.js:16-30` (its `FILES` gains `...list('components/universe/events/', /\.js$/)`, which adds files to the scan and loosens nothing; lane 6a's `chart/` line is beside it already)
- Not here: lane 4a's tests. The October plan had this task's rows flip two of `things/rules.test.js`'s assertions; `main` has neither (below, "Lane 4a's leads").

**Interfaces:**
- Consumes: `SIDES` (`sides.js`); Task 2's `whereFor` (in the tests).
- Produces:
  - **Every `EVENTS` row gains `big`, `gentle`, `holds` and `lasts: [least, most]` seconds.** `holds` is whether the scene's `busy` holds the director while it plays (today's `busy` expression, `scene.js:4044`); `lasts` is how long it plays, which Task 4's simulation and Task 10's registry use.

    | id | big | gentle | holds | lasts |
    |---|---|---|---|---|
    | hunt, council | yes | no | yes | [40, 90] |
    | destroyer | yes | no | yes | [60, 120] |
    | roadblock | yes | no | yes | [30, 70] |
    | distress | no | no | yes | [30, 60] |
    | convoy | no | yes | no | [20, 40] |
    | comet | no | yes | no | [28, 28] |
    | supernova | no | yes | no | [55, 70] |
    | flare | no | no | no | [8, 20] |
    | rift | no | no | no | [10, 20] |
    | leviathan | no | yes | yes | [20, 45] |
    | meteors | no | no | yes | [15, 30] |
    | bounty | yes | no | yes | [30, 60] |
    | remover | yes | no | yes | [40, 80] |
    | minefield | no | no | yes | [20, 40] |
    | escort | yes | no | yes | [60, 120] |
    | eclipse | no | yes | yes | [40, 60] |

  - **Thirteen new rows.** Each needs at least one thing only the scene's `where` grants, so a side alone never meets one:

    | id | needs | zones | weight | heat | big | gentle | holds | lasts |
    |---|---|---|---|---|---|---|---|---|
    | waylay | `['jump', 'pirates']` | both | 1.0 | 0.9 | yes | no | yes | [40, 90] |
    | stranded | `['open', 'pirates']` | both | 1.0 | 0.3 | yes | no | yes | [60, 150] |
    | battle | `['open']` | both | 0.9 | 0.5 | yes | no | yes | [60, 120] |
    | derelict | `['derelict']` | both | 0.9 | 0.6 | yes | no | yes | [40, 90] |
    | wormhole | `['open']` | void | 0.6 | 0 | no | no | no | [60, 60] |
    | cometpass | `['open']` | both | 0.8 | 0 | no | no | yes | [20, 40] |
    | stormfront | `['open']` | both | 0.8 | 0 | yes | no | yes | [30, 60] |
    | bloom | `['open']` | both | 0.8 | 0 | no | yes | no | [30, 60] |
    | trader | `['open', 'merchant', 'station']` | both | 1.0 | 0 | no | yes | no | [30, 60] |
    | migration | `['open']` | void | 0.6 | 0 | yes | yes | no | [40, 80] |
    | tidal | `['blackhole']` | both | 1.2 | 0 | yes | no | yes | [30, 60] |
    | treasure | `['open']` | both | 0.9 | 0 | no | no | no | [60, 180] |
    | smuggler | `['open', 'police']` | both | 0.9 | 0.4 | yes | no | yes | [40, 90] |

  - **`canHave(side, e)`**: `Boolean(side) && (e.needs === null || [].concat(e.needs).every((n) => side.has(n)))`.
  - **`withWhere(side, { sun = false, station = false, gate = false, near = [] } = {})`**: `has(need)` is today's for `'sun'`, else `near.includes(need) || side.has(need)`.
  - **`HAZARD_TILT = { pirates: { distress: 2, stranded: 2, waylay: 2, escort: 1.5, smuggler: 1.5 }, storm: { stormfront: 3 }, minefield: { minefield: 3 } }`**
  - **`NEAR_TILT = { nebula: { bloom: 2 } }`**: what's round you tilts the pick too (Task 2's `whereFor` puts `'nebula'` in `near` inside a nebula zone)
  - **`tiltOf(id, { hazard = null, near = [] } = {}) → number`**: `(HAZARD_TILT[hazard]?.[id] ?? 1)` times `NEAR_TILT[n]?.[id] ?? 1` for each `n` of `near`. `choose` multiplies each row's weight by it.
  - **`ARRIVAL = { gentle: 60, first: [20, 40] }`**
  - **`createDirector({ rand, events })`** keeps every method and adds:
    - `update(dt, { …today's, big = false, hazard = null, near = [] })`:
      - its choices also leave out a `big` row while `big`, and while arriving everything but `gentle && !big`
      - a row's weight is multiplied by `tiltOf(id, { hazard, near })`
      - a forced (`soon`) or foretold id that isn't allowed now (arriving and not gentle, or big while `big`) waits until it is
    - `arrive(seconds = ARRIVAL.gentle)`: the gentle window runs from now, and the next event comes `between(ARRIVAL.first)` seconds on
    - `arriving` (a getter)
    - `allows(id, { side, zone = null, calm = false, big = false }) → boolean`: the tests `choose` makes (canHave, canBe, not heat while calm, not big while big, gentle while arriving)
    - `noted(id)`: an event that came another way (the waylay at a jump, Task 16) counts as the last, and the next comes `between(PACE.gap)` on
    - **`RETRY = { after: 4, bar: 30 }`** and `refused(id)`: the event it just gave couldn't start where you are (a flare with no star within 30,000, the remover away from the hand-made planets, an escort with no port: Tasks 10 and 11 call it when a start returns false). `last` goes back to what it was before that pick, the next comes `RETRY.after` seconds on, and `id` isn't chosen again for `RETRY.bar` seconds. So a refused pick costs four seconds, not a whole gap, and doesn't count as met.
  - With `big` false, no `hazard`, no `near` and no `refused` (every existing test), the choices and weights are today's, so every existing run picks exactly as it does now.
  - **`EVENT`** in `words.js`, the HUD's notes:

    ```js
    export const EVENT = {
      stranded: 'A distress beacon: someone’s stranded out there',
      saved: 'They’re safe: they’ll remember it',
      treasure: 'A signal: something worth finding',
      cache: 'A cache, and it’s yours',
      wormhole: 'A wormhole has opened: fly into it before it closes',
      thrown: (n) => `Thrown ${n} sectors from where you were`,
      trader: (who, where) => `${who} has a deal at ${where}: J to go`,
      waylaid: 'Pulled out of the jump: pirates',
      smuggler: 'The law’s after a runner: help either side',
      battle: (a, b) => `${a} and ${b} are fighting: pick a side`,
      picked: (who) => `You’re with ${who}`,
      derelict: 'The derelict’s powering up',
      storm: 'An ion storm front: your shields are draining',
      tidal: 'Caught in the pull: throttle up',
      migration: 'A migration: give them room',
      bloom: 'Something’s glowing out there',
      name: {
        hunt: 'Hunters', destroyer: 'A capital ship', council: 'The Council of Ricks', roadblock: 'A DEA roadblock',
        distress: 'Someone in trouble', convoy: 'A convoy', comet: 'A comet', supernova: 'A supernova', flare: 'A solar flare',
        rift: 'A rift', leviathan: 'Leviathans', meteors: 'A meteor stream', bounty: 'A bounty hunter', remover: 'The Planet Remover',
        minefield: 'A minefield', escort: 'An escort', eclipse: 'An eclipse', waylay: 'Pirates', stranded: 'A distress beacon',
        battle: 'A battle', derelict: 'A derelict', wormhole: 'A wormhole', cometpass: 'A comet, close', stormfront: 'An ion storm front',
        bloom: 'A bloom', trader: 'A trader', migration: 'A migration', tidal: 'A black hole’s pull', treasure: 'A signal', smuggler: 'A smuggler',
      },
    };
    ```

    `EVENT.name[kind]` is every `Running`'s `name` (the registry's, for lane 6b's map), one for each of the thirty ids.
  - **Lane 4a's leads.** 4a's `act()` says what a beacon leads to (`traitsOf(row).leads`: `'distress'` or `'treasure'`, about 6 in 10 a distress call) and whether a salvaged derelict was trapped, and the scene only says it (`THINGS.did`). No table of leads landed (no `LEADS`, no `leadEvent`), so no assertion of 4a's flips. Task 14's `FOLLOW` takes a beacon's lead to its event (`stranded`, `treasure`) and Task 17's `trap` dep wakes the derelict (`'derelict'`), each through an optional dep this lane adds to `createThingPlay`.
  - **The galaxy's director is unchanged.** `galaxy/roamRules.js:39`'s `ROAM_EVENTS` holds three of these rows and an `escort` of its own with no new column. A missing column reads as false, `tiltOf` is 1 with no `hazard` or `near`, and the galaxy never calls `arrive()` or passes `big`, so its picks are today's.

  - **`EVENT_LINES`** in `events/lines.js`: `{ cruiser, xwing, falcon, rv }`, each with one exchange `[[speaker, text], …]` for each of the thirteen new ids and for `'saved'`, `'thrown'` and `'picked'`, spoken by that crew's own speakers (`crews.js`'s `speakers`) or `'comms'`.

- [ ] **Step 1: Write the failing tests.** `director.test.js` gains, in new `describe`s (its import from `./director` gains `ARRIVAL`, `RETRY` and `tiltOf`):

```js
const NEW = ['waylay', 'stranded', 'battle', 'derelict', 'wormhole', 'cometpass', 'stormfront', 'bloom', 'trader', 'migration', 'tidal', 'treasure', 'smuggler'];
const OUT_THERE = ['flare', 'meteors', 'leviathan', 'minefield', 'escort', 'eclipse', 'rift', 'convoy', 'bounty'];
const everywhere = { sun: true, near: ['open', 'jump', 'station', 'derelict', 'blackhole', 'merchant', 'police'] };

describe('every event, everywhere', () => {
  it('has at least fifteen kinds: today’s and thirteen new', () => {
    expect(Object.keys(EVENTS).length).toBe(30);
    for (const id of [...OUT_THERE, ...NEW]) expect(EVENTS[id], id).toBeTruthy();
  });
  it('says of each how big it is, whether it is gentle, whether it holds the director and how long it lasts', () => {
    for (const [id, e] of Object.entries(EVENTS)) {
      for (const k of ['big', 'gentle', 'holds']) expect(typeof e[k], `${id} ${k}`).toBe('boolean');
      expect(e.lasts[0], id).toBeGreaterThan(0);
      expect(e.lasts[1], id).toBeGreaterThanOrEqual(e.lasts[0]);
      if (e.gentle) expect(e.heat, id).toBe(0);
    }
    for (const id of ['hunt', 'destroyer', 'waylay', 'battle', 'stranded', 'derelict', 'smuggler', 'stormfront', 'tidal', 'migration']) expect(EVENTS[id].big, id).toBe(true);
    for (const id of ['convoy', 'comet', 'trader', 'bloom', 'leviathan']) expect(EVENTS[id].gentle, id).toBe(true);
  });
  it('brings none of the new ones to a side alone, so a side picks as it always has', () => {
    for (const side of Object.values(SIDES)) for (const id of NEW) expect(canHave(side, EVENTS[id]), `${side.id} ${id}`).toBe(false);
    for (const side of Object.values(SIDES)) expect(canHave(withWhere(side, { near: [] }), EVENTS.escort)).toBe(canHave(side, EVENTS.escort));
  });
  it('brings each new one where the scene says it may be', () => {
    for (const side of Object.values(SIDES)) for (const id of NEW) expect(canHave(withWhere(side, everywhere), EVENTS[id]), `${side.id} ${id}`).toBe(true);
    expect(canHave(withWhere(SIDES.starwars, { near: ['open', 'merchant'] }), EVENTS.trader)).toBe(false);
  });
  it('never starts a big one while a big one is going', () => {
    const got = run(createDirector({ rand: seeded(13) }), 6000, { side: withWhere(SIDES.starwars, everywhere), big: true, zone: 'void' });
    expect(got.length).toBeGreaterThan(40);
    for (const { e } of got) expect(EVENTS[e].big, e).toBe(false);
  });
  it('tilts toward what a system is dangerous for, and a bloom toward a nebula', () => {
    expect(tiltOf('stormfront', { hazard: 'storm' })).toBe(3);
    expect(tiltOf('stranded', { hazard: 'pirates' })).toBe(2);
    expect(tiltOf('smuggler', { hazard: 'pirates' })).toBe(1.5);
    expect(tiltOf('bloom', { near: ['open', 'nebula'] })).toBe(2);
    for (const id of Object.keys(EVENTS)) expect(tiltOf(id), id).toBe(1);
  });
  it('picks by the tilted weights', () => {
    // three equal rows and a rand that always gives 0.55: 0.55 of 3 lands in
    // the second row; tilted, 0.55 of 1 + 1 + 2 lands in the third
    const row = { needs: null, weight: 1, heat: 0, zones: null, big: false, gentle: false, holds: false, lasts: [1, 1] };
    const events = { a: row, b: row, stranded: row };
    const first = (hazard) => run(createDirector({ rand: () => 0.55, events }), 60, { side: SIDES.starwars, hazard })[0].e;
    expect(first(null)).toBe('b');
    expect(first('pirates')).toBe('stranded');
  });
  it('tells what it would allow, as it would choose', () => {
    const d = createDirector({ rand: seeded(3) });
    const side = withWhere(SIDES.starwars, everywhere);
    expect(d.allows('hunt', { side, zone: 'place' })).toBe(true);
    expect(d.allows('hunt', { side, zone: 'place', calm: true })).toBe(false);
    expect(d.allows('hunt', { side, zone: 'place', big: true })).toBe(false);
    expect(d.allows('wormhole', { side, zone: 'place' })).toBe(false);
    d.noted('waylay');
    expect(run(d, 200, { side, zone: 'void' })[0]?.e).not.toBe('waylay');
  });
  it('takes back a pick the scene couldn’t start, and soon brings something else', () => {
    const d = createDirector({ rand: seeded(9) });
    const side = withWhere(SIDES.starwars, everywhere);
    const [first] = run(d, 60, { side, zone: 'void' }); // (PACE.first is 30 to 50 s, the gap 45 or more: one pick)
    d.refused(first.e);
    const next = run(d, RETRY.after + 0.5, { side, zone: 'void' });
    expect(next).toHaveLength(1);
    expect(next[0].e).not.toBe(first.e);
    const later = run(d, RETRY.bar - RETRY.after - 1, { side, zone: 'void' });
    for (const { e } of later) expect(e).not.toBe(first.e);
  });
});

describe('the arrival’s first minute', () => {
  it('brings something gentle in it, from 100 seeds and every side, and nothing that comes after you', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const side of Object.values(SIDES)) {
        for (const zone of ['void', 'place']) {
          const d = createDirector({ rand: seeded(seed) });
          d.arrive();
          const got = run(d, ARRIVAL.gentle, { side: withWhere(side, everywhere), zone });
          expect(got.length, `${seed} ${side.id} ${zone}`).toBeGreaterThan(0);
          for (const { e } of got) expect(EVENTS[e].gentle && !EVENTS[e].big, `${seed} ${e}`).toBe(true);
        }
      }
    }
  });
  it('holds a forced ambush till the minute is out, then brings it', () => {
    const d = createDirector({ rand: seeded(5) });
    d.arrive();
    d.soon('hunt');
    const got = run(d, 90, { side: withWhere(SIDES.starwars, everywhere), zone: 'place' });
    expect(got.find((g) => g.e === 'hunt')?.t).toBeGreaterThanOrEqual(ARRIVAL.gentle);
    expect(d.arriving).toBe(false);
  });
});
```

  `lines.test.js`: for every crew of `CREWS` and every id of the thirteen and `'saved'`, `'thrown'`, `'picked'`, `linesFor(crew, 'event', id)` is a non-empty exchange whose speakers are `'comms'` or a key of `crew.speakers` (an object keyed by speaker: `rick`, `morty`, …), each text over two characters; and `crews.js`'s own `events` rows still win over `EVENT_LINES` (`linesFor(crew, 'event', 'convoy')` is today's). And `Object.keys(EVENT.name)` is exactly `Object.keys(EVENTS)`.

- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/director.test.js src/components/universe/events/lines.test.js src/components/universe/crews.test.js src/lib/words.test.js src/components/galaxy/roamRules.test.js src/components/galaxy/lines.test.js`. Expected: the new `describe`s and `lines.test.js` FAIL; every other test passes.
- [ ] **Step 3: Implement** the columns, the rows, the rules, `EVENT` and the lines. Write the lines in each crew's voice from its existing `events` rows, with no new character speaking.
- [ ] **Step 4: Run them and see them pass.** Same command. Expected: PASS, every existing director, crews, words and galaxy test unchanged.
- [ ] **Step 5: Commit.** `git commit -m "The director's thirty events: how big each is, a gentle first minute, never two big ones at once"`. The body says which three of the spec's list were there already and what stands for them (Findings 1).

### Task 4: Ten minutes of free flight from 100 seeded starts, on a phone's budget

**Files:**
- Create: `src/components/universe/events/pacing.test.js`
- Modify: lane 3's face `src/components/expanse/shared/gen.js` (re-export `rngOf` and `hash64` from `../gen/seed` and `clearOfKeepOuts` from `../gen/keepOuts`, and the three in its header's list), `src/components/expanse/shared/gen.test.js` (the three names join `GEN`, and `../gen/keepOuts` joins the `gen` face's sources; `seed` is there already). Lane 2's `levels.test.js` pins its levels face and is left alone.
- Modify: lane 2's `src/components/universe/budget.js` (`events` joins the fields the quality steps lower, and its header says so) and `src/components/universe/budget.test.js` (a new `describe`). It is pure, so it's here, in the pure half, and Task 10 reads it.

**Interfaces:**
- Consumes: Task 1's `createHere`, `sideAt`; Task 2's `ZONE`, `zonesAround`, `systemAt`, `whereFor`; Task 3's director (`refused` among it), `EVENTS`, `withWhere`; `zoneOf`, `regionAt`, `mapSectorOf` (`layout.js`), `nearestStar` (`deep.js`); lane 2's `BUDGET` (`universe/budget.js`); lane 3's face (`UNIVERSE`, `fullSector`, and from this task `rngOf`, `hash64`); `SECTOR`.
- Produces:
  - the face lends `rngOf`, `hash64` and `clearOfKeepOuts` (Task 7 takes `rngOf` and `hash64`, Task 15 `hash64`, Task 16 `clearOfKeepOuts`, with its own default list, all of `KEEP_OUTS`). `keepOutsNear` isn't lent: with 4a's `wormholeExit` there's no exit rule of this lane's to clear, and the waylay checks every keep-out.
  - **`events` stepped** in `universeBudget`: with `discs`, `thingsNear`, `traffic` and `tags` (`× [1, 0.75, 0.5, 0.35]` by step, `× 0.25` at the floor), rounded and never below 1, as lane 3's `tags` is. So mid at step 2 runs 1 event at once, high at step 1 runs 2, and no step takes any tier under 1. The rows (1, 2, 3, 3) are unchanged.
  - Otherwise nothing new: the rest is the spec's pure pacing test. If it fails, tune `lasts`, the new rows' weights, `PACE` or `RETRY`, never the test, and say which constant moved and why in the commit.

The flight plays events as the scene does on the strictest tier:
- **Running.** Each event the director gives runs for a draw from its own `lasts`. The director is `busy` while one that `holds` runs, or while `BUDGET.low.events` (1) run at all, as Task 10's step is on a phone. `big` is whether a big one runs.
- **Refused.** A pick the scene would refuse for want of something there (`refuses`, below, mirroring Tasks 10 and 11's `start`) goes back with `director.refused(id)` and isn't counted.
- **In built space, anywhere.** Two blocks of 27 sectors are built once: the 27 round home, and 27 far out round sector `[40, -7, 12]` (about 5,000,000 from home, where nothing is hand-made). Three starts in four fly at home and one in four in the far block (spec C: "every event can happen anywhere"). A flight turns back at its block's faces (`fold`, a triangle wave), so it never leaves them for empty void; half the flights go at the pulse drive's 300 and cross their 27 more than once.

- [ ] **Step 1: Lend the three names.** Add the three names to `gen.test.js`'s `GEN` and `keepOuts` to the face's sources, run `npx vitest run src/components/expanse/shared` and see the face test fail (the names aren't lent), then add the re-exports to `gen.js`. Same command. Expected: PASS, the light face's test and "lends the generator from its own files only" unchanged (`../gen/keepOuts` is one of them).
- [ ] **Step 1b: The events cap, stepped.** `budget.test.js` gains `describe('events at once, stepped')`: `universeBudget({ tier: 'mid' }, 2).events` is 1, `({ tier: 'high' }, 1)` is 2, `({ tier: 'high', detail: 'ultra' }, 0)` is 3, `({ tier: 'low' }, 3, true)` is 1, and over every tier, step 0 to 4 and floor, `events` is a whole number from 1 to the row's. Run `npx vitest run src/components/universe/budget.test.js` and see the new `describe` fail (mid at step 2 is 2), implement, and see every `it` pass, "never raise a count" and "holds the plan's rows" unchanged.
- [ ] **Step 2: Write the test.**

```js
import { beforeAll, describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address';
import { UNIVERSE, fullSector, hash64, rngOf } from '../../expanse/shared/gen';
import { BUDGET } from '../budget';
import { nearestStar } from '../deep';
import { EVENTS, createDirector, withWhere, zoneOf } from '../director';
import { mapSectorOf } from '../layout';
import { regionAt } from '../regions';
import { sideAt } from '../sides';
import { createHere } from './holder';
import { ZONE, systemAt, whereFor, zonesAround } from './zones';

const CREWS = ['xwing', 'cruiser', 'rv'];
const DT = 0.5;
const EDGE = 1.5 * SECTOR; // a block of 27, from its middle to its faces
const FAR_BLOCK = [40, -7, 12]; // (a quarter of the starts fly out here)
const fold = (v, mid) => {
  const u = (((v - mid + EDGE) % (4 * EDGE)) + 4 * EDGE) % (4 * EDGE);
  return mid + (u < 2 * EDGE ? u - EDGE : 3 * EDGE - u);
};
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let sectors;
beforeAll(() => {
  sectors = new Map();
  for (const [cx, cy, cz] of [[0, 0, 0], FAR_BLOCK]) {
    for (let sx = -1; sx <= 1; sx++) for (let sy = -1; sy <= 1; sy++) for (let sz = -1; sz <= 1; sz++) {
      const s = fullSector(UNIVERSE, cx + sx, cy + sy, cz + sz);
      sectors.set(s.id, s);
    }
  }
}, 120000); // (54 sectors: about 4 s here, more on a loaded machine; lane 2's density test gives its 27 a minute)

// what the scene's players refuse there for want of something round you
// (the trader's station, the derelict and the black hole the zones gate)
const refuses = (id, p, zones) => {
  const system = zones.some((z) => z.what === 'system' && z.gap <= ZONE.near);
  if (id === 'flare') return nearestStar(...p).dist > ZONE.near && !zones.some((z) => z.what === 'system' && apart(z.at, p) <= ZONE.near);
  if (id === 'remover') return true; // (only over a hand-made planet, which free flight never parks at)
  if (id === 'escort') return !regionAt(...p) && !system;
  return false;
};

// one free flight from start n, as the scene plays it on a phone
function flight(n) {
  const rng = rngOf(hash64('pacing', n));
  const crew = CREWS[n % 3];
  const mid = (n % 4 === 3 ? FAR_BLOCK : [0, 0, 0]).map((k) => k * SECTOR);
  const at = mid.map((m) => m + (rng() * 2 - 1) * 1.4 * SECTOR);
  const d = [rng() - 0.5, rng() - 0.5, rng() - 0.5];
  const l = Math.hypot(...d);
  const speed = n % 2 ? 12 : 300; // (the boost, or the pulse drive out in the open)
  const director = createDirector({ rand: rng });
  const here = createHere();
  const log = [];
  let running = [], zones = [], room = null;
  for (let t = 0; t < 600; t += DT) {
    const p = at.map((v, i) => fold(v + (d[i] / l) * speed * t, mid[i]));
    const ship = { x: p[0], y: p[1], z: p[2], speed };
    if (t % 30 === 0) {
      zones = zonesAround(sectors, p);
      room = here.update(zones.filter((z) => z.what === 'system'), p, { core: Boolean(regionAt(...p)) || mapSectorOf(...p) === 'rickmorty' });
    }
    running = running.filter((r) => r.until > t);
    const side = sideAt(crew, mapSectorOf(...p), room.holder);
    const zone = zoneOf(ship, { regionAt, systemAt: (x, y, z) => systemAt(zones, [x, y, z]) });
    const busy = running.some((r) => r.holds) || running.length >= BUDGET.low.events;
    const where = whereFor({ zones, ship, side });
    const id = director.update(DT, { side: withWhere(side, where), zone, busy, big: running.some((r) => r.big), travelling: speed > 40, hazard: room.system?.hazard ?? null, near: where.near });
    if (!id) continue;
    if (refuses(id, p, zones)) {
      director.refused(id);
      continue;
    }
    const e = EVENTS[id];
    const lasts = e.lasts[0] + rng() * (e.lasts[1] - e.lasts[0]);
    running.push({ id, until: t + lasts, holds: e.holds, big: e.big });
    log.push({ t, id, lasts, at: running.length });
  }
  return log;
}

describe('the pace of things, in ten minutes of free flight on a phone', () => {
  for (const k of [0, 1, 2, 3]) {
    it(`meets three different events from each of starts ${k * 25} to ${k * 25 + 24}, one at a time, never two big ones together`, () => {
      for (let n = k * 25; n < k * 25 + 25; n++) {
        const log = flight(n);
        expect(new Set(log.map((e) => e.id)).size, `start ${n}: ${log.map((e) => e.id)}`).toBeGreaterThanOrEqual(3);
        for (const e of log) expect(e.at, `start ${n}: ${e.id} at ${e.t}`).toBeLessThanOrEqual(BUDGET.low.events);
        let bigUntil = -Infinity;
        for (const e of log) {
          if (!EVENTS[e.id].big) continue;
          expect(e.t, `start ${n}: ${e.id} at ${e.t}`).toBeGreaterThanOrEqual(bigUntil);
          bigUntil = e.t + e.lasts;
        }
      }
    });
  }
});
```

- [ ] **Step 3: Run it.** Run `npx vitest run src/components/universe/events/pacing.test.js`. Expected: PASS. (Tasks 1 to 3 made what it tests, so it passes at once if the numbers hold. If it fails, it's a finding about the numbers: tune as above.)
- [ ] **Step 4: Time it, and read the minimum.** Each `it` runs in under a second (RULES, "Tests go beside the file"); the two 27-sector builds in `beforeAll` are twice lane 2's density test's own cost (say the time in the commit). If an `it` is over, look at the zones every 60 s instead of 30 and say so in the commit. Read the fewest different events any start met, at home and far out apart (a throwaway `expect(min).toBe(-1)` over the 100 prints it; take it out again).
- [ ] **Step 5: Commit, in two.** First Steps 1 and 1b alone: `git commit -m "The generator's face lends its seeds and keep-outs, and the quality steps lower the events at once"`. Then the test: `git commit -m "Ten minutes of free flight from a hundred starts on a phone's budget, a quarter of them far out: three different events each time, one at a time, never two big ones together"`. The body gives the fewest any start met, at home and far out.

### Task 5: Lanes, spots and packs along the 3D nose, clear of what's there

**Files:**
- Modify: `src/components/universe/lanes.js` (`laneNear` `:174`, `convoyLane` `:192`, `meteorLane` `:214`, `flybyLane` `:230`, `laneLocal` `:87`, `laneDepart` `:106`, `laneDock` `:298`; a new `noseFrame`), `src/components/universe/lanes.test.js` (a new `describe`)
- Create: `src/components/universe/fixtures/lanes-level.json` (written once from unchanged code; `docs/health/RULES.md` puts a fixture in a `fixtures/` folder beside its test, though `universe/` has an older `__fixtures__/nodes.json`)
- Modify: `src/components/universe/nav.js:320-335` (`riftSpot`), `src/components/universe/minefield.js:49` (`minefieldLane`'s nose: it takes `solids = SOLIDS` already), `src/components/universe/hunterRules.js:311-336` (`entryPoint`) and `:239-241` (the stale "lift near the ceiling" comment: the ship's `vy` holds only the parking nudge now), `src/components/universe/hunterRules.test.js`, `src/components/universe/nav.test.js`

**Interfaces:**
- Consumes: `noseOf`, `forward`, `SOLIDS` (`ship.js`). Not `orient.js`'s `normalize`, which is a quaternion's (four components, `lib/flight/orient.js`, which `universe/orient.js` re-exports: on a 3-vector it gives NaN), nor `lib/ai/vec.js`'s `unit`, which takes `{ x, y, z }`: `lanes.js` gets a local `norm3(v) → [x, y, z]` and `cross3(a, b)`.
- Produces:
  - **`noseFrame(ship) → { f, r, u }`** (not `frameOf`: lane 3's `places/carry.js` already exports a `frameOf(rows, { here, going })`):
    - **Level** (`!ship.pitch`): `[fx, fz] = forward(ship.heading)`, and `f = [fx, 0, fz]`, `r = [-fz, 0, fx]`, `u = [0, 1, 0]`, written from those two numbers directly, never through `noseOf` or `norm3`. `noseOf` rounds differently from `forward` in the last bits: for 9 of the fixture's 12 headings (`k × 0.52`) its `x` or `z` differs (at `k = 2`, `-0.5062202572327783` against `forward`'s `-0.5062202572327784`), and the fixture is exact.
    - **Pitched:** `f = noseOf(ship)`, `r = norm3(cross3(f, [0, 1, 0]))`, `u = cross3(r, f)`. When the nose is within 0.01 of straight up or down (`|f[1]| > 0.99`), `r` is `[-fz, 0, fx]` from `forward(heading)`.
  - Every lane maker takes a last argument `solids = SOLIDS`. `riftSpot(ship, rand, solids = SOLIDS)` the same; its pitched branch builds `f` and `r` in `nav.js` from `noseOf` and `forward` (both `ship.js`'s, which `nav.js` imports already), never by importing `lanes.js`: `nav.js` loads with ⌘K and the home page, and `lanes.js` would load with it. `minefieldLane(ship, rand, solids = SOLIDS)` and `entryPoint`'s `solids` option already take them (`minefield.js:49`, `hunterRules.js:311`), so they change only along the nose.
  - **Two paths, so the level one is today's to the last bit.** For a level ship (`!ship.pitch`) every maker keeps today's expressions exactly as they are, including `entryPoint`'s own `-Math.sin(ship.heading)` and its portal points' `a = ship.heading + (i − (n − 1) / 2) × 0.32` with `-Math.sin(a)`, `-Math.cos(a)` (`hunterRules.js:311-336`). Building those from `f` and `r` is the same in exact arithmetic but not in floating point, and the fixture is `toEqual`. Only a pitched ship goes through `noseFrame` (`ahead` along `f`, `side` along `r`, a rise along `u`; the portal's angle offset as a turn of `f` toward `r` by that angle). Each maker's branch is `if (!ship.pitch)` around today's lines.
  - **`entryPoint`**, pitched, places `ahead`, `behind` and `portal` points along `noseFrame(ship)`; `at` and `from` are unchanged.
  - For a level ship, every one of these gives exactly today's points for the same `rand`: the fixture pins it.

- [ ] **Step 1: Write the fixture, then the failing tests.** First, on unchanged code, add a `lanes-level` writer to the test (as lane 2's fingerprint does: written once when `LANES_WRITE` is set and the file is missing). It records, for 12 seeded level ships (heading `k × 0.52`, y `k × 40 − 200`) and a seeded `rand` each, the output of `laneNear`, `convoyLane`, `meteorLane`, `flybyLane` (both `cross` values), `riftSpot`, `minefieldLane` and `entryPoint` (`ahead`, behind, `portal`, i = 0..3 of 4). Run `LANES_WRITE=1 npx vitest run src/components/universe/lanes.test.js` once, then without it.

  Then add, in a new `describe('in three dimensions')`:
  - every level case reproduces the fixture exactly (`toEqual`)
  - `noseFrame` for a level ship is exactly (`toEqual`) `[fx, 0, fz]`, `[-fz, 0, fx]` and `[0, 1, 0]` from today's `forward`, for the fixture's 12 headings; for `pitch: 1.4` its `f` is `noseOf(ship)` and `f · r`, `f · u`, `r · u` are 0 to 1e-12; for `pitch: 1.5705` its `r` is `[-fz, 0, fx]`
  - for a ship pitched up 1.5 (all but straight up) on the pulse drive: `laneNear`'s first point, `flybyLane`'s pass point, `meteorLane`'s middle, `riftSpot` and an `ahead` `entryPoint` each lie ahead along the nose, `(p − ship) · f > 0.5 · |p − ship|`
  - with a solid `{ id: 'E:1,0:0:0', at: <today's lane middle>, r: 30 }` in `solids`, each maker's result clears it by its own margin, or is null
  - in `hunterRules.test.js`, `describe('anywhere, at any height')`: a pack sent after a ship circling 50,000 above home, and one after a ship at `[1e8, 2e7, -3e7]`, fights for 30 s of `update(1 / 30, ship)`: every hunter stays within 400 of the ship, none falls more than 1,000 below it, and lasers come (`'laser'` events), as at home
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/lanes.test.js src/components/universe/hunterRules.test.js src/components/universe/nav.test.js`. Expected: the pitched and solids tests FAIL; the level fixture passes; the anywhere test may already pass. If it does, lane 2's finding (`hunterRules.js:240`) was the comment alone: say so in the commit.
- [ ] **Step 3: Implement.** Keep `hunterRules.js`'s net growth under 40 lines. Leave every level expression as it is (the `if (!ship.pitch)` branch) and write the pitched branch beside it.
- [ ] **Step 4: Run them and see them pass.** Run `npx vitest run src/components/universe`. Expected: PASS, every existing lanes, nav, minefield, hunterRules, skirmish, leviathans and meteors test unchanged, and the fixture reproduced exactly.
- [ ] **Step 5: Commit.** `git commit -m "Lanes, spots and packs come along the ship's own nose in three dimensions, clear of what's there"`

### Task 6: The traffic a system keeps

**Files:**
- Create: `src/components/universe/events/life.js`, `src/components/universe/events/life.test.js`
- Modify: `src/components/universe/lanes.js` (append `PORT_NEAR` and `portLane`), `src/components/universe/lanes.test.js`

**Interfaces:**
- Consumes: Task 1's `holderOf`, `sideAt`, `lawAt`; Task 2's zones, `ZONE`, `nearestOf`; Task 5's `noseFrame`; `lanes.js`'s `clearance`; lane 2's `BUDGET` rows (`traffic`); `orbitAt` (`gen.js`).
- Produces:
  - **`LIFE = { gap: [1, 3], small: [2.5, 6], least: 0.15, portShare: 0.5, ports: 8 }`**: `gap` and `small` are today's everyday spawn gaps (`traffic.js:365`, `between(rand, small ? 2.5 : 1, small ? 6 : 3)`), so a phone out there spawns no faster than it does today
  - **`PORT_NEAR = [60, 300]`** in `lanes.js`, not in `LIFE`: `life.js` imports `lanes.js` (`clearance`, `noseFrame`, `portLane`), so `lanes.js` reading `LIFE` would be a cycle, and `cycles` is at its budget (5 of 5).
  - **`PORTS = ['station', 'port']`**: the zones traffic flies between
  - **`trafficHere({ zones, at, core = false, holder = null, crew, budget, t, small = false }) → Here | null`**. The spec's "the nearest system's density and faction": systems are about 19,000 apart (276 to a 120,000 sector), so most free flight is between them, and the traffic there is the nearest one's, not today's crew-side traffic.
    - **Null** in the hand-made core and the Rick and Morty pocket (`core`: the scene passes `Boolean(regionAt(...at)) || mapSectorOf(...at) === 'rickmorty'`; today's traffic, untouched, which flies the pocket's own side there), and when no system zone's `gap` from `at` is within `ZONE.near` (30,000). Its `sideAt(crew, 'main', …)` below is only ever reached outside the pocket.
    - `system`: `nearestOf(zones, 'system', at)`, its `gap` measured from `at` (not from where the zones were gathered)
    - `side`: `sideAt(crew, 'main', holderOf(system.faction))`: the nearest system's own, so between two systems the nearer one's ships fly
    - `density`: `system.traffic × max(LIFE.least, 1 − gap / ZONE.near)`: the whole of it within the system's reach, thinning to `LIFE.least` of it 30,000 out
    - `gap`: `LIFE.gap` (on `small`, `LIFE.small`) divided by `max(LIFE.least, density)`
    - `cap`: `budget.traffic`, the groups the system's own lanes keep up at once (never under 1: `universeBudget` floors every stepped count, so at `mid`'s step 3 floor one group still flies a port lane)
    - `ports`: the system's stations, then the `'port'` zones whose `system` is its id (4a's rigs sit at a field, 1.2 to 1.4 of the system's reach from its star on `E:1,0`, so a radius would miss them; its rigs, fleets and shipyards carry the system's id in `system`), then its planets at `orbitAt(p, t)` (`{ id, at, reach: 1.9 × radius }`), at most `LIFE.ports`
    - `law`: `lawAt(crew, holder)?.law ?? null`, from the law in force (Task 1's `createHere` holder, with its hysteresis, which the scene passes): null in an independent system's hold, so a patrol reports only where its side is the law
  - **`portLane(a, b, ship, rand, solids = SOLIDS) → { pts: [p0, p1, p2], k0 } | null`** (`lanes.js`): from beside `a` (`a.reach + 6…16`) to beside `b`, bowed out a little, clear of `solids` by 1. `k0` is where along it a group starts so you see it: the point nearest the ship that is at least `PORT_NEAR[0]` from it, or null if no point is within `PORT_NEAR[1]`.

- [ ] **Step 1: Write the failing tests.** `life.test.js`, with fake system zones `A` (`{ id: 'A', what: 'system', at: [0, 0, 0], reach: 1000, faction: { id: 'empire' }, traffic: 1 }`) and `B` (the same at `[20000, 0, 0]`, `{ id: 'federation' }`, `traffic: 0.6`), and `E:1,0`'s real zones where it says:
  - **Inside a system.** At `A.at`: `gap: [1, 3]`, and `[2.5, 6]` on `small`; with `A.traffic` 0.05, `gap` is `[1 / 0.15, 3 / 0.15]`.
  - **Between two systems, the nearer one's.** At `[13000, 0, 0]` (6,000 past `B`'s reach, 12,000 past `A`'s), flying the RV with the holder still `A`'s: `side` is `SIDES.rickmorty` (B's), the density is `0.6 × (1 − 6000 / 30000)`, and `law` is `'empire'` (the law in force is still A's).
  - **Whose.** In `A`, flying the RV: `side: SIDES.starwars`, `law: 'empire'`. An independent system gives the RV's side and, held by it, `law: null`; a faction of its own gives the RV's side and its law.
  - **Null.** With `core: true`; and 40,000 past the nearest system's reach.
  - `cap` is `BUDGET.low.traffic` … `BUDGET.ultra.traffic` for each tier's row, `universeBudget({ tier: 'mid' }, 2).traffic` when given that row, and 1 for `universeBudget({ tier: 'mid' }, 3, true)`'s.
  - For `E:1,0`'s first system with a station: `ports[0]` is the station, every station and planet port is within the system's reach (a planet at `orbitAt(p, 777)` when `t` is 777), at most 8.
  - **A rig is its system's port.** Over `E:1,0`'s real zones: its first rig (`extras.rig[0]`, past its system's reach) is among that system's ports, and among no other system's; and a fleet or shipyard of a system with a station is among its ports.

  `lanes.test.js`, a new `describe('between ports')`: `portLane` between two of that system's ports starts beside one and ends beside the other (within their `reach + 16`), clears every solid passed by 1, and for a ship 120 off its middle has `k0` within 300 of the ship and at least 60 from it; a ship 5,000 away has `k0` null.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/life.test.js src/components/universe/lanes.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and see them pass.** Same command, then `node scripts/health.mjs --only cycles`. Expected: PASS, and `cycles` still 5 (no new cycle through `lanes.js` and `life.js`).
- [ ] **Step 5: Commit.** `git commit -m "Traffic takes the nearest generated system's density and whose it is, thinning between systems, and flies between its ports"`

### Task 7: Far fights out in every direction

**Files:**
- Create: `src/components/universe/events/fightsOut.js`, `src/components/universe/events/fightsOut.test.js`
- Modify: `src/components/universe/farFights.js:73-78` (`fightLabel`), `src/components/universe/farFights.test.js` (a new `describe`)

**Interfaces:**
- Consumes: Task 2's system zones (or a sector's systems); `hash64`, `rngOf` (`gen.js`, lent from Task 4). Not `FAR`: `farFights.js` imports three.js, and `fightsOut.js` is pure, so the caller passes it.
- Produces:
  - **`FIGHTS_OUT = { every: 900, on: 240, share: { pirates: 0.45, storm: 0.12, minefield: 0.12, none: 0.06 }, lift: 600, size: [6, 14] }`**
  - **`fightOf(system, t) → Fight | null`**, from `rngOf(hash64(system.seed, 'fight'))` alone: whether the system fights at all (by `share[hazard ?? 'none']`), its phase in `every`, its size and heat. On while `((t / every + phase) mod 1) < on / every`. `Fight = { id: 'fight:<system id>', at: [x, y + reach + lift, z], size, hot, system: system.id, name: system.name }`.
  - **`fightsAround(systems, cam, t, { max = 3, far, held = false, core = false }) → Fight[]`**: the nearest `max` fights further than `far` from `cam`; none at all while `held` (a pose held to be measured: the shared clock is 0 there, and a fight on at t = 0 would add a `Points` draw to the pose) or while `core` (the ship in a hand-made region or the Rick and Morty pocket, whose pictures stay as they are; out-fights show once you're out among the generated systems). `far` has no default (Task 13 passes `farFights.js`'s `FAR`). `cam` is a point in the map's own frame: the scene's `camLocal` (`scene.js:546`, set each frame at `:5381`, as the front's `update` takes it at `:3963`; `farFights.update` works out the same point from the camera itself, `farFights.js:203-204`), never `camera.position`: the map is turned by `state.yaw`, so a world point picks the wrong fights far from home. `t` is the shared clock in seconds (lane 3's `state.spaceT`), so every pilot sees the same fights on; never the scene's own `t`.
  - **`fightNode(system) → { id: 'node:<system id>', kind: 'beacon', at, region: null, name }`**, a node `pickFightNode` takes
  - **`fightLabel(at, near = null)`**: `near` names a generated system: `` `Fighting near ${near}` ``, the words `fightLabel` already writes; without it, today's.

- [ ] **Step 1: Write the failing tests.** `fightsOut.test.js`, over the 27 sectors round home built in `beforeAll` (with a long timeout, as Task 2's are):
  - **The same for everyone.** `fightOf(sys, t)` twice is equal, for 200 systems and 5 times.
  - **On and off.** A fighting system is on for 240 s of every 900: sampling every second over 900 s gives 240 ± 1 seconds on.
  - **Shares.** Over the 27 sectors' systems, the share of pirate systems that ever fight is within 0.05 of 0.45, and of hazard-free ones within 0.02 of 0.06.
  - **Every direction.** At `t = 0` and `t = 5000`, the fights on within the 27 sectors include one more than 30,000 above home, one more than 30,000 below, and one each way along x and z.
  - **The nearest past `FAR`.** `fightsAround(systems, p, t, { far: FAR })` (the test imports `FAR` from `../farFights`: 2,000, where a fight becomes its impostor) keeps at most 3, all further than `FAR`, nearest first.
  - **None held, none in the core.** At a `t` and point where `fightsAround` gives three, the same call with `held: true`, or with `core: true`, gives `[]`.
  - **Pure.** `fightsOut.js`'s source imports nothing from `three` or `farFights` (read with `fs`, as `src/lib/words.test.js` reads files).
  - **A pocket's are its own.** The fights of `fullSector(universeOf('marble'), 1, 0, 0)` differ from the shared sector's.

  `farFights.test.js`: `fightLabel(at, 'Okonkwo')` is `'Fighting near Okonkwo'`; `fightLabel(at)` is today's for every existing case.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/fightsOut.test.js src/components/universe/farFights.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and see them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Far fights at generated systems in every direction, the same for everyone on the shared clock"`

### Task 8: Another pilot's hunters, anywhere

**Files:**
- Modify: `src/components/universe/online/protocol.js:332-346` (`readPack`: `x` and `z` within `FAR`, 90,000, `:140`, and `y` within ±1,300, `:340`), `src/components/universe/online/client.js:437-441` (the pack's `onMessage`)
- Test: `src/components/universe/online/protocol.test.js` (one replaced assertion, a new `describe`)

**Interfaces:**
- Produces:
  - **`PACK_NEAR = 4000`**: further than this from its pilot's last pose, a hunter is no hunter of theirs (they fly within `LOSE.far` of their quarry and come in from a few hundred off)
  - **`readPack(data, from = null)`**: positions bounded by ±1e12, as `readShot`'s are; heights the same (the ±1,300 goes, as lane 2 took it from the pose). With `from` (the sender's pose), a hunter further than `PACK_NEAR` from it is left out.
  - `client.js` passes the sender's last pose: `readPack(data, peers.get(peerId)?.pose ?? null)`.

- [ ] **Step 1: Write the failing tests.**
  - **Replace** `protocol.test.js:464`'s `x: 90000` expectation with `x: 1e9`. The spec removes the authored map's bound, and a hunter a billion out is clamped by `PACK_NEAR` against its pilot instead. Say so in the commit.
  - **Add** `describe('a pack out in the endless universe')`:
    - `readPack([[1, 'tie', 1.2e8, 4e7, -3e7, 0, 0, 0, 1]])[0]` keeps those numbers exactly
    - with `from = { x: 1.2e8, y: 4e7, z: -3e7 }`, a hunter 300 off reads and one 5,000 off is left out
    - `readPack([[1, 'tie', 1e13, 0, 0, 0, 0, 0, 1]])[0].x` is `1e12`
    - an older pilot's pack, `[[7, 'tie', 10.12, -2, 30, 19, 0, -1.3, 1]]`, reads as before
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/online/protocol.test.js`. Expected: the replaced and new tests FAIL.
- [ ] **Step 3: Implement**, and pass the pose in `client.js`.
- [ ] **Step 4: Run them and see them pass.** Run `npx vitest run src/components/universe/online`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Another pilot's hunters read anywhere in the universe, kept near their pilot"`
- [ ] **Step 6: Run PR 4b.1's gate.** Run `npm run lint`, `npm test`, `npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir` (then delete that folder, and `git checkout -- public/github.json` if the prebuild rewrote it) and `node scripts/health.mjs --check --skip build`. Expected: all green; `big-files` 22, `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5 and `loops` 55, as on `main` before Task 1 (`0e6bad63d`); `scene.js` untouched. A test that times out in the full suite is re-run alone before it counts as red; one red in the coordinator's run of `main` (its `baseline-test.log`) isn't this lane's.
- [ ] **Step 7: Write the numbers and commit.** Create `docs/superpowers/evidence/endless-universe-lane-4b/README.md` with the gate's numbers, each new test file's time and Task 4's fewest events met, then `git commit -m "PR 4b.1's gate: lint, tests, build and health green"`.

---

## What PR 4b.2 and 4b.3 take from main

Nothing waits any more. Lanes 1, 2, 3, 4a, 5a and 6a are on `main` (`0e6bad63d`), so PR 4b.1 builds there and 4b.2 and 4b.3 follow it on the same branch. Below is what each task reads, checked against the code there; and, marked **not on main**, what lane 4a's plan promised and `main` doesn't have, which the task named takes on itself.

**Lane 2:** `expanse.sectors()` (a fresh `Map` from sector id to sector, each with its `stations` and the lattice's typed arrays), `loaded()`, `nearestSystem(at) → { system, sector, dist }`, `stars()` (lighting's `LIGHTS`, then each built system's `{ id, at, r, colour, strength, reach }`, with `lightAt(…, { nova, stars: expanse.stars() })` in `render`), `solids()` in the frame's `moving`, `setStep(step, floor)` in `paceTo`; `__universeDebug.teleport`, the endless check with `--only`, and the poses `old-rim`, `above-core` and `expanse-system`.

**Lane 3:** `trips.js` (`outOfJump(j)` and `state.arrived` in the jump's way out; a long jump's hops, `hop:<id>`, the explore lane's), `places` (`park`, `docked`, `here`, `solids`, `look`, `resolve`, `fetch`, `missing`, `setStep`), `state.spaceT`, `fightGoal`'s `destinationById(id, places.look)` inside the far-fights block Task 13 moves, a dock with `open: true` opening the Hangar's shipyard tab, the pose `expanse-station`; and on the face `withMoons` and `sectorJob`.

**Lane 4a:** its kinds and lists (`THING_KINDS`' eight, `SECTOR_EXTRAS`' sixteen: Task 2); on the face `rowSolids`, `gargantuanKeeps`, `gargantuanSectors`, `rowAt`, `thingRow`, `traitsOf`, `nearestOfKind` and `wormholeExit`; each sector's `extras.gargantuan`, `rig`, `shipyard` and `fleet`; `things/index.js`'s `createThingPlay` and `things/rules.js`'s `act` and `stormDrain`. **Not on main**, each taken on here:
- a `createThings` with `happen`, `soon`, `follow`, `throwTo` and `drain` deps: Tasks 14 and 17 add `follow` and `trap` to `createThingPlay` instead, and the `happen` and `soon` deps Task 10 was to rewire don't exist
- `throwTo`, `riftThrough`'s body split out: Tasks 9, 10, 11 and 15 work in `riftThrough` itself
- the scene's `drain(n, floor)`: Task 18 drains by 4a's own rule, `stormDrain`, as `things/index.js` does
- `things.setCameFrom` and `where().cameFrom`: Task 15 keeps `cameFrom` in the events, and a `thrown` dep on `createThingPlay` marks 4a's own wormholes too
- `LEADS`, `leadEvent`, and the two `things/rules.test.js` assertions the October plan flipped: nothing to flip (Task 9's Step 0 had been that fix-up)
- the poses `at-gargantuan` and `in-field`, and any committed endless baseline: Tasks 9, 13 and 20 measure the four endless poses there are

**What else landed since October:** `BOLT_HITS` and `foeHits` (Task 17), `pullScene.js`'s `createPulls`, the two great portals' (Task 18), the market's hold, whose `stow` runs inside `press` (Task 17).

**Lanes 1, 5a and 6a:** no interface of theirs is called (but lane 1's nebula `cloud`, Task 2). They are on `main`, so Task 9's before and Task 20's measure are of the map as it ships.

| Task | Takes from main |
|---|---|
| 9 | today's `happen`, escort and eclipse in `scene.js`, and the six places that drop them (`riftThrough` whole among them); the baseline's fourteen poses and the four endless ones, for the before |
| 10 | `expanse.sectors()`, `nearestSystem`, `loaded()`; `paceTo`'s `expanse.setStep` and `places.setStep`; `state.spaceT`; `places.docked()`, `places.park`; `nearestOfKind` and `bodiesAt` (`spotFor`) |
| 11 | `expanse.stars()`, `solids()`; the endless check and `teleport`; `places.park`, `places.look`; `riftThrough` whole |
| 12 | the endless check; `state.spaceT` (life's planets); 4a's rigs, fleets and shipyards as ports |
| 13 | `state.spaceT`, `places.look` in `fightGoal`; the endless check |
| 14 | 4a's beacons (`traitsOf(row).leads`) and `createThingPlay`'s `press`, which gains `follow` |
| 15 | `wormholeExit`; `riftThrough` whole; `createThingPlay`'s wormhole throw, which gains `thrown`; a station's park and dock (lane 3) |
| 16 | `outOfJump`, `state.arrived`, the fetched sectors behind `places.sector`, lane 3's hops; `rowSolids`, `gargantuanKeeps`, `extras.gargantuan` |
| 17 | 4a's wrecks and the lattice's derelicts, drawn; `BOLT_HITS`; `createThingPlay`'s salvage, which gains `trap` |
| 18 | 4a's `hole` gargantuans; `stormDrain`; `createPulls` |
| 19 | nothing beyond Task 10's |
| 20 | all of the above |

---

## PR 4b.2: Life out there

### Task 9: The before shots, and the scene's `happen` moves out

**Files:**
- Create: `src/components/universe/events/playExisting.js`, `src/components/universe/events/playExisting.test.js`, `lab/universe/before-4b/mid/*` and `lab/universe/before-4b/endless-mid/*` (from `universe-check`)
- Modify: `docs/superpowers/evidence/endless-universe-lane-4b/README.md` (PR 4b.1's gate made it: Step 0's numbers, Step 1's before); `scripts/events-check.mjs`, `scripts/flare-check.mjs` and `scripts/links-check.mjs` (each reads `BASE`, Step 1)
- Modify `scene.js`, moving out (find each by its quoted first line; lines are `main`'s at `0e6bad63d`):
  - the escort and eclipse state, `// a ship you're seeing to the next place` (`:1260`) through `dropEscort`'s end (`:1278`)
  - `happen`, `// what the director sets going` (`:3446`) through its end (`:3578`), leaving `travelling` (the director's step reads it) and `leadOf` (it reads the scene's `siegeSt`) where they are, as deps, and the remover branch's body (`:3474-3493`) as a scene function `startRemover(ship)`
  - the eclipse and escort steps in `adventure`, `// the eclipse: the moon along its way` (`:3984`) through the escort block's end (`:4029`)

**Interfaces:**
- Consumes: today's collaborators, unchanged.
- Produces: **`createExistingPlay(deps) → Player`** (the Global Constraints' contract) for today's seventeen kinds, with today's behaviour, plus `escort` and `eclipse` (getters, read by the dev hooks and the eclipse's dimming at `:4989` and `:5085`), `eclipseK` (a getter), `eclipseSolid` (the same object as today's `:1268`, which the lens's hiders read at `:4955`: `play.eclipseSolid` in place), `dropEscort()`, `dropEclipse()` and `later` (the queue at `:1280`, moved in; `adventure`'s run of it at `:4050-4054`, `:4087`'s `later.length = 0` (with no live ship) and `:4104`'s `later.length > 0` read `play.later`).
  - **`hunts` stays in `scene.js`** (`let hunts = 0;`, `:1236`). It's written outside `happen` too (`hunts += 1` at `:3433`, `:3790` and `:5311`), so a getter on `play` would throw on assignment in strict ESM. `play` reads it (`first: hunts === 0`, `:3458`, the one read) and bumps it (`:3459`) through two thunks, `hunts: () => hunts` and `hunted: () => { hunts += 1; }`, and the three outside writes (a stage's summons, a call for help, the spotted patrol) are unchanged.
  - **`dispose()`** frees `eclipseMoon`'s geometry and material (today's `:6493-6494`, which become `play.dispose();`: −1).
  - **Its side.** `start(id, ship, ctx)` plays for `ctx?.side ?? side()`: `ctx.side` when Task 10's `happen` passes one (a check's `side`, below), the scene's own side when Step 4's `happen = (id, ship) => play.start(id, ship)` calls it with none.
  - **What `start` returns.** Today's `happen` returns nothing; `start` returns `false` where today's branch returns early (no side, no prey, no site, no star, no room, one running already) and `true` where it plays, which Task 10's `refused` reads.
  - **`deps`.** Values, all declared above the call and never reassigned: `group` (`map`, `:502`), `hunters`, `traffic`, `pieces`, `leviathans`, `meteors`, `mines`, `novae`, `fleet`, `camera`, `small`, `reduced`. Thunks, each declared below the call or reassigned: `state`, `side` (`sideHere`, `:1128`), `emit`, `hurt`, `deed`, `wall`, `travelling`, `leadOf`, `hunts`, `hunted` (above), `litKey` (`() => litBy.key`; `litBy` is reassigned at `:5062`), `onRemover(ship) → boolean` (`startRemover`, above), `onDestroyer(ambush)` (sets `capFight`, `:3872`, which `capitalEvent` reads), `solids` (`() => solidsNow`).
  - **`running()`** registers each started event as `{ id: '<kind>:<n>', kind, name, at, big, from }` (`from`: the ship's `[x, y, z]` at the start) and lets it go when its collaborator says it's over: `hunt`, `council`, `roadblock`, `bounty`, `distress`: `!hunters.active`; `destroyer`: `!pieces.destroyerHere`; `meteors`: `!meteors.count`; `minefield`: `!mines.count`; `leviathan`: `!leviathans.busy`; `rift`: `!pieces.riftAt`; `escort`, `eclipse`: their own; `remover`: the scene's `remover` (a thunk); the rest after `lasts[1]`. Anything older than `1.5 × lasts[1]` lets go.
  - **`update(dt, t, live)` returns `moving`**: true while the escort or the eclipse is on, as their `busy = true` in `adventure` are today (`:3987`, `:4004`: the frame loop's flag, which keeps frames coming).
  - **`busy`** (the getter) is whether it holds the director: the escort's and the eclipse's, as today's director expression has them (`Boolean(escort) || Boolean(eclipse)`, `:4044`).
  - **`clear()`**: `dropEscort()`, `dropEclipse()`, and lets go of every running entry. It leaves `later` alone, as every clear does today.

- [ ] **Step 0: The numbers the rest is held to.** The October plan's Step 0 was the merge's fix-up; there is no merge to fix up now. Every lane is on `main`, 4a's two "not there yet" assertions never landed, and Tasks 2 and 6 read 4a's real rows from the start. So: read `node scripts/health.mjs --only glsl-sites,big-files,boundary-breaks,cycles,loops` and `wc -l src/components/universe/scene.js` into the README (the numbers the rest of the lane is held to), and run `npm test`. Expected: PASS, as at PR 4b.1's gate. It is committed with Step 7.
- [ ] **Step 1: Take the before.** First teach `scripts/events-check.mjs`, `flare-check.mjs` and `links-check.mjs` to read `BASE` as `navmap-check.mjs` does (`const BASE = (process.env.BASE ?? 'http://localhost:5173').replace(/\/$/, '');`, and their URLs from it: one line each, the default unchanged), so they can run against this lane's server on 5191 while another lane holds 5173. Then, with `CHROMIUM` and `CHROME` exported (Global Constraints), in the background, each waited on by its exit:
  - `node scripts/universe-check.mjs --quality mid --frames 3 --out lab/universe/before-4b/mid` (the fourteen baseline poses)
  - `node scripts/universe-check.mjs --quality mid --frames 3 --poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/before-4b/endless-mid` (one run, so all four endless poses go in one file: `universe-check.mjs:328` writes `${out}.json` with only the poses it measured; `at-gargantuan` and `in-field` were never made)
  - with this lane's dev server up on 5191: `BASE=http://localhost:5191 OUT=docs/superpowers/evidence/endless-universe-lane-4b/before node scripts/events-check.mjs rv`, then kill the server

  Write the numbers into the evidence README, with `lab/universe/baseline/mid.json`'s beside the fourteen to say what lanes 1 to 6a moved.
- [ ] **Step 2: Write the failing tests.** `playExisting.test.js`, with fakes for every collaborator (a `vi.fn()` each, returning what today's code needs), pins today's behaviour of `happen`, read from `scene.js:3453-3578`:
  - `start('hunt', ship)` calls `hunters.pack(pick(side, 'hunt'), ship, { heat, first: true })` the first time and `first: false` after (the fakes `hunts` and `hunted` over one counter, which `hunted` bumps once for each hunt, council and roadblock); travelling, it adds `{ ahead: true, interdict: true, lead }`
  - given `ctx.side` (`SIDES.rickmorty` while the fake `side()` is `SIDES.starwars`), `start('council', ship, ctx)` packs the Council of Ricks' faction; with no `ctx`, `side()`'s
  - `'council'` passes the pack's points to `pieces.portals`; `'roadblock'` packs `'dea'` ahead and calls `pieces.roadblock`
  - `'destroyer'` calls `onDestroyer` only when `pieces.destroyer` gave a hangar
  - `'distress'` packs the side's pirates after `traffic.distress`'s prey, size 2, and emits `{ type: 'event', id: 'distress' }`; with no prey it returns false and emits nothing
  - `'convoy'` calls `traffic.convoy(ship, side)`; `'comet'` queues its event 5 s on; `'supernova'` explodes at the nearest site past 1,100 (of the two nearest)
  - `'flare'` launches at `nearestStar` and queues the shock at `arrives`; the queued run hurts 15 and sets `static`, `flare` and `shake`
  - `'rift'`, `'leviathan'`, `'meteors'`, `'minefield'`, `'eclipse'`, `'escort'` and `'bounty'` do what their branches do, each false where today's returns early
  - `running()` holds a started hunt until the fake `hunters.active` goes false
  - with an escort on, `update` returns true and `busy` is true; with nothing on, both false; `clear()` drops the escort and the eclipse and empties `running()`
- [ ] **Step 3: Run them and see them fail.** Run `npx vitest run src/components/universe/events/playExisting.test.js`. Expected: FAIL (module not found).
- [ ] **Step 4: Move the code.** Make `createExistingPlay` from the moved lines, with no change in behaviour, and wire `scene.js`:
  - after `const mines = createMines(...)` (`:1259`): `const play = createExistingPlay({ … })` (+1, its deps on the same line)
  - `const happen = (id, ship) => play.start(id, ship);` where `happen` was (+1); `law`'s bounty (`:1179`) and the dev hook (`:6003`) keep calling `happen` (4a's planned `createThings` dep that would have called it never landed)
  - in `adventure`: `if (play.update(dt, t, live)) busy = true;` where the two steps were (+1): `update` returns `moving`, the frame loop's flag
  - the director's `busy:` expression (`:4044`) reads `play.busy` in place of `Boolean(escort) || Boolean(eclipse)` (0)
  - the reads of `escort`, `eclipse`, `eclipseK`, `eclipseSolid` (`:4955`) and `later` become `play.…` in place (0 each); `hunts` stays the scene's (above); the two `eclipseMoon?.…dispose()` lines in the scene's dispose (`:6493-6494`) become `play.dispose();` (−1); and the six `dropEscort(); dropEclipse();` pairs (the ship change `:2299`, the Maw's swallow `:3113`, the crash `:3158`, the rift's in `riftThrough` `:4274` (whole on `main`: 4a's planned `throwTo` split never landed), the jump's way out `:4406`, `holdPose` `:5964`) become `play.dropEscort(); play.dropEclipse();` (0 each; Task 10 makes each `events.clear();`)

  Count `scene.js`'s lines before and after.
- [ ] **Step 5: Run them and see them pass.** Run `npm test` and `npm run lint`. Expected: PASS.
- [ ] **Step 6: Check nothing plays differently.** Start this lane's dev server on 5191 (Global Constraints), run `BASE=http://localhost:5191 OUT=docs/superpowers/evidence/endless-universe-lane-4b/after-9 node scripts/events-check.mjs rv`, then kill the server. Expected: as Step 1's run before the move (the meteor stream times out in two runs of three in software GL on `main` already: HANDOFF-universe's "Left").
- [ ] **Step 7: Commit.** `git commit -m "The director's events move out of the scene into a player of their own, as they were"`. The body has `scene.js`'s count (about −175), Step 0's numbers, and says the three checks read `BASE` now.

### Task 10: The scene's events: zones, whose space, the director, the registry

**Files:**
- Create: `src/components/universe/events/sceneEvents.js`, `src/components/universe/events/sceneEvents.test.js`
- Modify `scene.js`:
  - `const director = createDirector();` (`:1239`) goes (−1). Every read of it moves, in place (0 each):
    - the siege's `director?.soon?.('council')` (`:2652`): `events.director.soon('council')`
    - the characters' `director.foretell(side)` (`:3759`): `events.director.foretell(side)`
    - `__universeDebug`'s `director` (`:6003`): `events.debug.director` (below: a check's `soon` starts at once)
    - `__universe()`'s `soon: (id) => director.soon(id)` (`:6056`): `soon: (id) => events.debug.soon(id)`
    - (4a's planned `createThings` dep `soon` never landed: nothing else reads the director)
  - Task 9's `const happen = (id, ship) => play.start(id, ship);` goes (−1). Every caller moves, in place (0 each):
    - the law's bounty (`:1179`): `events.happen('bounty', ship, { force: true, hold: true })`. The law sends its bounty hunter whatever the director would bring, as it does today: without `force` the director would refuse it at any place (`bounty` is `zones: VOID`) and with shields under 50 (its `heat` is 0.8). With `hold` it still waits out the arrival's minute, a big event running (it is big itself) and a full budget, so it never lands on another big one (spec C) and never makes two at once on a phone. The law already calls it only while `!hunters.active` (`law.js:106`).
    - (4a's planned `createThings` dep `happen`, a trapped derelict's lead, never landed: Task 17's `trap` dep on `createThingPlay` forces `'derelict'` through `events.happen` instead)
    - `__universeDebug`'s `happen: (id) => happen(id, state.ship)` (`:6003`): `happen: (id, o) => events.happen(id, state.ship, { force: true, ...o })`, and the same line gains `events: events.debug`
  - Task 9's `if (play.update(dt, t, live)) busy = true;` becomes `if (events.update(dt, t, live)) busy = true;` (0): `events.update` updates every player and returns whether any is `moving` (the frame loop's flag)
  - the director's block in `adventure`, `// (where you are: a sun lighting you` (`:4040`) through `if (id) happen(id, live);` (`:4046`), all but `state.hurtNow = 0;`, becomes `events.step(dt, live);` (−5). It moves out of the `if (hunters)` around it, inside `if (live)`, so the zones and the holder refresh with reduced motion too. The interdiction's release (`:4047-4048`) stays where it is.
  - `sideHere` (`:1128`) reads a holder: `let holderNow = null;` above it (+1), and `sideAt(state.kind, mapSectorOf(…), holderNow)` (0)
  - the paced step: in `paceTo` (`:5098`), beside lane 2's `expanse.setStep` and lane 3's `places.setStep`, `events.setStep(at.step, at.floor);` (+1)
  - a new pilot's spawn: in the `if (!state.ship)` block (`:2351-2361`), after `state.yaw = -state.ship.heading;`, `if (!props.startAt) events.arrive();` (+1). Lane 4c's arrival keeps this line or calls `events.arrive()` itself.
  - **Every place that ends what's going on lets go of every event too.** Task 9's six `play.dropEscort(); play.dropEclipse();` pairs (the ship change, the Maw's swallow, the crash, `riftThrough`, the jump's way out, `holdPose`) each become `events.clear();` (−1 each, −6). (4a's wormhole things throw you inside `thingPlay.update` by setting `state.ship`, with no clear of anything: there the 30,000 let-go below is what lets go, a throw being 30 to 80 sectors.) `portalThrough` (`:4297`), which today drops the hunters, meteors, wingmen, skirmishes, npcs and traffic but not the escort or the eclipse, gains `events.clear();` after its `npcs?.clear();` (+1). (Through a portal the escort's freighter is gone with the traffic already, and today its block then says it was lost; now it's dropped quietly, as at a jump.)
  - `where()` (`:6395`): `events: events.running().map((r) => ({ id: r.id, kind: r.kind, name: r.name, x: r.at[0], y: r.at[1], z: r.at[2], big: r.big })), holder: holderNow && { id: holderNow.id, name: holderNow.name, side: holderNow.side },` (+1)
  - `const events = createSceneEvents({ … });` goes on the line after Task 9's `const play = createExistingPlay(…)` (+1, its deps on the one line). Everything above it that reads `events` (the law's `bounty`, `sideHere`'s callers, from Task 14 on `createThingPlay`'s deps at `:915`, and from Task 18 `createPulls`' at `:730`) does so inside a function, so nothing reads it before it's made.
  - Task 9's `play.dispose();` in the scene's dispose becomes `events.dispose();` (0): it disposes every player.

  That is −7 in all.

**Interfaces:**
- Consumes: Tasks 1–4, 6 and 9 (Task 4's stepped `events` in `universeBudget`); lane 2's `expanse.sectors()`, `expanse.stars()`, `expanse.nearestSystem(at)`, `universeBudget`, `BUDGET`; lane 3's `places.docked()`, `places.park(id, from)` (`from` `[x, z]`), `state.spaceT`, and the face's `bodiesAt` (a system's star, planets and moons, no station), 4a's `rowAt` and `nearestOfKind`; `regionAt`, `mapSectorOf`, `ORDER`, `byId`, `POSITIONS` (`layout.js`, for `spotFor`'s remover), `MAW`, `SIDES`.
- Produces:
  - **The events cap** is Task 4's stepped `budget.events`: mid at step 2 runs 1 event at once, high at step 1 runs 2, and no step takes any tier under 1.
  - **`createSceneEvents(deps) → SceneEvents`**, every method a later task calls listed here (a later task fills in the ones marked with its number; until then each gives what's said):
    ```
    SceneEvents = {
      update(dt, t, live) → moving,
      step(dt, live),
      happen(id, ship, { force = false, hold = false, at = null, side = null } = {}) → boolean,
      arrive(),
      running() → Running[], busy, director,
      holder() → Holder | null, here() → { system, holder, core }, zones() → Zone[], life() → Here | null,
      pull(ship) → { v, k } | null,                          // Task 18; null until then
      targets, hit(from, to, punch) → hit | null,            // Tasks 17's; [] and null until then
      riftExit(ship) → { park, exit } | null,                // Task 11 (a generated system), Task 15 (the wormhole); null until then
      spot(ship) → { x, y, z } | null,                       // Task 13 (the skirmish's spot); null until then
      fights() → Fight[],                                    // Task 13 (what state.fights holds); [] until then
      follow(row, lead) → boolean,                           // Task 14 (a beacon's lead); false until then
      cameFrom() → { id, name, at, key } | null, setCameFrom({ id, name, at, sector }), // Task 15; null until then
      outOfJump(j, park) → park, afterJump(j, park) → event, // Task 16; park, and { type: 'jumped', id: j.id }, until then
      setStep(step, floor), clear(), debug, dispose(),
    }
    ```
  - **`deps`.** Today's collaborators (as Task 9's), plus: `play` (Task 9's player), `players` (the new events' players, added by Tasks 13–19; `[]` here), `expanse` and `places` (values: declared at `:783` and `:798`), `device` (`{ tier, detail }`, as lane 2 hands `universeBudget`), and thunks:
    - `busyElse(live)`: today's director `busy` expression from `:4044`, less the escort and eclipse (`law.busy`, `hunters.active`, `pieces.destroyerHere`, `remover`, `leviathans.holds(live)`, `meteors.count`, `mines.count`, the map view, `charting`, `held`, `front.near`)
    - `setHolder(h)`: `(h) => { holderNow = h; stockUp(); }`. `stockUp` (`:2374`) reads the holder-aware `sideHere()` and makes that side's hunters ahead, once a side, as `portalThrough` does at `:4312` when the side changes: so the first hunt in an Empire system out there doesn't build its models inside the frame.
    - `jumping` (`() => state.jump`), `atStation` (`() => Boolean(state.at && byId(state.at)?.kind === 'core')`), `inGate` (`() => state.at === 'starwars'`), `hurtNow` (`() => state.hurtNow ?? 0`), `spaceT` (`() => state.spaceT`, lane 3's shared clock), `diff`, `standing`, `pick(id)` (the scene's `state.sel = id; props.onPick?.(id)`, as the arrival at `:4547-4550` picks a place: not `select`, which flies there at once), `note(text)`. The sun lighting you is worked out from `litKey()` as `:4041` does today, moved in.
  - **Core.** `core = Boolean(regionAt(...at)) || mapSectorOf(...at) === 'rickmorty'`, worked out once per refresh and passed to both `createHere().update` and `trafficHere`: the Rick and Morty pocket is nobody's, its traffic and law the crew's and the pocket's own, as today (Review Focus 5).
  - **Zones.** `step` refreshes `zonesAround(expanse.sectors(), at, { t: spaceT(), rowAt })` once a second of the scene's clock, or after 2,000 units (`rowAt` 4a's, lent by the face, so a storm, a comet, a herd or a swarm that moves is where it is now), and `createHere().update(systems, at, { core })`. A changed holder calls `setHolder`. With them it works out `life()`: Task 6's `trafficHere({ zones, at, core, holder, crew: state.kind, budget, t: spaceT(), small })`.
  - **`busy`** (the director's) is `busyElse(live) || any player's busy || running().length >= budget.events`.
  - **The director's step** runs only while `hunters` exists, so reduced motion has no events, as today. It is today's, with `where = whereFor({ zones, ship, side, sun, station, gate, docked: Boolean(places.docked()), jumping: Boolean(jumping()) })`, `zone: zoneOf(live, { regionAt, systemAt })`, `side: withWhere(sideHere(), where)`, `busy` as above, `big: running().some((r) => r.big)`, `hazard: here.system?.hazard ?? null` and `near: where.near` (the same `whereFor` answer, so the bloom's nebula tilt is read). A pick it gives is started on its player; one whose `start` returns false goes back with `director.refused(id)`.
  - **`happen(id, ship, { force, hold, at, side })`** finds the player whose `kinds` hold `id` and starts it with `ctx` (its `at` the one given; its `side` `SIDES[side]` when a check names one, else `sideHere()`):
    - **A check's side.** `side` is for the dev hook and the checks alone, so a check can force a side's own event whatever crew it flies: the council (the Rick and Morty side's, `sides.js:137`) or the trader (a side with a merchant: Lando's Star Wars, Saul's Breaking Bad; Rick and Morty has none). No caller in the scene passes it.
    - **Not forced**, it refuses (false, nothing started) while `busy`, and unless `director.allows(id, { side, zone, calm: shield < 50, big })`.
    - **Forced**, it starts at once whether or not the director would allow it: the dev hook, a check's `soon`, a derelict's trap (Task 17) and a beacon followed (Task 14).
    - **Forced and held** (the law's bounty): it passes the zone and the calm, but while the director is `arriving`, while a big event runs (for a big `id`), or while `running().length >= budget.events`, it's kept (one at most; a newer replaces it) and started on the first `step` none of those holds. It returns true when kept. `clear()` and the 30,000 let-go drop it.
  - **`running()`**, `busy`, `targets` and `hit` gather every player's.
  - **Letting go.** `update` lets go of any running event whose `from` (the ship where it started) is more than `ZONE.near` (30,000) from the ship now, by its player's `drop(id)`: a beacon left behind by a reduced-motion trip, a teleport or the far side of a long flight never holds the director. So the contract gains **`drop(id)`**: let go of that one event and hide its looks (`clear()` is every one). Task 9's player gets it too: `drop` of the escort or the eclipse is `dropEscort()` or `dropEclipse()`; of anything else, it only leaves the registry.
  - **`clear()`** clears every player and drops a held event. Task 16's waylay mark is not an event and survives it (the jump's own block clears between `outOfJump` and `afterJump`).
  - **`setStep(step, floor)`**: `budget = universeBudget(device, step, floor)`.
  - **`debug`**: `{ kinds() → string[] (every id a player plays: 30 once Task 19 is in), running(), here(), life(), zones(), director, soon(id, o), clear(), spotFor(kind) → Spot | null }`, with `Spot = { x, y, z, heading, side: string | null, out: boolean }`:
    - **`spotFor(kind)`** is where, and for which side, a check forces a kind: `side` is what the check passes to `happen` (null: the ship's own), and `out` says whether the spot is out in generated space or at a hand-made place. It searches the loaded sectors (`expanse.sectors()`, lane 2's `expanse.nearestSystem(at)`, and 4a's `nearestOfKind(sectors, kind, at, t)` from the face for a station, a derelict or a hole) and never builds one. A spot near a generated system is moved out along its own line, 200 at a time, until it clears every sphere of the face's `bodiesAt(system, spaceT())` and the system's station (`{ at, r: size }`: `bodiesAt` holds no station, and a station sits over or under its star's pole, where the eclipse's spot is) by 50, so a teleport there never lands in a planet or a station:

      | kinds | spot | side | out |
      |---|---|---|---|
      | `remover` | 3 × its size off the nearest hand-made planet that isn't a core (`ORDER`, `byId`, `POSITIONS`: inside the 5 × size today's start wants, `scene.js:3482`), facing it | null | no |
      | `tidal` | 3 reaches off the nearest black hole among the loaded sectors' extras (4a's gargantuan of form `hole`: `nearestOfKind(…, 'hole', …)`), facing it; with none loaded, 3 reaches off the Maw (no hole is in the 3 × 3 × 3 round home on `main`: the nearest two are three and five sectors off) | null | yes with 4a's hole; no at the Maw |
      | `eclipse` | half its reach straight above the nearest generated system's star, facing it, so that star is the one lighting you (`litKey()`, Assumption 3) | null | yes |
      | `trader` | lane 3's `places.park(station.id, [x, z])` of the nearest generated station (`nearestOfKind(…, 'station', …)`), from the ship | `'starwars'` (Lando) | yes |
      | `derelict` | 2,000 off the nearest derelict zone in the loaded sectors (lane 2's lattice derelicts and legacy derelict wonders, `nearestOfKind(…, 'derelict', …)`, and 4a's `debris`), facing it; with none, the default (the stand-in plays) | null | yes |
      | `council` | the default | `'rickmorty'` (the Council of Ricks) | yes |
      | every other kind | the default: the nearest generated system to the ship (`expanse.nearestSystem`), at its reach + 500 from its star, level, facing it | null | yes |

      Every side-bound kind but those two plays for any side: every side has a leviathan (`sides.js:114`, `:187`, `:253`: the purrgil, the Cromulon, the bear), pirates, police, a bounty faction and a capital ship, and the roadblock packs `'dea'` from `FACTIONS_ALL` whoever flies.
    - **`soon(id, o)`**, a check's force: on the next `step` with a live ship, `happen(id, live, { force: true, ...o })`. It never waits for the arrival's minute, the budget or the director's own `busy`. `step` refreshes the zones (when due) before it runs a `soon`, and a teleport is a move of more than 2,000, so a `soon` forced just after one plays with the new place's zones. `scripts/events-check.mjs` and `scripts/flare-check.mjs` load `#/universe` with no start link, so after this task every visit starts with the gentle minute, and a `soon('rift')` through the director would wait 60 s of the scene's clock (ten minutes of wall in software GL, against the checks' 30 to 90 s waits), and on `?quality=low` `soon('meteors')` would wait behind the flare's registry entry too.
    - **`director`**: what `__universeDebug.director` now is, `{ soon: (id) => debug.soon(id), get intensity() { return director.intensity; }, foretell: (...a) => director.foretell(...a) }`, so `events-check.mjs:38-92`'s `director.soon(…)`, `flare-check.mjs:38`'s and `universe-npc-check.mjs:82,114`'s `director.intensity` work as before.

- [ ] **Step 1: Write the failing tests.** `sceneEvents.test.js`, over a fake expanse holding `E:1,0` and fake collaborators (a fake player whose `start` returns what the test says and whose `running()` lists what it started):
  - **Zones and whose space.** A ship inside an Empire-held system of `E:1,0` gets `holder().side === 'starwars'` and `setHolder` called once; it stays through 300 steps on that system's edge. `life()` there has the Star Wars side; at `[0, 0, 0]` (the core) it is null.
  - **The Rick and Morty pocket.** A fake sector in the expanse holding one Empire system (`reach` 1,000) just outside the pocket's keep-out (its `at` `SECTOR_RADIUS.rickmorty + 4000 + 1000 + 10` from `SECTORS.rickmorty.origin`). A ship stepped inside that system's reach has `holder().side === 'starwars'`; carried in steps of 500 to the pocket's middle, it has `holder()` null, `life()` null, and `lawAt(crew, holder())` is `sideFor(crew)` for each crew. (Before this task's `core`, the last system's holder followed the ship in, and `lawAt` gave the Empire's.)
  - **The director's inputs.** With a spy director, `update` gets `zone: 'place'` inside a generated system and `'void'` far between; `hazard` is the system's; `side.has('station')` is true near a station and false 40,000 from any.
  - **Never more than the budget.** A scripted run of 600 s of steps with every new kind forced through `happen` as soon as it can: with `device: { tier: 'low' }`, `running().length` is never over 1 for an unforced start; with `'high'`, never over 3.
  - **Never two big ones from the director.** In the same run, no director-started big event begins while another big one is running.
  - **The arrival.** After `arrive()`, the director's first pick in 60 s is gentle (spy on `director.update`'s result).
  - **Forcing and refusing.** `happen('convoy', ship, { force: true })` starts it whatever the director says. Unforced, `happen('convoy', ship)` returns false and starts nothing while `busyElse` is true, while a fake player's `busy` is true, and while `running().length` is at `budget.events`.
  - **A forced start in the void.** With the ship in the void (`zone: 'void'`), `happen('hunt', ship, { force: true })` starts the hunt at once and registers it, with the director arriving and a big fake event running; `happen('hunt', ship)` there is refused (`hunt` is `zones: PLACE`). (Task 17's trap forces `'derelict'` the same way.)
  - **The law's bounty.** In a generated system's reach (`zone: 'place'`) with shields at 40, `happen('bounty', ship, { force: true, hold: true })` starts it at once and registers it; unforced it's refused. With a big fake event running, it's kept, not started; the step after that event ends, it starts. After `arrive()`, it's kept until the minute is out. On `'low'` with a flare running, it waits for the flare. `clear()` while it's kept drops it.
  - **A check's force.** After `arrive()`, `debug.soon('rift')` starts the rift on the next `step`, with `director.arriving` still true. On `'low'` with a flare registered, `debug.soon('meteors')` starts on the next `step`. `debug.director.soon` is the same call, and `debug.director.intensity` is the director's.
  - **A check's side.** With the ship's side the Star Wars side, `happen('council', ship, { force: true, side: 'rickmorty' })` starts the fake player with `ctx.side === SIDES.rickmorty`, and `debug.soon('trader', { side: 'starwars' })` passes `ctx.side === SIDES.starwars` on the next `step`; with no `side`, `ctx.side` is `sideHere()`'s.
  - **Where a check forces each kind.** With a fake expanse holding `E:1,0` (and `nearestSystem` over it) and fake `places.park`, with the face's real `nearestOfKind`: `spotFor('remover')` is within 5 × size of a hand-made planet and `out: false`; `spotFor('tidal')` is 3 reaches off the Maw with `out: false` when no sector holds a hole, and 3 reaches off a fake 4a hole row with `out: true` when one does; `spotFor('trader')` is `places.park`'s answer for a station of `E:1,0` with `side: 'starwars'`; `spotFor('council').side` is `'rickmorty'`; `spotFor('eclipse')` is within its system's reach, straight above the star; and every kind of `debug.kinds()` has a spot, none inside a sphere of `bodiesAt` for its system or inside its station (for a system of `E:1,0` that has one, the eclipse's spot over its pole is moved clear of it).
  - **A refused pick.** A spy director that gives `'flare'` where the player's `start` returns false gets `refused('flare')` once.
  - **Gone with the place.** An event started, then `clear()` (what the jump's way out, the rift, a portal, the ship change, the Maw, a crash and a held pose call): `running()` is empty and the director's next `busy` is false. An event started, then the ship moved 30,001 from where it started with no clear: the next `update` calls the player's `drop` with its id once, and the director isn't busy for it.
  - **Reduced motion.** With `hunters: null`, `step` never calls the director.
  - **`setStep`.** On `'mid'`, `setStep(2, false)` gives an events cap of 1; on `'high'`, `setStep(1, false)` gives 2.
  - **The interface.** Every method of `SceneEvents` above exists with no player in, and gives its "until then" answer.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/sceneEvents.test.js`. Expected: FAIL (`sceneEvents.js` not found).
- [ ] **Step 3: Implement and wire.** Count `scene.js`'s lines. Run `grep -n "happen(\|director" src/components/universe/scene.js` after: no `happen(` but `events.happen(` and `play.start` is left, and no bare `director` but `events.director` and `events.debug.director` (lint's `no-undef` would catch one, but at a thunk only when it runs).
- [ ] **Step 4: Run them and see them pass.** Run `npm test` and `npm run lint`. Expected: PASS, every existing test unchanged.
- [ ] **Step 5: The checks that force events.** Start this lane's dev server on 5191 (Global Constraints) and run `BASE=http://localhost:5191 OUT=docs/superpowers/evidence/endless-universe-lane-4b/after-10 node scripts/events-check.mjs rv` and `BASE=http://localhost:5191 OUT=docs/superpowers/evidence/endless-universe-lane-4b/after-10 node scripts/flare-check.mjs xwing`, then kill it. Expected: as Task 9's before (the rift opens and takes the ship, the flare goes, the leviathans pass, a bounty hunter comes; the meteor stream and the shot through a rock time out in software GL as on `main`).
- [ ] **Step 6: Commit.** `git commit -m "The scene's events know what's round the ship and whose space it is, let go of what you've left, and never run more than the tier allows"`. The body has `scene.js`'s count (about −7).

### Task 11: The existing events, out there

**Files:**
- Modify: `src/components/universe/events/playExisting.js`, `playExisting.test.js`, `src/components/universe/traffic.js:529-540` (`convoy`), `src/components/universe/setpieces.js:409-418` (`rift(ship)` hands `riftSpot` the `solids` thunk `createSetPieces` already takes, `setpieces.js:195`, which `destroyerSpot` reads today), `src/components/universe/meteors.js:99` (`storm(ship, rand, solids)`), `src/components/universe/mines.js:129` (`lay(ship, rand, solids)`), `src/components/universe/leviathans.js:191` (`pass(ship, who, rand, solids)`), `scripts/universe-endless-check.mjs` (the `events` step)
- Modify `scene.js`:
  - `riftThrough` (`:4263`, whole on `main`: 4a's planned `throwTo` split never landed) asks the events first: `const ours = events.riftExit(s);` on the line after `const s = state.ship;` (`:4264`; above it, `s` would be read before it's declared) (+1), then `const exit = ours ? ours.exit : riftExit(state.at, Math.random, mapSectorOf(s.x, s.y, s.z), state.saw);` and `const park = ours ? ours.park : parkFor(exit, [s.x, s.z]);` in place (0 each). The rest of its body after them (`pieces.closeRift()`, `arriveAt(park)`, the clears, the flash, the two `rifted` emits) is unchanged.
  - `createSetPieces(map, { small, fleet })` (`:1240`) gains `solids: () => solidsNow` (0): today it falls back to its default, `() => SOLIDS`, so the capital ship's spot doesn't see a generated planet either
  - `parkFor(exit, [s.x, s.z])` stays as lane 3 left it (no lookup on `main`): `riftExit` gives a hand-made id, which needs none

**Interfaces:**
- Consumes: Task 2's zones; Task 5's solids arguments; lane 2's `expanse.stars()` (each `{ id, at, r, colour, strength, reach }`, a generated star's `id` its system's); lane 3's `places.park(id, from)`, `from` `[ship.x, ship.z]`.
- Produces, in `playExisting.js` (each with `ctx` from Task 10):
  - **The flare** flares the nearest of `deep.js`'s `STARS` and the zones' systems (a system's star at its `at`, `r: star.size`), when one is within 30,000; else it returns false.
  - **The eclipse** finds the star lighting you by `litKey().id` among `expanse.stars()` (lane 2's, which hold lighting's `STARS` too), not `LIT_STARS` alone (`scene.js:3538` and `:4041`), so a generated sun can be eclipsed. `where.sun` is worked out the same way (`scene.js:4041` moves into Task 10's step). The key light's dimming already goes by id (`covered`, `:5085`), so it follows a generated star; the lens flare's `starOf` is lighting's stars only (`:4950`), so a generated sun has no flare to dim, as lane 2 left it (HANDOFF-universe's "Left").
  - **The supernova** goes off at the nearest of `SUPERNOVA_SITES` past 1,100, or out in generated space at a generated system's star 6,000 to 40,000 off (inside the far plane, so it's drawn); its shell spreads over the better part of a minute as `supernova.js` draws it.
  - **The rift** opens clear of every solid in `solidsNow`; out past the core it throws you to a generated system in the zones you haven't seen (`state.saw`), parked by `places.park(id, [ship.x, ship.z])`, else to `riftExit`'s hand-made place as today. **`events.riftExit(ship) → { park, exit } | null`**: `exit` is the place's id (what `'rifted'` emits and `isPlace` reads); null in the core, so `riftThrough` keeps today's `riftExit` and `parkFor` there. Task 15 adds the wormhole's, `exit` null.
  - **The escort** heads for the next port ahead among `events.life()`'s `ports` (Task 6), the hand-made `PLACES` in the core as today; out of the core with no system within 30,000 it returns false (and the director's pick goes back: Task 10's `refused`).
  - **The convoy gets a column of its own** (HANDOFF-universe's "Left"): `traffic.convoy(ship, side, { ports, solids })` flies a column with its escort on Task 6's `portLane` between two of the system's ports, starting where you see it, and it always has a slot (past `MAX`), so it never spawns nothing. Where there are no two ports, `convoyLane` as today, then `laneNear`. It registers as running, with its lead's `at`, so the map shows it.
  - **The meteor stream, the minefield, the leviathans and the capital ship** take `solidsNow`, so none is laid through a generated planet or station.
  - **The bounty** comes anywhere, as it does.
  - **The remover** stays at the hand-made planets (finding 4): elsewhere its `start` returns false, and the director's pick goes back with `refused`, so a Rick and Morty pilot in a generated system loses four seconds to it, not a whole gap.

- [ ] **Step 1: Write the failing tests.** In `playExisting.test.js`, a new `describe('out there')`, over `E:1,0`'s zones and fakes:
  - a flare in a generated system launches at that system's star; 40,000 from any star, it returns false
  - with `litKey()` a generated star's id and `expanse.stars()` holding it, the eclipse plans against that star
  - the supernova's site is a generated star 6,000 to 40,000 off when no hand-made site is within 40,000
  - `riftExit` from generated space gives `{ park, exit }`, `exit` a zone system not in `saw` and `park` from `places.park`; in the core it gives null
  - the escort's `to` is a port of the system
  - `traffic.convoy` gets the system's ports and the frame's solids, and a convoy run registers as running

  `traffic.test.js` already exists (Node, its own `fakeFleet()` and a seeded `Math.random`): it gains a `describe('a convoy between ports')`, in which a convoy with two ports flies a column on a port lane, and spawns even with `MAX` groups already flying. Its existing `describe('a convoy')` is unchanged.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/playExisting.test.js src/components/universe/traffic.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, then add the endless check's `events` step. Its kinds come from its own flag, `--events a,b,c` (comma-split; lane 3's `--only` splits on commas into step names, so the kinds can't ride on it), or with no `--events`, all of `__universeDebug.events.kinds()`. It flies whatever crew the endless check flies (Assumption 17) and never switches ship: a kind bound to a side gets it from `spotFor`. For each kind:
  1. `const spot = events.debug.spotFor(kind)`; teleport there (lane 2's `__universeDebug.teleport(spot.x, spot.y, spot.z, spot.heading, 0)`), and wait until lane 2's `expanse.loaded()` holds the spot's sector and two frames have drawn (`__universe().frames(2)`), so the next `step` has refreshed the zones there. There is one leg: a spot is already out in generated space for every kind but the remover, which needs a hand-made planet, and the tidal pull when no 4a black hole is loaded (the Maw stands in); the table prints `out` for each.
  2. `__universeDebug.happen(kind, spot.side ? { side: spot.side } : undefined)`
  3. wait until `events.debug.running()` holds that kind (or its own sign: `pieces.riftAt`, `leviathans.busy`, `meteors.count > 0`, `mines.count > 0`, the escort, the eclipse), giving up after 30 s of the scene's clock or 120 s of the wall's, whichever first. A forced start registers on the frame it's forced, so most pass at once; the cap only bounds a kind that never comes. A kind that gives up fails the step, with `spotFor`'s answer and `happen`'s in the message.
  4. shoot it, `events-<kind>.jpg`, into the evidence folder
  5. `events.debug.clear()`, and wait until `running()` is empty (the same caps)
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only events --events flare,meteors,leviathan,minefield,escort,eclipse,rift,convoy,bounty`. Expected: PASS, exit 0, nine shots, every one with `out: true` (all nine out in generated space), no console errors.
- [ ] **Step 5: Commit.** `git commit -m "The flare, the rift, the eclipse, the escort and the rest play out in generated space, and the convoy has a column of its own"`. The body has `scene.js`'s count (+1).

### Task 12: Traffic from the nearest system

**Files:**
- Modify: `src/components/universe/traffic.js:357-429` (`update`'s spawn and spotting), `src/components/universe/traffic.test.js`, `scripts/universe-endless-check.mjs` (the `life` step)
- Create: `src/components/universe/fixtures/traffic-core.json` (written once from unchanged code)
- Modify `scene.js`: the traffic call (`:5301`) passes `here: events.life()` in its options object (0)

**Interfaces:**
- Consumes: Task 6's `trafficHere`, `portLane`; Task 10's `events.life()`.
- Produces: `traffic.update(dt, t, ship, { fight, feared, wanted, here = null })`. With `here` null (the core), today's code path, untouched. With `here`:
  - **Who flies.** New groups take their kinds from `here.side` (the nearest system's: Task 6). `fleet.want(kindsFor(here.side))` is asked once when it changes. Groups already flying fly on: a change of side never clears traffic (`setCrew`'s clear is for a crew change only, as today).
  - **How often.** The next group comes `between(rand, ...here.gap)` on (Task 6's gap, today's own on `small` divided by the density, so a phone spawns no faster than today).
  - **Where.** `LIFE.portShare` of new groups fly a `portLane` between two of `here.ports`, starting at its `k0` and fading in (`FADE_OVER`, as a cut-short run does); the rest cross the space round you (`laneNear` with `solids`).
  - **How many.** Port-lane groups are capped at `here.cap`; the everyday cap `MAX` stays.
  - **The law.** A patrol reports a wanted pilot only for `here.law` (none in an independent system), in place of `side.law`.
  - The flyby (`:387-394`) is unchanged.

- [ ] **Step 1: Write the fixture, then the failing tests.** First, on unchanged code, add a `traffic-core` writer to `traffic.test.js`, as Task 5's `lanes-level` is: written once when `TRAFFIC_WRITE` is set and the file is missing. For seeds 11, 23 and 37 of the file's own `seeded` (`traffic.test.js:18`) put in for `Math.random`, a `createTraffic` with its `fakeFleet()` and the RV's crew, and a ship flying level at 12 from home, it records 600 s of `update(1 / 30, t, ship, { fight: false, feared: false, wanted: false })` as every 30th frame's `groups.map((g) => ({ id: g.id, kind: g.kind, t: g.t, lead: g.lead }))` (the `groups` getter's own fields, `traffic.js:589-591`). Run `TRAFFIC_WRITE=1 npx vitest run src/components/universe/traffic.test.js` once, then without it, and commit the fixture with this task.

  Then, in `traffic.test.js`, new `describe`s:
  - with `here.side` the Star Wars side while the crew is the RV, every new group's kind is one of `kindsFor(SIDES.starwars)` (`traffic.js:102`'s, module-private today: exported for the test, nothing else changes)
  - a group spawned under one `here` is still flying, at the same place, the frame after `here` changes to another side's
  - at `here.gap = [10, 30]`, 600 s of updates spawn about a tenth as many everyday groups as at `[1, 3]` (between 0.05 and 0.2 of them)
  - port-lane groups never exceed `here.cap`, and each starts at least 60 from the ship
  - with `here.law: null` and a wanted pilot, no `'spotted'` event comes; with `'empire'`, a TIE patrol passing within `SPOT` reports
  - with `here` null (and with no `here` passed), the same three runs reproduce `traffic-core.json` exactly (`toEqual`)
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/traffic.test.js`. Expected: the new tests FAIL but the fixture's, which passes on unchanged code.
- [ ] **Step 3: Implement and wire**, then add the endless check's `life` step. At five places (a generated system held by a known faction; deep space between systems; 50,000 above the core; `[1e7, 0, 0]`, a far sector; home):
  1. read what's there before: the largest group `id` in `__universeDebug.traffic.groups` (0 for none; `traffic.js:268`'s `nextGroup` only counts up) and the ids in `events.debug.running()`
  2. teleport there, level, on the boost, and read the scene's clock (`__universeDebug.state.clock`)
  3. wait until something new moves near the ship: a group whose `id` is over the one read in 1 and whose `lead` is within 3,000 of the ship (`__universe().ship`; `lead` is in the map's own frame, as the ship is), or a running event or a skirmish (`skirmishes.active`) that wasn't there in 1. Nothing flying from before the teleport counts.
  4. fail if 20 s of the scene's clock passed first (the spec's 20 seconds), or 600 s of the wall's (the 400 frames 20 s takes at 0.05 s a frame, at the slowest frame or so a second software GL draws here)
  5. print the clock time it took; at the held system, check every new group's kind is the holder's side's; in deep space between systems, that every new group's kind is the nearer system's side's (`events.debug.life().side.id`)
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only life`. Expected: PASS, exit 0, the five times printed and copied into the README.
- [ ] **Step 5: Commit.** `git commit -m "Traffic reads the nearest system: its density, whose it is, and its ports to fly between"`

### Task 13: Hunters, the law and far fights read whose space it is

**Files:**
- Create: `src/components/universe/events/playFar.js`, `src/components/universe/events/playFar.test.js`
- Modify `scene.js`, moving out the far fights (find by quote): `const SKIRMISH_EVERY` (`:3810`) through `fightsNow`'s end (`:3867`), lane 3's edit inside it (`fightGoal`'s `destinationById(id, places.look)`, `:3825`) moving with it, and `if (skirmishes) farFight(dt, t, live);` with the `state.fights` refresh (`:3927-3928`), which become the far play's, run by `events.update` each frame of `adventure`, `live` or not, as `:3927` runs today (about −60). `farFights.update(dt, state.fights, camera);` (`:3929`) stays and draws what the far play writes to `state.fights`. In place (0 each):
  - `createHunters(…, { …, solids: SOLIDS, … })` (`:1132`), `createWingmen` (`:1134`) and `createSkirmishes` (`:1135`): `solids: () => solidsNow` (each takes a function already: `hunterRules.js:406`, `wingRules.js:77`, and `skirmish.js:103` hands it to `createHunt`)
  - `npcWorld` (`:3738`): `solids: SOLIDS` becomes `get solids() { return solidsNow; }`
  - `createLaw`'s `side: () => sideFor(state.kind)` (`:1176`): `side: () => lawAt(state.kind, holderNow)`
  - `standing.side(sideOf(state.kind))` (`:3918`): `standing.side(lawAt(state.kind, holderNow)?.id ?? sideOf(state.kind))`; and with no law (reduced motion: `hunters` null), `else wanted.side(sideOf(state.kind));` (`:3925`) becomes `else wanted.side(lawAt(state.kind, holderNow)?.id ?? null);`, so the stars follow the same law either way
  - `stood`'s `const side = sideFor(state.kind)` (`:1147`): `lawAt(state.kind, holderNow) ?? sideFor(state.kind)`
  - `skirmishSpot`'s reads (`meet`'s at `:3745`, the dev hook `meetNpc` at `:6003`): `events.spot(s)`
  - `where()`'s `farFights` (`:6409`): `(state.fights ?? []).map((f) => ({ id: f.id, x: f.at[0], y: f.at[1], z: f.at[2], label: f.label ?? fightLabel(f.at) }))`, so the map gets the height and `Fighting near <system>`
- Modify: `scripts/universe-endless-check.mjs` (the `fights` step)

**Interfaces:**
- Consumes: Task 7's `fightOf`, `fightsAround`, `fightNode`, `fightLabel`; Task 10's zones, holder, `core` (`ctx.here.core`) and `spaceT`; `FAR`, `pickFightNode` (`farFights.js`), `placeAt` (`skirmish.js:76`), `destinationById` (`nav.js`), `regionAt` (`regions.js`) and `ZONE as FRONT_ZONE` (`front.js`), imported by `playFar.js` itself as `scene.js` imports them (`:148`, `:180-182`), not passed; and `NODES` (`waypoints.js:88`, which `farFights.js` takes as `pickFightNode`'s default and `scene.js` doesn't import), imported by `playFar.js` from `../waypoints`.
- **`createFarPlay(deps)`'s deps**, in Task 9's form. It's made on the line before `createSceneEvents(…)` (Task 10's, after `:1259`) and handed to it in `players`; its deps go on its own line (+1, counted below). Values, each declared above that line and never reassigned: `skirmishes` (`:1135`), `hunters` (`:1132`), `pieces` (`:1240`), `leviathans` (`:1257`), `meteors` (`:1258`), `pops` (`:1009`), `burn` (`:1037`), `crashFx` (`:979`), `deed` (`:1161`), `camLocal` (`:546`, set in place each frame at `:5381`), `side` (`sideHere`, `:1128`: a function, passed as itself), `later` (Task 9's `play.later`, the queue moved into `play`), `look` (`places.look`, lane 3's lookup, made with `places` after `createExpanse`: `fightGoal` names a generated goal through it, both its halves, never `{ place }` alone). Thunks, each declared below the line or reassigned: `state` (`:1337`), `emit` (`:1892`), `front` (`() => front`: `let front`, `:1213`, is reassigned by `frontFor`), `solids` (`() => solidsNow`: `let solidsNow`, `:1056`, reassigned each frame at `:4459`), `spaceT` (`() => state.spaceT`), `holder` (`() => holderNow`). `popDir` (`:2682`, below) isn't passed: `playFar.js` keeps a `THREE.Vector3` of its own for it.
- Produces: **`createFarPlay(deps) → Player`** with `kinds: []` (Task 17 adds `'battle'`), `fights()` (what `farFights.update` draws and `where().farFights` lists, each with `y`, and `label: fightLabel(at, near)`), and `spot(ship)` (today's `skirmishSpot`, clear of `solidsNow`):
  - **Today's skirmish, out ahead,** every `SKIRMISH_EVERY`, at `pickFightNode({ ship, headedFor, nodes })`, where `nodes` is `NODES` plus `fightNode` of every system in the zones (so out past the core one is near, not 100,000 off at a hand-made beacon)
  - **The far fights out.** `fightsAround(zone systems, camLocal, spaceT(), { far: FAR, held: Boolean(state().held), core: ctx.here.core })` joins `fights()` with the skirmish and the front, drawn by `farFights` (its pool of four). None while a pose is held, and none in the core: each out-fight would be one more `Points` draw call (`farFights.js:37`), and the ten baseline poses and the hand-made places keep their pictures and their counts. `camLocal` is the camera in the map's frame (`scene.js:546`, set in place each frame), passed as a dep; `spaceT` is lane 3's shared clock (Task 10's dep), so two pilots see the same fights on.
  - **Coming up on one.** Within `FAR` of a far fight that's on and not yet fought this window, the skirmish starts there (`placeAt(node, solidsNow)`), its hunters the holder's side's `skirmish.faction` (the crew's with no holder), and its impostor gives way to the real one
- **Hunters, wingmen, skirmishes and the characters** fly round what's there now: the generated planets, moons, stations and things (lane 2's `expanse.solids()` and lane 3's `places.solids()` are in `solidsNow`).
- **The law and your standing** are the holder's (`lawAt`). Crossing into an independent system, `wanted.side(null)` drops the stars (nobody's law there) and keeps each side's bounty in storage, as `wanted.js:108-117` does.

- [ ] **Step 1: Write the failing tests.** `playFar.test.js`, over `E:1,0`'s zones and a fake `skirmishes`:
  - `fights()` holds the far fights `fightsAround` gives from the `camLocal` and `spaceT` passed in, each labelled `'Fighting near <system name>'` and with its height; two plays given the same `spaceT` list the same fights
  - with `state.held` set (and `spaceT` 0, as at a held pose), or with `ctx.here.core` true, `fights()` holds no out-fight (no `id` starting `fight:`), at a point and time where it holds three otherwise
  - a ship flown within `FAR` of an on fight starts one skirmish there, its faction the holder side's, and not again in that window
  - the out-ahead skirmish's node, from a generated point, is within 30,000 of the ship
  - `spot(ship)` clears a generated solid passed in `solids`

  `law.test.js`, a new `describe('whose law it is')`, with a real `createWanted` and the file's `fakes()`, the law's `side` thunk switching from `SIDES.starwars` to null and back over 30 steps each: `wanted`'s side changes exactly twice (a wrapper round `wanted.side` counts the calls whose id differs from the one before: `law.step` calls it every step through `sync()`, `law.js:84`, and it returns at once when nothing changed, `wanted.js:108-109`); the stars are 0 while it's null; and the Empire's bounty is back after. It passes on today's `law.js` and `wanted.js`, which this lane doesn't change: it pins what the scene's new `side: () => lawAt(state.kind, holderNow)` relies on.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/playFar.test.js src/components/universe/law.test.js`. Expected: `playFar.test.js` FAILS (module not found); the new `law.test.js` `describe` passes already.
- [ ] **Step 3: Implement and wire**, then add the endless check's `fights` step (`__universe()` has no far fights: they're on `__universeDebug.state.fights`, each `{ id, at: [x, y, z], size, hot, label }`):
  1. teleport into a generated sector's middle
  2. wait until `__universeDebug.state.fights` holds one whose `label` starts `Fighting near ` and whose `at[1]` is set, up to 30 s of the scene's clock and 120 s of the wall's
  3. teleport 1,500 from it, and wait until `__universeDebug.skirmishes.active` (the same caps)
  4. shoot it, `fights.jpg`
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only fights,life`. Expected: PASS.
- [ ] **Step 5: Run PR 4b.2's checks.** Start this lane's dev server on 5191 and run `BASE=http://localhost:5191 node scripts/navmap-check.mjs` and `PORT=5191 node scripts/flyto-check.mjs --fake`, then kill it; run, in the background and waited on by their exits, `node scripts/universe-check.mjs --quality mid --frames 3 --out lab/universe/after-4b2/mid` and `--quality mid --frames 3 --poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/after-4b2/endless-mid` (one run). Expected: as before Task 9; calls and triangles at every pose of both no higher than `before-4b`'s (a rise within the wall clock's drift, one call or tens of triangles, measured again before it counts). Task 12's port-lane traffic is most likely to show at `expanse-system` and `expanse-station` (a system's stations, and 4a's rigs, fleets and shipyards, are ports): if either rises, it's traffic, so hold port-lane groups within the pose's old count there, and say the numbers in the commit.
- [ ] **Step 6: Commit.** `git commit -m "Hunters, the law and far fights read whose space it is, and fly round what's there"`. The body has `scene.js`'s count (about −59: −60 moved out, +1 for `createFarPlay`'s line).

---

## PR 4b.3: Thirteen new events

Each task below adds a player to Task 10's `players` list (+0 in `scene.js`: the list is one argument on `createSceneEvents`'s line), a pure rules file with its test, the player's Node test with fakes, and the endless check's `--only events --events <kinds>` run at mid.

### Task 14: Signals: a distress call, and a treasure signal

**Files:**
- Create: `src/components/universe/events/signals.js`, `signals.test.js`, `src/components/universe/events/playSignals.js`, `playSignals.test.js`
- Modify: `src/components/universe/events/sceneEvents.js` and its test (`follow`); lane 4a's `src/components/universe/things/index.js` (`createThingPlay` takes an optional `follow`: about +3 lines in `press`) and `index.test.js` (a new `describe`); `scene.js`'s `createThingPlay(…)` line (`:915`, 0)

**Interfaces:**
- Consumes: Task 5's `noseFrame`; Task 10's `ctx` and `happen(id, ship, { force, at })`; lane 4a's beacons (a lattice row from `thingRow`: `{ id, kind: 'beacon', at, size, seed, name }`, its lead `traitsOf(row).leads`, `'distress'` or `'treasure'`) and its `createThingPlay`'s `press`; `hunters.pack`, `traffic.escort` (the stranded ship, held nearly still), `deed`, `pay`, `note`, `EVENT`; `kit.js`'s `paint(draw, w, h)` (a canvas painted and made an sRGB `CanvasTexture`; it needs no renderer, so the player's deps don't grow) and `parts(list)`; `hot(hex, k)` (`lib/three/canvasTexture.js`).
- Produces, in `signals.js`:
  - **`SIGNAL = { near: [600, 1500], cone: 0.7, reach: 40, clear: 120, life: 300 }`**
  - **`signalSpot(ship, rand, solids = []) → [x, y, z] | null`**: 600 to 1,500 along the 3D nose, at most `acos(0.7)` off it, clear of every solid by `r + SIGNAL.clear`, from eight tries
  - **`STRANDED = { waves: 2, gap: 20, pack: 2, bite: 0.012, near: 30 }`**
  - **`createStranded({ at }) → { at, phase, hull, step(dt, { you, on, cleared }) → events }`**. `you` is the ship's `[x, y, z]` or null; `on` how many pirates are within `near` of it; `cleared` whether the current wave is down.
    - `'calling'` until you're within `SIGNAL.reach`: `'reached'`; past `SIGNAL.life`: `'gone'`
    - `'defend'`: `'wave'` (n 1) at once, then `'wave'` (n 2) `STRANDED.gap` after the first is cleared; its hull loses `on × bite × dt`; at 0, `'lost'`; both waves cleared, `'saved'`
  - **`TREASURE = { reach: 25, pay: 5, guarded: 0.3, life: 300 }`**
  - **`createTreasure({ at, rand }) → { at, guarded, phase, step(dt, { you }) → events }`**: `'reached'` (and `'guards'` when guarded), then `'opened'` with `{ pay: TREASURE.pay }`; past `life`, `'gone'`
  - **`FOLLOW = { distress: 'stranded', treasure: 'treasure' }`**: what a beacon's lead plays. Lane 4a's `act()` gives a beacon's lead from its own traits (`traitsOf(row).leads`: `'distress'` or `'treasure'`, 214 and 125 of `E:1,0`'s beacons), and no more: its plan's `LEADS` and `leadEvent` never landed. A beacon's distress call is a ship stranded at the beacon (the spec's distress call), so `'distress'` plays `'stranded'`. (The October plan's `escort` row was for a lead 4a's plan named and its code never gives.) There's no second rule of which beacon leads where.
  - **`besideBeacon(row, ship, solids = []) → [x, y, z] | null`**: `row.at` moved toward the ship by `2 × row.size`, clear of every solid by `r + SIGNAL.clear`; null when that point isn't clear
- Produces: **`createSignalsPlay(deps) → Player`** with `kinds: ['stranded', 'treasure']` (Task 15 adds two). One look, made when first wanted: a beacon (a `Sprite` of a radial gradient painted by `paint`, `sizeAttenuation: false`, its colour `hot()` so the bloom takes it, blinking by scale) and a cache (a small crate from `kit.js`'s `parts`, `MeshStandardMaterial` in `PALETTE.grey.hex`). Both invisible at rest.
  - **Stranded:** the beacon at `signalSpot`; a note (`EVENT.stranded`); reached, a stranded ship (a `traffic.escort` group on a 3-unit path at 0.01, so it holds nearly still past `SIGNAL.life`) and the waves (`hunters.pack(pick(side, 'pirates'), you, { prey, size: 2, ace: false })`); saved, `deed('rescued')` and `EVENT.saved`; lost, a burst.
  - **Treasure:** the beacon; reached, the cache (and a pirate pack if guarded); opened, `pay('found', 5)` and `EVENT.cache`.
  - **`follow(row, lead) → boolean`**, in `sceneEvents.js` (Task 10's `events.follow`, filled here): with `FOLLOW[lead]` a kind some player plays, its own `happen(FOLLOW[lead], ship, { force: true, at: besideBeacon(row, ship, solids) })`, so the stranded ship or the cache is at the beacon you're parked by, not 600 ahead along the nose. It returns what `happen` returns. For any other lead, or with `besideBeacon` null, it returns false and starts nothing, and 4a's own line is said as today (`THINGS.did`: what the signal leads to).
    - **Forced, not held, on purpose.** Answering a beacon is the player's own act at the beacon, as springing a trap is, so the stranded ship (big) starts at once even over a running big event, and on `low` over the one event `budget.events` allows. Held like the law's bounty, it could start a minute on, at a beacon you've flown from. It is the fourth named exception to "never two big ones together" (Findings 18), and the hand-off lists it.
  - **The seam, made here** (4a's planned `follow` dep never landed): `createThingPlay({ …, follow = null })`. In `press`, a beacon's first press a visit (`ledger.paid(id)`, read before `act` marks it) calls `follow(near.row, r.leads)`; when it returns true, the event's own note stands in for 4a's `THINGS.did` line and `press` returns true; otherwise `press` goes on as today. `scene.js`'s `createThingPlay(…)` line gains `follow: (row, lead) => events.follow(row, lead)` (0, on the line; a thunk, so `events`, made below it, is read only when it runs). `HANDOFF-NOTES.md` records it, under "Landed".
  - `start(id, ship, ctx)` with `ctx.at` puts the beacon (stranded) or the cache (treasure) there and skips `signalSpot`.
  - Forced with no room ahead, `start` puts the beacon at 600 straight ahead, or returns false with nothing registered if that is inside a solid.

- [ ] **Step 1: Write the failing tests.** `signals.test.js`:
  - `signalSpot` over 50 seeded level and pitched ships lies 600 to 1,500 off, within the cone, and clear of a solid passed in
  - a stranded call reached by a ship 30 off emits `'reached'`, then `'wave'` 1; with `cleared` it emits `'wave'` 2 twenty seconds on; with both cleared, `'saved'`
  - with three pirates on it, the hull is gone in `1 / (3 × 0.012)` seconds, to 0.1 s, and `'lost'` comes once
  - unreached for 300 s, `'gone'`
  - a treasure reached emits `'opened'` with `pay: 5`; 30 % of 1,000 seeded ones are guarded (±4 %)
  - `FOLLOW` has a row for every lead a beacon's traits give (`traitsOf(row).leads` over `E:1,0`'s beacons: `'distress'` and `'treasure'`), each one of this player's kinds
  - `besideBeacon` for a beacon of size 30 lies 60 from it toward the ship, and is null when a solid covers that point

  `sceneEvents.test.js`, a new `describe('a beacon followed')`, with this player in: `follow({ id: 'E:1,0:w9', kind: 'beacon', at, size: 30 }, 'distress')` returns true and registers a `'stranded'` whose `at` is within 61 of the beacon (not 600 ahead along the nose), even with the director arriving, and on `'low'` with a big fake event running (the exception, pinned so it's seen); `follow(row, 'treasure')` registers a `'treasure'` there; `follow(row, 'hunt')` returns false and registers nothing.

  `things/index.test.js`, a new `describe('a beacon followed')`, over a beacon of `E:1,0`'s lattice (`thingRow`): with a `follow` spy that returns true, E at it calls `follow` once with that row and its lead and says nothing of 4a's own; a second press there doesn't call it again; with `follow` returning false, or with none passed, `press` says `THINGS.did`'s line as today. Every existing `it` is unchanged.

  `playSignals.test.js`, with fakes, and `document` stubbed in `beforeAll` as `crashNodes.test.js:9-14` does (a canvas whose context takes `createRadialGradient` and `fillRect`), so `paint` runs in Node: a started stranded call registers `{ kind: 'stranded', big: true }`, packs pirates after the stranded ship on reaching it, and calls `deed('rescued')` once when saved; a treasure opened calls `pay('found', 5)` once; `clear()` hides the beacon and the cache and empties `running()`; the meshes are invisible before any start.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/signals.test.js src/components/universe/events/playSignals.test.js src/components/universe/events/sceneEvents.test.js src/components/universe/things/index.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, add the player to `players`, give `prepare` (`warm`) each mesh when it's made, give `createThingPlay` its `follow`, and pass it from the scene. Count `scene.js`'s lines (0).
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only events --events stranded,treasure`. Expected: PASS, two shots.
- [ ] **Step 5: Commit.** `git commit -m "A distress beacon to answer and a signal to follow, each with something at the end of it"`

### Task 15: A wormhole opens, and a trader hails you

**Files:**
- Modify: `src/components/universe/events/signals.js`, `signals.test.js`, `playSignals.js`, `playSignals.test.js`, `src/components/universe/events/sceneEvents.js` and its test (`riftExit`'s wormhole, `cameFrom`), `src/components/universe/setpieces.js:409-432` (`rift(ship, { solids, life, r })`, defaults today's), lane 4a's `src/components/universe/things/index.js` (`createThingPlay` takes an optional `thrown(row)`, called where its wormhole sets `state.ship` to the exit: +1 line) and `index.test.js` (a new `it`)
- Modify `scene.js`:
  - `npcWorld`'s `stations: STATIONS` (`:3738`) is unchanged: the merchant's brain flies to a station only within `NPC.station` (120, `npcs/brains/common.js:10`; `merchant.js:22-27`) and otherwise parks where it is, so a generated station up to 30,000 off would never be flown to
  - `createSceneEvents(…)`'s deps gain `universe` (`const universe`, `:782`), on its line (0)
  - `createThingPlay(…)`'s line (`:915`) gains `thrown: (row) => events.setCameFrom(row)` (0: a wormhole row has the `id`, `name`, `at` and `sector` it takes)
  - `where()`'s line from Task 10 gains `cameFrom: events.cameFrom(),` (0)
  - in `riftThrough`, Task 11's `events.riftExit(s)` already comes first; its two closing emits are a rift's (`{ type: 'event', id: 'rifted' }`, then `{ type: 'rifted', id: exit }`, which the page reads to end a tour and unlock the rift's achievement, `pages/Universe.jsx:438-463`), so for the wormhole (`ours.exit` null) they give way to `{ type: 'event', id: 'wormhole', sub: 'thrown' }` (+1 at most). A tour or a trip on through a gate still ends, by `dropAuto()` and the tour's own check, as for a rift

**Interfaces:**
- Consumes: lane 4a's **`wormholeExit({ seed, sector }, universe) → { sector, key, at, heading, side }`** (on the generator's face, `gen.js`: the one rule for a one-way throw, 30 to 80 sectors on, 150 past one of that sector's beacons); `riftThrough` (whole on `main`: 4a's `throwTo` and `things.setCameFrom` never landed, so this lane keeps `cameFrom` itself, below); `hash64` (`gen.js`, from Task 4); `sectorAt`, `sectorKey` (`lib/space/address.js`); lane 3's `places`; `NPCS`, `visitorsOf` (`npcs/index.js`); `npcs.add`; `EVENT.name.wormhole` (Task 3).
- Produces, in `sceneEvents.js`: **`cameFrom() → { id, name, at, key } | null`** and **`setCameFrom({ id, name, at, sector })`**, the one `where().cameFrom`, in the shape 4a's plan gave it and lane 6b's plan reads (`key` is `sectorKey(...sector)`). It is the last way you came in, kept till the next: `clear()` leaves it (where you came from outlives what was going on). The wormhole event sets it (below), and so do 4a's own wormholes, through `createThingPlay`'s `thrown`. `debug` gains `cameFrom`.
- Produces, in `signals.js`:
  - **`WORMHOLE = { life: 60, r: 12, ahead: [120, 220] }`**. No exit rule of its own: the throw is 4a's `wormholeExit`.
  - **`wormholeFrom(universe, ship, n) → { seed, sector: [sx, sy, sz] }`**: `seed = hash64(universe, 'wormhole', sectorKey(...sector), n)`, `sector = sectorAt(ship.x, ship.y, ship.z)`: what 4a's `wormholeExit` takes, the same for the same visit's nth wormhole in a sector
  - **`TRADER = { near: 30000, beside: 14 }`**
  - **`traderPlan({ side, zones, ship }) → { npc, station, at } | null`**: the side's merchant visitor (`'merchant'` brain), the nearest station zone within `TRADER.near`, and a spot `beside` you (14 off your wing: inside `NPC.offer`, 15, so the merchant's `offer` comes once it's parked); null with no merchant or no station
  - **`sectorsApart(a, b) → number`**: the most of `|a[k] − b[k]|` over the three axes of two sectors (`[sx, sy, sz]`), for the thrown note
- Produces, in `playSignals.js`, `kinds` gains `'wormhole'` and `'trader'`:
  - **Wormhole:** `pieces.rift(ship, { solids, life: WORMHOLE.life, r: WORMHOLE.r })`, the rift's own mesh larger and open a minute; it keeps `from = wormholeFrom(universe, ship, n)` and where it opened. Not flown into, it closes.
  - **Flown into** (the scene's `riftThrough`, while `pieces.riftAt` is this wormhole): `events.riftExit(s)` asks this player first, which:
    - works out `exit = wormholeExit(from, universe)` and gives `{ park: { x: exit.at[0], y: exit.at[1], z: exit.at[2], heading: exit.heading }, exit: null }`
    - records where you came in through `setCameFrom({ id: 'wormhole:<n>', name: EVENT.name.wormhole, at: <where it opened>, sector: from.sector })`, as 4a's wormhole things now do through `thrown`, so `where().cameFrom` keeps one shape for lane 6b
    - notes `EVENT.thrown(sectorsApart(from.sector, exit.sector))` ("Thrown 47 sectors from where you were"): the exit's sector isn't built (it's 30 to 80 sectors on), so there's no system name to give without building it, and a raw key (`E:41,-3,7`) is no words for the HUD (Task 3's `EVENT.thrown(n)`).
    
    Then `riftThrough`'s own body throws you as for any rift: `arriveAt` there, the hunters left behind, and Task 10's `events.clear()` among the clears, which leaves `cameFrom`.
  - **Trader:** `npcs.add(NPCS[npc], at)` beside you: the merchant comes alongside, and with no station within its brain's `NPC.station` (120) it parks where it is (`merchant.js:22-27`) and says its existing `offer` line once you're within 15. The deal is at the station: it's picked (`pick(station.id)`, so J goes there), `EVENT.trader(name, station.name)` says so, and the trip there docks you (lane 3), which opens the Hangar's shop (lane 3's `'dock'` event with `open: true`). The merchant doesn't fly to the station; the trip takes you. With no station near, forced: a note, false, nothing left.

- [ ] **Step 1: Write the failing tests.**
  - `signals.test.js`: `wormholeFrom` gives the same `{ seed, sector }` for the same universe, sector and `n`, and a different seed for another `n` or another universe; and its answer is one 4a's `wormholeExit` takes (`wormholeExit(wormholeFrom(UNIVERSE, ship, 1), UNIVERSE).key` is 30 to 80 sectors from the ship's, as 4a pins). `traderPlan` gives Lando for Star Wars near `E:1,0`'s first station, Saul for Breaking Bad, null for Rick and Morty (no merchant) and null 40,000 from any station; its `at` is 14 from the ship. `sectorsApart([1, 0, 0], [41, -3, 7])` is 40.
  - `playSignals.test.js`: a wormhole calls `pieces.rift` with `life: 60`; its `riftExit` gives a park at `wormholeExit(from, universe).at` with its heading and `exit: null`, calls the fake `setCameFrom` once with `{ id: 'wormhole:1', name: EVENT.name.wormhole, at, sector }`, `sector` the one it opened in, and notes `EVENT.thrown(n)` with `n` from 30 to 80 (no `E:` in the note); with no wormhole open, `riftExit` gives null. A trader calls `npcs.add` with the merchant at a spot 14 from the ship and `pick` with the station's id; forced with no station, it returns false and registers nothing.
  - `sceneEvents.test.js`: `setCameFrom({ id, name, at, sector })` gives `cameFrom()` `{ id, name, at, key }`, `key` `sectorKey(...sector)`; a `clear()` after it leaves it; a wormhole's `riftExit` sets it before the `clear()` `riftThrough` makes after.
  - `things/index.test.js`: the existing throw through a wormhole, with a `thrown` spy, calls it once with the wormhole's row (the `it` itself unchanged).
  - `setpieces.test.js` (it exists: a new `describe`, against the real set pieces in Node, as its tests make them): `rift(ship)` keeps today's life and size; `rift(ship, { life: 60, r: 12 })` holds open 60 s.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement and wire.**
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only events --events wormhole,trader`. Expected: PASS. The wormhole's run flies into it and waits until `__universeDebug.events.cameFrom()` has an `id` starting `wormhole:` and the ship's sector is the exit's. The trader's run travels to the station and waits until lane 3's `__universe().docked` is the station's id. Both with the events step's caps.
- [ ] **Step 5: Commit.** `git commit -m "A wormhole that stays open a minute and throws you far by the one rule there is, and a trader who hails you to a station's shop"`

### Task 16: Pulled out of a jump, and a smuggler chase

**Files:**
- Create: `src/components/universe/events/fights.js`, `fights.test.js`, `src/components/universe/events/playFights.js`, `playFights.test.js`
- Modify: lane 3's `src/components/universe/places/scenePlaces.js` and its test: one getter, **`sector(key) → Sector | null`**, the loaded sector of that key or the fetched one (its last four, which `resolve` already reads), found as `resolve` finds one (by `get(key)`, then by each sector's own `id`, whatever the `Map`'s keys), else null. It makes nothing and asks for nothing.
- Modify `scene.js`, in the jump's way out (`:4396-4412` on `main`, as lane 3 left it), two lines in place (0 each):
  - lane 3's `const park = outOfJump(j);` becomes `const park = events.outOfJump(j, outOfJump(j));`
  - the block's last line, `emit({ type: 'jumped', id: j.id });`, becomes `emit(events.afterJump(j, park));`

  Between the two the block runs as it does today: `arriveAt(park); hunters?.clear(); meteors.clear(); mines.clear(); events.clear(); wingmen?.clear(); skirmishes?.clear(); npcs?.clear(); state.interdicted = false; state.safeUntil = …; crashFx.arrive(…)`. Anything packed or interdicted in `outOfJump` would be undone by it, so the pirates come in `afterJump`, after every clear.

**Interfaces:**
- Consumes: Task 5's `noseFrame`, `laneNear`; Task 3's `director.allows`, `noted`, `arriving`; Task 10's `events.clear()` (which leaves the waylay's mark); lane 3's `isPlaceId` (`places/ids.js`), `parseSpaceId` (Task 0's), `state.arrived` and `places.sector(key)` (above); through `gen.js`, `bodiesAt`, `thingRow`, `THING_KINDS`, `clearOfKeepOuts` (lanes 2 and 3, the last lent from Task 4), and 4a's `rowSolids` (its consumed table names it for this waylay: what to clear, a fleet ship by ship, where `solidOf` gives one sphere or none) and `gargantuanKeeps`; `sectorAt`, `sectorKey` (`lib/space/address.js`); `hunters.pack` (its `'hunted'` event with `interdict` sets `state.interdicted`, `scene.js:3384-3392`, as every ambush's does); `traffic` (a runner); `side.police`, `pick(side, 'pirates')`.
- Produces, in `fights.js`:
  - **`WAYLAY = { short: [1500, 6000], most: 0.6, clear: 40, near: 8000, tries: 8, base: 0.08, pirates: 0.3 }`**
  - **`waylayChance({ hazard, heat, arriving, calm }) → number`**: `base` (or `pirates` in a pirate system), times `1 + min(heat, 6) / 6`; 0 while arriving or calm
  - **`waylayPark(from, park, rand, { bodies = [], outs, key = null } = {}) → { x, y, z, heading } | null`**:
    - on the line from `from` to the park, short of it by a distance in `WAYLAY.short` (1,500 to 6,000), never more than `WAYLAY.most` of the whole way, whatever the jump's length: so it's always near the destination, never out in the unbuilt sectors a long jump crosses
    - heading on toward the park
    - clear of every body (`{ at, r }`) by `r + WAYLAY.clear`, and of every keep-out (`clearOfKeepOuts(p, WAYLAY.clear, outs)`, `outs` left out for its default, all of `KEEP_OUTS`: never inside a hand-made region's, the Rick and Morty pocket's wall among them; the tests pass their own)
    - in the sector `key` when one is given (`sectorKey(...sectorAt(...p)) === key`), so every body it could be inside is one of that sector's rows
    - from `WAYLAY.tries` draws of the distance; null if none is clear, and null for a jump shorter than `3 × short[0]`
  - **`bodiesOf(sector, t, at, near = WAYLAY.near) → [{ at, r }]`**: the solid bodies of a sector whose spheres come within `near` of `at`, read from its pure rows, never from what's drawn:
    - every system's `bodiesAt(system, t)` (its star by size, its planets at `orbitAt`, its moons), skipping a system whose reach doesn't come within `near`
    - every station (`r: size`)
    - every extras row's `rowSolids(row)` (a fleet one sphere a ship), and every gargantuan's `gargantuanKeeps(row)` (4a's: a hole's body, an arc's band, a hulk's spine, a giant, a swarm's core)
    - every lattice thing within `near`, its `rowSolids(thingRow(sector, i))`, swept from the typed arrays with no row made for one out of range
  - **`canWaylay(j, { then, arriving }) → boolean`**: only a jump to a generated place (`isPlaceId(j.id)`), and never with `then` set (a portal leg) or while `arriving`. That leaves out a pilot's id (`pilot:<id>`), the gate (`'starwars'`, whose arrival the page sends on to `/galaxy`), every tour leg (the tour goes only to hand-made places: `tourFrom`), every hand-made place, and a long jump's hop (`hop:<id>`: lane 3's `travel` sets each hop off as a jump to `hop:` and the scene chains the next, `state.hop`, only while the ship is within 60 of where the last came out, so only the last leg, the `E:` id itself, can be waylaid).
  - **`SMUGGLER = { ahead: [70, 120], speed: 1.8, police: [2, 3], away: 900 }`**
  - **`smugglerLane(ship, rand, solids) → pts | null`**: `laneNear`'s shape four times as long, so the runner crosses well ahead and keeps going
  - **`smugglerEnd({ runner, police }) → 'caught' | 'escaped' | null`**: `runner` is `'alive' | 'down' | 'away'`, `police` how many are left. Down: caught. Away (past `SMUGGLER.away` from its start) or no police left: escaped.
- Produces: **`createFightsPlay(deps) → Player`** with `kinds: ['waylay', 'smuggler']` (Task 17 adds `'derelict'`), **`outOfJump(j, park) → park`** and **`afterJump(j, park) → event`** (Task 10's `events.outOfJump` and `events.afterJump` call them), and **`events.debug.markJump() → boolean`**, a check's force like `debug.soon`:
  - **Marking.** At the spool (Task 10's `step` sees `state.jump.phase === 'spool'`), once per jump: it rolls `waylayChance`, and marks the jump if the roll hits, `canWaylay(j, { then, arriving })` and `director.allows('waylay', …)`. The director's own pick of `'waylay'` while a jump spools marks it the same way; with no jump going, unforced, `start` returns false.
  - **`markJump()`** sets a flag, `forceNext`, and returns true (false only with no fights player, under reduced motion). It can't know the next jump's target, so it decides nothing itself: the next spool reads the flag first and marks that jump if `canWaylay(j, { then, arriving: false })`, skipping the roll, the arrival's minute (every check loads with no start link, so `events.arrive()` ran at the spawn: waiting it out is 60 s of the scene's clock, ten to twenty minutes of wall in software GL) and `director.allows`. The id, `then` and pilot rules still hold: a flagged jump to a pilot, the gate, a hand-made place or a portal leg isn't marked. Either way the spool uses the flag up.
  - **`outOfJump(j, park)`**, of a marked jump: `key = parseSpaceId(j.id).key`, `sector = places.sector(key)`. With no sector at hand, the park unchanged and nothing armed (lane 3 only jumps to an `E:` id once its sector is at hand, so this is a guard, not a path). Else it gives `waylayPark(ship, park, rand, { bodies: [...bodiesOf(sector, spaceT(), park), ...solidsNow], key })` and arms `waylaid = { id: j.id }`; when that is null, the park unchanged and nothing armed. It packs nothing and sets nothing else.
  - **`afterJump(j, park)`**, with `waylaid` armed for `j.id`: sets lane 3's `state.arrived` to null (so no dock opens: lane 3's dock reads it in `render()`, after this frame's `adventure`); packs the side's pirates ahead, interdicting (`hunters.pack(pick(side, 'pirates'), ship, { ahead: true, interdict: true, size: 3..4 })`); notes `EVENT.waylaid`; calls `director.noted('waylay')`; registers `'waylay'` (big); disarms; and returns **`{ type: 'arrived', id: j.id, done: false }`**, so the page treats it as a trip cut short (`pages/Universe.jsx:409-437`: no going on through a gate, a tour stops as a dropped trip stops it today, no `grandtour`). Otherwise it returns `{ type: 'jumped', id: j.id }`, today's.
  - **`clear()`** lets go of the waylay and the smuggler as running events, and leaves `waylaid` armed: the jump's own block calls `events.clear()` between `outOfJump` and `afterJump`.
  - **Forced** with no jump going: the jump's flash where you are (`crashFx.arrive`), the pirates ahead, interdicting.
  - **The smuggler:** a runner (the side's `civil` kind, flown by `traffic.escort` on `smugglerLane` at `SMUGGLER.speed` × its speed) and the police after it (`hunters.pack(side.police.faction, ship, { prey: runner, size: 2..3, ace: false })`). The runner shot down by you: `deed('killPirate')`. The police you shoot are crimes as any are (the law's own handling). It ends at `smugglerEnd`. `EVENT.smuggler` as it starts.

- [ ] **Step 1: Write the failing tests.** `fights.test.js`:
  - `waylayPark` over 200 seeded draws: for a 10,000 jump it lands 1,500 to 6,000 short, on the line, heading toward the park; for a 100,000 jump and a 2,000,000 one, still 1,500 to 6,000 short (never far back along a long jump); for a 4,000 jump, null
  - **a gargantuan on the jump line** (a 100,000 jump): with `bodies = gargantuanKeeps(g)` for a `giant` row of size 2,000 whose middle is on the line 5,500 short of the park (one sphere of 2,100, covering 3,400 to 7,600 short), every answer is 1,500 to 3,360 short and at least 2,140 from its middle; with the same row of size 4,000 at 3,500 short (covering the whole band), null; with a `hulk` row whose spine crosses the line inside the band, every answer clears each spine sphere by 40, or is null
  - with `outs` holding a keep-out across the band, every answer is outside it or null; with `key` a sector the band leaves, it's null
  - `bodiesOf` of `E:1,0` at a planet of its first system holds that system's star, planets and moons at `t` (`bodiesAt`'s), its stations, and, for a fake sector whose `extras.gargantuan` holds a row, that row's `gargantuanKeeps`; nothing whose sphere is further than `near`
  - `waylayChance` is 0 while arriving or calm, 0.3 in a pirate system with no heat, and rises with heat to twice that at 6
  - `canWaylay` is true for `{ id: 'E:1,0:0:0' }`, and false for `'pilot:abc'`, `'starwars'`, `'hop:E:1,0:0:0'`, a hand-made station's id, an `E:` id with `then` set, and an `E:` id while arriving
  - `smugglerLane` lies ahead along the 3D nose and clears a solid passed
  - `smugglerEnd` for each case

  `playFights.test.js`, with fakes (`hunters` a list of packs whose `clear()` empties it, a `state` with `arrived` and `interdicted`), playing the jump's block in its order: `const park = play.outOfJump(j, j.park)`, then `hunters.clear()`, `play.clear()` and `state.interdicted = false` as the block does, then `const e = play.afterJump(j, park)`:
  - for a marked jump to `'E:1,0:0:0'`, with the fake `places.sector('E:1,0')` the real `fullSector(UNIVERSE, 1, 0, 0)`: `outOfJump` alone packs nothing and returns a park 1,500 to 6,000 short of the original and clear of `bodiesOf` that sector; after the block's clears, `afterJump` leaves one pirate pack with `interdict: true`, `state.arrived` null and `noted('waylay')` called once, and returns `{ type: 'arrived', id: 'E:1,0:0:0', done: false }`
  - an unmarked jump: `outOfJump` returns the park it was given, and `afterJump` returns `{ type: 'jumped', id }` and packs nothing
  - a marked jump whose sector `places.sector` doesn't have: the park unchanged, nothing armed, and `afterJump` returns `{ type: 'jumped', id }`
  - unforced, a jump to `'pilot:abc'`, to `'starwars'`, to `'hop:E:1,0:0:0'`, with `state.then` set, or with `director.arriving`, is never marked (the roll stubbed to hit)
  - **a check's mark.** With `director.arriving` true and the roll stubbed to miss, `markJump()` returns true, and the next jump, to `'E:1,0:0:0'`, is marked and ends waylaid (`afterJump` gives `{ type: 'arrived', … }`). `markJump()` then a jump to `'pilot:abc'` (or to `'starwars'`, or with `state.then` set): not marked, the flag used up, and the jump after that, to `'E:1,0:0:0'` with the roll missing, isn't marked either
  - a smuggler start packs the police with the runner as prey

  `scenePlaces.test.js` (lane 3's), one new `it`: `sector(key)` is the loaded sector for a loaded key, the fetched one for a fetched key, and null for any other, with no request made.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/fights.test.js src/components/universe/events/playFights.test.js src/components/universe/places/scenePlaces.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement and wire.**
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only events --events waylay,smuggler`. Expected: PASS. The waylay run (`__universe()` has no interdiction: it's `__universeDebug.state.interdicted`):
  1. teleports into a generated sector and marks the next jump (`events.debug.markJump()` is true), straight after the load, with the arrival's minute still running: a check's mark doesn't wait for it
  2. starts a jump to a generated planet 20,000 or more off and within the hyperdrive's range, so it's one jump, not hops (`__universeDebug.travel(id, 'hyper')`)
  3. waits until `__universeDebug.state.interdicted` and the ship is 1,500 to 6,000 short of the park, with the events step's caps
  4. checks `location.pathname` is still `/universe`, `__universe().docked` is null and `__universeDebug.state.arrived` is null, once 2 more seconds of the scene's clock have passed
  5. shoots it, `events-waylay.jpg`
- [ ] **Step 5: Commit.** `git commit -m "Pirates pull you out of a jump a little short of a generated place, clear of what's there and after the jump's own clean-up, and the trip is cut short; and the law chases a runner you can help or stop"`

### Task 17: A battle you can join, and a derelict wakes

**Files:**
- Modify: `src/components/universe/events/fights.js`, `fights.test.js`, `playFights.js`, `playFights.test.js`, `src/components/universe/events/playFar.js`, `playFar.test.js`
- Modify `scene.js` (every shot now resolves through one list of hit sources, so there is one place, not two chains):
  - `BOLT_HITS` (`:2881`), the list the bolts' `guns.step` (`:2684`) and the heavy rounds' `guns.strike` (`:2886`) both take, gains `eventHits` after `leviathanHits` (0; `UNIQUE_HITS`, filtered from it, takes it too). `eventHits` is a source of its own (+2 at most), not `foeHits(…)`: `foeHits`' `hunterShot` counts a kill, heat and its pay, right for a battle's hunters (`h.hunter`, which go to it as the skirmish's do through `farHits`) and wrong for the derelict, whose pop, burst and `deed('killPirate')` are its player's; for it, only the reticle's flash (`state.hitMark`) and a heavy round's blast (`boom`)
  - the far lock candidates (`farCands`, `:4574`) and the sight's `foeBuf` (`:4580`) gain `...events.targets` (0 each)
  - `createThingPlay(…)`'s line (`:915`) gains `trap: (row) => events.happen('derelict', state.ship, { force: true, at: row.at })` (0)
- Modify: lane 4a's `src/components/universe/things/index.js` (`createThingPlay` takes an optional `trap(row)`: about +2 lines in `press`) and `index.test.js` (a new `describe`)

**Interfaces:**
- Consumes: `createSkirmishes`, `createSkirmish` (as they are); `targeting.js`'s `intercept` (`lib/combat/flight/targeting.js`'s, re-exported); `createBolts` (`galaxy/shared/fx.js`, as the scene's power bolts use it); Task 2's derelict zones.
- Produces, in `fights.js`:
  - **`BATTLE = { ahead: [500, 1000], apart: 160, size: [4, 5], pick: 2 }`**
  - **`battleSides(crewSide, holderSide) → [a, b]`**: `a` is the holder's side or the crew's; `b` is the next of `['starwars', 'rickmorty', 'breakingbad']` after `a`
  - **`battlePlan(ship, rand, solids, [a, b]) → { at, one, two } | null`**: two fights `BATTLE.apart` either side of a point ahead along the nose. `one` is `a`'s `skirmish.faction` on `b`'s `skirmish.civil` with `b`'s escort; `two` is `b`'s on `a`'s.
  - **`battlePick(hits) → null | 'one' | 'two'`**: after `BATTLE.pick` of your hits on one fight's attackers, you're with the side they attack
  - **`DERELICT = { wake: 3, range: 700, fire: [1.6, 2.6], speed: 90, damage: 6, hp: 30, drones: 2, size: [60, 140] }`**
  - **`createDerelictGun({ at, size, rand }) → { at, size, hp, phase, step(dt, you) → shots, hit(n) → boolean }`**: `'waking'` for `wake` seconds, then `'awake'`, firing every `fire` seconds a shot `{ from, dir }` led onto you (`intercept`) when within `range`; down at 0 hp
  - **`derelictStandIn(ship, rand, solids) → { at, size }`**: 900 ahead along the nose, clear, for a forced one with no derelict near
- Produces:
  - `createFarPlay`'s `kinds` gains `'battle'`. A second `createSkirmishes(group, { fleet, solids })`, made the first time a battle comes, plays `two`; the scene's own plays `one`. Your hits on either fight's attackers count to `battlePick` (`EVENT.picked`); the side you picked winning its fight is `deed('helped')`. `EVENT.battle(a.label, b.label)` as it starts. Each fight is listed in `fights()`.
  - **A trapped derelict wakes** (4a's planned trap dep never landed, so this lane makes it): `createThingPlay({ …, trap = null })`. In `press`, a salvage whose `act` says `trap` (4a's rule: on the salvage that pays) calls `trap(near.row)` after the hold's `stow` and before `press` returns on its line, unless `stow` said the wreck is stripped already (the market remembers a salvaged wreck across visits, 4a's ledger only this one). Today, with the market's hold, `press` returns on the stow's line before 4a's own `THINGS.did` would say "Something on it has woken up", so a trap is never even said; now it wakes. Forced, as the October plan had it: the player's own act at the thing (Findings 18).
  - `createFightsPlay`'s `kinds` gains `'derelict'`. It wakes the derelict at `ctx.at` (a trap's), else the nearest derelict zone within 4,000 (lane 2's lattice derelict, or 4a's), or a stand-in hulk (a `MeshStandardMaterial` box of kit parts, made when first wanted). Its lights come on (sprites, `hot()`), its guns fire bolts (`createBolts`, hurting you by `DERELICT.damage` on a hit), and it launches two of the side's pirates from it (`hunters.pack(..., { from })`). It's a target for your guns (`targets`, `hit`): down at 30, a burst and `deed('killPirate')`. `EVENT.derelict` as it wakes.

- [ ] **Step 1: Write the failing tests.**
  - `fights.test.js`: `battleSides` for each pair; `battlePlan`'s two fights are 320 apart, ahead along the nose and clear of a solid; `battlePick` with `{ one: 1, two: 0 }` is null and with `{ one: 2, two: 1 }` is `'one'`. A derelict gun is silent for 3 s, then fires a shot led onto a ship crossing at 30 within 700, none at 800; its fourth `hit(10)` downs it.
  - `playFar.test.js`: a battle starts both fights (the second `createSkirmishes` made once, on the first battle), and two hits on fight one's hunters pick `'one'`.
  - `playFights.test.js`: a derelict start with a derelict zone 2,000 off wakes that one, and one with `ctx.at` on a derelict wakes that one; with none, a stand-in 900 ahead; your hit downs it after 30, with `deed('killPirate')` once.
  - `things/index.test.js`, a new `describe('a trapped derelict')`: E at a lattice derelict of `E:1,0` whose `traitsOf` says `trap` calls a `trap` spy once with its row, with no `stow` and with a `stow` that takes it; never for one whose `stow` says it's stripped, never for an untrapped one, and not on a second press.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement and wire.** Count `scene.js`'s lines (+2 at most).
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only events --events battle,derelict`. Expected: PASS, two shots.
- [ ] **Step 5: Commit.** `git commit -m "Two sides fight and you pick one, and a derelict wakes and turns its guns on you"`

### Task 18: An ion storm front, a comet's close pass, and a tidal pull

**Files:**
- Create: `src/components/universe/events/sweeps.js`, `sweeps.test.js`, `src/components/universe/events/playSweeps.js`, `playSweeps.test.js`
- Modify: `src/components/universe/setpieces.js:434-444` (`comet(ship, { pass })`: a close path when given, today's crossing without), `src/components/universe/meteors.js:61-110` (`storm(ship, rand, solids, { lane, look })`: `look: 'ice'` a pale ice material, today's rock without)
- Modify: `src/components/universe/pullScene.js` and a new `pullScene.test.js` (three imports in Node, as `farStars.test.js` does). The Maw's pull moved out of `fly` into `pullScene.js`'s `createPulls` (with the two great portals' pulls) (`pulls.step(stepped, { boost, dt, now, off })`, `scene.js:4463`), so the tide goes there: `createPulls(parent, { …, tide = () => null })`, and in `step`, where the Maw's `g = pullAt(…)` is null and nothing's `off` (a held pose, a jump, a crossing), `const t = tide(ship)` moves the ship by `t.v × dt` as `g` does; `k` (what `state.pull = pulls.k` reads, which turns the camera, `scene.js:3609`) is `g?.k ?? t?.k ?? 0`; `maw` stays `g` alone (about +4 lines)
- Modify `scene.js`: `createPulls(map, { … })` (`:730`) gains `tide: (s) => events.pull(s)` (0, on its line; a thunk, so `events`, made below it, is read only when it runs). The scene's `if (pulls.maw) { … }` block (`:4510-4527`: the Maw's `'pulled'` line, its hum, the shake `(k − 0.2) × 0.55`, the capture) stays the Maw's own, reading `pulls.maw` alone. The tidal has its own note (`EVENT.tidal`), a lighter shake (`0.3 × k`, from its player) and no capture.

**Interfaces:**
- Consumes: Task 5's `noseFrame`; Task 2's black-hole zones; 4a's drain with no hit, `stormDrain(shields, dt)` (`things/rules.js`: 4 a second, never under 10), applied as `things/index.js` applies it to its own storms (`state.shield` lowered, and `state.hitAt = state.clock`, so the regen waits as after a hit, with no laser and no shake: 4a's planned scene `drain(n, floor)` never landed), `hurt` (the comet's ice only), `state.static`, `state.flare`, `state.shake`; `kit.js`'s `paint`; a smoothstep of its own, `smooth(a, b, v)` (`maw.js:50` keeps its one local); `MAW`, `pullAt` (in the tests).
- Produces, in `sweeps.js`:
  - **`STORM = { width: 3000, depth: 240, speed: [25, 45], ahead: 900, static: 1.2 }`** (the drain is 4a's storms' own, `stormDrain`: one rule for every ion storm, so the October plan's `drain: 6` and `floor: 10` go)
  - **`stormFront(ship, rand) → { at, n, side, speed, width, depth }`**: its middle `ahead` along the nose, sweeping across your path (`n` perpendicular to the nose, within 30° of `noseFrame`'s right)
  - **`stormAt(front, s) → [x, y, z]`**, **`inStorm(front, s, p) → boolean`**, **`stormPast(front, s, p) → boolean`** (gone past `p` by twice its depth)
  - **`COMETPASS = { pass: [40, 90], speed: [30, 50], life: 30, shards: 36, damage: 4 }`**
  - **`cometPass(ship, rand, solids) → { from, vel, closest, life } | null`**: its closest approach `pass` off your path, a few seconds ahead
  - **`iceLane(pass) → [from, to]`**: the shower's lane, along the comet's path through its closest point
  - **`TIDAL = { range: 6, pull: 6, debris: 24 }`**: `pull` in map units a second at its strongest, under the boost's 12 and over cruise's 3.3, so throttling up gets you out, as the note says
  - **`tidalPull(hole, p) → { v: [vx, vy, vz], k } | null`**, shaped as `pullAt`'s answer: `k = min(1, (1.5 × reach / d)²) × smooth(reach, 1.5 × reach, d)`, in 0..1, and `v` toward the hole at `TIDAL.pull × k`. Null at or inside the hole's `reach` (the Maw's own pull, `pullAt`, rules there, and the tidal is 0 where the Maw's starts) and past `range × reach`.
  - **`holeFor(zones, p) → Zone | null`**: the nearest black hole within `range` of its reaches
- Produces: **`createSweepsPlay(deps) → Player`** with `kinds: ['stormfront', 'cometpass', 'tidal']` and `pull(ship)`:
  - **Storm front:** one large `Mesh` (a thin box `width × depth`) of an additive `MeshBasicMaterial` wearing a streaked texture painted by `kit.js`'s `paint`, its `offset` scrolled (no shader), with brief flashes. Inside it, the shields drain by 4a's `stormDrain` and the regen waits (`state.hitAt`), as in 4a's storms (never `hurt`: called every frame, that plays a laser hit, a shake and a crew line each time), and the HUD scrambles (`state.static`); `EVENT.storm` the first time you're in it.
  - **Comet fly-by:** `pieces.comet(ship, { pass })`, then the ice shower, `meteors.storm(ship, rand, solids, { lane: iceLane(pass), look: 'ice' })`, its shards hitting as rocks do.
  - **Tidal pull:** near a black hole (the Maw, or 4a's), for its `lasts`, `pull(ship)` gives `tidalPull(hole, ship)`, and the player's `update` shakes the ship by `0.3 × k`. The meteors' rocks are dragged in along lanes ending in it, and a traffic group is pulled in, shrinking as a docking one does (`dock: 'in'`). `EVENT.tidal`. Forced far from any black hole: a note and false (the check teleports beside one first: `spotFor('tidal')`, 4a's hole when one is loaded, else the Maw).

- [ ] **Step 1: Write the failing tests.** `sweeps.test.js`:
  - a storm front starts 900 ahead along the nose; a ship flying on at cruise is inside it for `depth / speed` seconds or so, then `stormPast`
  - `inStorm` is false past `width / 2` to the side
  - a comet pass's closest point is 40 to 90 off a level ship's path and ahead; `iceLane` passes within 1 of it
  - `tidalPull` points at the hole; its `k` is in 0..1 everywhere and its speed never over `TIDAL.pull` (under `SHIP.boost`); `k` at `3 × reach` is a quarter of `k` at `1.5 × reach`; it is under 0.01 at `1.01 × reach`, null at `0.9 × reach` and null past `6 × reach`; at the Maw, where `pullAt` gives non-null (inside `MAW.reach`) `tidalPull` gives null, so the two never add
  - `holeFor` finds the Maw from 3 of its reaches off and not from 7

  `playSweeps.test.js`, with fakes and `document` stubbed as in Task 14: inside the storm's slab for 1 s, a fake `state`'s shields go from 100 to 96 (4a's `STORM.drain`) and its `hitAt` is its clock, and from 11 they stop at 10; `hurt` is never called and no `{ type: 'laser' }` is emitted; a comet pass calls `pieces.comet` with a `pass` and `meteors.storm` with `look: 'ice'`; a tidal start at the Maw gives a `pull` with `k` in 0..1 for a ship 3 reaches off and null for one inside `MAW.reach`, and a forced one 100,000 away returns false with nothing registered. The storm's mesh is invisible before a start.

  `pullScene.test.js`: with a fake `tide` giving `{ v: [1, 0, 0], k: 0.5 }`, `step` 3 reaches off the Maw (where `pullAt` is null) moves the ship by `v × dt`, `k` is 0.5 and `maw` is null; inside `MAW.reach` the tide is never asked and `k` and `maw` are the Maw's; with `off`, neither pulls and `k` is 0; with no `tide`, `step` is today's.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/sweeps.test.js src/components/universe/events/playSweeps.test.js src/components/universe/pullScene.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement and wire.** Count `scene.js`'s lines (0).
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only events --events stormfront,cometpass,tidal`. Expected: PASS, three shots.
- [ ] **Step 5: Commit.** `git commit -m "An ion storm front sweeps across your path, a comet passes close in a shower of ice, and a black hole's pull takes what's near"`

### Task 19: A leviathan migration, and a bloom of glowing things

**Files:**
- Create: `src/components/universe/events/herds.js`, `herds.test.js`, `src/components/universe/events/playHerds.js`, `playHerds.test.js`
- Modify: `src/components/universe/leviathans.js` (`:59-97`: the purrgil's parts move to a module-level table both its pod and a new `purrgilBody()` read), `src/components/universe/leviathans.test.js` (a new `it`)

**Interfaces:**
- Consumes: Task 5's `noseFrame`; `kit.js`'s `parts(list)` (merges geometries, each with its position, rotation and scale).
- Produces, in `leviathans.js`:
  - **`PURRGIL`**: the parts the pod builds a purrgil from today (`:60-97`): body, belly, head, tail, flukes, four tentacles and two eyes, each `{ geo: (seg) → BufferGeometry, mat: 'back' | 'belly' | 'eye', at, rot, scale }`. The pod's `purrgil()` builds its `Group` from it as today: eleven meshes in three materials, the tentacles and flukes still moving.
  - **`purrgilBody({ small = false } = {}) → { back: BufferGeometry, belly: BufferGeometry, colours: { back: '#4a3f8a', belly: '#b9b4d8' } }`**: today nothing is merged, so this is new work. `parts` merges the `'back'` parts (body, head, tail, flukes) into one geometry and the `'belly'` parts (the belly and the four tentacles, still) into another, and the two eyes are dropped (0.022 of its length: at most two or three pixels at the herd's nearest, `MIGRATION`'s 8 lengths off, and not worth a third draw call).
- Produces, in `herds.js`:
  - **`MIGRATION = { n: [10, 18], scale: [300, 1200], far: [8, 14], span: 2.5, cross: [45, 70], angle: 3, clear: 2 }`**. Spec C's migration is "a herd crossing, gargantuan-sized", and a gargantuan is 20 to 200 planets across (4a's `PLANET_SIZE`, 54). So each member is 300 to 1,200 units long (a purrgil scaled up: `purrgilBody()` is one unit long), the herd's wedge a few thousand across; `far` is how far off its closest pass is, as a multiple of `scale` (8 to 14, so 2,400 to 16,800), which keeps the lead at least `angle` (3°) across at its nearest (`atan(1 / 14)` is 4.1°); `span` is the crossing's length as a multiple of `far`; `cross` the seconds it takes; and every point of it stays inside the camera's far plane (45,000, `scene.js:501`).
  - **`migrationPath(ship, rand, solids = []) → { from, to, n, scale, speed, seed } | null`**: a straight crossing in 3D, `scale × far` off the nose's line at its closest, `span × far` long, across your view, at `span × far / cross` a second; clear of every solid by `r + clear × scale`, from eight tries round the nose, else null
  - **`herdAt(path, s, i, out) → out`**: member `i`, `s` seconds on, in a loose wedge behind the lead (members `1.5 × scale` apart) with a slow bob; **`herdPast(path, s) → boolean`**
  - **`BLOOM = { n: [40, 90], spread: 160, ahead: [140, 280], drift: 0.6, life: 60 }`**
  - **`bloomPlan(ship, rand, solids) → { at, n, seed } | null`**, **`jellyAt(plan, i, s, out) → out`**: round its middle, each with its own slow drift and pulse
- Produces: **`createHerdsPlay(deps) → Player`** with `kinds: ['migration', 'bloom']`:
  - **Migration:** two `InstancedMesh`es, `purrgilBody()`'s `back` and `belly` in `MeshStandardMaterial`s of its two colours, sharing the instance matrices: at most 18 instances, each 300 to 1,200 long (`MIGRATION`), the universe's wildlife whoever you fly with. Two draw calls while it crosses, none at rest. `EVENT.migration`. Forced with no clear path (`migrationPath` null), a note and false.
  - **Bloom:** one `InstancedMesh` of a small dome (`SphereGeometry`'s top half) in an additive `MeshBasicMaterial`, `hot()` cyan to violet, pulsing by scale; half as many on `small`. The director weights it twice inside a nebula zone (Task 3's `NEAR_TILT`, by Task 2's `'nebula'` in `near`). `EVENT.bloom`.
  - Both invisible at rest, made when first wanted, given to `prepare` once.

- [ ] **Step 1: Write the failing tests.** `herds.test.js`, over 200 seeded level and pitched ships: a migration path's nearest point to the ship is 8 to 14 times its `scale` off, and `scale` is 300 to 1,200; the lead subtends at least `MIGRATION.angle` (3°) there (`2 × atan(scale / 2 / nearest)` in degrees); every point of the path is within 45,000 of the ship; with a solid of radius 2,000 on the first try's line, the path clears it by `r + 2 × scale` or is null; every member stays within `5 × scale` of the lead's line; `herdPast` holds once the lead is beyond the far end; a bloom's jellies stay within `spread` of its middle for 60 s and never inside a solid passed. `playHerds.test.js`: a migration makes exactly two meshes, both `InstancedMesh`es on `purrgilBody()`'s two geometries, each showing `n` instances, then none and invisible once past; `small` halves the bloom's count; nothing is visible before a start; `clear()` hides both.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/components/universe/events/herds.test.js src/components/universe/events/playHerds.test.js src/components/universe/leviathans.test.js`. Expected: the new tests FAIL; `leviathans.test.js`'s existing tests pass. Its new `it`: `purrgilBody()` gives two geometries whose merged bounds match the pod purrgil's meshes less its eyes, and a pod purrgil from `createLeviathans` still has eleven meshes in three materials.
- [ ] **Step 3: Implement and wire.**
- [ ] **Step 4: Run them and see them pass.** Run `npm test`, then `node scripts/universe-endless-check.mjs --quality mid --only events --events migration,bloom`. Expected: PASS, two shots.
- [ ] **Step 5: Commit.** `git commit -m "A herd of leviathans migrates across the sky, and a bloom of glowing things drifts by"`

### Task 20: Every event forced, the gentle minute, the full measure, and the hand-off notes

**Files:**
- Modify: `scripts/universe-endless-check.mjs` (the `arrival` step; the `events` step with no `--events` runs every kind), `docs/superpowers/evidence/endless-universe-lane-4b/README.md`
- Create: `docs/superpowers/evidence/endless-universe-lane-4b/HANDOFF-NOTES.md`

**Interfaces:**
- Consumes: everything above.
- Produces: the lane's numbers and the hand-off.

- [ ] **Step 1: Pin the count.** In `sceneEvents.test.js`, a new `it`: `events.debug.kinds()` (all players in) is the 30 ids of `EVENTS`, each played by exactly one player.
- [ ] **Step 2: Add the `arrival` step.** Reload with no start link and no saved place (a fresh context): wait until the ship flies, then until the director's first event of the visit (`events.debug.running()` or the director's last) by the scene's clock; it must come before 60 s of that clock and be gentle and not big. It gives up, failing, at 60 s of the scene's clock or 20 minutes of the wall's, whichever comes first: the first pick comes 20 to 40 s in (`ARRIVAL.first`), which is 400 to 800 frames at `MAX_DT`, and 20 minutes holds the whole 60 s window at one frame a second, the slowest software GL draws here. It prints both clocks when it ends. Shoot it, `arrival.jpg`. It is the step's one long wait, and it runs only in Step 3.
- [ ] **Step 3: The sweep, whole.** Run `node scripts/universe-endless-check.mjs --quality mid` and then `--quality low`: every step of lanes 2, 3, 4a and this lane, with `events` forcing all 30 kinds. The check flies one crew (lane 2's script's, Assumption 17) and never switches ship; each kind is forced at Task 10's `spotFor` with its `side`, so the count is the same whichever crew flies:

  | crew | kinds forced | of them out in generated space | at a hand-made place | shots |
  |---|---|---|---|---|
  | the check's own (the Falcon), `council` as the Rick and Morty side and `trader` as the Star Wars side | 30 | 28, or 29 when a 4a black hole is loaded for `tidal` (none is from home on `main`: the nearest is three sectors off) | `remover` (beside a hand-made planet), and `tidal` at the Maw when no 4a hole is loaded | 30 and the arrival's: 31 |

  Expected: exit 0 both times, 31 shots, no console errors, and on `low` never more than one event in `running()` at a time (the step clears and waits for an empty registry before each kind, so the one is the kind it forced). Copy the per-step table, with each kind's `out`, into the README. (Three different events in ten minutes is Task 4's pure flight, on `low`'s budget: the scene's clock moves at most 0.05 s a frame (`runtime.js`'s `MAX_DT`) and software GL draws one or two frames a second here, so ten minutes of it in a browser would take hours.)
- [ ] **Step 4: The full measure, once.** Run these in the background, with `CHROMIUM` and `CHROME` exported (Global Constraints), and wait on their exits:
  - `node scripts/universe-check.mjs --quality high --frames 3 --out lab/universe/after-4b/high`, then the same for `mid` and `low` (three runs: `universe-check.mjs` ignores `--out` when more than one tier runs, `:66`)
  - the four endless poses, once a tier: `--quality <tier> --frames 3 --poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/endless/<tier>`, all four in one run (`universe-check.mjs:328` writes `${out}.json` with only the poses it measured). `main` has no committed endless baseline (4a never made `at-gargantuan` or `in-field`, nor wrote `lab/universe/endless/`), so these are the first, committed with this task
  - `QUALITY=mid node scripts/perf-probe.mjs universe` and `QUALITY=low …`, against Task 9's before

  Expected:
  - **Draw calls and triangles:** at every pose in `lab/universe/baseline/<tier>.json`, and at each of the four endless poses at mid against Task 9's `before-4b/endless-mid.json`, no higher (a rise within the wall clock's drift, one call or tens of triangles, measured again before it counts). At high and low the endless poses have no before: the README says what draws at each, which is the list below. Where they come from, named in the README:
    - no event draws at a held pose (`events.clear()` in `holdPose`, and every event mesh invisible at rest)
    - no far fight out draws at a held pose or in the core (Task 13: `fightsAround` gives none while held or in the core), so `farFights`' `Points` at a pose are today's skirmish and front only, as in the baseline
    - traffic is the one thing of this lane's a held pose can show: if `expanse-system` or `expanse-station` rises, it's port-lane groups flying the system's stations and 4a's rigs, fleets and shipyards where today's crossed the open. Name the number, and hold port-lane groups within the pose's old count if it's over.
  - **Frame time:** p50 no worse than 2 %.
  - **Pixels:** `scripts/pixel-measure.mjs` against `before-4b/mid` gives the hand-made poses' shots no further apart than two runs of `main` are (the wall clock moves the generated orbits and traffic between runs: 4a's README).
- [ ] **Step 5: The repo's checks.** Start this lane's dev server on 5191, then run, each with `BASE=http://localhost:5191` in front (`PORT=5191` for `flyto-check`): `node scripts/events-check.mjs rv` and `… falcon`, `flare-check.mjs xwing`, `universe-npc-check.mjs`, `navmap-check.mjs`, `flyto-check.mjs --fake` and `links-check.mjs`; kill the server; run `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe`. Expected: each as Task 9's before (the meteor stream's software-GL timeouts are `main`'s). The checks that call `__universeDebug.director.soon(…)` reach Task 10's `debug.soon`, which starts the event on the next frame whatever the arrival's minute and the budget say, and `director.intensity` still reads the director's.
- [ ] **Step 6: Write the README and the hand-off notes.**
  - **README:** before and after side by side; calls and triangles per pose and tier; frame times; the life step's five times to something moving; `scene.js`'s count at each task; `glsl-sites`, `big-files`, `boundary-breaks`, `cycles` and `loops` before and after.
  - **`HANDOFF-NOTES.md`, "Landed":** every module above by path with its interface in a line; the 30 events and which player plays each; the `life`, `fights`, `events` (and its `--events` flag) and `arrival` steps. And the seams with lane 4a's things, which its plan promised and this lane made, three optional deps on `createThingPlay`: a beacon followed goes through `events.follow(row, lead)` (Task 14: a distress lead plays a stranded ship at the beacon, a treasure lead the cache); a trapped derelict's salvage wakes it, `trap` → `events.happen('derelict', ship, { force: true, at })` (Task 17); a wormhole, the event's or 4a's own, marks `where().cameFrom` through `events.setCameFrom` (Task 15: the event throws by 4a's `wormholeExit` in `riftThrough`, 4a's things through `thrown`). And `createPulls`' `tide` (Task 18).
  - **`HANDOFF-NOTES.md`, "Left":**
    - Lane 4c calls `events.arrive()` from its arrival (and may drop Task 10's spawn line).
    - Lane 6b draws `where().events`, `where().farFights`' heights, `where().holder`, and `where().cameFrom` (this lane's now, in the shape 4a's plan gave it; set by both kinds of wormhole).
    - The poses `at-gargantuan` and `in-field` (4a's, never made); the endless baselines this lane commits are the first (`lab/universe/endless/<tier>.json`).
    - An event's shortage at a station's market (`market.shock`) and an event's pay through the market spec's `economy.pay(kind, n, { side, where })` and `EARN.event`: the ships spec gives them to the layout session's events; this lane's pay through the scene's `pay` and `deed`, as today's events do.
    - Forced starts that pass "never two big ones together" on purpose: the dev hook, a check's `soon` and `markJump`, a thing's trap and a beacon followed (Findings 18).
    - The check's `side` override on `happen` and `soon`, and `spotFor`'s table: any later event bound to a side or a place adds its row there.
    - The remover at generated planets (finding 4).
    - Ships of their own for a generated faction's traffic, hunters and police (finding 6; 4a's planned `trader` model never landed).
    - Whether the old rim, not only the hand-made regions, plays as today (finding 25).
    - Any finding from the measure.
- [ ] **Step 7: Run the gates and commit.** Run `npm run lint`, `npm test`, `npm run build -- --outDir /dev/shm/lane-4b-dist --emptyOutDir` (then delete that folder, and `git checkout -- public/github.json` if the prebuild rewrote it) and `node scripts/health.mjs --check --skip build`. Expected: all green, within budget, nothing left running. Then `git add -A lab/universe/after-4b lab/universe/before-4b lab/universe/endless docs/superpowers/evidence/endless-universe-lane-4b scripts/universe-endless-check.mjs src/components/universe/events && git commit -m "Lane 4b measured at every tier, every event forced and shot, and its hand-off notes"`

---

## What later lanes consume

| Name | From | Used by |
|---|---|---|
| `events.arrive()` (the director's `arrive(seconds = 60)`), `ARRIVAL`, `director.arriving`, the `gentle` column | `events/sceneEvents.js`, `director.js` | 4c (the arrival's gentle minute) |
| `director.refused(id)`, `RETRY`, `director.noted(id)`, `director.allows(id, …)` | `director.js` | any later caller that starts an event the director picked |
| `budget.events` stepped with `traffic` (never below 1), from PR 4b.1 | lane 2's `universe/budget.js` | anyone reading the events cap by step |
| `rngOf`, `hash64`, `clearOfKeepOuts` on the generator's face, from PR 4b.1 | `expanse/shared/gen.js` | 4c, 5b (anything pure that seeds or keeps clear of the hand-made places) |
| `where().events` (`[{ id, kind, name, x, y, z, big }]`, `name` from `EVENT.name`), `where().holder` (`{ id, name, side }`), `where().farFights` with `y` and `Fighting near <system>`; and `where().cameFrom` (`{ id, name, at, key }`, the shape 4a's plan gave it), which the wormhole event and 4a's wormholes set through `events.setCameFrom` | `scene.js`'s `where()` | 6b (events in progress, whose space, the wormhole's mark, fights in 3D) |
| `holderOf`, `createHere`, `HOLDERS`, `HERE`; `sideAt(crew, sector, holder)`, `crewAt(…, holder)`, `lawAt(crew, holder)` | `events/holder.js`, `sides.js` | 4c (whose space the arrival is in), 6b (the chart's holder) |
| `zonesAround(sectors, p, { near, t, rowAt })`, `systemAt`, `nearestOf`, `whereFor`, `WHAT_OF`, `WONDER_WHAT`, `EXTRA_WHAT`, `Zone` | `events/zones.js` | 4a (a new kind or list gets its row), 6b |
| `trafficHere`, `LIFE`, `PORTS`; `portLane`, `PORT_NEAR`, `noseFrame` | `events/life.js`, `lanes.js` | 4c (traffic crossing the arrival), 4a (a new port kind) |
| `fightOf`, `fightsAround(systems, cam, t, { max, far, held, core })` (none held or in the core), `fightNode`, `FIGHTS_OUT`; `fightLabel(at, near)` | `events/fightsOut.js`, `farFights.js` | 6b |
| `events.follow(row, lead) → boolean`, `FOLLOW`, `besideBeacon` | `sceneEvents.js`, `signals.js` | 4a's beacons, wired through `createThingPlay`'s `follow` (Task 14) |
| `createThingPlay({ …, follow, trap, thrown })`: a beacon followed, a trapped derelict, a wormhole's throw (each optional) | lane 4a's `things/index.js` | 4a (a new kind with an event behind it), 6b |
| `events.cameFrom()`, `events.setCameFrom({ id, name, at, sector })` | `sceneEvents.js` | 6b (the way back), anything else that throws you far |
| `createPulls({ …, tide })`: a pull beside the Maw's, `k` on the camera, `maw` the Maw's alone | `pullScene.js` | anything else that pulls the ship |
| `events.happen(id, ship, { force, hold, at, side })` (forced: at once; forced and held: past the zone and the calm, but after the arrival, a big one and a full budget; `side`: a check's side, `SIDES[side]` in `ctx`), `events.riftExit(ship) → { park, exit } \| null`, `events.spot(ship)`, `events.fights()` | `sceneEvents.js` | 4c (an arrival's own events), 5b, 6b, any later caller that starts an event |
| `tiltOf(id, { hazard, near })`, `HAZARD_TILT`, `NEAR_TILT`; `update(dt, { …, big, hazard, near })` | `director.js` | any later place that should tilt what comes (a new `near` or hazard row) |
| `wormholeFrom(universe, ship, n)` (what 4a's `wormholeExit` takes for an event's wormhole), `sectorsApart(a, b)` | `signals.js` | anything else that opens a wormhole |
| `waylayPark(from, park, rand, { bodies, outs, key })`, `bodiesOf(sector, t, at, near)`, `WAYLAY` | `events/fights.js` | 4c and 5b (setting a ship down near a generated place without building a sector) |
| `places.sector(key)` (the loaded or fetched sector, nothing made) | lane 3's `places/scenePlaces.js` | 5b, 6b |
| `events.debug` (`kinds`, `running`, `here` (`{ system, holder, core }`), `life`, `zones`, `spotFor(kind) → { x, y, z, heading, side, out }`, `clear`, `markJump` (a check's force: the next jump, if `canWaylay` allows it), `soon(id, { side })`, `director`), `__universeDebug.happen(kind, { side, … })`, `__universeDebug.director.soon(kind)` and `__universe().soon(kind)` (both start it on the next frame) | `sceneEvents.js` | every later lane's checks |
| the `Player` contract (with `update → moving`, `drop(id)`), and `events.clear()` at every place that ends what's going on | Global Constraints, Task 10 | any later event; any later code that moves the ship away at once (5b's landing, 4c's arrival) calls `events.clear()` beside its `hunters?.clear()` |
| `PURRGIL`, `purrgilBody({ small })`; `MIGRATION`, `migrationPath(ship, rand, solids)` (a gargantuan-sized herd, 300 to 1,200 a member) | `leviathans.js`, `events/herds.js` | 4a (a leviathan-migration gargantuan, if it draws purrgil) |
| `readPack(data, from)`, `PACK_NEAR` | `online/protocol.js` | 6b (other pilots' hunters on the chart) |
| the `life`, `fights`, `events` (with `--events a,b`) and `arrival` steps | `scripts/universe-endless-check.mjs` | every later lane |

## Assumptions, checked on main

The October plan listed these as assumptions about unmerged work (checked then against `eu/lane-4b` at `b6b9f0a4` and `eu/lane-2` at `041e081b`). Every lane is on `main` now, and each was checked again there on 2026-11-29 (`0e6bad63d`): it says whether it **holds** or was **wrong**, and what changed in this plan. Where the code moves again, follow the code and keep the behaviour this plan asks for.

1. **Holds.** `fullSector` gives `systems` (each with `reach`, `faction` `{ id, name }`, `traffic`, `hazard`, `seed`, `name`), `things` (`count`, `kind` indexing `THING_KINDS`, `at` from `origin`, `size`), `extras` (4a's sixteen lists), `wonders`, `stations`, `beacons` and `origin`. `expanse.sectors()` is a fresh `Map` from sector id to the worker's sector, put through `withMoons`, with its `stations` and the lattice's typed arrays.
2. **Wrong, twice; this plan changed.** `events` is in every row of `budget.js` and no step lowers it, so Task 4 steps it, in the pure half. And `universeBudget` floors every stepped count at 1, so `traffic` never reaches 0 (`mid`'s step 3 floor gives 1): Task 6's `cap` and its test say so.
3. **Holds.** `expanse.stars()` is lighting's `LIGHTS`, then each built system's `{ id, at, r, colour, strength, reach }`, and `render` lights by `lightAt(…, { nova, stars: expanse.stars() })`. The director's `sunNow` still tests `lightAt`'s key strength (`> 1.2`, `scene.js:4041`) against `LIT_STARS` alone, which Task 11 changes.
4. **Holds.** `__universeDebug.teleport(x, y, z, heading, pitch)`, the endless check with its `--only` (comma-split into step names), and the poses `old-rim`, `above-core`, `expanse-system` and `expanse-station` (`poses.js`, `universe-check.mjs`'s `ENDLESS`).
5. **Holds.** Lane 3's face is `expanse/shared/gen.js`, pinned by `gen.test.js`'s `GEN`; lane 2's `expanse/shared/space.js` lends the drawn Expanse. The names of 4a's this lane takes are on `gen.js`; `rngOf`, `hash64` and `clearOfKeepOuts` aren't (Task 4). `sectorKey`, `sectorAt` and `parseSpaceId` come from `lib/space/address.js`.
6. **Holds.** Station rows are `{ id, kind: 'station', i, system, name, at, size, faction, seed }`, 87 in `E:1,0`, each over or under its star's pole. `places.docked()`, `places.park(id, from)` (`from` `[x, z]`), `places.solids()` and `places.look` are there, and the frame's `moving` holds `expanse.solids()` and `places.solids()`.
7. **Holds.** The jump's way out (`scene.js:4396-4412`) is `const park = outOfJump(j);`, `arriveAt(park)`, the clears with the `dropEscort(); dropEclipse();` pair, `state.interdicted = false`, `crashFx.arrive(…)`, and `emit({ type: 'jumped', id: j.id })` last. `outOfJump` sets `state.arrived = { id: j.id }`, and the places read it in `render` (`places.update({ …, arrived })`), after the frame's `adventure`, so `afterJump` nulling it in the same frame keeps the dock shut. New since October: a jump past the hyperdrive's range goes in hops, each a jump to `hop:<id>`, and Task 16 never waylays one.
7a. **Holds.** `places/ids.js` exports `isPlaceId` and `canonicalPlace`.
8. **Holds.** A dock with `open: true` opens the Hangar on its shipyard tab (`pages/Universe.jsx:391-396`). The trader relies on it.
9. **Holds.** 4a's kinds are `THING_KINDS` rows and its lists `SECTOR_EXTRAS` entries, under the names its plan gave them, so Task 2's rows name them from the start.
10. **Partly wrong; this plan changed.** No lane changed `director.js`, `traffic.js`, `hunters.js` or `farFights.js` beyond a word (`fightLabel`'s "in the home system"); lane 3's `fightGoal` takes `places.look`, which Task 13 moves with its block. But 4a's `createThings` deps (`happen`, `soon`) never landed, so Task 10 has nothing of 4a's to rewire, and Tasks 14 and 17 add `follow` and `trap` to `createThingPlay` instead. Lane 4c's plan edits `traffic.js` after this lane and relies on `setCrew` still clearing on a change of crew, as here.
11. **Holds.** `readPack` clamps `x` and `z` to `FAR` (90,000) and `y` to ±1,300 (`protocol.js:332-346`); `protocol.test.js:464` pins the 90,000; nothing else in `online/` clamps a hunter.
12. **Holds, at new lines.** The blocks this lane moves are as the October plan quoted them, at `main`'s lines: `happen` at `:3446-3578`, the escort and eclipse state at `:1260-1278` and steps at `:3984-4029`, the director at `:4040-4046`, the far fights at `:3810-3867` and `:3927-3928`, and the six pairs at `:2299`, `:3113`, `:3158`, `:4274`, `:4406` and `:5964`. The rift's pair is in `riftThrough` itself: 4a's `throwTo` never landed. `createThingPlay(…)`'s line (`:915`) carries the deps Tasks 14, 15 and 17 add, and `createPulls(…)`'s (`:730`) Task 18's.
13. **Holds.** `state.spaceT` is `spaceTime(state.held || reduced ? 0 : Date.now())`, epoch seconds, 0 while held or with reduced motion (`scene.js:5390-5391`). Task 13 shows no out-fight while held, so a pose never depends on it.
14. **Wrong; this plan changed.** Of 4a's seams only the generator's landed: `wormholeExit({ seed, sector }, universe)`, `rowSolids`, `gargantuanKeeps`, `gargantuanSectors`, `rowAt`, `thingRow`, `traitsOf` and `nearestOfKind` on the face, and each sector's `extras.gargantuan`. `things.setCameFrom` and `cameFrom()`, the `follow` dep, `throwTo`, the scene's `drain(n, floor)` and `LEADS` didn't: Tasks 14, 15, 17 and 18 say what each does instead.
15. **Holds.** A jump to an `E:` id sets off only once its sector is at hand (loaded, or among the last four fetched: `scenePlaces.js`'s `FETCHED`), else it waits (`state.pending`). Task 16's `places.sector(key)` reads the same map `resolve` does.
16. **Holds.** `__universeDebug.director` is read by `events-check.mjs:38-95` and `flare-check.mjs:38` (`.soon`) and `universe-npc-check.mjs:82,114` (`.intensity`), and by nothing else in `scripts/` (`grep -rn "director\." scripts`: `galaxy-war-check.mjs`'s is the galaxy's own).
17. **Holds.** The endless check loads `#/universe` with no start link and `tp-universe-ship` set to `"falcon"` (`universe-endless-check.mjs:96`). So every visit it makes starts the gentle minute (Task 10's spawn line), which is why `markJump` and `soon` are checks' forces.
18. **Holds.** 4a's rigs, shipyards and fleets carry their system's id in `system`, and its rigs are each sector's `extras.rig` (24 in `E:1,0`, 1.2 to 1.4 of their system's reach from its star). Tasks 2 and 6 test the real rows.
19. **Holds.** `expanse.nearestSystem(at) → { system, sector, dist } | null` over every sector held, and `loaded()` the ids of the sectors held (`expanse/scene/expanse.js:326-339`). The events step waits on `loaded()` after each teleport, as lane 2's own `boundary` step does.
20. **Wrong; this plan changed.** The poses `at-gargantuan` and `in-field` were never made, and `lab/universe/endless/` doesn't exist. Tasks 9, 13 and 20 measure the four endless poses there are, and Task 20's are the first committed endless baselines.
21. **Holds.** The galaxy's director reads this lane's table: `galaxy/roamRules.js:39`'s `ROAM_EVENTS` takes three `EVENTS` rows and has one of its own with no new column. Task 3 changes nothing it reads.
22. **Holds.** `createSetPieces` takes a `solids` thunk (`setpieces.js:195`, which the scene doesn't pass), and `minefieldLane`, `entryPoint`, the hunters, wingmen and skirmishes take solids or a function giving them. Tasks 5, 11 and 13 pass the frame's; only the rift's `riftSpot` call and the lane makers gain the argument.
23. **Wrong; this plan changed.** There is no scene `drain(n, floor)`: 4a's storms drain inside `things/index.js`, by `stormDrain` and `state.hitAt`, and Task 18's front does the same.

## Findings for the coordinator (spec against code)

1. **Three of the spec's "new" events exist already.** The director has a `distress` (someone crossing your bows with pirates on them), a `comet` (crossing the sky well away) and a `supernova` whose shell already spreads over the better part of a minute (`supernova.js:1-9`). This lane keeps all three and counts them among today's. The spec's distress call becomes `stranded` (a ship to reach, defend and be paid for), its comet fly-by becomes `cometpass` (a close pass with a shower of ice), and its supernova is today's one working out there. To keep thirteen new, the swap is a bloom of glowing things (catalogue 22's "drifting swarms and glowing jellyfish", as an event). The spec allows the swap and keeps the count: 30 kinds in all.
2. **"The convoy spawns nothing of its own"** (HANDOFF-universe's "Left") is half true. `traffic.convoy` (`traffic.js:529-540`) already flies a column with escorts, but on a 100-unit lane past you, and only when `convoyLane` finds room, with no slot of its own when `MAX` groups fly. Task 11 gives it a port-to-port column and a slot of its own.
3. **No ceiling in the hunters.** Lane 2's finding pointed at `hunterRules.js:240`, which is a comment ("the lift near the ceiling"). No hunter, character or wingman clamps a height. What was flat was where they come from: `entryPoint` and every lane read only `heading`, so a ship climbing straight up met packs and traffic in the level plane. Task 5 makes them follow the 3D nose and pins the level case to today's numbers.
4. **The remover stays at the hand-made planets.** "Over the planet you're at" removes it for a minute. A generated planet would need lane 2's built system to hide and restore one planet, which it doesn't offer, and the spec doesn't list the remover among the events that must work out there.
5. **Whose law, out there.** The spec says hunters and the law read the system's faction. Today's law is always the crew's own (`scene.js:1016`). This lane makes it the holder's (`lawAt`): the Empire's in an Empire system, none in an independent one, and the crew's in a faction of its own (which has no ships of its own to send). `wanted.side` drops your stars when the side changes (`wanted.js:108-117`), so leaving a system for lawless space clears your stars and keeps your bounty, held per side. That is a design call, pinned with hysteresis so it can't flicker.
6. **A generated faction has no ships.** Factions of their own (`'<sector>:f<k>'`) have names but no hunter kinds, police or models. Their space flies the crew's side's ships and law, as today. Lane 4a's plan made one original freighter, `trader`, for its fleets at anchor and offered it to this lane's traffic; on `main` it didn't land (a fleet is `things/shapes.js`'s stock hull, `hullGeometry()`, instanced). This lane leaves traffic on the sides' own ships: a faction's traffic in one shared hull would be one model for all of them, and hunters and police for them would still be a lane of their own (new props, the owner's rule). The hand-off names it under "Left".
7. **"Something moves within 20 seconds"** already holds in the open: today's traffic crosses the space round you within a couple of seconds of `nextAt = 1.5` (`traffic.js:168`, `:373`). Task 12's `life` step proves it at five places, by the scene's clock.
8. **The budget's `events` field isn't stepped** in lane 2's table (`discs`, `thingsNear`, `traffic` and lane 3's `tags` are), though spec H says the quality steps lower "events at once" with the rest. Task 4 adds `events` to the stepped fields, rounded and never below 1, as lane 3 adds `tags`; `budget.js` is on this branch, so it's in the pure half.
9. **`glsl-sites` has three left** (610 of 613 on `main` at `0e6bad63d`, lanes 1, 2 and 4a in). This lane uses none: its looks are plain materials, the rift's mesh and the comet's.
10. **A waylaid jump and the jump's own way out.** On `main` (`scene.js:4396-4412` at `0e6bad63d`) the block that sets you down after a jump clears the hunters and the interdiction after the park is chosen, and ends by emitting `'jumped'`, which the page reads as a finished trip (`pages/Universe.jsx:409-437`: on through the Star Wars gate to `/galaxy`, the tour's next leg, `grandtour` on the last). A waylay packed where the park is chosen would be cleared at once, and a waylaid jump would still count as there. Task 16 packs the pirates after the clears, in place of the block's `emit`, returns `{ type: 'arrived', id, done: false }` for a waylaid jump, nulls lane 3's `state.arrived` (or a station's dock would open the Hangar), and only ever waylays a jump to a generated place, which leaves out pilots, portal legs, the gate and every tour leg.
11. **The law's bounty goes through `happen`** (`scene.js:1179`), and `bounty` is `zones: VOID`, `heat: 0.8` and big. With the director's rules between them it would be refused at any place and with shields under 50, where today it always comes. Forced outright, it could land on a running destroyer, stormfront, battle or derelict (the law sends it only while `!hunters.active`, `law.js:106`, which covers the hunts but not those), against spec C's "two big events never land on top of each other". So Task 10 forces it past the zone and the calm but holds it (`{ force: true, hold: true }`) through the arrival's minute, a running big event and a full budget, and starts it the first frame none of those holds.
12. **Nothing registered may outlive the place it was in.** Today every place that ends what's going on (the jump's way out, the rift, the ship change, the Maw, a crash, a held pose) drops the escort and the eclipse by hand, and `portalThrough` neither. The new events would stay registered after a jump 100,000 away, and on `low` (`budget.events` 1) one beacon left behind would hold the director for up to five minutes. Task 10 puts `events.clear()` at all seven and lets go of anything started more than 30,000 from where the ship now is.
13. **`noseOf` isn't `forward` to the last bit.** `rotate(fromAngles(h, 0, 0), NOSE)` differs from `forward(h)` in the last bits for 9 of the 12 headings `k × 0.52` (checked at `cc5e2eaf`). Task 5's level frame is written from `forward` alone, so today's lanes are reproduced exactly.
14. **`adventure`'s `busy` is the frame loop's, not the director's.** `let busy = pieces.update(…)` (`scene.js:3931` at `0e6bad63d`) and the escort's and the eclipse's `busy = true` keep frames coming; the director's hold is a separate expression (`:4044`). The `Player` contract keeps them apart: `update → moving` for the one, the `busy` getter for the other.
15. **Systems are about 19,000 apart** (276 to a 120,000 sector at `cc5e2eaf`), so most free flight is outside any system's reach + 5,200. "The nearest system's density and faction" is read literally there (Task 6), while whose law holds you keeps Task 1's hysteresis; so between an Empire system you've left and a Federation one ahead, Federation ships fly and the Empire's law still holds, and a Federation patrol reports nobody.
16. **The Rick and Morty pocket is no region.** `regionAt` is built from the main sector's places only (`regions.js:37`), so it's null inside the pocket, and the pocket's keep-out is its radius plus 4,000 (`keepOuts.js:31-35`), so generated systems sit just outside its wall. With `core: Boolean(regionAt(...))` alone, the last system's holder would follow you in and its law (the Empire's, say) would hold inside the Central Finite Curve, and `trafficHere` (which reads sector `'main'`) would fly that system's side there. Every `core` in this lane is `Boolean(regionAt(...at)) || mapSectorOf(...at) === 'rickmorty'` (Tasks 1, 4, 6 and 10).
17. **The browser checks force events through the director.** `events-check.mjs:38-92` and `flare-check.mjs:38` call `__universeDebug.director.soon(…)` on a visit with no start link. With Task 10's `events.arrive()` at every new pilot's spawn and Task 3's rule that a forced id waits out the arrival, each would wait 60 s of the scene's clock (about ten minutes of wall in software GL, past the checks' 30 to 90 s), and on `?quality=low` `soon('meteors')` would wait behind the flare's registry entry too. Task 10's `debug.soon` starts a check's event on the next frame through `happen(…, { force: true })`, and `__universeDebug.director` keeps `soon` and `intensity` for the three scripts that read it. The director's own `soon` (the siege's council, 4a's beacon fallback) keeps the arrival's rule.
18. **Five forced starts pass "never two big ones together" on purpose.** The dev hook (`__universeDebug.happen`), a check's `soon` and a check's `markJump` (the next jump waylaid, past the arrival's minute and the director, Task 16), a derelict's trap (Task 17's `trap` dep on `createThingPlay`: `events.happen('derelict', ship, { force: true, at })`) and a beacon followed (`createThingPlay`'s `follow` through `events.follow`, a stranded ship, big, Task 14) start at once even over a running big event, and on `low` over the one event `budget.events` allows. The first three are checks (spec C's "every event can be forced"); the last two are the player's own act at the thing, which would make no sense springing a minute later, perhaps after they've flown on. The director never does it, and the law's bounty waits (finding 11).
19. **Superseded on `main`: neither assertion exists** (4a landed no `LEADS` or `leadEvent`), so nothing flips and Task 9's Step 0 is no fix-up now. The October finding: **Lane 4a's plan pins two assertions this lane's rows flip.** `things/rules.test.js` asserts `leadEvent('trap', EVENTS)` is `'hunt'` ("lane 4b's 'derelict' isn't there yet") and `leadEvent('treasure', EVENTS)` is null. Task 3 adds `derelict` and `treasure`, and Task 9's Step 0, once 4a's tests are on the branch, replaces them with `'derelict'` and `'treasure'`: a bound this lane removes, as Task 8's `x: 90000` is. 4a's `LEADS.distress` stays `['distress', 'escort']`; Task 14's `follow` turns a beacon's distress lead into a stranded ship at the beacon, so no second beacon rule exists.
20. **The waylay can't trust `solidsNow` far from the ship.** A jump can go any distance, and `solidsNow` holds only what's loaded round the ship before it arrives. Cut short by a share of the way (this plan's first rule), a long jump's waylay would land in unbuilt sectors, perhaps inside a star or one of 4a's gargantuans. Task 16 sets you down 1,500 to 6,000 short of the park, in the destination's own sector, clear of that sector's bodies read from its pure rows (`bodiesAt`, stations, `solidOf`, `gargantuanKeeps`) through a new `places.sector(key)` on lane 3's side, and of the keep-outs. Lane 3 has no getter for a loaded or fetched sector today; it's one line.
21. **`Running.name` had no source.** The registry's entries (and `where().events`, for lane 6b) carry a `name`, but no table gave one. Task 3 adds `EVENT.name`, one for each of the thirty ids, and its test pins that the two key sets match.
22. **The review's findings, checked.** Each was verified against the spec, `main` and 4a's plan. Two needed a small change of fix: `lib/ai/vec.js`'s `unit` takes `{ x, y, z }`, not arrays, so Task 5's `noseFrame` uses a local `norm3`; and 4a already offers both the `cameFrom` setter (`things.setCameFrom`) and the beacon hook (a `follow(row, lead)` dep), so Tasks 14 and 15 use those rather than a `cameFrom` fallback or a `happen(…, { at })` from 4a's side. (On `main` neither landed: Tasks 14 and 15 make both, Findings 27.) `farFights.update` takes the camera, not `camLocal` (`farFights.js:200-207`); Task 7's citation is corrected (the front's update is the one that takes `camLocal`, `:3912`).
23. **The second review's findings, checked.** Each was verified against the spec, `main` (`cc5e2eaf`) and lanes 2, 3 and 4a's plans; all fourteen held, one with a correction:
    - **Not every side-bound kind is what it seemed.** The review said `leviathans.pass` gives null for Breaking Bad (`who?.leviathan`). It doesn't: every side has a leviathan (`sides.js:114` the purrgil, `:187` the Cromulon, `:253` the bear), and `pass` plays the bear (`leviathans.js:193-195`). The kinds a check can't force with any crew are the council (only the Rick and Morty side has a `council` faction, `sides.js:137`; `pick` gives null otherwise and `hunters.pack(null, …)` packs nothing, `hunterRules.js:708-709`) and the trader (only Star Wars and Breaking Bad have a merchant, `npcs/index.js:45,50`). The fix stands: Task 10's `happen` and `soon` take a check's `side`, and `spotFor` names it.
    - **The merchant never flies to a far station.** `NPC.station` is 120 (`npcs/brains/common.js:10`): further, a merchant parks where it is (`merchant.js:22-27`). Task 15 drops the `npcWorld.stations` getter and `stationRow`: the merchant parks beside you and offers, and the trip takes you to the station's shop.
    - **Out-fights at a held pose.** `farFights` draws one `Points` a visible slot of its pool of four (`farFights.js:37`), and `state.spaceT` is 0 at a held pose, so a generated system whose fight is on at t = 0 near a baseline pose would have added a draw call and changed the picture. Task 13 shows none held and none in the core.
    - **`hunts` is written outside `happen`** (`scene.js:3414`, `:3738`, `:5262`), so it stays in the scene behind two thunks; `eclipseSolid` (read at `:4918`) is on `play`, and `eclipseMoon` (disposed at `:6371-6372`) goes in `play.dispose()`.
    - **A herd crossing, gargantuan-sized**, at 20 to 40 units a member 2,500 to 6,000 off, would be a few pixels. `MIGRATION` is now 300 to 1,200 a member, 8 to 14 lengths off, pinned at 3° or more.
    - **The waylay's check couldn't run** in the arrival's minute that every check's load starts (Assumption 17); `markJump` is a check's force now, checked against `canWaylay` at the spool, since it can't know the next jump's target when it's called.
    - The rest were as the review said: the six endless poses (`universe-check.mjs:246` writes only the poses measured), the `life` step's condition, the rig ports (4a's rigs carry `system`), the tilt test's statistics, `NODES` from `waypoints.js:88`, the `riftThrough` order, the beacon's exception, the HUD's raw key, the bloom's tilt, and the pacing's far starts and the arrival's wall cap.

24. **The October revision, against the code on `eu/lane-4b`.** The plan was written against `main` and lanes 2, 3 and 4a's plans. Checked on 2026-10-25 against this branch (lane 2 through PR 2.4's Task 16, lane 3's PR 3.1) and `eu/lane-2` at `041e081b`, these were wrong or have moved, and the plan follows the code:
    - **The face.** Lane 3's generator face is `expanse/shared/gen.js`, pinned in `gen.test.js`; `expanse/shared/space.js` is lane 2's, for the drawn Expanse, and reaches three.js. Every pure import and Task 4's three re-exports go to `gen.js`. 4a's plan, written before the move, names `space.js` for its own additions; this lane takes them from `gen.js`.
    - **The budget table is here.** `universe/budget.js` came with lane 2's Task 12, so stepping `events` moved from Task 10 into Task 4, in the pure half.
    - **Lane 4a isn't.** Its kinds and lists, its rig rows and its two assertions aren't on this branch, so PR 4b.1 names 4a's kinds by its plan, writes 4a-shaped rows by hand in two tests, and leaves the two assertions to the merge (Task 9's Step 0), where they go red by design until it flips them.
    - **What exists already.** `minefieldLane`, `entryPoint`, the hunters, wingmen and skirmishes, and `createSetPieces` already take solids or a function giving them; `setpieces.test.js` exists; `kindsFor` is module-private in `traffic.js`.
    - **Small details the code settles.** `readPack`'s bound test is at `protocol.test.js:464`; `riftSpot` is at `nav.js:319`, below lane 3's `E:` id code; `crew.speakers` is an object keyed by speaker; a fixture goes in `fixtures/` (RULES), not `__fixtures__/`; a phone's everyday traffic gap is `[2.5, 6]`, not `[1, 3]`, so Task 6 keeps it; the eclipse's spot over a pole must clear the system's station, which `bodiesAt` doesn't hold; legacy wonders (derelicts 300 to 900 across, nebulae) are zones too; the storm front drains through 4a's `drain`, never `hurt`; the waylay clears 4a's `rowSolids` (a fleet ship by ship), not `solidOf`.
    - **Lane 3's lookup.** Its review found `nav.js`'s `parkFor` and `tripTime` call the lookup's `park(id, from)` as well as its `place(id)`. Every lookup this lane hands `nav.js` is the whole of lane 3's (`places.look`, or `lookupOf(opts)` in a test), and Task 13's moved `fightGoal` takes it as a dep.
    - **What waits.** "What PR 4b.2 and 4b.3 wait on", after Task 8, said each task's dependencies by lane and task (now "What PR 4b.2 and 4b.3 take from main": nothing waits).
25. **"The map plays the same inside the rim"** (the owner's rules) against "generated everywhere, the core included" (spec A). Lane 2's PR 2.5 draws generated systems in the home sector too, clear of the keep-outs, so some sit inside the old rim between the hand-made regions. This lane reads the owner's rule as the hand-made map: inside a hand-made region and the Rick and Morty pocket (`core`), whose space it is, the traffic, the law and the far fights are today's. A generated system inside the old rim, outside every region, lives as one out there does (its holder, its traffic, its events). If the owner means the whole old rim, `core` gains one term, `Math.hypot(x, z) <= RIM.outer` (`layout.js`), and Tasks 1, 4, 6 and 10's tests take it; nothing else moves.
26. **Two jellyfish and two herds.** Lane 4a's plan draws herds ("original leviathans") and swarms ("jellyfish as instanced bells and tendrils") as things, and offers its looks for event visuals. This lane's migration is purrgil (`purrgilBody`) and its bloom domes of its own (Task 19), each two or one `InstancedMesh`es made when first wanted. They stay this lane's, because an event's herd crosses on a path of its own and 4a's drawers read their rows' paths; if the owner wants one look for each, Task 19's player takes 4a's drawer with rows it writes, and the hand-off says so.

27. **This revision, against `main` at `0e6bad63d` (2026-11-29).** Every lane this one reads is on `main`, some differently from its plan, and the flight core and the ships lanes came after. The plan follows the code:
    - **No task is done on `main`.** Nothing of `events/`, `holderOf`, `lawAt`, `zonesAround`, `noseFrame`, `portLane`, `trafficHere`, `fightsAround`, `PACK_NEAR`, `EVENT_LINES`, `tiltOf`, `purrgilBody` or a stepped `events` exists (searched by name), and the convoy still spawns nothing of its own; every task stays.
    - **4a's seams with this lane never landed** (its notes' "Not done"): no `createThings` deps, no `throwTo`, no scene `drain`, no `things.setCameFrom` or `cameFrom()`, no `LEADS` or `leadEvent`. This lane makes the three that matter as optional deps on `createThingPlay` (`follow`, Task 14; `thrown`, Task 15; `trap`, Task 17), keeps `cameFrom` itself (Task 15), drains by 4a's `stormDrain` (Task 18), and works in `riftThrough` whole (Tasks 9, 10, 11 and 15). Task 9's Step 0, the merge's fix-up, has nothing left to fix and only reads the numbers.
    - **A beacon leads only to `'distress'` or `'treasure'`** (`traitsOf`), so `FOLLOW`'s `escort` row goes (Task 14).
    - **A trapped wreck is never even said with the market's hold**: `press` returns on the hold's line before 4a's own. Task 17's `trap` is called before that return, and not for a wreck the market has stripped already.
    - **A wormhole event would unlock the rift's achievement** through `riftThrough`'s `rifted` emit, so the wormhole emits its own event there (Task 15).
    - **The poses `at-gargantuan` and `in-field` don't exist, nor any endless baseline**: four endless poses, Task 9's before, Task 20's first baselines.
    - **The traffic floor is 1, not 0** (`universeBudget`): Task 6.
    - **Two seams moved since October.** A shot goes through `BOLT_HITS`, one list for the bolts and the heavy rounds, so Task 17 adds one source, not two chains, and not through `foeHits`, whose `hunterShot` would count the derelict as a hunter's kill. The Maw's pull is `pullScene.js`'s (the two great portals' lane moved it there with the Maelstrom's beam and the Rift's grab), so the tide is a dep there (Task 18).
    - **Long jumps go in hops** (`hop:<id>`, the explore lane's), and a hop is never waylaid (Task 16).
    - **Lane 1's nebulae have a `cloud`**, how far the gas spreads, beside the `r` their names are reckoned from: a nebula zone's reach is the `cloud` (Task 2).
    - **`nav.js` stays light**: `riftSpot`'s pitched frame is built from `ship.js`'s `noseOf` and `forward`, not by importing `lanes.js` (Task 5).
    - **4a's finder is lent** (`nearestOfKind`): `spotFor` uses it for a station, a derelict and a hole (Task 10). No hole is in the 3 × 3 × 3 round home on `main`, so Task 2's test finds one with `gargantuanSectors`.
    - **A shared machine.** `events-check`, `flare-check` and `links-check` learn `BASE` (Task 9), the lane's server runs on 5191, `universe-check` runs with `--frames 3`, and both `CHROMIUM` and `CHROME` name `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`. Builds go to `/dev/shm/lane-4b-dist`.
    - **The market's side of events isn't this lane's**: the ships spec gives an event's shortage (`market.shock`) and `EARN.event` to the layout session's events; this lane's events pay through the scene's `pay` and `deed`, as today's do (Task 20's "Left").
    - **Health on `main`**: `big-files` 22 of 22, `boundary-breaks` 473 of 475, `cycles` 5 of 5, `glsl-sites` 610 of 613, `loops` 55 of 58; `scene.js` 6,538 lines.

## Spec coverage

- **Section C, "Events: at least 15 kinds, everywhere":**
  - generated zones for the director: Tasks 2 and 10
  - the existing events working out there (flare, meteor stream, leviathans, minefield, escort, eclipse, rift, convoy with its own column, bounties): Task 11; far fights: Tasks 7 and 13
  - the new ones: Tasks 14–19 (finding 1 for the three that existed and the swap); the leviathan migration gargantuan-sized (Task 19's `MIGRATION`, 3° or more at its nearest)
- **Section C, "Event pacing":**
  - three different events in 10 minutes, from 100 seeded starts: Task 4, on `low`'s one event at a time, counting only what would really start where the flight is, a quarter of the starts far out round sector `[40, -7, 12]`
  - two big events never together: Tasks 3, 4 and 10 (the director's picks, and the law's bounty held behind a running big one); the dev hook, a check's `soon` and `markJump`, a thing's trap and a beacon followed are the named exceptions (Findings 18)
  - the arrival's first minute gentle: Task 3 (the rule), Task 10 (wired at a new pilot's spawn), Task 20 (in the browser); lane 4c calls it from its arrival
  - every event forced with `__universeDebug.happen(kind)`: Tasks 10, 11 and 20 (all 30 forced and shot, each at `spotFor`'s place and side, 28 or 29 of them out in generated space); the existing checks' `__universeDebug.director.soon(kind)` keeps working through the arrival's minute (Task 10's `debug.soon`)
- **Section B, "Places with life":**
  - traffic from the nearest system's density and faction, between its stations, rigs, shipyards and fleets: Tasks 6 and 12, between systems too (the nearer one's side, its density thinned by distance)
  - hunters and the law read the faction: Tasks 1, 10 (the holder, and nobody's inside the Rick and Morty pocket) and 13
  - far fights in generated sectors, in every direction: Tasks 7 and 13
- **Done item 2, "Something moves within 20 seconds of flying anywhere":** Task 12's `life` step, at five places, counting only a group spawned after the teleport within 3,000 of the ship, or an event or skirmish started after it.
- **Done item 3, events:** at least 15 kinds (30, Task 3); three different in 10 minutes (Task 4); every event forced by a dev hook (Task 20). The 20 kinds of thing are lane 4a's.
- **Done item 8, "a gentle event"** in the first minute: Task 3's rule and Task 10's hook; the arrival itself is lane 4c's.
- **Done item 9, "Nothing is lost":** every existing test untouched but the one bound Task 8 replaces (lane 4a's tests keep every `it` and gain `describe`s for the three deps); every dev hook works as before (Task 10's `debug.director`, re-run by `events-check` and `flare-check` in Tasks 10 and 20); Task 9 pins `happen` before moving it; Task 5 pins every level lane; Task 20 reruns the repo's checks.
- **Section H, "events at once" lowered by the quality steps:** Task 4 (lane 2's `budget.js` steps `events`, in the pure half), read by Task 10.
- **Done item 10, "Phones still fly":** the events cap by tier and step (Tasks 4 and 10), nothing left registered after a jump (Task 10), the pacing on `low` (Task 4), the traffic cap by tier and step (Task 12), every event mesh made when first wanted and invisible at rest, no new shader, and the low-tier measure (Task 20).
- **Lane 2's hand-on:** hunters' heights (Task 5, finding 3) and `readPack`'s ±90,000 (Task 8).
