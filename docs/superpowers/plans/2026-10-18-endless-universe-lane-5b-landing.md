# Endless universe, lane 5b: Landing and walking. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A rocky generated planet or moon wears, from orbit, the map baked from the ground you walk on. Fly down into its air and an entry plays; behind the cloud the route hands you to the planet flight, low over the spot you dove at. You set down on flat ground, step out, walk with the universe's walker, camera and HUD, get back in and climb out to orbit of that same planet. A gas giant turns you back with a line. A generated planet's flight ground is coloured by its biomes, under its own weather and clouds. The 50 roster planets and the galaxy keep their look exactly.

**Architecture:**
- **Orbit (PR group 5b.1).**
  - `galaxy/bodies.js`'s `buildBody` gains an `orbit` option. It wears a baked map through the skin path the galaxy's painted planets already use (`bodySkin.js`), with its relief. The planet's clouds and air are already its own: since `790da339e` (2026-11-20) lane 2's `near.js` builds every generated planet and moon on its own look, `lib/space/planetLook.js`'s, made from the same variety the flight's ground is.
  - The flight lends the universe one face, `src/components/expanse/shared/flight.js`. It turns a generator row into lane 5a's row, bakes the orbit map off the main thread, and writes the route to `/fly`. It sits on the flight's island, so dropping the flight drops it. It reaches only light modules, so the universe's chunk carries none of the flight's noise or tables.
  - A new `src/components/universe/landing/sceneLanding.js` wraps lane 2's planet and moon builds with that option.
- **The flight's ground (PR group 5b.2).**
  - Biome tints come from one pure rule (`lib/land/flight/biomeTint.js`). The ground's vertices and the orbit map's texels both take it, so orbit still matches ground.
  - A generated planet gets a standing weather and clouds, rings and moons in its sky dome.
  - Every one of these is keyed off a spec field (`round`, `sky`, `weather`) that the 50 roster planets have as null, so their shaders and pictures don't move.
- **Down, out and back (PR group 5b.3).**
  - `entry.js` gains the dive's rules.
  - `sceneLanding.js` takes over the scene's whole air check, the fandom planets' rule moved unchanged beside the new one. It flies the dive, plays the existing entry show (`reentry.js`) and hands off.
  - `lib/land/flight/arrival.js` starts the flight over the spot, on a chart every pilot who comes down in the same 4 km cell shares. The flight's room is named by that chart (`flightProtocol.js`'s `netKeyOf`), so pilots on two charts of one planet never hear each other in the wrong place.
  - `lib/land/flight/touchdown.js` sets the ship down and lifts it off.
  - The flight's key tables move out of `module.js` and `shared.js` into a pure `expanse/flight/keys.js`, so the landing's phases (`expanse/flight/landing.js`) are pure too.
  - `foot.js` gives the universe's walk, its camera rule and its figure motion to a pure adapter on the flight's chart, `expanse/flight/footing.js`. The camera rule and the figure motion are moved out of `footScene.js` so both use them.
  - `lib/view.js` names the way back.
- **Three PR groups on the one branch.** The coordinator merges every lane; this plan opens no pull request.
  - **5b.1, orbit** (Tasks 1–5; Task 1 is done on main). Generated planets and moons change from orbit, in generated space only.
  - **5b.2, the flight's ground** (Tasks 6–8). `/fly/<generated id>` changes; `/fly/hoth` and every roster planet don't.
  - **5b.3, down, out and back** (Tasks 9–16). Landing, walking and take-off. Lane 4a is on main, so Task 15 no longer waits.

**Tech Stack:**
- React 19
- three.js 0.186 on the GLSL path (the universe and the flight are both `'glsl'`)
- Vitest
- FastNoiseLite only through lane 5a's `fnl.js`
- `src/runtime/` (`workers.js`, `input.js`, `origin.js`)
- the runtime's HUD kit (`src/runtime/hud`)
- the Playwright check scripts under `scripts/`

**Spec:** `docs/superpowers/specs/2026-10-18-endless-universe-design.md`. This lane is:
- section E's "Orbit matches ground" (the shader's half) and "Landing" steps 1–6
- "What doesn't land" and "The planet flight becomes a kept part"
- done item 6 whole: land, step out, walk, get back in, take off into orbit of that planet, orbit matches ground
- items 9 and 10 for the landings and the flight
- the index plan's gap from lane 5a (biomes, weather and sky clouds on the flight's ground for generated planets, and the island's marks)
- lane 4a's hand-on: rocky rogue planets land

Read the index plan (`…/2026-10-18-endless-universe.md`), `docs/superpowers/HANDOFF-universe.md` (lane 5a's "Generated planets, what's left", lane 2's and lane 4a's paragraphs) and the lanes' notes (`docs/superpowers/evidence/endless-universe-lane-3/HANDOFF-NOTES.md`, `…-lane-4a/HANDOFF-NOTES.md`) first.

**Depends on:**
- lanes 2, 3, 4a and 5a: all on `main`
- lane 4b if it has merged (its `events.clear()`, Task 11). It is being built beside this lane; whichever merges second adds the call.

Line numbers are from `main` at `0e6bad63d` (2026-11-29), checked against the code. Lane 4b moves some in `scene.js`, so find the code again by the quoted text.

**Revised 2026-11-29 against `main`.** The plan was written in October against `cc5e2eaf`. Since then lanes 2, 3, 4a, 5a and 6a landed (each in its own pull requests), then the flight core, the eight "ships you can feel" lanes and the generated planets' own look. The flight's own files (`expanse/flight/module.js`, `Fly.jsx`, `flightProtocol.js`, `groundCore.js`, `ground.js`, `FlightHud.jsx`, `scene.js`, `eventPlays.js`), `entry.js`, `reentry.js`, `universe/flight.js`, `foot.js`, `bodySkin.js`, `bodyShaders.js`, `groundLook.js`, `lib/view.js` and `runtime/input.js` are unchanged since then, and their quoted lines stand. What changed, task by task, is said in each task, and why in findings 45 to 54:
- Task 1 is done on main (lane 5a's `expanseRow` reads every layer through `placeOf`). Its light `rows.js` moves to Task 4, and its Step 0 to Task 2.
- Generated planets now wear `planetLook`'s own look, clouds and air (`790da339e`), so Task 3's `orbit` is `{ map, glow }` and Task 4's face lends no clouds or air. A giant isn't baked: the owner chose its look from a sample.
- The lava's glow is 3.5, so a baked lava texel (0.672 red) glows over the universe's bloom threshold of 1.7 (Task 3).
- The face stays light: `rows.js` and a new `spot.js` (Task 4), and `orbitMapSize.js` (Task 2).
- The expanse hides itself in a dive, so Task 11's guard on `expanse.update` moves from its `ship` to its `hidden`.
- Rogue worlds are lane 2's instanced balls, not bodies, and lane 4a drew none: Task 15 lands them through the near things' rows.
- `variety.js` and `canonicalId` moved to `lib/space/` (Task 15's paths).
- No lane committed its endless baselines, and lane 4a added no `at-gargantuan` or `in-field` pose (Tasks 5, 16).
- Browser checks follow the coordinator's set-up: Chromium at `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`, port 5192, `--frames 3`, builds into `/dev/shm` (Global Constraints).

## Global Constraints

**Process (HANDOFF-universe's owner's rules and the index's Global Constraints, all of them):**
- Nothing a visitor can do is lost.
  - Every key, save, route, dev hook and test works after as before, and no test is loosened.
  - A fandom planet's landing (flying into its air opens its world page) behaves exactly as today. `scripts/entry-check.mjs` and `scripts/landing-check.mjs` pass unchanged.
- Pure first. These import no React, no DOM and no three.js, and each has its Node test before its drawing half:
  - `entry.js`
  - `lib/land/flight/{spot,arrival,touchdown,biomeTint,orbitMapSize}.js`
  - `expanse/flight/{rows,keys,footing,landing}.js`
  - `expanse/shared/flight.js`
- A changed picture is on purpose. The before shots come first, at `--quality mid`, in the task that changes them (Tasks 5, 7, 8).
- Draw calls and triangles are no higher at any pose in `lab/universe/baseline/<tier>.json`, nor at `/fly/hoth`. The one rise this lane makes on purpose is a generated planet's weather, one draw on `/fly/<id>` while it falls (finding 6). Say the numbers.
  - **An orbit look never adds a mesh.** It retints and rescales an air the base look already has, and gives none to a body whose look has none (`moon-dust`, a rock planet's; `moon-grey`, a rocky moon's). So no shell is added, and a body's `reach` doesn't move (Task 3, finding 23).
- Before the lane is done: `npm run lint`, `npm test`, `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` (then `rm -rf /dev/shm/lane-5b-dist` and `git checkout -- public/github.json` if the prebuild rewrote it), `node scripts/health.mjs --check --skip build`, `node scripts/flight-island.mjs --check`, and the smoke check on `/universe` and `/fly`. A dist is 1.6 GB, so never build into the checkout.
- The machine is shared with another lane: a test that times out in the full suite is run again alone before it counts as red.
- Every commit is one plain sentence in the repo's voice. Its body says why and gives the numbers, and it ends with the attribution lines the session's harness gives (`.claude/skills/autopilot/SKILL.md`, "Commit"). This plan writes the first line only, with no model names.
- The hand-off goes in `docs/superpowers/evidence/endless-universe-lane-5b/HANDOFF-NOTES.md`, not in `HANDOFF-universe.md`. Evidence (shots under 1 MB, the numbers) goes in that folder's `README.md`.
- **Measured files are committed from the evidence folder, never from `lab/universe/`.** `.gitignore:31-35` ignores `lab/*` and `lab/universe/*`, all but `lab/universe/baseline/`, so `git add lab/universe/before-5b` exits 1 and a chained commit never runs. Every check writes to `lab/universe/…` as its working output. The JSON a later comparison reads is then copied into `docs/superpowers/evidence/endless-universe-lane-5b/` (`before-5b/`, `after-5b/`, `endless/`) and committed there, as lanes 1 and 2 do (`endless-lane1/before-<tier>.json`, `endless-universe-lane-2/before-2.3/`).

**Code shape:**
- `src/components/universe/scene.js` doesn't grow.
  - Tasks 5, 9, 11 and 13 each say the lines they add and the lines they move out, by `wc -l` before and after.
  - Over the lane, the scene (6,538 lines at `0e6bad63d`) loses 37 lines:
    - `diveAt` with its comment and the blank line above it (`:5925-5939`, 15)
    - the air check (19)
    - `state.hotSaid` (1), `SHIP_NAMES` (1) and `FOOT_FOV` (1)

    It gains 4: an import, the landing's line, `landing.dispose();` in the scene's `dispose()` (Task 5), and the dive's ride.
- `src/components/universe/footScene.js` (3,542 lines, over the ceiling) doesn't grow. Task 13 moves out:
  - its on-foot camera rule (the `'down'` view, first person and over the shoulder), its `smooth` and its figure-motion rule, into `foot.js` (about −26). The kick, the clamp over the sphere and the easing stay where they are.
  - its bound figure loader (`:128` and its comment) and the two wardrobe imports that only it uses (`:74`, `:80`), into a new `universe/crewFigures.js` (−4, +1 import)
- New files stay under 800 lines. `Universe.jsx` (688), `Fly.jsx` (100), `module.js` (315) and `entry.js` (226) stay under 800.
- No `requestAnimationFrame` (`loops` is 55 of its 58, kept where it is). No new GLSL site (`glsl-sites` counts the words `ShaderMaterial`, `onBeforeCompile` and the passes; it is 610 of 613): every shader change is a define, a branch or a spliced line in a material that exists, and every new mesh (the walker's stand-in, the weather) takes a stock material.
- **The health numbers are the branch point's.** At `0e6bad63d`: `glsl-sites` 610 (budget 613), `boundary-breaks` 473 (475), `cycles` 5 (5), `loops` 55 (58). Lane 4b may move them before this lane starts. The lane's first task (Task 2, Step 0) reads them with `node scripts/health.mjs --only glsl-sites,boundary-breaks,cycles,loops` into the README. `glsl-sites`, `loops`, `boundary-breaks` and `cycles` end the lane where that read left them.
  - No new import crosses a world:
    - `universe/landing/sceneLanding.js` imports nothing of `galaxy/`: it wraps the build its caller already has (Task 5).
    - The crew face's wardrobe imports are `footScene.js`'s, moved into `crewFigures.js`, so those edges move rather than multiply (Task 13).
    - Every other cross-world import goes through a `shared/` face, which the rule excuses.

**The island (`scripts/lib/flight-island.mjs`, `docs/superpowers/specs/2026-10-10-planet-flight-removable-island-design.md`):**
- The universe reaches the flight through **one face**, `src/components/expanse/shared/flight.js`.
  - It and its test, `src/components/expanse/shared/flight.test.js`, go in `ISLAND.files`, and `NAMES` gains `/expanse\/shared\/flight\b/`. `ISLAND_PATH` (`flight-island.mjs:218`) doesn't gain it: an import of the face, marked, is a reference, never an `outsideImports` row (only `App.jsx` and `packs.js` may import the island's own paths).
  - The one file that imports it, `universe/landing/sceneLanding.js`, marks that import and the one line that uses it `// planet flight`, and joins `ISLAND.rows`.
  - With the flight gone, those two lines go. Generated planets keep their own look (`planetLook`'s) and don't land; gas giants still turn you back.
  - **The face is light.** It is in the universe scene's chunk, so what it imports statically is: `expanse/flight/rows.js`, `lib/land/flight/{spot,sphere,orbitMaps,orbitMapSize}.js`, `lib/space/{variety,worldTables,address}.js`. Never `expanse/flight/planets.js` (its `EXPANSE` makes up to five sectors with `makeSector` when it's imported), nor `orbitMap.js`, `generated.js`, `planetSpec.js`, `planetTables.js`, `sphereField.js` or `fnl.js` (FastNoiseLite, 131 KB of source, and the planet tables, 50 KB). Nothing in the universe imports `lib/land/flight/` today. Task 4 pins it with a walk of the face's static imports, as lane 3's `universe/places/weight.test.js` walks the nav's.
- `src/pages/Fly.test.jsx` (new, Task 10) joins `ISLAND.files` beside `src/pages/Fly.jsx`, which is listed there by name (`src/pages/` isn't an island folder). It renders the page and mocks the flight's HUD, so off the island it would be `unmarked`.
- **Every file outside the island that names the flight is marked and listed, tests included.** `check()` reads every tracked file (`repoTree` is `git ls-files`), so a test is held to the rule as its file is. The files this lane adds to `ISLAND.rows`:
  - `src/components/universe/landing/sceneLanding.js` (Task 5): the face's import and the link's line
  - `scripts/universe-endless-check.mjs` (Task 11): one `// planet flight: begin` … `end` block, which this lane adds, holding the `dive`, `ground`, `back` and `weigh` steps. The `gas` step is outside it, since a giant turns you back with the flight gone too.
  - `src/lib/view.js` and `src/lib/view.test.js` (Task 14): the way back from `/fly/e:…`, and its cases
- **Comments count.** `check()` matches `NAMES` against every line, comments included (`flight-island.mjs:256-268`: only `boundIn` strips them).
  - So a comment off the island describes the flight in words ("the planet flight's page", "the flight's walk"). It never names it by its paths or route: `/fly…`, `expanse/flight`, `expanse/shared/flight`, `land/flight`, `__FLIGHT__`.
  - That holds for every header and inline comment this lane writes off the island: `sceneLanding.js`, `entry.js`'s `DIVE`, `flight.js`'s `landPlan`, `Universe.jsx`'s `landed`, `words.js`, `bodies.js`'s and `bodySkin.js`'s orbit comments, the faces under `universe/shared/`, `crewFigures.js`, `near.js`, `expanse.js`, `lib/space/planetIds.js`'s and `variety.js`'s rogue rules (Task 15: `lib/space/` is off the island) and the endless check's `gas` step.
  - The marker is a comment opener followed by the words: `markRe` (`flight-island.mjs:153`) reads `// planet flight's page` as a marked row, which is then stale. So no comment off the island has "planet flight" straight after its `//`, `#`, `/*` or `--` unless it is a mark.
- **A test outside the island never names the flight to fake it.** `sceneLanding.test.js`'s fake link writes `'/to/' + id`. The check that nothing under `expanse/flight/` imports the crew face statically lives in the flight's own folder (`walker.test.js`), not in `universe/shared/shared.test.js`.
- **The island's pure layer imports nothing outside it** (`CROSS`'s `lib → components` rule reads tests too). No test under `src/lib/land/flight/` imports a component: Task 2 pins the orbit map's size by literal, as lane 2's budget test pins its own.
- The flight reaches the universe only through `universe/shared/` (`CROSS`): `universe/shared/foot.js` (light) and `universe/shared/crew.js` (the figures, loaded lazily). `universe/shared` is in `ISLAND.keep`, so the removal never deletes or edits these faces.
- `scripts/flight-island.test.mjs` stays as it is. In particular, removal deletes no file under `src/components/universe/` or `src/components/galaxy/`.
- `node scripts/flight-island.mjs --check` prints `ok` after every task. It prints `ok   <F> files on the island, <R> marked rows, <N> references`: at `0e6bad63d`, `ok   169 files on the island, 39 marked rows, 62 references`. Each task reads that line before it starts, and its island step names the `F` and `R` it expects after, as deltas from that line. The lane's starting line is read in its first task (Task 2, Step 0) and written into the README: lane 4b may add marked rows first.

**The roster and the galaxy keep their look:**
- Lane 5a's `ROSTER_LOCK` and `planetSpec.test.js`'s `GROUND` hash hold through every task.
- A spec with `round: null` and `sky: null` (the 50) gets no biome define, no weather and no sky define. Tasks 7 and 8 pin the shader text.
- A `buildBody` call without `orbit` compiles the shader and uniforms it did before (Task 3 pins them), so the galaxy's bodies and the fandom planets don't move.
- `TERRAIN_VERSION` stays 2.

**Generated content is never stored.**
- Orbit maps are in memory only (lane 5a's cache).
- The route to `/fly` carries the planet's row in `history.state` (plain strings and numbers), never in `localStorage`, `rt.saves` or `rt.store`.

**Ids:**
- The universe's generated ids are lane 3's canonical form, upper-case `E:` (`universe/places/ids.js`'s `canonicalPlace`).
- The flight's are lane 5a's lower-case `canonicalId`, which now lives in `lib/space/planetIds.js` (the universe's looks read it too; `lib/land/flight/expanse.js` re-exports it). `/fly/` routes are written lower-case; `/universe/` routes upper-case.
- Either case is read everywhere.

**Numbers the spec pins:**
- **The entry is two to three seconds.** `DIVE.T = 2.4` s, and the route changes at `DIVE.hand = 2.1` s, behind the white-out.
  - `fxAt`'s white-out peaks at `0.62 × ENTRY.glide` = 2.852 s of the fandom show (`entry.js:223`). The dive plays it `DIVE.quick = 1.4` times as fast, so it peaks at 2.852 / 1.4 = 2.04 s, just before the hand-off, and `diveFx(2.1).white` is 0.79.
- **The air** is `AIR = 1.2` radii (`entry.js:33`, the fandom planets' own).
- **Orbit maps** are 256 × 128 on `low` and `mid`, and 512 × 256 on `high` and `ultra`. These are lane 5a's `ORBIT_MAP_SIZE` and lane 2's `BUDGET[tier].planetMap`, one table held by two literal pins: lane 2's `budget.test.js` (`'holds the numbers the lanes read'`, which pins `low`'s and `high`'s) and lane 5a's `orbitMap.test.js` (`'is 256 × 128 RGBA unless asked, and 512 × 256 on high and up'`, all four). No test imports across the island to compare them (Task 2).
- **Taking off leaves you in orbit of that same planet.** The route is `/universe/<E: id>`, and lane 3's start parks you at `reach + 4`, facing it.
- **Gas giants and ringed giants don't land.** Pocket universes don't either (spec: "need not land").

**Numbers this plan picks (pinned by tests, so they can be tuned):**
- `DIVE = { T: 2.4, hand: 2.1, quick: 1.4, hover: 0.06, giveUp: 4 }`
  - seconds; the entry show runs `quick` times its fandom speed; the dive never goes nearer the ground than `hover` radii
- `ORBIT_SKIN = { fade: 0.6, normal: 0.35, seas: 0.5, glow: 3.5 }`
  - a map fades in over 0.6 s and never pops
  - `glow` puts an orbit map's lava over the universe's bloom threshold, 1.7 (`universe/look.js`'s `bloom` and `CHAIN`), as the lava family's own melt is, 1.9 to 3.1 times its colour (`bodyShaders.js:518`). Every lava planet's bake writes its lava at 0.672 red in linear light (`orbitMap.js`'s `mix(w.colour, w.glow, 0.6)` over `WATER_LOOKS.lava`; measured over six generated lava planets on `0e6bad63d`), so 3.5 glows at 2.35. The October plan's 1.4 would glow at 0.94, and 2.5 at 1.68: both under the threshold, the missed emissive the owner's rules name (finding 47).
- `RELIEF_GAIN = 6`
- `ARRIVE = { up: 320, pitch: -0.16, speed: 110 }` (m, rad, m/s)
- `LAND = { alt: 450, speed: 160, reach: 700, step: 25, foot: 9, slope: 0.12, dry: 2, hover: 30, glide: 3.5, settle: 2, rest: 2.5 }`
  - `rest` is under the flight's `SHIP.clearance = 3` (`flightRules.js:13`). So `module.js` runs `crashed` and its respawns only in the `'fly'` phase: in every other phase the landing's paths own the ship (Task 14).
- `LIFT = { up: 60, rise: 2, climb: 5 }`
- `LEAVE = { alt: 4000 }`
- `CHART_CELL = 4000` (m): a dive into a round planet flies a chart whose origin is the middle of the cell the spot is in, about 4 km a side (Task 10). The ship starts over the spot itself, within 3 km of the chart's middle. Everyone who comes down in one cell flies one chart, so they share one room.
- the walker: `PLANE_R = 1e7` m for a plane spec's chart, `SHORE = 0.3` m, `BOARD = 14` m, `STEP_OUT = { side: 9, back: 2 }` m

**Words and UI (`docs/health/RULES.md`, "UI"):**
- Every new on-screen word goes into `src/components/universe/words.js` first: `LAND_WORDS`, `FOOT_WORDS` and `SHIP_NAMES` (Task 9).
- British spelling, sentence case, curly quotes, no Oxford comma. No retired word.
- The flight's HUD takes its parts from `src/runtime/hud` only (`hud-kit` stays 0).
- **One prompt** (RULES.md, "The worlds' HUDs"): the flight's foot shows one `Prompt`, with at most one second action as its `alt`, as the shared world's B and X do today (`FlightHud.jsx:19-20`). Task 14 gives the order. (This is the planet flight's own `expanse/flight/FlightHud.jsx`, not the maps' shared `runtime/hud/flight/FlightHud.jsx` that the flight core made.)
- **The keys are written once**, in `src/components/guide/pages.js`. The new ones (L, G, T and the walking keys) go in its `'/fly'` block, which is already a marked block (`pages.js:229-258`), so they go with the flight.

**Browser checks (as lane 3's, on the coordinator's set-up):**
- Headless Chromium draws in software here at a frame or two a second: `universe-check` takes 2 to 4 minutes a pose.
- A task's browser check runs at `--quality mid` only, on the steps, poses or routes it changes, with `--frames 3` for `universe-check`. Task 16 runs the full measure once.
- Every browser command runs with `CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` in front of it. Long checks run in the background with a generous timeout, and are waited on by their exit.
- `universe-check` and `universe-endless-check` start their own server on a free port. The checks that don't (`entry-check`, `landing-check`, `navmap-check`, `links-check`) need one:
  1. Run `npx vite --port 5192 --strictPort` in the background (or another free port: never 5173, which the other lane may hold).
  2. Wait until `curl --noproxy '*' -sf -o /dev/null http://localhost:5192/` succeeds, in an until-loop on that condition, giving up after 60 s.
  3. Run the checks with the port named: `BASE=http://localhost:5192 node scripts/entry-check.mjs`, `PORT=5192 node scripts/landing-check.mjs`.
  4. Stop the server after. No background process is left running at the end of a task.
- Every wait is on a condition, never a sleep.

## Review Focus

1. **A `/fly` link typed, shared, reloaded, or gone Back to.** None of these ever throws:
   - `?at=` that is junk, missing, or out of range (`lat 120`)
   - the id of an appended system or of another layer (`/fly/e:2,-3,1:0:0`)
   - a moon, or a gas giant or a named world with `?at=`
   - a reload (the row is kept in `history.state`)
   - a row in `history.state` of another shape: from before a deploy, hand-edited, missing `radius`, `seed: {}`. It is dropped for `expanseRow`'s.
   - Back from the universe to the flight

   The flight starts over the spot it was given, or, given none it can read, where it starts today. Only an id that isn't a planet, a moon or a rocky rogue is the 404. Pinned on main by lane 5a's `planets.test.js` (rows in 3D, moons, past the count: Task 1's), and in Task 4 (`readSpot`), Task 10 (`landingOf`, the state's row and its shape, `useLocation`'s `search` under the `HashRouter`) and Task 14 (Back and reload: `universePathFor`).
2. **A dive at a frame or two a second, or a page that never goes.**
   - The dive runs on the wall clock, so the hand-off comes `DIVE.hand` seconds after the dive begins whatever the frame rate. At software GL's 1–2 frames a second, with `dt` held to 0.05 s, a timeline on `dt` would take 40 s.
   - The hand-off is said once.
   - If the page hasn't left `DIVE.giveUp` seconds later (a frozen page, a lost event), the ship is put back over the air, flying, and the dive is over. The scene says so (`what: 'cancel'`), and the page thaws (its fade, `frozen` and its hidden HUD) if it hadn't yet asked for the route. Once it has asked, it stays covered: React Router 7 makes every navigation a transition, so the universe stays mounted under its fade while the flight's lazy page loads, and it goes when that page arrives.
   - **The entry show is drawn round the planet's middle.** `reentry.js` builds its cloud deck on a sphere of `|ship|` round its group's origin (`reentry.js:541`, `:446-447`, `:550`), and its `uFloor` is a distance from the planet's middle (`:249`, `:573`). So the show sits in a holder in `map` placed at the body's centre every ride, and is handed the ship and the camera minus that centre, as `footScene.js` does with its planet-centred root (`:993`, `:1992-1995`). That also keeps the show's float32 positions to tens of units, so the sheath doesn't shake far out. `relative.js` moves `map` by −camera for each draw and puts it back after; the show's inputs are in the holder's own frame, so they hold through it, as footScene's root's do.

   Pinned in Task 11.
3. **A planet that won't take you.** Each of these turns you back with its own line, or crashes as today, and never dives into nothing:
   - a gas giant, or a gas rogue (its type is its traits', `traitsOf(row).type`, carried in its `of`)
   - a ringed giant
   - any body the link says won't land (`!link.landable(of)`), with the giants' line
   - any planet in a pocket universe
   - a ship too fast for the air
   - a rocky planet with the flight removed

   Pinned in Task 9 (`turnBack`), Task 11 (each case, and the fandom rule as it was) and Task 15 (a gas rogue).
4. **Walking where you shouldn't.** Out into the sea, up a cliff, into the parked ship, a jump on a slope, a long way off: the walker is never under the ground or NaN, and the way back to the ship is always shown.
   - The feet stand on the ground that is drawn: the finest leaf in under the walker, else the field (the flight's own `groundAt`, `module.js:194-197`).
   - The ground streams round the walker, not the parked ship, so a long walk keeps the finest leaves under the feet.
   - The camera is never under the ground either. Facing downhill with a rise behind you, the chase camera (3.4 m back, about 2.9 m up) would be inside the ridge. `walker.view` lifts it to 0.35 m over the ground under it, as `footScene.js:3087-3090`'s `minR` does on a sphere.

   - What the checks read under you is under who you are: `walker.under()` and `walker.depth()` read at the walker's x and z while there is one, and at the parked ship's before you step out.

   Pinned in Task 13 (`footing`, its `floor`) and Task 14 (the way back, boarding only near the ship, the stream following the walker, the camera over a 2 m step behind the walker, the `ground` step's walker put 300 m off, and `under()` before `out()`).
5. **Touch, keys and leaving mid-landing.**
   - On a phone you can land, get out, walk, get back in and take off with the HUD's buttons.
   - The flying keys and the walking keys are never bound at once.
   - A key acts on its press, never while held: `snap.action(name)` is a key held (`src/runtime/input.js:40-45`), so G held over two frames by the ship would get out and back in every frame. The landing reads `snap.pressed`.
   - Nothing the flight did before is lost: Space still fires in flight, and parked or walking the ship is never put back up 200 m by the crash rule or a turret.
     - There is **one** `respawn` in `module.js`, guarded by phase, used by both the shared world (a turret's bolt, `:211`) and `world.respawn` (the checks, `:228-230`). Today they are two closures.
     - `down` is cleared on every phase change, so a respawn asked for while parked can't fire the moment you lift off and fly on.
   - Leaving the page mid-landing unbinds everything and keeps nothing.
   - Leaving the universe mid-dive, or after a round trip, frees what the landing made: `scene.js`'s `dispose()` calls `landing.dispose()` (Task 5). `disposeTree(scene)` (`scene.js:6517`) would sweep the show's buffers anyway, but not the link's orbit maps or their asks in flight.

   Pinned in Task 14 (key sets by phase, presses, the prompts' `onClick`, dispose) and its phone shot. The crash rule by phase is pinned with the ground in: the module test's pool answers its leaves in process, so `heightUnder` is finite and the old rule would fire. The test asserts its premises, then that it doesn't fire, through both paths to `respawn` and a lift-off into flight. The landing's dispose is pinned in Tasks 5 and 11.
6. **Two pilots over one planet, on two charts.** Every dive into a round planet flies a chart of its own cell (Task 10), and the flight's room hears poses, shots and events in chart metres by 2,048 m chart cells (`online.js:1-13`; the director rolls its events by chart cell, `director.js:7-17`).
   - So the room is named by the chart: `netKeyOf(spec.id, landing.chart)`. Pilots on one chart share a room and see each other where they are. Pilots on two charts are in two rooms and never hear each other, so nothing of theirs is drawn over the wrong ground.
   - A flight with no spot (the Menu, a link without `?at=`) flies lane 5a's default chart and keeps today's room for the fifty: `netKeyOf('hoth')` is `'hoth'`.
   - A generated id's key is tag-safe. Today `cellTag('e:1,0:0:1', …)` doesn't parse (`cells.js:18`'s `TAG` takes no `:` or `,`), so `readPose` drops every pose on `/fly/e:…`.

   Pinned in Task 10 (`chartCellOf`, `netKeyOf`, `online.test.js`'s two charts, `shared.test.js`'s room).

## Files

| File | Responsibility | Task |
|---|---|---|
| `src/components/expanse/flight/rows.js` (new) | lane 5a's rows for a planet, a moon (and a rogue, Task 15) from the generator's rows, moved out of `planets.js` so the face can read them light | 4, 10, 15 |
| `src/components/expanse/flight/planets.js` | re-exports `rows.js`'s; `planetSpecOf(id, { row })`; `expanseRow` takes a rogue (lane 5a's `expanseRow` already reads every layer: Task 1, done on main) | 4, 10, 15 |
| `src/lib/land/flight/orbitMap.js`, `orbitMap.worker.js`, `orbitMaps.js` (lane 5a's), `orbitMapSize.js` (new) | the bake's relief; a bake from a row; `forRow`; the size table light | 2, 6 |
| `src/components/galaxy/bodySkin.js`, `bodyShaders.js`, `bodies.js` | `skinBytes`, `skinRelief`, `ORBIT_SKIN`, `withSkin(frag, { glow })`; `surfaceFrag`'s `glow`; `buildBody`'s `orbit` option | 3 |
| `src/components/expanse/shared/flight.js`, `flight.test.js` (new, both on the island) | the flight's face for the universe: rows, the orbit map, who lands, the route | 4, 15 |
| `src/lib/land/flight/spot.js` (new, light) | the spot in the URL | 4 |
| `src/lib/land/flight/arrival.js` (new) | the chart's cell; where the flight starts | 10 |
| `scripts/lib/flight-island.mjs` | the face and its test, its name, `Fly.test.jsx`, the new marked files | 4, 5, 10, 11, 14 |
| `src/components/universe/landing/sceneLanding.js` (new) | the scene's landings: orbit maps, the air (fandom, generated and rogue), the dive, the hand-off, the dev hooks | 5, 11, 15 |
| `src/components/expanse/scene/near.js`, `expanse.js` (lane 2's) | a build's `of`; a `dress` that wraps near's own build, threaded through; the near things' rows | 5, 15 |
| `src/components/universe/scene.js` | wiring only, smaller after | 5, 9, 11, 13 |
| `scripts/universe-check.mjs` | waits for the orbit maps before measuring | 5 |
| `src/lib/land/flight/biomeTint.js` (new), `field.js` (lane 5a's) | a biome's tint, the same on the ground and from orbit | 6 |
| `src/lib/land/flight/leafMesh.js`, `src/components/expanse/flight/terrain.worker.js`, `ground.js`, `src/lib/three/groundLook.js` | the ground wears the tints | 7 |
| `src/components/expanse/flight/weather.js` (new), `scene.js`, `eventPlays.js`, `module.js` | standing weather; clouds, rings and moons in the sky | 8 |
| `src/components/universe/entry.js`, `words.js` | the dive's rules; `LAND_WORDS`, `FOOT_WORDS`, `SHIP_NAMES` | 9 |
| `src/pages/Fly.jsx`, `Fly.test.jsx` (new, on the island), `src/components/expanse/flight/flight.css` | the spot, the row, one spec for the module and the HUD, the cover in and out, leaving | 10, 14 |
| `src/components/expanse/flight/flightProtocol.js`, `shared.js`, `online.test.js`, `shared.test.js` | `netKeyOf`: the room and cell tags named by the planet and its chart, tag-safe | 10 |
| `src/pages/Universe.jsx` | the hand-off: the fade and the route | 11 |
| `scripts/universe-endless-check.mjs` | the `dive`, `ground`, `back` and `weigh` steps in a marked block; the `gas` step outside it | 11, 14, 16 |
| `src/lib/land/flight/touchdown.js` (new) | setting down, lifting off, leaving the air | 12 |
| `src/components/universe/foot.js`, `footScene.js` | `CAM`, `FOOT_FOV`, `chaseView`, `easeView`, `motionOf` moved out of the scenes | 13 |
| `src/components/universe/crewFigures.js` (new) | the crew's figures bound to the classic wardrobe, and their cast (`loadParty`, `partyUrl`, `crewCast`), moved out of `footScene.js` | 13 |
| `src/components/universe/shared/foot.js`, `crew.js` (new faces), `shared.test.js` | the walker and its words; the figures, lazily, without `footScene.js` | 13 |
| `src/components/expanse/flight/footing.js` (new) | the universe's walk on the flight's chart, its feet on the ground drawn | 13 |
| `src/components/expanse/flight/keys.js` (new); `module.js` and `shared.js` re-export from it | the flight's key tables and `inputOf`, pure | 14 |
| `src/components/expanse/flight/landing.js` (new), `walker.js` (new), `module.js`, `scene.js`, `groundCore.js`, `ground.js`, `FlightHud.jsx` | phases, the walker drawn, keys by phase, the crash rule by phase, the ground streamed round the walker, the camera on foot, the HUD | 14 |
| `src/components/guide/pages.js` | the new keys, in the `'/fly'` block | 14 |
| `src/lib/view.js`, `src/lib/view.test.js` | `/fly/e:…` goes back to `/universe/E:…` | 14, 15 |
| `src/lib/space/planetIds.js`, `src/lib/space/variety.js` (lane 5a's, moved there by `790da339e`), `src/lib/land/flight/planetSpec.js` | a rogue planet's id, variety and spec | 15 |
| `docs/superpowers/evidence/endless-universe-lane-5b/` | README, shots, the measured JSON (`before-5b/`, `after-5b/`, `endless/`), HANDOFF-NOTES.md | 5–16 |

---

## PR 5b.1: Orbit

### Task 1: The flight reads any generated planet or moon, in 3D

**Done on main.** Lane 5a (PR #1298, `03d746c68`, "Read planet and moon ids through the space address") rewrote `expanseRow` (`expanse/flight/planets.js:50-58`) as this task meant to: `canonicalId(id)`, then lane 2's `placeOf(UNIVERSE, …)`, so it reads every layer, every appended system and every moon, either case, and null past the count.

The evidence, on `0e6bad63d`:
- `planets.test.js` holds it: `'flies to any Expanse planet by id, not only the thirteen, either case'` (with lane 2's finding 4 taken: `'e:1,0:99:0'` is now `'e:1,0:9999:0'`, "sector (1, 0) now holds 276, so 99 is real"), `'lands any moon the generator makes, and refuses one past the count'`, `'reads a planet id with its height written'` and `'gives the seeded thirteen, read live, exactly the fixture’s rows'`.
- This task's own Step 1 tests, run against main as a throwaway file (not committed), pass, 4 of 4: a planet of an appended system (`mid.systems[mid.legacy.systems + 3]`) in either case, a planet of `E:2,-3,1` with its spec, a moon from its planet's `moonList`, and null for `e:1,0:<count>:0`, `e:1,0:0`, `e:1,0:w64`, `e:1,0:0:99`, `'nonsense'` and `null`.

What main does differently, and where the rest went:
- `rowOf` and `systemRowOf` are private in `planets.js` and `moonRowOf(planet, systemRow, k)` is exported; a moon's row carries `radius: m.radius` (lane 5a's `groundRadius` ignores it for a row with a `parent`, so a moon's ground is 15 km whatever it says). `rowOfPlace` isn't needed.
- **`rows.js` moves to Task 4.** The face can't import `planets.js`: its `EXPANSE` makes up to five sectors with `makeSector` when it's imported, which would land on the universe's main thread. Task 4 moves `rowOf`, `systemRowOf` and `moonRowOf` into a light `rows.js`, re-exported by `planets.js`.
- **Step 0 moves to Task 2**, now the lane's first task: read the island's line and the health numbers into the README before anything changes.

Nothing to build or commit here.

### Task 2: The orbit map's relief, and a bake from a row

The universe never makes a spec on its main thread: a generated spec places its POIs by sampling the sphere, a few milliseconds a planet, times twenty bodies when a system is built. So the bake takes the row and makes the spec in the worker. The bake also keeps the heights it already samples, as a relief map, so mountains read from orbit by the same field.

This is the lane's first task now that Task 1 is done on main, so it carries Task 1's Step 0.

**Files:**
- Modify (lane 5a's, unchanged since it landed): `src/lib/land/flight/orbitMap.js`, `orbitMap.test.js`, `orbitMap.worker.js`, `orbitMap.worker.test.js`, `orbitMaps.js`, `orbitMaps.test.js`
- Create: `src/lib/land/flight/orbitMapSize.js`. `ORBIT_MAP_SIZE` and `orbitMapSize` (`orbitMap.js:37-41`) move there unchanged, and `orbitMap.js` re-exports both, so `orbitMap.test.js`'s import and its pin stand. `orbitMaps.js` takes `orbitMapSize` from it. Today `orbitMaps.js` imports `orbitMap.js` for that one function, and with it the field, `fnl.js` (FastNoiseLite) and the planet tables, which Task 4's face would carry into the universe's chunk; the bake itself only ever runs in the worker.
- Create: `docs/superpowers/evidence/endless-universe-lane-5b/README.md` (Step 0)

**Interfaces:**
- Consumes:
  - lane 5a's `bakeOrbitMap`, `ORBIT_MAP_SIZE`, `orbitMapSize`, `PLANE_WINDOW`, `createOrbitMaps`, `planetSpecOf(id, { expanse })`, `sphereField` (its `sample(dir) → { h, slope, biome }`), `dirOfUv`
  - nothing outside the island: `orbitMap.test.js` is on it, and `CROSS`'s `lib → components` rule reads its imports as it reads `orbitMap.js`'s
- Produces:
  - `orbitMapSize.js`: `ORBIT_MAP_SIZE` and `orbitMapSize`, moved as they are. It imports nothing.
  - `RELIEF_GAIN = 6`.
  - `bakeOrbitMap(spec, { width, height }) → { width, height, rgba, biome, relief }`. `relief` is a `Uint8Array(width × height × 4)`, **a normal map's tilt**, as the galaxy's skins store theirs:
    - R is `128 − 127 × clamp(gE × RELIEF_GAIN, −1, 1)`, G is `128 − 127 × clamp(gN × RELIEF_GAIN, −1, 1)`, B is 128 and A is 255. Ground rising to the east is an R under 128.
    - Why the minus: the skin reads the bytes as a normal, `g = −(east·n.x + north·n.y·uSkinK.z)·uSkinK.y` (`bodySkin.js:88-90`), and the body's shader takes `s.grad` as `+∇h`, since it adds `+Δh` (`bodyShaders.js:666`) and lights `N = normalize(P − Gt)` (`:703-704`). Stored as the slope, `s.grad` would be `−∇h`, and from orbit every ridge would be lit as a hollow.
    - `gE = (h[i+1] − h[i−1]) / (2·ΔE)`, with `i` wrapping round. `gN = (h[j−1] − h[j+1]) / (2·ΔN)`: row `j − 1` is further north, and the first and last rows are one-sided.
    - Round specs: `ΔE = 2πR·max(cos lat, 1e−3) / width` and `ΔN = πR / height`.
    - Plane specs: `ΔE = PLANE_WINDOW / width` and `ΔN = PLANE_WINDOW / (2·height)`.
    - Gas and ringed specs: every texel is `[128, 128, 128, 255]`.
    - `h` is the height the bake already samples for the texel (`sphereOf`'s `f.sample(dir).h`, `planeWindow`'s `g.heightAt(x, z)`), kept in a `Float32Array` for a second pass. Nothing is sampled twice.
  - The worker takes `{ key, row, width, height }` as well as `{ key, spec, … }`. With `row`, it makes `planetSpecOf(row.id, { expanse: [row] })` itself and answers null for a row with no spec. It transfers `relief.buffer` with the others.
  - `createOrbitMaps(…).forRow(row, tier) → Promise<map | null>`. It is `get`'s twin: the key is `` `${row.id}:${w}x${h}` ``, it shares `get`'s cache, in-flight sharing and cap, and it sends `{ key, row, width, height }`. The answer kept is `{ width, height, rgba, biome, relief }`.

- [ ] **Step 0: Read where the lane starts** (Task 1's, moved here). Run `node scripts/flight-island.mjs --check` and `node scripts/health.mjs --only glsl-sites,boundary-breaks,cycles,loops`. Write both outputs into `docs/superpowers/evidence/endless-universe-lane-5b/README.md` under "Where the lane starts", with the commit they were read on. Every "as before" in this plan's health and island steps is measured from them, and from each task's own start. (At `0e6bad63d`: `ok   169 files on the island, 39 marked rows, 62 references`; `glsl-sites` 610, `boundary-breaks` 473, `cycles` 5, `loops` 55.)
- [ ] **Step 1: Write the failing tests.**
  - `orbitMap.test.js`, `describe('the relief')`:
    - `'is flat on a gas giant'`: every texel of a 16 × 8 gas bake is `[128, 128, 128, 255]`.
    - `'is the height’s slope as a normal’s tilt, east and north, wrapping round'`: for `round[0]` at 64 × 32, a texel's R decodes as `(128 − R) / 127` to `clamp(gE × RELIEF_GAIN, −1, 1)` within 1/127, and its G as `(128 − G) / 127` to the same for `gN`. `gE` and `gN` are worked out from `sphereField(spec).sample(dirOfUv(...)).h` at the neighbours' centres, column 0 reading column 63. A texel where the ground rises east has R under 128.
    - `'is the same bytes twice'` extends to `relief`.
    - `'lights a ridge as a ridge: the skin’s decode gives +∇h'`. The end-to-end sign, on the island:
      - Take `round[0]`'s 64 × 32 bake and the texel with the largest relief tilt between latitudes −60° and 60°. `P` is its centre, `dirOfUv((i + 0.5) / 64, (j + 0.5) / 32)`.
      - Decode it as the skin does: a JS copy of `bodySkin.js:88-90`, with `n = byte / 127.5 − 1`, `east = normalize([P.z, 0, −P.x])`, `north = P × east`, `uSkinK.y = uSkinK.z = 1`, and `g = −(east·n.x + north·n.y)`. Task 3's `'decodes a relief as the orbit bake writes it'` pins the copied line to `SKIN_FRAG`.
      - `∇h` is `east·(h(P turned +δE) − h(P turned −δE)) / (2·ΔE) + north·(the same, north)`, from point samples of `sphereField(spec).sample(dir).h`, one texel either way.
      - `dot(g, ∇h) > 0`: from orbit, the ground rises where it rises.
    - `'lays its texels where the skin reads them'`. The seam and the east–west sense, on the island (`bodySkin.test.js` can't import `uvOfDir` without naming the flight):
      - A JS port of `SKIN_FRAG`'s `skinUv` (`bodySkin.js:54-56`), copied as text: `skinUv(P) = [atan2(P.z, −P.x) / 6.2831853, 1 − acos(clamp(P.y, −1, 1)) / 3.14159265]`. Task 3's `'reads the map where the bake lays it'` pins the GLSL line it copies.
      - At the four directions on the equator (±x, ±z), `skinUv(d)` equals `[uvOfDir(d)[0], 1 − uvOfDir(d)[1]]` within 1e−12, its u taken mod 1 (`atan` gives −0.5…0.5, and the texture repeats). At ±y only the v is compared (1 and 0): the u at a pole is any.
      - The same over `randomDirs(200, 3)`, skipping any within 1e−6 of the seam.
      - For a 64 × 32 bake, texel `(i, j)`'s centre `dirOfUv((i + 0.5) / 64, (j + 0.5) / 32)` ports to `[(i + 0.5) / 64, 1 − (j + 0.5) / 32]`, which the skin reads from texture row `31 − j`: the row `skinBytes` (Task 3) moves it to.
      - So an east–west mirror or a seam turned round fails here, though every row-flip test would still pass. (They agree today: lane 5a's `dirOfUv(0.5, 0.5)` is +x and `(0.25, 0.5)` is +z, and `skinUv` gives 0.5 and 0.25 there.)
  - `orbitMap.test.js`: no new test for the size. Lane 5a's literal pin of `ORBIT_MAP_SIZE` (`'is 256 × 128 RGBA unless asked, and 512 × 256 on high and up'`) stays as it is, and gains a one-line comment naming its twin: lane 2's `budget.test.js` pins `BUDGET[t].planetMap` to the same literal in `'holds the numbers the lanes read'` (`low`'s and `high`'s). Importing `components/universe/budget.js` here would be a `crossWorld` row for the island check and a new "lib knows no page" break (one more than the branch point's count).
  - `orbitMap.worker.test.js`: `'bakes from a row, making the spec itself'`. The answer for `{ key, row: MOONS[0], width: 16, height: 8 }` has `rgba`, `biome` and `relief` transferred. Its `rgba` equals `bakeOrbitMap(planetSpecOf(MOONS[0].id, { expanse: MOONS }), { width: 16, height: 8 }).rgba`. (`MOONS` is lane 5a's `fixtures/generated.js`'s.)
  - `orbitMaps.test.js`:
    - `'bakes from a row, once for two asks, sharing get’s cache'`. Two `forRow(row, 'mid')` calls at once make one request with `{ key: `${row.id}:256x128`, row }`. A third gives the same map, `relief` included.
    - `'reaches no noise'`: `orbitMaps.js`'s source imports `./orbitMapSize` and not `./orbitMap` (read as text), and `orbitMapSize.js` has no import.
  - `orbitMap.test.js`: `'bakes every lava planet’s lava at one red'`: every wet texel of three generated lava planets' 64 × 32 bakes decodes to 0.672 ± 0.002 in linear red. Its comment names the twin: `bodySkin.test.js`'s `'lifts an orbit map’s lava over the bloom'` (Task 3) holds `ORBIT_SKIN.glow` against the same literal.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/lib/land/flight/orbitMap.test.js src/lib/land/flight/orbitMap.worker.test.js src/lib/land/flight/orbitMaps.test.js`
Expected: FAIL. There's no `relief`, no `forRow`, the worker ignores `row`, and `orbitMaps.js` imports `./orbitMap`.
- [ ] **Step 3: Implement.** Time a 256 × 128 bake of a rocky round planet in Node, five times. Write the median into the README under "The bake". Over 1,000 ms is finding 5.
- [ ] **Step 4: Run them to see them pass, and the island.**
Run: the same command, then `node scripts/flight-island.mjs --check`.
Expected: PASS, and lane 5a's texel test unchanged. Then `ok` with 1 more file on the island (`orbitMapSize.js`) and the same marked rows as Step 0's line, and no `crossWorld` row.
- [ ] **Step 5: Commit**, with Step 0's README. `git commit -m "An orbit map carries its relief, and is baked from the planet's row in the worker"`

### Task 3: `buildBody` wears an orbit map

**What main has changed under this task.** Since `790da339e` (2026-11-20, the generated planets' first lane), lane 2's `near.js` no longer builds a generated planet on a fixed galaxy look by type (`'endor'`, `'kamino'`, `'bespin'`…). It builds each planet and moon on its own LOOKS-shaped entry, `lib/space/planetLook.js`'s `planetLook(row)`, made from the same `varietyOf(row)` the flight's ground is: its palette, its land's character, its cloud cover and colour (`clouds`, from `v.sky`), and its air (`atmo`, from `v.sky.high`, `v.sky.low` and `v.sky.haze`) only for a family whose old look had one (none for a rock planet or a moon). So:
- **`orbit` no longer carries clouds or air.** The look already has the planet's own, from the one description. `orbit` is `{ map, glow }`. Finding 23 (no air added to an airless body) is held by `planetLook`, and Task 3's tests check `orbit` never touches either.
- **No generated look has a `skin`.** Finding 14 (two skins racing) can't happen through `near.js` now. The guard that turns the painted path off under `orbit` stays, for a hand-named look, with its test.
- **The glow is 3.5** (Global Constraints, finding 47).

**Files:**
- Modify: `src/components/galaxy/bodySkin.js`
  - `withSkin(frag)` (`:114-120`) becomes `withSkin(frag, { glow = null } = {})`. `SKIN_FRAG` (`:39-107`) is not changed, so every painted look's shader is byte for byte what it was.
  - add `ORBIT_SKIN`, `skinBytes` and `skinRelief`
- Modify: `src/components/galaxy/bodyShaders.js`. `surfaceFrag(family, slots, { skin = false })` (`:741`) becomes `surfaceFrag(family, slots, { skin = false, glow = null })`, handing `glow` to `withSkin`.
- Modify: `src/components/galaxy/bodies.js`
  - `buildBody` (`:330`), its options, `defines` (`:366-370`), the skin's block (`:394-446`), `update` (`:521-534`) and `dispose` (`:571`)
- Test: `src/components/galaxy/bodySkin.test.js`, `src/components/galaxy/bodies.test.js`, and a new `src/components/galaxy/bodies.fixture.json`

**Interfaces:**
- Consumes: `bodies.js` as main has it: `uCenter` set in the surface's `onBeforeRender` (lane 2's camera-relative drawing, `relative.js`), any LOOKS-shaped object as `look` (`planetLook`'s included).
- Produces:
  - `ORBIT_SKIN = { fade: 0.6, normal: 0.35, seas: 0.5, glow: 3.5 }`.
  - **`skinBytes(map) → Uint8Array`**. It takes lane 5a's map (row 0 is the north pole, alpha 0 under water) to the skin's texture:
    - the rows are reversed, so texture row 0 is the south pole and `skinUv`'s `v = 1` reads the map's top row
    - the alpha is `255 − a`, so water is 255 and `SKIN_SEAS` reads it as wet at `seas = 0.5`
  - **`skinRelief(map) → Uint8Array | null`**: the relief's rows reversed, or null when the map has none. The bytes are Task 2's normal tilt, which `SKIN_NORMAL`'s decode (`bodySkin.js:88-90`) turns into `+∇h`.
  - **`withSkin(frag, { glow })`**. With `glow` a number, the spliced chunk's `  s.emit *= 1.0 - k;\n` (`:84`) is replaced by `  s.emit = mix(s.emit, c.rgb * smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a) * <glow, as a GLSL float>, k);\n`: the wet part (lava, under an orbit map) glows in its own colour. With `glow` null, the text is exactly today's. There is no `SKIN_GLOW` define.
  - **`buildBody(look, { r, small, tier, load, orbit })`**, with `orbit = { map: Promise<map | null> | map | null, glow = false }`:
    - **The painted path is off.** With `orbit` given, `painted` is false whatever the look: no `take` of a colour, normal or cloud map, no `SKIN_CLOUDS`, no `skinMixAt`, no `atmoSkin`. No look `planetLook` makes has a `skin`, but a hand-named one (`'endor'`, `'bespin'`) does (`bodies.js:266`), and both paths at once would race for `uSkinColor` and fade with distance (`:529-533`). A skin's rings (Geonosis's, a skin of rings alone) are a mesh of their own (`:479-498`) and stay as they are.
    - **Defines, all at build time.** `SKIN`, `SKIN_SEAS` and `SKIN_NORMAL`. Nothing is added when the map lands: a define added after the first draw would recompile the program on the main thread, body by body, and `near.js`'s `prepare` (the scene's `sendAndWarm`) never warmed that program. Until the map is in, `uSkinMix` is 0, so `skin()` returns before it reads a texel (`bodySkin.js:74-75`) and the procedural look stands. The surface shader is `surfaceFrag(…, { skin: true, glow: orbit.glow ? ORBIT_SKIN.glow : null })`. (The look's own `CLOUDS`, `ATMO` and flags are as without `orbit`. Every generated body near enough to be built gets the same three defines, so `planetLook`'s few variants a family stay few: each is one program with the skin, not two.)
    - **Uniforms.** `uSkinK = (1, ORBIT_SKIN.normal, 1, ORBIT_SKIN.seas)` and `uSkinC = (1, 0, 0, 0)`. `uSkinColor` and `uSkinNormal` are the blanks until the map lands. Then each is a `DataTexture`:
      - sRGB colour space for the colour, linear for the relief
      - `RepeatWrapping` across, mipmapped, `LinearMipmapLinearFilter`

      A map with no relief keeps the blank normal (128, 128, 255), which decodes to almost no tilt.
    - **Clouds and air are the look's.** `orbit` touches neither: `uCloud`, `uCloudCol`, `uAtmo`, `uAtmoP`, the shell (`bodies.js:470-477`) and `reach` are what the look gives without `orbit`. The clouds are drawn in the surface shader over the skin (`CLOUDS`, `bodyShaders.js:693`), so they add no draw.
    - **The mix.** `uSkinMix` is 0 until the map is in. From then it rises by `dt / ORBIT_SKIN.fade` an `update` to 1, and it never falls with distance: an orbit map has no procedural ground to give way to.
    - It works on a `small` body too (moons).
    - `dispose` frees both textures. A map that lands after `dispose` is dropped: no texture is made for a body that has gone.
    - The body gains `orbitIn() → 0…1`, the mix.
  - **Without `orbit`**, nothing changes: the same defines, uniforms and fragment shader as before, for every look, painted, hand-named or `planetLook`'s.

- [ ] **Step 1: Write the failing tests.**
  - `bodySkin.test.js`:
    - `'lays a baked map as the skin reads it'`. Use a 4 × 2 map whose row 0 is red with alpha 255 and row 1 is blue with alpha 0. `skinBytes` gives row 0 blue with alpha 255 and row 1 red with alpha 0.
    - `skinRelief` reverses the rows the same way, and is null with no relief.
    - `'decodes a relief as the orbit bake writes it'`: `SKIN_FRAG` holds the line `g = -(east * n.x + cross(P, east) * n.y * uSkinK.z) * uSkinK.y;` exactly (`bodySkin.js:90`). Task 2's test copies that line to prove a baked ridge decodes as `+∇h`. This pins the copy to the shader, since that test is on the island and can't import a component.
    - `'reads the map where the bake lays it'`: `SKIN_FRAG` holds the line `  return vec2(atan(P.z, -P.x) / 6.2831853, 1.0 - acos(clamp(P.y, -1.0, 1.0)) / 3.14159265);` exactly (`bodySkin.js:55`). Task 2's `'lays its texels where the skin reads them'` ports that line and checks it against lane 5a's `uvOfDir`, so an east–west mirror or a seam shift between the bake and the skin fails one of the two.
    - `'splices the glow only when asked'`: `withSkin(frag)` equals today's output for the surface shader (the same string as before this task); `withSkin(frag, { glow: 3.5 })` has no `s.emit *= 1.0 - k;` and holds `3.5`.
    - `'lifts an orbit map’s lava over the bloom'`: `ORBIT_SKIN.glow × 0.672 > 1.7`. Both literals are named in a comment: 0.672 is the red, in linear light, every lava planet's bake writes its lava in (lane 5a's `orbitMap.js`, in words: this file is off the island), and 1.7 the universe's bloom threshold (`universe/look.js`, which a galaxy test can't import). Task 2's `orbitMap.test.js` pins the 0.672 on the island, as `ORBIT_MAP_SIZE` is pinned twice.
  - `bodies.test.js`:
    - `'compiles what it did without an orbit map'`. Before any change, record `[mat.defines, sha1(mat.fragmentShader)]` for `'hoth'`, `'mustafar'`, `'moon-grey'` small, a look with `skin` (`'bespin'`, the first in `planetSkins.json`), and `planetLook` entries for a generated forest planet, a lava planet, a rock planet and a rocky moon (rows written out in the test, `lib/space/planetLook.js`'s `planetLook`), into `bodies.fixture.json`. The test asserts they are unchanged.
    - `'wears an orbit map once it lands, fading in, never by distance'`:
      - `buildBody(planetLook(forestRow), { r: 40, orbit: { map: Promise.resolve(map) } })`
      - after `await` and `update(0, cam)`, `orbitIn()` is 0 and `uSkinColor` is a `DataTexture` of the map's size
      - with updates 0.1 s apart (`update` holds its step to 0.1 s, `bodies.js:522`), it is 0.5 ± 0.01 after three and 1 after six
      - a camera at 1.1 radii keeps it at 1
      - `defines` has `SKIN`, `SKIN_SEAS` and `SKIN_NORMAL` straight from `buildBody`, before the map resolves, and the look's own `CLOUDS`. After it resolves, `mat.defines` is the same object, with the same keys.
    - `'leaves the look’s clouds and air as they are'`: for the forest, rock-planet and rocky-moon `planetLook` entries (the moon `small: true`), `buildBody(look, { r: 40, orbit: { map: null } })` and `buildBody(look, { r: 40 })` have the same `group.children.length`, the same `reach`, the same `ATMO` and `CLOUDS` defines (or their absence) and the same `uCloud`, `uCloudCol`, `uAtmo` and `uAtmoP` values. The rock planet's and the moon's have no shell and `reach` 40.
    - `'leaves a painted look’s skin alone under an orbit map'`: `buildBody('endor', { r: 40, tier: 'mid', load, orbit })` with a counting `load` calls it 0 times, `defines` has no `SKIN_CLOUDS`, and `orbitIn()` is 1 at 1.1 radii once the map is in and six updates have run. `'kamino'` and `'bespin'` the same: 0 calls (neither skin has rings; a skin's rings, Geonosis's, would still load, as a mesh of their own).
    - `'stays procedural for a map that never comes, and frees what it made'`: `map: Promise.resolve(null)` keeps `orbitIn()` 0. `dispose()` disposes each texture made (spy).
    - `'makes nothing for a map that lands after it has gone'`: with a promise resolved after `dispose()`, no `DataTexture` is made (spy on its constructor) and `uSkinColor` stays the blank. A body let go of mid-bake (its system out of reach, the page gone) leaves nothing behind.
    - `'lets lava glow'`: `glow: true` gives a fragment holding `ORBIT_SKIN.glow`'s value and no `s.emit *= 1.0 - k;`. `glow: false` gives the fragment `withSkin` makes with no glow.
    - `'takes a moon'`: `small: true` with `orbit` still defines `SKIN`.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/galaxy/bodySkin.test.js src/components/galaxy/bodies.test.js`
Expected: FAIL. The fixture test passes on the unchanged code: write the fixture first, then the rest. `skinBytes` and `orbit` don't exist.
- [ ] **Step 3: Implement.** The `orbit` path reuses `take`'s structure, with the textures made from the map, not loaded. The option's comment in `bodies.js` and `skinBytes`' in `bodySkin.js` call the map "the planet flight's baked orbit map", in words: both files are off the island, and a path such as `land/flight` in a comment is a reference (Global Constraints, the island).
- [ ] **Step 4: Run them to see them pass.**
Run: `npx vitest run src/components/galaxy src/components/expanse/scene`
Expected: PASS, the galaxy's tests unchanged, the fixture included, and lane 2's `near.test.js` and `planetLook.test.js` unchanged (nothing builds with `orbit` yet).
- [ ] **Step 5: Commit.** `git commit -m "A body can wear a baked orbit map and its relief, fading in, its lava glowing"`

### Task 4: The flight's face for the universe

**What main has changed under this task.**
- The rows: Task 1 is done on main, but `rowOf` and `systemRowOf` are private in `expanse/flight/planets.js`, and the face can't import that file: its `EXPANSE` makes up to five sectors with `makeSector` at import, on the universe's main thread. So this task moves the three row functions into a light `rows.js` (Task 1's file, folded in here).
- The look: `planetLook` gives every generated planet its own clouds and air from the same variety (`790da339e`), so `orbit(of)` lends only the map and the lava's glow. A giant gets no map: its bands, turbulence and storm are what the owner chose from a sample on 2026-11-20, and there's no ground under its clouds for a map to match.
- The spot's query is a light `spot.js` here, not the start of `arrival.js`: Task 10's `arrival.js` charts a spec (`generated.js`'s `chartedAt`, `orbitMap.js`'s `PLANE_WINDOW`), which would carry the field and FastNoiseLite into the universe's chunk.
- `varietyOf` is `lib/space/variety.js`'s, and `familyOf` and `SEEDED_EXPANSE` are `lib/space/worldTables.js`'s (both moved there by `790da339e`; the flight's `lib/land/flight/variety.js` and `planetTables.js` re-export them). The face reads them where they are, off the island.

**Files:**
- Create: `src/components/expanse/flight/rows.js`, `rows.test.js` (on the island, in its folder)
  - `rowOf`, `systemRowOf` and `moonRowOf` move here from `planets.js` (`:28-48`) unchanged. `planets.js` imports them and re-exports `moonRowOf` (`export { moonRowOf } from './rows';`), so `planets.test.js`'s import reads it where it did. `rowOf` and `systemRowOf` are exported from `rows.js` new.
  - `rows.js` imports nothing.
- Create: `src/components/expanse/shared/flight.js`, `src/components/expanse/shared/flight.test.js`
- Create: `src/lib/land/flight/spot.js`, `src/lib/land/flight/spot.test.js` (the spot's query; it imports nothing)
- Modify: `scripts/lib/flight-island.mjs`
  - `ISLAND.files` gains `'src/components/expanse/shared/flight.js'` and `'src/components/expanse/shared/flight.test.js'`. The test imports `lib/land/flight/*` and matches routes with `/^\/fly\/…/`, so off the island it would be `unmarked` and `outsideImports` and be left failing after a removal.
  - `NAMES` gains `/expanse\/shared\/flight\b/`. `ISLAND_PATH` doesn't (Global Constraints, the island).
  - the header's comment says why: the universe's one way in
- Modify: `scripts/lib/flight-island.test.mjs`. Add `'takes a row that imports the flight’s face as a reference'`: a fake tree with a universe file importing `'../../expanse/shared/flight'`, unmarked, is reported `unmarked`, and marked it is clean, with no `outsideImports` row.

**Interfaces:**
- Consumes:
  - `rows.js`'s `rowOf`, `systemRowOf`, `moonRowOf`
  - Task 2's `createOrbitMaps(…).forRow` (and `orbitMaps.js` reaching only `orbitMapSize.js`)
  - `lib/space/variety.js`'s `varietyOf(row)`; `lib/space/worldTables.js`'s `familyOf`; lane 5a's `latLonOfDir`, `frameAt` (`lib/land/flight/sphere.js`, which imports nothing)
  - Task 0's `parseSpaceId`
- Produces, in `rows.js` (pure):
  - `systemRowOf(s) → { faction, traffic, hazard }`, `rowOf(planet, system) → Row` and `moonRowOf(planet, systemRow, k) → Row | null`, as `planets.js` has them on main. A **Row** is one of:
    - a planet's, `{ id (lower-case canonical), name, type, seed: string, radius, moons, rings, system: { faction, traffic, hazard } }`
    - a moon's, `{ id, name, type: 'rocky' | 'icy', seed: string, radius, system, parent }`. The `radius` is the generator's moon's (lane 5a's `moonRowOf` copies `m.radius`); lane 5a's `groundRadius` ignores it on a row with a `parent`, so every moon's ground is 15 km.
- Produces, in `spot.js` (pure):
  - `spotQuery({ lat, lon, bearing }) → string`: `at=<lat>,<lon>,<bearing>`. Degrees, four decimals; the bearing is clockwise from north, 0…360.
  - `readSpot(search) → { lat, lon, bearing } | null`. It reads `?at=…` out of a `location.search`.
    - The latitude must be within −90…90 and the longitude within −180…180.
    - The bearing defaults to 0 and is wrapped into 0…360.
    - Anything else gives null.
- Produces, in `flight.js`: **`createFlightLink({ workers, tier = 'mid', maps = workers ? createOrbitMaps({ workers }) : null }) → link`**. With no `workers` (Node) there are no maps. The scene passes `ctx.rt?.workers ?? null`, as it does for lane 3's places. The link's methods:
  - **`rowFor(of) → Row | null`.** `of` is a build's context from lane 2's `near.js` (Task 5): `{ id, row, system, planet? }`, the generator's own rows (`near.js`'s `p`, `m` and `s`: the sector's rows through `addBodies`, which keep `faction`, `traffic` and `hazard`).
    - A planet is `rowOf(of.row, of.system)`.
    - A moon (with `of.planet`) is `moonRowOf(of.planet, systemRowOf(of.system), parseSpaceId(of.id).moon)`.
    - Memoised by id (the last 128).
  - **`landable(of) → boolean`**: true for a moon, and for a planet whose `familyOf(type)` isn't `gas` or `ringed`. (Lane 3's place card says the same, `places/cards.js`'s `land: !GIANTS.has(row.type)`.)
  - **`orbit(of) → { map, glow } | null`.** Null with no `maps`, with no row, or for a giant (`!landable(of)`).
    - `map` is `maps.forRow(row, tier)`. The seeded thirteen's is lane 5a's window of their plane (spec E: the mismatch at its edges is accepted).
    - `glow` is `varietyOf(row).water?.kind === 'lava'`.
    - None of it samples a field: `varietyOf` is draws from the row's seed.
  - **`cover(of) → '#rrggbb'`**: `varietyOf(row).sky.cloudColour`, for every row, the seeded thirteen's included. It is the colour of the clouds `planetLook` gives the planet from orbit (`planetLook.js`'s `cloud(…)`), so the entry's cloud is the one you dove through. (The October plan's `'#e9eef4'` for a seeded row was its old fixed look's.)
  - **`route(of, { dir, track }) → { to, state }`.**
    - `dir` (the spot) and `track` (the way it was heading there) are unit vectors in the body's own frame.
    - `to` is `` `/fly/${row.id}?${spotQuery({ lat, lon, bearing })}` ``, with `[lat, lon] = latLonOfDir(dir)`. The bearing is `atan2(track·east, track·north)` in degrees, from `frameAt(dir)`.
    - `state` is `{ from: 'universe', row, cover: cover(of) }`, plain data. (`from: 'universe'` is what `Universe.jsx`'s `FROM_MAP` already sends every world.)
  - **`dispose()`** closes `maps`.

- [ ] **Step 1: Write the failing tests.**
  - `rows.test.js`: `'makes a planet’s and a moon’s row as expanseRow does'`: for a planet and a moon of `fullSector(UNIVERSE, 1, 0, 0)`, `rowOf(p, s)` equals `expanseRow(p.id)` and `moonRowOf(p, systemRowOf(s), 0)` equals `expanseRow(p.moonList[0].id)`. `planets.test.js` passes unchanged.
  - `spot.test.js`:
    - `'writes and reads a spot'`: a round trip at five spots to 1e−4°.
    - `'reads nothing from junk'`: `''`, `'?at=abc'`, `'?at=120,0'`, `'?at=0,200,0'`, `'?at=1,2'` with the bearing 0, `'?x=1'`. Only `'?at=1,2'` reads, as `{ lat: 1, lon: 2, bearing: 0 }`.
    - `'wraps the bearing'`: `-90` reads as 270.
  - `flight.test.js` (with lane 2's `fullSector` for `E:1,0` and lane 5a's fake pool from `orbitMaps.test.js`):
    - `'makes one row for a planet and a moon'`: `rowFor({ id: p.id, row: p, system: s })` equals `expanseRow(p.id)`. The moon's, `rowFor({ id: m.id, row: m, system: s, planet: p })`, equals `expanseRow(m.id)`.
    - `'lands on rock and moons, never on a giant'`: over `E:1,0`'s first 200 planets, `landable` is `!['gas', 'ringed'].includes(type)`. Every moon is landable.
    - `'bakes a landable body’s map, and never a giant’s'`:
      - a generated rock planet's `orbit(of)` is `{ map, glow: false }`, and its `map` resolves the fake pool's answer for `{ key: `${row.id}:256x128`, row }`
      - a lava planet's has `glow: true`
      - a gas giant's and a ringed one's are null, and ask the pool nothing
      - `e:1,0:0:1`'s (seeded) has a map
      - with no workers, `orbit` is null
    - `'covers the dive in the clouds the planet wears'`: `cover(of)` is `planetLook(planetRowOf(p)).clouds?.color ?? varietyOf(row).sky.cloudColour` for twenty planets, the seeded thirteen's among them.
    - `'writes the route to the spot it was given'`:
      - `route(of, { dir: dirOfLatLon(12.5, -40), track: <east at that spot> })` has `to` matching `/^\/fly\/e:1,0:\d+:\d+\?at=12\.5000,-40\.0000,90\.0000$/`
      - its `state.row` is `rowFor(of)`, and `JSON.parse(JSON.stringify(state))` equals `state`
    - `'never makes a spec on the calling thread'`: `vi.mock` lane 5a's `planetSpec.js` with its own exports and a counting `planetSpecOf`. `orbit`, `landable`, `cover` and `route` for ten planets call it 0 times.
    - `'stays light'`: walk the static imports of `flight.js` (as `universe/places/weight.test.js` walks the nav's). None reaches `expanse/flight/planets.js`, `expanse/gen/sector.js`, or `lib/land/flight/{orbitMap,generated,planetSpec,planetTables,sphereField,fnl,field}.js`, nor `fastnoise-lite`.
  - `scripts/lib/flight-island.test.mjs`'s new test.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/expanse/flight/rows.test.js src/lib/land/flight/spot.test.js src/components/expanse/shared/flight.test.js scripts/lib/flight-island.test.mjs`
Expected: FAIL. The modules don't exist, and the island lib doesn't know the face.
- [ ] **Step 3: Implement.** The face's header says what it is: the flight's one way into the universe, on the island, so the flight goes whole.
- [ ] **Step 4: Run them, and the island.**
Run: `npx vitest run src/lib/land/flight src/components/expanse scripts/lib/flight-island.test.mjs scripts/flight-island.test.mjs && node scripts/flight-island.mjs --check`
Expected: PASS, `planets.test.js`, `the roster` and `'makes the rows the fixture holds'` included. Then `ok` with 6 more files on the island (`rows.js` and its test, the face and its test, `spot.js` and its test) and the same marked rows as before the task.
- [ ] **Step 5: Commit.** `git commit -m "The flight lends the universe one light face: a planet's row, its orbit map, whether it lands and the way down"`

### Task 5: Generated planets and moons wear their orbit maps

**What main has changed under this task.** `near.js` builds each planet as `build(planetLook(planetRowOf(p)), { r: p.radius, tier })` and each moon as `build(planetLook(moonRowOf(m, p)), { r: m.radius, small: true, tier })` (`790da339e`; `TYPE_LOOK` is kept only for anything that names a type's old look). `createExpanse` makes `createNear(root, { budget, tier, prepare })` (`expanse.js:103`). The scene's `createExpanse(map, { … })` call is many lines now (`scene.js:783-797`, lane 4a's `drawers` first), and it takes no `reduced`. `diveAt`, `SHIP_NAMES`, the debug hooks and `dispose()` are where the scene's lines below say. No lane committed its endless baselines (Step 1).

**Files:**
- Create: `src/components/universe/landing/sceneLanding.js`, `src/components/universe/landing/sceneLanding.test.js`
- Modify (lane 2's): `src/components/expanse/scene/near.js`, `near.test.js`
  - `createNear`'s options gain `dress = null`. Near the top: `const make = dress ? (look, o) => dress(look, o, build) : build;`. `build` keeps its default, `buildBody`, so `near.js`'s own import stays the one import of `galaxy/bodies` on this path.
  - its planet build, `build(look, { r: p.radius, tier })` (`look = planetLook(planetRowOf(p))`), becomes `make(look, { r: p.radius, tier, of: { id: p.id, row: p, system: s } })`
  - its moon build, `build(planetLook(moonRowOf(m, p)), { r: m.radius, small: true, tier })`, becomes `make(…, { r: m.radius, small: true, tier, of: { id: m.id, row: m, system: s, planet: p } })`
  - find them by `planetLook(`. (`near.js`'s `moonRowOf` is `planetLook.js`'s, the look's row; the face's is the flight's, the route's. They are two functions of one name in two files; neither file imports the other's.)
- Modify (lane 2's): `src/components/expanse/scene/expanse.js`. `createExpanse`'s options gain `dress = null`, handed to `createNear(root, { budget, tier, prepare, dress })` (`:103`), and its header's signature line names it.
- Modify: `src/components/universe/scene.js`, in place:
  - `import { createSceneLanding } from './landing/sceneLanding';` (+1)
  - after `createExpanse(…)` (`:783-797`), before lane 3's `createScenePlaces` (`:798`), one line (+1):

    ```js
    const landing = createSceneLanding({ map, workers: ctx.rt?.workers ?? null, tier, small, reduced, ship: () => state.ship, setShip: (s) => (state.ship = s), busy: () => onFoot() || Boolean(state.crash), dropAuto: () => dropAuto(), invalidate: () => ctx.invalidate() });
    ```

    `map` (`:502`), `tier` (`:654`), `small` (`:655`), `reduced` (`:489`) and `ctx` are declared above `:783` and never reassigned. `state` (`:1337`), `onFoot` (`:993`) and `dropAuto` (lane 3's `createTrips`, `:1940`) are declared below, so they go in as thunks.
  - `createExpanse`'s options gain `dress: (look, o, build) => landing.dress(look, o, build),` on its `prepare: (o) => sendAndWarm(o),` line (`:792`) (0). It's a thunk, because `landing` is made after it.
  - `diveAt` and its comment (`:5926-5939`, 14 lines), with the blank line above them (`:5925`), move into `sceneLanding` as `debug.diveAt`, unchanged for the fandom planets (−15). `:5924`'s `});` closes the warm-up above and stays. In `__universeDebug` (`:6003`), `diveAt,` becomes `diveAt: landing.debug.diveAt, landing: landing.debug,` (0).
  - `SHIP_NAMES` (`:306`) moves to `words.js` as an export, and the scene imports it on its `./words` import line (−1, 0). It is still read at `:4831` and `:4893`.
  - In the scene's `dispose()` (`:6435` on), `landing.dispose();` on the line after `expanse.dispose();` (`:6499`) (+1). The scene frees each subsystem by name; `disposeTree(scene)` (`:6517`) would sweep the landing's meshes, but not the link's orbit maps or their asks to the workers, which outlive a remount on every round trip. It comes after `expanse.dispose()`, whose bodies drop out of the registry as they go, and before `disposeTree(scene)`, so the show is freed by its owner.
  - **The count:** +3, −16.
- Modify: `scripts/universe-check.mjs`. After the pose's near maps (`:190-191`), it waits for the orbit maps the same way: `(window.__universeDebug.landing?.pending?.() ?? 0) === 0`, polling 250 ms, giving up after 120 s with a warning printed.
- Modify: `scripts/lib/flight-island.mjs`. `ISLAND.rows` gains `'src/components/universe/landing/sceneLanding.js'`.
- Modify: `src/lib/words.test.js`. `FILES` gains `...list('components/universe/landing/', /\.js$/)`.

**Interfaces:**
- Consumes:
  - Task 3's `orbit` option, through the build `dress` is handed (near's `buildBody`)
  - Task 4's `createFlightLink`
  - lane 2's `createNear` build contract (`build = buildBody`, the look a `planetLook` entry) and its planet and moon rows
  - `entry.js`'s `LANDABLE`, `airTop`
  - `ship.js`'s `headingTo`, `SHIP`
- Produces: **`createSceneLanding(deps) → landing`**, the first half. Task 11 adds the rest.
  - **`deps`**: `{ map, workers, tier, small, reduced, ship, setShip, busy, dropAuto, invalidate, link = undefined }`. `link` undefined means the flight's. Tests pass a fake, or null for "no flight". There is no build among them, and `sceneLanding.js` imports nothing of `galaxy/`: a `universe → galaxy/bodies` import would be a new "worlds are islands" break.
  - **The import** of the face and the one line that makes the link are each marked `// planet flight`:

    ```js
    import { createFlightLink } from '../../expanse/shared/flight'; // planet flight
    …
    if (link === undefined) link = createFlightLink({ workers, tier }); // planet flight
    ```

    With them gone, `link` stays undefined and is read as none.
  - **`dress(look, opts, build) → body`.** `build` is the build the caller would have used. It is `build(look, { ...opts, orbit: opts.of && link ? link.orbit(opts.of) : undefined })`.
    - It keeps every built body that has an `of` in a registry by id, `{ id, of, body }`, with a link or without one (a giant turns you back with the flight gone, Task 11).
    - It wraps the body's `dispose` to drop it from the registry.
    - It counts the body's map as pending until its promise settles.
  - **`bodies() → [{ id, of, body }]`**, the registry.
  - **`pending() → number`**, the maps still baking.
  - **`debug`**: `{ diveAt(id, speed = SHIP.cruise, from = [1, 0, 0]), pending }`. `diveAt` is today's (`scene.js:5926-5939`), word for word, reading the ship through `ship()` and writing it through `setShip`.
  - **`dispose()`**: `link?.dispose()` (its maps, their cache and their asks in flight), and the registry cleared. Task 11 adds the show. Called by the scene's `dispose()`.
  - The header comment says what the file is in words ("the scene's landings: … and the hand-off to the planet flight's page"), with no path or route of the flight's (Global Constraints, the island).

- [ ] **Step 1: Take the before shots on the branch as it is.**
  - Run `node scripts/universe-check.mjs --quality mid --frames 3 --poses expanse-system,expanse-station --out lab/universe/before-5b/mid`, in the background, waiting on its exit (2 to 4 minutes a pose). Both poses are on main (`poses.js`'s `ENDLESS_POSES`: lane 2's and lane 3's).
  - Copy its JSON, and its shots as JPEG 80 under 1 MB, into `docs/superpowers/evidence/endless-universe-lane-5b/before-5b/` (`lab/universe/*` is ignored: Global Constraints).
  - **The endless baselines Task 16 measures against.** No lane committed them: lane 3's README gives its numbers in prose, lane 4a's evidence is "data and text only", no checkout has `lab/universe/endless/`, and lane 4a's `at-gargantuan` and `in-field` poses were never made (its notes, "Not done from the plan"). So record `mid` now, at the four `ENDLESS_POSES` (`old-rim`, `above-core`, `expanse-system`, `expanse-station`), in one run: `--quality mid --frames 3 --poses old-rim,above-core,expanse-system,expanse-station --out lab/universe/before-5b/endless-mid`. Copy it to `docs/superpowers/evidence/endless-universe-lane-5b/before-5b/endless-mid.json`, and say in the README that Task 16 compares `mid` and records `high` and `low` as new. (If a later lane has committed a copy by the time this task runs, take that instead and name its source.)
  - Commit nothing yet: Step 7 commits these with the task.
- [ ] **Step 2: Write the failing tests** in `sceneLanding.test.js` (Node, three). Use a fake `build` returning `{ group: new THREE.Group(), radius: r, dispose: vi.fn() }`, handed to `dress` as its third argument, and a fake link whose `orbit` returns `{ map: Promise.resolve(MAP), glow: false }`.
  - `'dresses a generated planet and a moon in their orbit maps, and nothing else'`:
    - `dress('moon-dust', { r: 30, of }, build)` calls `build` once, with `orbit` from `link.orbit(of)` and the rest of the options as given
    - `dress('hoth', { r: 4, small: true }, build)` with no `of` passes none
    - with `link: null`, none at all, and the body is still in the registry
  - `'builds with the build it is handed'`: two different fake builds are each called by their own `dress` call, and `sceneLanding.js`'s source has no `galaxy/` import (read as text).
  - `'keeps a registry of what it built, and lets go on dispose'`: two builds give `bodies()` two entries. Disposing one leaves one.
  - `'lets everything go when the scene does'`: `dispose()` calls the fake link's `dispose` once and leaves `bodies()` empty. Task 11 extends it to the show.
  - `'says how many maps are still baking'`: `pending()` is 1 until the map's promise settles, then 0. A promise that rejects settles too.
  - `'still puts the ship outside a fandom planet’s air for a script'`: `debug.diveAt('marvel')` writes a ship at `airTop(p) + 0.6` from `p.at`, heading at it. It refuses while `busy()`.
  - In lane 2's `near.test.js`, `'dresses each body through dress, with its of'`: with its `fakeBuild` and a fake `dress` that records `(look, opts, build)` and calls `build`, each planet goes through `dress` with `of: { id, row, system }` and its `planetLook` look, each moon with `planet` too, and the third argument is the `build` given. Without `dress`, `build` is called directly, as lane 2's tests have it (they pass unchanged, `planetLook.test.js` included).
  - In lane 2's `expanse.test.js`, `'hands dress to the near systems'`: a `dress` given to `createExpanse` is the one `createNear` calls.
- [ ] **Step 3: Run them to see them fail.**
Run: `npx vitest run src/components/universe/landing src/components/expanse/scene/near.test.js`
Expected: FAIL, `./sceneLanding` not found, and `near.js` and `createExpanse` take no `dress`.
- [ ] **Step 4: Implement, wire, and count `scene.js`'s lines.**
- [ ] **Step 5: Run the tests, the island and the boundaries.**
Run: `npm test && node scripts/flight-island.mjs --check && node scripts/health.mjs --only boundary-breaks,cycles`
Expected: PASS, then `ok` with the same files on the island and 2 more marked rows (`sceneLanding.js`'s import and link line). `sceneLanding.test.js` names nothing of the flight, so it needs no mark. `boundary-breaks` and `cycles` are as before the task.
- [ ] **Step 6: Check it in the browser.**
  - Run `node scripts/universe-check.mjs --quality mid --frames 3 --poses expanse-system,expanse-station --out lab/universe/after-5b/mid`, in the background.
  - Expected:
    - calls and triangles equal to Step 1's at both poses: a skin is a define, not a draw, and `orbit` touches no air or clouds (Task 3). Traffic and hunters move a pose's calls by 2 to 16 between runs (lane 3's notes): where they differ, compare three runs a side and the `--draws` lists without those ships, as lane 3 did.
    - the planets in view wear their maps; a gas giant keeps its `planetLook` bands
    - no console errors
  - Copy its JSON and shots into the evidence folder's `after-5b/`, and put the pair side by side in the README, with the numbers. The planets' look changes on purpose, from the look the owner chose on 2026-11-20 to the map of their own ground: the pair goes in front of the owner (finding 46).
  - With the dev server up on 5192 (Global Constraints), `BASE=http://localhost:5192 node scripts/entry-check.mjs` passes (the moved `diveAt`).
- [ ] **Step 7: Commit**, with `git add docs/superpowers/evidence/endless-universe-lane-5b` and the task's files, never `lab/universe/`. `git commit -m "Generated planets and moons wear the maps baked from their ground, from orbit"`. The body has `scene.js`'s count and the poses' numbers.

---

## PR 5b.2: The flight's ground

### Task 6: A biome's tint, the same on the ground and from orbit

Lane 5a's finding 1: biomes show from orbit only through their heights, because the ground shader colours by height and slope. This task gives each biome a tint from the planet's own palette, as one pure rule that both the ground and the orbit map read. (Still so on main: HANDOFF-universe's "Generated planets, what's left". Lane 5a's field, bake and tables are as this task cites them; `ROUND_ROUGH`'s ids are the table's below, family by family. The round bake hands `groundColour` the whole sample, `groundColour(spec, s)` in `orbitMap.js`'s `sphereOf`, so the tint joins it there.)

**Files:**
- Create: `src/lib/land/flight/biomeTint.js`, `src/lib/land/flight/biomeTint.test.js`
- Modify (lane 5a's): `src/lib/land/flight/field.js`. The round branch's field (`roundField`, `:35-39`) gains `tintAt(x, z)`.
- Modify (lane 5a's): `src/lib/land/flight/orbitMap.js`
  - `groundColour(spec, { h, slope, tint = null })`
  - the round bake passes `tint`
- Test: `src/lib/land/flight/orbitMap.test.js`, `src/lib/land/flight/field.test.js`

**Interfaces:**
- Consumes: lane 5a's `roundBiomes`, `ROUND_ROUGH` (its ids; `planetTables.js:641-652`), `weightsAt` (`biomes.js`), `sphereField(spec).climateAt`, `chartOf`, and the variety palette's slots (`low`, `high`, `rock`, `accent`, `deep`: `spec.palette` is `varietyOf(row).palette`, `generated.js`).
- Produces:
  - **`BIOME_TINT[family][biomeId] → [slot, k]`**: which of the planet's palette colours the biome leans toward, and how far (my call; the table's coverage is the test).
    - ice: plains `['high', 0]`, shelf `['deep', 0.35]`, range `['rock', 0.25]`, glacier `['accent', 0.3]`, valley `['low', 0.3]`
    - desert: jundland `['rock', 0.3]`, dunesea `['high', 0.3]`, plateau `['accent', 0.3]`, chott `['deep', 0.35]`, wastes `['low', 0.2]`
    - forest: redwoods `['deep', 0.4]`, savannah `['accent', 0.35]`, range `['rock', 0.3]`, lakes `['low', 0.3]`, desert `['high', 0.4]`
    - lava: fields `['low', 0]`, volcanoes `['rock', 0.3]`, ash `['deep', 0.4]`, glass `['accent', 0.35]`
    - ocean: islands `['high', 0.2]`, volcano `['rock', 0.35]`, reef `['accent', 0.4]`, deep `['deep', 0.3]`
    - rock: plains `['low', 0]`, mesas `['accent', 0.3]`, badlands `['rock', 0.35]`, craters `['deep', 0.3]`
  - **`biomeTints(spec) → [[r, g, b, k] …] | null`**, one per `spec.biomes` index, from `spec.palette`. The colours are sRGB bytes and `k` is 0…1. It is null for a spec with no `round`.
  - **`tintAt(spec, dir) → [r, g, b, k]`**: `Σ w_b × tints[b]`, where `w = weightsAt(spec.biomes, ...sphereField(spec).climateAt(dir))` normalised. The colour is mixed in linear light and stored back as sRGB bytes. It is `[0, 0, 0, 0]` for a plane spec. It keeps each spec's `sphereField` and tints in a `WeakMap`, so a leaf's thousand vertices build them once.
  - **`planetField(spec).tintAt(x, z)`**, for a round spec: `tintAt(spec, chart.toDir(x, z))`. A plane spec's field has none, so it is `undefined`.
  - **`groundColour(spec, { h, slope, tint })`**: right after `mix(low, high, smoothstep(hLow, hHigh, h))`, `c = mix(c, linear(tint.rgb), tint.k)`. Everything after is as lane 5a has it. With no `tint`, it is exactly lane 5a's.
  - **The round bake** passes `tint: tintAt(spec, dir)` at each texel.

- [ ] **Step 1: Write the failing tests.**
  - `biomeTint.test.js`:
    - `'has a tint for every biome a round planet has'`: for each family of `roundBiomes`, every id has a `BIOME_TINT` row, and every slot is one of the five.
    - `'tints only round planets'`: `biomeTints(planetSpecOf('hoth'))` is null, and `tintAt` of a plane spec is `[0, 0, 0, 0]`.
    - `'blends between biomes without a seam'`: over `randomDirs(500, 2)` on `roundSpec({ type: 'forest', kind: 'continents' })`, two points 4 m apart differ by at most 2 in any byte.
    - `'shows the biomes apart'`: for ten generated forest specs, the tints of the two most common biomes on a 64 × 32 grid differ by at least 12 in some byte.
  - `orbitMap.test.js`:
    - lane 5a's `'shows what the ground shows'` passes `tint: g.tintAt(0, 0)` to `groundColour` and still matches to the byte
    - `'tints nothing on the fifty'`: every texel of the 50's bakes at 16 × 8 is unchanged from a fixture recorded before this task
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/lib/land/flight/biomeTint.test.js src/lib/land/flight/orbitMap.test.js src/lib/land/flight/field.test.js`
Expected: FAIL. Record the fifty's fixture on unchanged code first.
- [ ] **Step 3: Implement.** If `'shows the biomes apart'` fails, raise that family's `k` values, never the threshold.
- [ ] **Step 4: Time the bake again, with the tints.** Each texel now also works out a `climateAt` and the biome weights. Run Task 2 Step 3's timing as it was (a 256 × 128 bake of the same rocky round planet in Node, five times) and write the median beside Task 2's in the README under "The bake".
  - Expected: no more than 1.5 times Task 2's median.
  - Over that, keep the texel's climate from the sample the bake already takes (lane 5a's `sample` reads it on the same direction), and time again. Over 1,000 ms in all is finding 5.
- [ ] **Step 5: Run them, the lock and the island.**
Run: `npx vitest run src/lib/land/flight && node scripts/flight-island.mjs --check`
Expected: PASS, `the roster` included. Then `ok` with 2 more files on the island (`biomeTint.js` and its test) and the same marked rows.
- [ ] **Step 6: Commit.** `git commit -m "Each biome of a generated planet takes a tint from its palette, on the ground and from orbit alike"`. The body has both bake times.

### Task 7: The flight's ground wears the tints

**Files:**
- Modify: `src/lib/land/flight/leafMesh.js`
  - `makeLeaf` (`:44` on) returns `tints`
  - its header's signature line gains it
- Modify: `src/components/expanse/flight/terrain.worker.js` (`:28-29`). `tints.buffer` joins the transfer list when it's there.
- Modify: `src/components/expanse/flight/ground.js`
  - the leaf's geometry gains `aTint` (`Uint8BufferAttribute(tints, 4, true)`) when the leaf has tints
  - `groundMaterial(spec, tier)` (`:42-46`) passes `biome: Boolean(spec.round)`
  - a round spec's code-built `trunk` colour (`:281`) is `spec.palette.accent`. It stays `spec.palette.high` for the rest, so the trees aren't the ground's own colour.
- Modify: `src/lib/three/groundLook.js`. `groundMaterial(site, { small, map, splat, half, biome = false })`.
  - `biome` sets `defines.BIOME`. Every spliced line below is added in JS **only when `biome` is true**, so without it the patched shaders are byte for byte today's (the fixture test).
  - The vertex patch (`groundLook.js:134-136`) splices two places:
    - its `#include <common>` replace gains `\nattribute vec4 aTint;\nvarying vec4 vTint;` after `varying vec3 vGroundN;`
    - its `#include <project_vertex>` replace gains `\nvTint = aTint;` after the `vGroundN = …;` line, so the varying is written in the vertex shader's `main`, not only declared
  - The fragment patch's `#include <common>` replace (`:138-140`) gains `\nvarying vec4 vTint;`. Right after `vec3 c = mix(uLow, uHigh, …);` it gets `c = mix(c, sRGBTransferEOTF(vec4(vTint.rgb, 1.0)).rgb, vTint.a);`. `sRGBTransferEOTF` is three's own decode (`colorspace_pars_fragment`, in every program's prefix; checked in the installed three).
  - The cache key gains `:biome`.
- Test: `src/lib/land/flight/leafMesh.test.js`, `src/lib/three/groundLook.test.js` (new, unless it exists), `src/components/expanse/flight/ground.test.js`, `src/components/expanse/flight/mapWorker.test.js`

**Interfaces:**
- Consumes: Task 6's `planetField(spec).tintAt(x, z)`.
- Produces:
  - `makeLeaf(spec, leaf, opts) → { …, tints: Uint8Array | null }`. It is `null` for a plane spec. Otherwise it holds 4 bytes a vertex, the grid's from `field.tintAt` at each vertex, and each skirt vertex its edge vertex's.
  - `groundMaterial(site, { biome })`, as above.

- [ ] **Step 1: Take the before shots on the branch as it is.**
  - Run `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --quality mid --routes /fly/hoth,/fly/<id>`.
  - `<id>` is the first entry of `lab/planets/contact/index.json` (lane 5a's sheet; run `node scripts/planet-contact-sheet.mjs` if it isn't there) whose type is forest or ocean.
  - Run `FLY=hoth node scripts/perf-probe.mjs fly` and `FLY=<id> …`, and keep the calls and triangles.
- [ ] **Step 2: Write the failing tests.**
  - `leafMesh.test.js`:
    - `'carries the biome’s tint on a round planet, none on a plane'`: a leaf of `roundSpec()` has `tints.length === (n·n + 4n − 4) × 4`. A grid vertex's 4 bytes equal `field.tintAt` there, and a skirt vertex's equal its edge vertex's. Hoth's leaf has `tints: null`.
  - `groundLook.test.js`:
    - `'compiles the galaxy’s ground as it did'`:
      - Put each of `{}`, `{ map }` and `{ splat: true }` through `onBeforeCompile` with a stub shader, `{ vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} }`.
      - Each of `customProgramCacheKey()`, and `sha1` of the patched vertex and fragment, equals a fixture recorded before this task.
    - `'adds the tint only when asked'`: `biome: true` has `defines.BIOME`, a key ending `:biome`, `attribute vec4 aTint;` in the vertex stage, `vTint` declared in both stages, and `vTint = aTint;` in the vertex stage after `void main()`. With `biome: false` none of these is in either stage.
  - `ground.test.js`:
    - `'tints a generated planet’s ground and no roster planet’s'`: a leaf built for a round spec has an `aTint` attribute and the material defines `BIOME`. Hoth's has neither.
    - `'dresses a generated planet’s trees in its accent'`
  - `mapWorker.test.js`: `'hands the tints over'`. A round spec's leaf answer lists `tints.buffer` in its transfer.
- [ ] **Step 3: Run them to see them fail.**
Run: `npx vitest run src/lib/land/flight/leafMesh.test.js src/lib/three/groundLook.test.js src/components/expanse/flight`
Expected: FAIL. Record the `groundLook` fixture on unchanged code first.
- [ ] **Step 4: Implement, and time a leaf.** Before the change, time `makeLeaf(roundSpec(), leaf, { n: 33, field, tier: 'mid' })` for one leaf in Node, the median of five (a fresh `planetField` each, so no cache is warm). Time it again after: each of its about 1,200 vertices now also works out a `tintAt` (a `climateAt` and the biome weights).
  - Expected: no more than 1.5 times the before. Both go in the README under "A leaf".
  - Over that, make `tintAt` read the climate at the same direction `heightAt` already reads, and time again.
- [ ] **Step 5: Run them, the lock and the island.**
Run: `npx vitest run src/lib src/components/expanse src/components/galaxy && node scripts/flight-island.mjs --check`
Expected: PASS. Then `ok` with the same files and marked rows: `src/lib/three/groundLook.test.js` is off the island and names nothing of the flight (its stub shader is three's own).
- [ ] **Step 6: Take the after shots and compare.**
  - Run the same smoke and probes as Step 1.
  - `/fly/hoth`: the same calls and triangles. Its picture can't move: Step 2's pinned shader text is the proof, since the flight never holds still for a byte-for-byte shot. Its shot goes beside the before for the eye.
  - `/fly/<id>`: its biomes read as patches of colour, with the same calls and triangles.
  - The pair goes in the README.
- [ ] **Step 7: Commit.** `git commit -m "A generated planet's flight ground is coloured by its biomes; the fifty and the galaxy's ground are as they were"`

### Task 8: Weather, and clouds in a generated planet's sky

Still to do on main: the flight draws no standing weather and no sky clouds (HANDOFF-universe, lane 5a's "what's left"). The flight's events still read weather by type (`eventTables.js`'s `weatherOf`, `:225`), not `spec.weather`; that stays lane 5a's left. So an event's fall can play over the standing weather, its own draw as today, and the standing weather goes on under it.

**Files:**
- Create: `src/components/expanse/flight/weather.js`, `src/components/expanse/flight/weather.test.js`
- Modify: `src/components/expanse/flight/eventPlays.js`. `FALL` (`:75`) is exported from `weather.js`, and `eventPlays.js` imports it (0 behaviour change).
- Modify: `src/components/expanse/flight/scene.js`
  - `skyDome(low, high)` (`:19-45`, a `ShaderMaterial` that exists: defines and branches only, no new GLSL site) becomes `skyDome(low, high, look = null)`
  - `createFlightScene` passes `skyOf(spec)`, and `place` sets the dome's `uTime`
- Modify: `src/components/expanse/flight/module.js`
  - after `createWater` (`:149`): `const weather = createPlanetWeather(view.scene, spec, { small: tier === 'low' });`
  - `step` updates it after `view.place`
  - `dispose` frees it

**Interfaces:**
- Consumes: lane 5a's spec `weather` (`{ kind, amount }`, `amount` 0 for `'none'`) and `sky` (`{ low, high, haze, clouds, cloudColour, rings, moons }`, `lib/space/variety.js`'s `skyOf`); `galaxy/shared/weather.js`'s `createWeather(site, { small })` (the galaxy surface's, re-exported; `eventPlays.js` already imports it there); `seeded`.
- Produces, in `weather.js`:
  - `FALL`, moved as it is.
  - `FALLS = { rain: 'rain', snow: 'snow', dust: 'sand', ash: 'ash', spores: 'motes' }`.
  - **`weatherOf(spec) → { kind, box, count, size?, len? } | null`.** It is null for `spec.weather` null (the fifty) or `kind: 'none'`. Otherwise:
    - `kind` is `FALLS[weather.kind]`
    - `box` is `[220, 110, 220]`
    - the rest is `FALL[kind]`, with `count` times `0.4 + 0.6 × amount`, rounded
  - **`createPlanetWeather(root, spec, { small }) → { update(t, camera, ground, height), dispose() } | null`**: `createWeather({ weather: [weatherOf(spec)] }, { small })` in `root`. `update` is `eventPlays.js:83`'s call.
  - **`skyOf(spec) → null | look`**. It is null for `spec.sky` null. Otherwise `look` is:
    - `clouds: { cover: sky.clouds, colour: sky.cloudColour, drift: 0.004 }`
    - `rings: sky.rings ? { tilt: seeded 0.25…0.6 rad, colour: palette.high } : null`
    - `moons`: `min(3, sky.moons)` of `{ dir: seeded, between 15° and 60° above the horizon, size: 0.03…0.07 rad, colour: palette.rock }`
- Produces, in `scene.js`: **`skyDome(low, high, look)`**. With a `look`, it defines:
  - `SKY_CLOUDS`: 4 octaves of value noise on `vDir` above the horizon, drifting by `uTime`, covering `cover`, in the clouds' colour
  - `SKY_RINGS` when there are rings: a thin band across the sky at the tilt, fading near the horizon
  - `SKY_MOONS` with `uMoons[3]` (`xyz` the direction, `w` the size) and `uMoonCount`

  With none, the dome is exactly today's.

- [ ] **Step 1: Write the failing tests** in `weather.test.js`:
  - `'gives the fifty no weather and their own sky'`: for every planet of `PLANETS`, `weatherOf` and `skyOf` are null.
  - `'gives a generated planet the weather its description says'`: `snow` at amount 1 gives `kind: 'snow'` with `count === FALL.snow.count`. `spores` at 0 gives `motes` at `round(0.4 × FALL.motes.count)`. `none` gives null.
  - `'puts its clouds, rings and moons in its sky'`: `cover` is `sky.clouds`. `rings` only with `sky.rings`. Moons number `min(3, sky.moons)`, each above the horizon (`dir[1] > sin 15°`).
  - `'draws the dome as it did, with no look'`: `createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP })`'s dome material has no defines, and its fragment shader is byte for byte the old string (record a fixture before).
  - `'defines what a look asks'`: a generated spec with rings and moons defines `SKY_CLOUDS`, `SKY_RINGS` and `SKY_MOONS`.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/expanse/flight/weather.test.js`
Expected: FAIL. Record the dome's fixture on unchanged code first.
- [ ] **Step 3: Implement and wire.**
- [ ] **Step 4: Run the flight's tests and the island.**
Run: `npx vitest run src/components/expanse/flight src/lib/land/flight && node scripts/flight-island.mjs --check`
Expected: PASS, `eventPlays`' and `module.test.js`'s unchanged. Then `ok` with 2 more files on the island (`weather.js` and its test) and the same marked rows.
- [ ] **Step 5: Check it in the browser.**
  - Take the before shot of `/fly/<id>` first: the first contact-sheet planet with weather that isn't `none`, and `sky.clouds > 0.3`.
  - Then run Task 7's smoke and probes on it, and on `/fly/hoth`.
  - Expected:
    - `/fly/hoth` with the same calls and triangles, its dome's shader pinned (Step 1)
    - `/fly/<id>` shows its weather falling and clouds in its sky
    - calls on `/fly/<id>` one higher (the weather's Points), triangles the same
  - Say so in the README.
- [ ] **Step 6: Commit.** `git commit -m "A generated planet's weather falls in the flight, and its clouds, rings and moons are in its sky"`

---

## PR 5b.3: Down, out and back

### Task 9: Diving into a generated planet, as rules, and the words

**Files:**
- Modify: `src/components/universe/entry.js`, `src/components/universe/entry.test.js`
- Modify: `src/components/universe/flight.js`, `src/components/universe/flight.test.js` (`landPlan`, beside `enterPlan` and `crashPlan`, which `Universe.jsx` already imports)
- Modify: `src/components/universe/words.js` (the universe's glossary: `NAV`, `THINGS`, `PLACE`, `CHART_WORDS` and the rest, none of them a landing's), `src/lib/words.test.js` (if `LAND_WORDS`' functions need listing)
- Modify: `src/components/universe/scene.js`, in place:
  - `:4507`'s `` `Too fast to fly into ${placeName(air.id)}: ease off the boost` `` becomes `LAND_WORDS.hot(placeName(air.id))` (0). Task 11 moves the line out whole.
  - `:4893`'s `` `Get back in ${SHIP_NAMES[state.kind]?.replace(/^The /, 'the ') ?? 'the ship'}` `` becomes `FOOT_WORDS.in(SHIP_NAMES[state.kind])` (0).
  - The `./words` import line gains `LAND_WORDS, FOOT_WORDS` (0).

**Interfaces:**
- Consumes: `entry.js`'s `ENTRY`, `AIR`, `airTop`, `entering`, `entrySpot`, `entryPath`, `fxAt`, `velocityOf`; `ship.js`'s `headingTo`.
- Produces, in `entry.js` (pure):
  - **`DIVE = { T: 2.4, hand: 2.1, quick: 1.4, hover: 0.06, giveUp: 4 }`.**
  - **`diveFx(t) → fxAt(t × DIVE.quick)`**: the white-out peaks just before `DIVE.hand`. `fxAt`'s white peaks at `0.62 × ENTRY.glide` = 2.852 s (`entry.js:223`), so the dive's peaks at 2.852 / 1.4 = 2.04 s. At 1.3 it would peak at 2.19 s, after the hand-off.
  - **`divePath({ nE, hE, nS, R, track }) → { T: DIVE.T, at(t) }`**: `entryPath({ nE, hE, nS, hH: DIVE.hover × R, rest: DIVE.hover × R, R, track })`, read at `min(t, DIVE.T) × ENTRY.glide / DIVE.T`. That is the glide only, never the settle.
  - **`diveSpot({ n, track, speed, R }) → { n, f }`**: `entrySpot` with `light: null`. The flight's sun is always up, so it needs no lean to the day.
  - **`turnBack(ship, body) → ship`**:
    - the ship moved straight out to `airTop(body) + ENTRY.clear` along `n`
    - its heading turned to `headingTo(n[0], n[2])`, level
    - its pitch and bank 0, and `vy`, `lift`, `rate` 0
    - its speed kept
- Produces, in `flight.js` (the universe's): **`landPlan({ reduced }) → { delay }`**: `{ delay: reduced ? 0 : 350 }`, the ms between the cover and the route.
- The comments on `DIVE` and `landPlan` say "the planet flight's page" in words, never its route: both files are off the island (Global Constraints, the island).
- Produces, in `words.js`:
  - `SHIP_NAMES` (moved by Task 5; it stays where Task 5 put it).
  - **`LAND_WORDS`:**

    ```js
    export const LAND_WORDS = {
      hot: (name) => `Too fast to fly into ${name}: ease off the boost`,
      gas: (name) => `${name} is a gas giant: there’s no ground under its clouds to come down on.`,
      pocket: 'Nothing lands in a pocket universe. Its planets are there to look at.',
      leaving: (name) => `Leaving ${name}’s air`,
      rough: 'Too rough to set down here. Find flatter ground.',
    };
    ```

  - **`FOOT_WORDS`:**

    ```js
    export const FOOT_WORDS = {
      land: 'Land',
      out: 'Get out',
      in: (ship) => `Get back in ${ship?.replace(/^The /, 'the ') ?? 'the ship'}`,
      takeoff: 'Take off',
      back: (ship, m) => `${ship ?? 'The ship'} · ${m}`,
    };
    ```

- [ ] **Step 1: Write the failing tests** in `entry.test.js`'s new `describe('diving into a generated planet')`:
  - `'peaks the white-out just before the hand-off'`: the argmax of `diveFx(t).white` over `t` in `[0, DIVE.T]` in steps of 0.01 lies in `[DIVE.hand − 0.3, DIVE.hand]` (it is 2.04). `diveFx(DIVE.hand).white > 0.6` (it is 0.79). `diveFx(DIVE.T).white < 0.05`: the cloud has cleared by the dive's end.
  - `'dives down, never nearer than its hover, ending over the spot'`:
    - for R in `[18, 70]` and five entries, `divePath(…).at(t).h ≥ DIVE.hover × R − 1e−9` at 100 steps
    - `at(0).n` is `nE`
    - `angleBetween(at(DIVE.T).n, nS) < 1e−9`
  - `'spots ahead along the track, with no lean to the day'`: `diveSpot` equals `entrySpot({ …, light: null })`.
  - `'turns a ship back out of a gas giant’s air'`:
    - a ship at `0.9 × airTop(body)`, sinking, gives `entering(turnBack(ship, body), [body])` null and `|pos − at| ≥ airTop(body)`
    - 300 steps of `step(…, {}, 1 / 30, [], OPEN_SPACE)` never bring it back into the air
  - In `flight.test.js`, `'leaves at once with reduced motion'`: `landPlan({ reduced: true }).delay` is 0, and 350 otherwise.
  - The words: `LAND_WORDS` and `FOOT_WORDS` pass `src/lib/words.test.js`'s glossary checks.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/universe/entry.test.js src/components/universe/flight.test.js src/lib/words.test.js`
Expected: FAIL. The exports are missing.
- [ ] **Step 3: Implement.** Count `scene.js`'s lines (expected: unchanged).
- [ ] **Step 4: Run them to see them pass.**
Run: `npx vitest run src/components/universe src/lib/words.test.js`
Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "The rules for diving into a generated planet, turning back from a giant, and the words for both"`

### Task 10: The flight starts low over the spot, on a chart it shares

Still to do on main: the flight's own files here (`module.js`, `Fly.jsx`, `flightProtocol.js`, `online.js`, `flight.css`) are unchanged since October, and their quoted lines stand; `shared.js` gained lane 5a's read-only rule, which moved its lines (given below). `/fly/e:…` still drops every pose (finding 34): `cells.js:18`'s `TAG` is as quoted.

**Files:**
- Create: `src/lib/land/flight/arrival.js`, `arrival.test.js`. It imports Task 4's `spot.js` and re-exports `spotQuery` and `readSpot`, so the page reads the spot and the chart from one module. (Task 4 made the light `spot.js` in place of starting this file, so the universe's face carries none of what this one imports.)
- Modify: `src/components/expanse/flight/rows.js`, `rows.test.js`. `isRow(row) → boolean`, the shape a kept row must have.
- Modify: `src/components/expanse/flight/planets.js`
  - `planetSpecOf(id, { row = null } = {})`: a row is kept only if `isRow(row)` and its id is the same place as `id` (`sameSpaceId`). Anything else is `expanseRow`. A row from `history.state` may be from before a deploy that changed its shape, or hand-edited, and a malformed one must never reach lane 5a's `planetSpecOf`.
  - `flightRoute(planet, { search, state })`, the page's reading of its route (below).
  - The kept rows are a small `Map` by canonical id (the last 16), and `expanseRow(id)` answers from it before it asks `placeOf`. So `lifeOf`, `occurrencesOf` and `eventsOf` (`planets.js:56-58`), which reach the row through `systemOf(spec.id, { expanse: expanseRow })` (`lifeTables.js:406-414`), find it too, and a dive's flight makes no sector.
- Modify: `src/pages/Fly.jsx` (`:21-28`, `:30-48`, `:73`, `:75-98`)
- Create: `src/pages/Fly.test.jsx` (on the island, Global Constraints)
- Modify: `src/components/expanse/flight/module.js`
  - `create` reads `props.landing`, and the ship starts at `arrivalShip(props.landing, groundAt)` when it's given, `spawnOf(...)` otherwise (`:204`)
  - `createSharedWorld({ …` (`:211`) gains `net: netKeyOf(spec.id, props.landing?.chart ?? null),` on its line (0)
- Modify: `src/components/expanse/flight/flightProtocol.js`, `flightProtocol.test.js`. `netKeyOf`, beside `ROOM` (`:27`).
- Modify: `src/components/expanse/flight/shared.js`, `shared.test.js`. `createSharedWorld`'s options gain `net`.
- Modify: `src/components/expanse/flight/online.test.js`
- Modify: `src/components/expanse/flight/flight.css`. `.fly-cover`: fixed, full, `pointer-events: none`, `opacity` 1 when `[data-on]`, else 0, with a 0.8 s transition (none under `prefers-reduced-motion`). `.fly-loading` (`:12`) gains a `z-index` over it.
- Modify: `scripts/lib/flight-island.mjs`. `ISLAND.files` gains `'src/pages/Fly.test.jsx'`, after `'src/pages/Fly.jsx'` (`:27`).

**Interfaces:**
- Consumes:
  - Task 4's `readSpot` (`spot.js`)
  - lane 5a's `chartedAt` (`generated.js`), `chartOf`, `dirOfLatLon`, `frameAt`, `unit`, `uvOfDir` (`sphere.js`), `PLANE_WINDOW` (`orbitMap.js`), `canonicalId`; `lib/space/variety.js`'s `FAMILIES` and `lib/space/worldTables.js`'s `familyOf` (for `isRow`, light, as `rows.js` is in the face's graph)
  - Task 0's `sameSpaceId`
  - react-router's `useLocation()` (`search`, `state`)
  - `lib/net/cells.js`'s `cellTag`, `parseTag` and its `TAG` (`/^([A-Za-z0-9_-]{1,64})\/(-?\d{1,6}),(-?\d{1,6})$/`, `:18`)
  - `mapRules.js`'s `markersOf` (in a test)
- Produces, in `arrival.js`:
  - `ARRIVE = { up: 320, pitch: -0.16, speed: 110 }`.
  - `CHART_CELL = 4000` (m).
  - **`chartCellOf(lat, lon, radius) → { key: 'i,j', lat, lon }`**: the cell of the sphere a spot is in, and its middle.
    - `n = max(1, round(π × radius / CHART_CELL))` bands of `step = 180 / n` degrees of latitude, and `2n` of the same step of longitude.
    - `i = min(n − 1, floor((lat + 90) / step))`, and `j = floor((lon + 180) / step)` taken mod `2n`.
    - The middle is `lat = −90 + (i + 0.5) × step`, `lon = −180 + (j + 0.5) × step`.
    - On a 15 km planet a band is 15° (3.9 km); on a 60 km one, 3.83° (4.0 km). Cells narrow toward the poles, which is fine: they only have to be the same for everyone.
  - **`windowPoint(lat, lon) → [x, z]`**: `[(u − 0.5) × PLANE_WINDOW, (v − 0.5) × PLANE_WINDOW / 2]`, where `[u, v] = uvOfDir(dirOfLatLon(lat, lon))`. It is lane 5a's plane bake's window, read back.
  - **`landingOf(spec, spot) → { spec, start: [x, z], yaw, chart } | null`**:
    - null for no spec, no spot, or a soft spec (a gas giant's cloud deck flies as today)
    - **a round spec** is charted round its cell's middle, not the spot:
      - `c = chartCellOf(lat, lon, spec.round.radius)`, and the spec is `chartedAt(spec, dirOfLatLon(c.lat, c.lon))`
      - `start = chartOf(that.round.at, that.round.radius).toChart(dirOfLatLon(lat, lon))`, the spot itself, at most about 3 km from the chart's middle (half a cell's diagonal)
      - `yaw` is the bearing read on that chart: `d = dirOfLatLon(lat, lon)`, `{ east, north } = frameAt(d)`, `ahead = unit(d + (north·cos b + east·sin b) / radius)` (a metre along the bearing), `[ax, az] = toChart(ahead)`, and `yaw = atan2(−(ax − start[0]), −(az − start[1]))`, since the flight's forward is `(−sin yaw, −cos yaw)`
      - `chart = c.key`
    - **a plane spec** (the seeded thirteen, the named worlds) gives `{ spec, start: windowPoint(lat, lon), yaw: −b, chart: null }`, with `b` the bearing in radians: the flight's yaw 0 faces −z, which is north, and +x is east
  - **`arrivalShip({ start, yaw }, groundAt) → ship`**: `{ x: start[0], y: groundAt(...start) + ARRIVE.up, z: start[1], pitch: ARRIVE.pitch, yaw, roll: 0, speed: ARRIVE.speed }`. A ground not yet in counts as 0.
- Produces, in `rows.js`: **`isRow(row) → boolean`**. True only for a plain object with:
  - `id`, `name` and `type` strings, and `type` one `FAMILIES[familyOf(type)]` knows (lava, rock, desert, forest, ocean, ice, gas, ringed, and the moons' rocky and icy through `familyOf`)
  - `seed` a string of digits (`/^\d+$/`)
  - a `radius` finite and over 0 on a row with no `parent` (a planet's). A moon's row (`parent` a string) may have none, as lane 5a's moon fixture hasn't; one it has (main's `moonRowOf` copies the generator's) must be finite and over 0.
  - `system` a plain object
- Produces, in `planets.js`: **`flightRoute(planet, { search = '', state = null } = {}) → { spec, landing } | null`**.
  - `base = planetSpecOf(planet ?? 'hoth', { row: state?.row ?? null })`. Null when there's none (the page's 404).
  - `landing = landingOf(base, readSpot(search))`.
  - **`spec = landing?.spec ?? base`: the one spec the page flies and shows.** The module and the HUD's map and minimap (`FlightMap`, `PlanetMap`, `markersOf` and `poiRows`, `mapRules.js:115-132`) all read `spec.pois[].at` in the chart's metres, and `chartedAt` charts every POI again round the cell's middle. Handed the un-charted spec, the map would put the ruins, crash sites and outposts in the wrong places after every dive, the "Places on …" list would give wrong distances and bearings, and a waypoint would lead nowhere.
- Produces, in `flightProtocol.js`: **`netKeyOf(id, chart = null) → string`**, the planet (and its chart) as the room and its cells' tags name it.
  - An id `cells.js`'s `TAG` takes as it is is itself. Every one of the 37 named worlds is (lower-case and `-`), so `/fly/hoth`'s room is `fly-v1:hoth` and its tags `hoth/cx,cz`, as today.
  - Any other id is written tag-safe, `:` as `_` and `,` as `c`: `e:1,0:0:1` is `e_1c0_0_1`. It is one-to-one, since a generated id is digits, `-`, `w`, `e` and those two. **Today these ids don't parse** (`TAG` takes no `:` or `,`), so `readPose` drops every pose on `/fly/e:…`, the thirteen's included (finding 34).
  - With a `chart`, `_k<i>c<j>` follows.
  - At most 64 characters for any id `canonicalId` takes: `e:-999999,-999999,-999999:9999:99:9` with `'99,99'` is 46.
- Produces, in `shared.js`: **`createSharedWorld({ …, net = netKeyOf(spec.id) })`**. `net` names the room (`makeOnline({ planetId: net, name, hidden })`, `:255`) and the built hint's tag (`` `${net}/${cellOf(…)}` ``, `:165`). The durable loader keeps `planetId = spec.id` (`:69-72`), so nothing stored on the fifty moves.
- **The room by chart.** The flight's room hears poses, shots and events in chart metres by 2,048 m chart cells (`online.js:1-13`), and the director rolls its events by chart cell, so pilots together roll the same one without a word (`director.js:7-17`). Two pilots on two charts of one planet would each see the other over different ground. So the room is named by the chart: one chart, one room.
  - Everyone who comes down in one cell flies one chart, and meets there. Two cells are two rooms: a pilot either side of a cell's edge doesn't see the other (finding 34).
  - A flight with no spot (the Menu, a link without `?at=`) flies lane 5a's default chart, in the room `netKeyOf(spec.id)`. A plane spec has one chart whatever the spot, so its `chart` is null and every pilot over it shares one room.
  - A link with `?at=` puts whoever follows it on the sharer's chart, and in their room.
- Produces, in `Fly.jsx`:
  - **`Fly()` reads the router's location, never the page's.** The app is under a `HashRouter` (`App.jsx:393`), so `window.location.search` is empty for `#/fly/e:…?at=…` and the spot would be lost silently. `Fly()` doesn't call `useLocation` today; it becomes:

    ```js
    const { planet } = useParams();
    const { search, state } = useLocation();
    const route = useMemo(() => flightRoute(planet, { search, state }), [planet, search, state?.row]);
    if (!route) return <NotFound />;
    ```

  - `<Flight>` is given `spec={route.spec}`, `landing={route.landing}`, `from={state?.from ?? null}` and `cover={state?.cover ?? null}`. Its key (`Fly.jsx:27`) is `` `${route.spec.id}${search}` ``, so a new spot on the same planet builds the flight again.
  - `Flight`'s `props` become `{ spec, landing, from }`, the same `spec` its HUD gets (`mapProps`, `:73`; `name`; `planets`). There is no second spec in the page. Task 14 reads `from`: only a flight entered from the universe leaves it by climbing.
  - **The cover is always drawn:** `<div className="fly-cover" style={{ background: cover ?? spec.palette.skyHigh ?? spec.palette.high }} data-on={(from === 'universe' && status !== 'on') || leaving ? '' : undefined} />`. `leaving` is a `useState(false)` that Task 14 sets on `'leave'`.
    - Coming in, it covers only a flight entered from the universe, in the cloud's colour, until the world is on. Shown during every load, it would change `/fly/hoth`'s loading picture and the fifty's.
    - Going out, it comes up for any take-off, in the sky's colour when no cloud came with the route. That includes the Menu's Take off on a flight reached by link (Task 14).
    - The loading line (`fly-loading`) stays over it.

- [ ] **Step 1: Write the failing tests.**
  - `arrival.test.js`:
    - `'charts a round planet round the spot’s cell, and starts over the spot'`, for `l = landingOf(round, { lat: 12, lon: −40, bearing: 90 })` and `c = chartCellOf(12, −40, R)`:
      - `l.spec.round.at` equals `dirOfLatLon(c.lat, c.lon)`, and `l.chart` is `c.key`
      - `chartOf(l.spec.round.at, R).toDir(...l.start)` is `dirOfLatLon(12, −40)` within 1e−9
      - `hypot(...l.start)` is at most `0.75 × CHART_CELL`
      - a metre along `(−sin yaw, −cos yaw)` from `start`, taken back to the sphere, is due east of the spot (bearing 90) within 0.5°
    - `'puts everyone in a cell on one chart, and two cells on two'`: two spots 500 m apart inside one cell give the same `chart` and the same `spec.round.at`, each starting over its own spot. Two spots either side of a band's edge give two charts.
    - `'cuts the sphere into cells of about 4 km'`:
      - for radii 15,000, 37,500 and 60,000 m, a band's height `π × radius / n` is within 3,000…5,500 m
      - `chartCellOf` at lat ±90 and lon ±180 gives `i` in `0…n − 1` and `j` in `0…2n − 1`
      - lon 180 and −180 are one cell
    - `'starts a seeded planet at its window point'`: for `e:1,0:0:1`, `start` is `windowPoint(lat, lon)`, `yaw` is `−π/2` for bearing 90, `chart` is null, and the spec is the same object.
    - `'flies a gas giant as it always has'`: null for a soft spec.
    - `'never throws on junk'`: `landingOf(spec, null)` and `landingOf(null, spot)` are null.
    - `'comes down low, descending, over the spot'`: `arrivalShip(l, () => 40)` has `y` 360, a pitch under 0 and speed 110. `() => NaN` gives `y` 320.
  - `planets.test.js`:
    - `'takes the row the universe sent, and makes no sector'`: `planetSpecOf('e:9,4:120:0', { row })` (a row for that id) equals `planetSpecOf(row.id, { expanse: [row] })` from lane 5a. Then `lifeOf(spec)`, `occurrencesOf(spec)` and `eventsOf(spec)` run on it. A `vi.mock` of `../gen/space` that counts `placeOf` sees no call across all four.
    - `'ignores a row for another place'`.
    - `'drops a row of the wrong shape, and never throws'`: for a row for `e:9,4:120:0` with `radius` deleted, one with `seed: {}`, one with `type: 'plasma'` and one that is `'junk'`, `planetSpecOf('e:9,4:120:0', { row })` doesn't throw and equals `planetSpecOf('e:9,4:120:0')`.
    - `'reads its route from the router’s search and state'`:
      - `flightRoute('e:1,0:0:1', { search: '?at=12,-40,90' }).landing.start` equals `windowPoint(12, -40)`
      - `{ search: '' }` and `{ search: '?at=junk' }` give `landing: null` and the same spec
      - `flightRoute('nowhere', {})` is null
    - `'hands the page one spec, charted where it lands'`, for `id` the first rocky planet of `E:1,0` whose spec has a POI, and `r = flightRoute(id, { search: '?at=12,-40,90' })`:
      - `r.spec` is `r.landing.spec`
      - `r.spec.pois[0].at` equals `chartedAt(planetSpecOf(id), dirOfLatLon(c.lat, c.lon)).pois[0].at`, with `c = chartCellOf(12, −40, R)`, and isn't `planetSpecOf(id).pois[0].at`
      - `markersOf({ spec: r.spec })`'s `poi` marks are at `r.spec.pois[].at`, in order
      - with no `at`, `r.spec` is `planetSpecOf(id)`'s
  - `rows.test.js`: `'knows a row by its shape'`:
    - `isRow` is true for `expanseRow` of a planet, of a moon (with the generator's moon radius) and of a seeded row, and for lane 5a's fixture moon row, which has no `radius`
    - it is false for each of the four bad rows above, for `null`, for a planet's row with `radius: NaN`, and for a moon's row with `radius: NaN` or `radius: 0`
  - `Fly.test.jsx` (on the island; `renderToStaticMarkup`, as `PlanetMap.test.jsx` does):
    - `vi.mock` these:
      - `../runtime`: `WorldHost` renders its children, and `useWorld(module, { props })` records `props` and answers `{ host: null, status: 'loading', rt: { current: null } }`
      - `../components/expanse/flight/FlightHud`: records its `map` prop and renders nothing
      - `../components/universe/online/useOnline`: `useOnline` answers null and `useInWorld` does nothing
      - `../lib/hooks`' `useDocumentTitle` and `useMediaQuery`, since there's no window in Node
    - `'gives the module and the map one spec'`: rendered in a `MemoryRouter` at `{ pathname: '/fly/<id>', search: '?at=12,-40,90', state: { from: 'universe', row, cover: '#ffffff' } }`, under `<Route path="/fly/:planet">`. The recorded `props.spec` and `map.spec` are one object, whose `pois[0].at` is `flightRoute`'s. `props.landing.start` is `flightRoute`'s, and the cover is drawn with `data-on` in `#ffffff`.
    - `'covers only a flight from the universe while it loads'`: `/fly/hoth`, with no state, draws the cover without `data-on`, and `props.landing` is null.
  - `flightProtocol.test.js`: `'names a room by its planet and chart, in tags the cells read'`:
    - for every named world in `PLANETS`, `netKeyOf(id)` is `id`. `ROOM(netKeyOf('hoth'))` is `'fly-v1:hoth'`.
    - `parseTag(cellTag(k, '3,-2'))` is `{ planetId: k, cx: 3, cz: −2 }` for `k = netKeyOf(id, chart)`, over the thirteen, 200 generated ids from `E:1,0` and `E:2,-3,1` (each with no chart and with `'4,7'`), and `e:-999999,-999999,-999999:9999:99:9` with `'99,99'`
    - all those keys are distinct, and `netKeyOf(id, '4,7')` is neither `netKeyOf(id, '4,8')` nor `netKeyOf(id)`
  - `online.test.js`: `'never hears a pilot on another chart of the planet, and hears one on its own'`:
    - three links over one generated planet, each on a fake room of its own: A on chart `'4,7'`, B on `'4,8'`, C on `'4,7'`, with `planetId: netKeyOf(id, chart)`
    - A's and C's rooms have one `roomId`, and B's another
    - a pose A sends from (100, 50), heard with A's `room.cell` as its tag: on C's room, C's `peers()` holds it at x 100, z 50. On B's room (as if a relay passed it on), B's `peers()` stays empty: `readPose` drops a tag for another key.
    - the bug this fixes, pinned: with `planetId: 'e:1,0:0:1'` as it is, a pose heard with its own room's tag is dropped; with `netKeyOf('e:1,0:0:1')` it is read
  - `shared.test.js`: `'joins the room of its chart'`: `createSharedWorld({ spec, net: 'e_1c0_3_2_k4c7', makeOnline, makeLoader })` then `join('Alpha', …)` passes `planetId: 'e_1c0_3_2_k4c7'` to `makeOnline`, and the loader gets `planetId: spec.id`. Without `net`, `makeOnline` gets `netKeyOf(spec.id)`, which for Hoth is `'hoth'`.
  - `module.test.js`:
    - `'starts over the spot it lands at'`: `flight.create(fakeRt(), { spec, landing })` gives a `world.ship` at `landing.start`, with its `yaw` and the pitch under 0.
    - `'joins the room of the chart it flies'`: with a `vi.mock` of `./online` whose `createFlightOnline` records its options and answers a stub with `online.js`'s methods, `world.shared.join('Alpha', …)` with `landing.chart` `'4,7'` asks for `planetId: netKeyOf(spec.id, '4,7')`. Hoth's asks for `'hoth'`.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/lib/land/flight/arrival.test.js src/components/expanse/flight src/pages/Fly.test.jsx`
Expected: FAIL. `chartCellOf`, `netKeyOf` and `flightRoute` are missing, the page hands its HUD the spec it was routed to, and the online test's first pose is dropped.
- [ ] **Step 3: Implement.** Add `src/pages/Fly.test.jsx` to `ISLAND.files`.
- [ ] **Step 4: Run them to see them pass, and the island.** The same command, then `npx vitest run src/lib/net && node scripts/flight-island.mjs --check`. Expected: PASS, the existing spawn, room and cell tests included. Then `ok` with 3 more files on the island (`arrival.js` and its test, `Fly.test.jsx`) and the same marked rows.
- [ ] **Step 5: Commit.** `git commit -m "The planet flight starts low over the spot it was sent to, on a chart and in a room shared with whoever came down near it"`. The body says that a generated planet's poses were dropped before (finding 34).

### Task 11: The dive and the hand-off in the universe

**What main has changed under this task.** The scene's lines moved (lanes 2, 3, 4a and the ships lanes; the text quoted is the same), and one guard changed shape: lane 2's `expanse.update` now always takes `ship: state.ship` and hides the whole space in a dive (`hidden: onFoot() || Boolean(state.dive) || skySector === 'rickmorty'`, `:5392`; when hidden, `near.update` and the near things get no systems and `root.visible` is false, `expanse.js:281-310`). So the planet dived at would vanish: the guard moves to `hidden`. `__universe()` is many lines now. `Universe.jsx` grew (lane 3's place events, the market) and its lines moved. `reentry.js`, `entry.js` and `universe/flight.js` are unchanged.

**Files:**
- Modify: `src/components/universe/landing/sceneLanding.js`, `sceneLanding.test.js`
- Modify: `src/components/universe/scene.js`. Each change gives its lines:
  - **The air.** In `fly()`, the block from `// into a planet's air (entry.js): at a speed it can land at,` through the `hotSaid` branch's `}` (`:4490-4509`, 20 lines) moves into `sceneLanding.air`. It becomes one line: `if (!state.jump && !state.auto && landing.air(state.ship)) return true;` (−19). The block's `state.removedSaid` goes with it into `sceneLanding`: it is used nowhere else in the scene and never initialised (`:4497-4503` alone), so nothing else changes for it.
  - **The ride.** In `render()`, before `if (flying() && !state.dive && !props.frozen) moving = …` (`:5150`), add `if (state.dive?.generated) moving = landing.ride(dt, t);` and make the next line an `else if` on the same line (+1). (The line after it, `else if (onFoot()) footFrame(0, t);`, stays the chain's last.)
  - **Four guards, in place (0 each):**
    - `:5152` `if (flying() && !state.dive && !onFoot()) follow(dt);` → `(!state.dive || state.dive.generated)`
    - `:5187` `if (state.dive) {` → `if (state.dive && !state.dive.generated) {`
    - `:5392` `expanse.update({ …, hidden: onFoot() || Boolean(state.dive) || skySector === 'rickmorty' })` → `Boolean(state.dive && !state.dive.generated)`, so the planet (or the rogue, Task 15) dived at stays built and drawn. (The October plan guarded `ship:`; lane 2's update passes `state.ship` always now.)
    - `:5456` `if (state.dive) return now - state.dive.start < DIVE_MS;` → `if (state.dive) return state.dive.generated || now - state.dive.start < DIVE_MS;`
  - **`state.hotSaid`.** The said-once flags move into `sceneLanding` with the block. `hotSaid: null,` in `state`'s initialiser (`:1365`) goes (−1). The two `state.hotSaid = null;` lines (`startFoot`'s `:4676`, `flyInto`'s `:4708`) each become `landing.forget();` (0).
  - **The creation line** from Task 5 gains these deps. They are shown on three lines here for reading; in the file they stay on the one line (0):

    ```js
    camera, emit: (e) => emit(e), note: (text) => { state.note = { text, until: wall() + 3 }; }, pocket: universe !== UNIVERSE, flyInto: (id) => flyInto(id), open: (id) => landingOpen(removed, id, state.clock), placeName: (id) => placeName(id), roar: (k) => { roar ??= entrySound(); roar.set(k); }, hush: () => quietRoar(), prepare: (o) => warm(o), model: () => state.model,
    begin: (id) => { powers.cancel(); unique.clear(); hunters?.clear(); dropAuto(); state.dive = { id, start: performance.now(), generated: true }; },
    end: () => { state.dive = null; }
    ```

    `universe` is the scene's own (`:782`: the pocket's seed, else `UNIVERSE`), declared above the line. Each thunk reads a name declared below it (`emit` `:1892`, `wall` `:1939`, `removed` `:1246`, `warm` `:1098`, `quietRoar` `:1450`, `powers`, `unique`, `hunters`), or one that changes (`roar` is a `let`, `:1449`). If lane 4b has merged, `begin` also calls `events.clear()`, as its plan's "What later lanes consume" asks of 5b's landing; whichever of 4b and 5b merges second adds it.
  - **The dev hooks.** `__universe()` (`:6015`, many lines now) gains `diving: landing.diving(),` on its first line, `t: state.spaceT, place: …, docked: …,` (0).
  - **The count:** +1, −20.
- Modify: `src/components/universe/flight.js`, `flight.test.js`. `landAction`, beside Task 9's `landPlan`.
- Modify: `src/pages/Universe.jsx`
  - `onEvent` (`:378`) gains, first: `if (e.type === 'land') { landed(e); return; }` (+1)
  - `landed(e)` (new, beside `crashInto`) acts on `landAction(e, { asked: asked.current })` (below), with `asked` a new `useRef(false)`:
    - `{ leave, to, state }` (a `'hand'`): `asked.current = false`, `setLeaving(leave)`, then `timer.current = setTimeout(() => { asked.current = true; navigate(to, { state }); }, landPlan({ reduced }).delay)`
    - `{ thaw: true }` (a `'cancel'` before the route was asked for): `clearTimeout(timer.current)` and `setLeaving(null)`, so the page's fade lifts, `frozen` (`:561`) is false again and its HUD comes back with the ship flying
    - null (a `'turned'`, or a `'cancel'` once the route was asked for): nothing. The line is the scene's. Once asked, the router is mid-transition to the flight's lazy page (React Router 7 makes a navigation a transition), so the universe stays covered until that page arrives.
    - `landAction` and `landPlan` (Task 9) join `flight.js`'s import (`:7`).
  - `asked` (+1).
  - `fade` (`:546`) reads `leaving?.colour` first: `leaving?.colour ?? (…today's expression…)`, so a generated id never reaches `byId`.
  - `navigate(to, { state })` sends the route's own state, `{ from: 'universe', row, cover }`: the `from` every world gets from the map (`FROM_MAP`, `:58`), and the row and cloud the flight reads (Task 10).
  - `landed`'s comment calls it "the hand-off to the planet flight's page", in words (`Universe.jsx` is off the island).
- Modify: `scripts/universe-endless-check.mjs`.
  - Add a marked block, `// planet flight: begin` … `// planet flight: end`. Lane 2's script has none (its Task 22), so this task adds it, holding the `dive` step. Task 14 adds `ground` and `back` inside the same block.
  - Add the `gas` step after the block, unmarked: it names nothing of the flight, and a giant still turns you back with the flight gone.
- Modify: `scripts/lib/flight-island.mjs`. `ISLAND.rows` gains `'scripts/universe-endless-check.mjs'`.

**Interfaces:**
- Consumes:
  - Task 9's `DIVE`, `diveFx`, `divePath`, `diveSpot`, `turnBack`, `LAND_WORDS`
  - `entry.js`'s `entering`, `airTop`, `LANDABLE`, `velocityOf`, `ENTRY`
  - `reentry.js`'s `createReentry({ small, reduced }) → { group, start({ cloud }), update(dt, { ship, dir, up, size, cam, fx, t }), stop(), dispose() }`. "Everything is in the planet's own frame" (`reentry.js:9-11`): `ship` and `cam` are from the planet's middle, and its group's origin must be that middle.
  - Task 4's `link.landable`, `link.route`, `link.cover`
- Produces: **`createSceneLanding(deps)`**, completed.
  - **Its deps:** Task 5's, and `camera`, `emit`, `note`, `pocket`, `flyInto`, `open`, `placeName`, `roar`, `hush`, `prepare`, `model`, `begin`, `end`, `clock = () => performance.now() / 1000`, `makeShow = createReentry` (the tests pass a fake that records its calls).
  - **The reentry show, round the planet's middle.** At creation it makes one `show = makeShow({ small, reduced })`, hidden, and a `holder` (`THREE.Group`) in `map` with `show.group` in it. It calls `prepare(holder)` once, from the first `air` call, never at creation (the scene's `warm` is declared below).
    - `reentry.js` builds its cloud deck on a sphere round its group's origin: `deck = ship.length()` (`:541`), each puff `pv.p.setLength(pv.r)` with `pv.r = deck + rand(…)` (`:446-447`, `:550`), and `uFloor` a distance from the planet's middle (`:249`, `:573`). In `map`'s own frame the deck would be a sphere round the map's origin: a wall or a slant, with the wrong floor fade.
    - So `holder.position` is the body's `at` on every `ride`, and the show is handed positions from that middle, as `footScene.js` hands its planet-centred root (`root.add(reentry.group)`, `:993`; `entryCam` minus `S.c`, `:1992-1995`).
    - The holder has no turn of its own, so `dir`, `up` and `cam.up` stay in `map`'s axes.
    - That also keeps the streaks' and puffs' float32 positions to tens of units round a planet of radius 18 to 70, so the 0.26-unit ship's sheath doesn't shake far out.
  - **`air(ship) → boolean`.**
    1. **The fandom planets, exactly as `scene.js:4490-4509` did.** It is `entering(ship, LANDABLE)`. Then:
       - for `'enter'` while `!open(id)`, `note(`${placeName(id)} has been removed. Give it a minute.`)` once an entry
       - for `'enter'`, `return flyInto(id)` when that is true
       - for `'hot'`, `note(LAND_WORDS.hot(placeName(id)))` once an entry
    2. **The generated bodies.** These are the registry's bodies, as `{ id, at, r }`. `at` is the body's centre in `map`'s frame, `map.worldToLocal(group.getWorldPosition(v))`, and `r` is `body.radius`. (Task 15 adds the near rocky rogues, which aren't bodies.) Then `entering(ship, those)`, and by what the body is:
       - **What a body is** comes from a link-free rule, so it holds with the flight gone: `typeOf(of) = of.type ?? of.row.type`. A planet's or a moon's type is its generator row's (lane 2's). A rogue's isn't on its row: Task 15 gives its `of` a `type = traitsOf(row).type` (lane 4a's catalogue), so the giants' rule reads it without a link.
       - **A gas or ringed giant** (`typeOf(of)` is `gas` or `ringed`): `setShip(turnBack(ship, body))`. Then `note(LAND_WORDS.gas(of.row.name))` once an entry, and `emit({ type: 'land', what: 'turned', id, why: 'gas' })`. It returns false.
       - **A body the link won't land** (`link && !link.landable(of)`), whatever its type: turned back the same way, with `LAND_WORDS.gas` and `why: 'gas'`. The link says no only for a giant's family (lane 5a's `familyOf`), so this is the giants' rule read the flight's way.
       - **A pocket universe**, for a rocky body: the same, with `LAND_WORDS.pocket` and `why: 'pocket'`.
       - **No link**, for a rocky body: nothing. The solid takes it, as lane 2 has it.
       - **`'hot'`**, on any of them: `note(LAND_WORDS.hot(of.row.name))` once an entry, and false. Nothing turns a boosting ship back; it carries on into the solid and crashes, as at a fandom planet (finding 8). The four rules above act on an `'enter'`, checked in the order given.
       - **`'enter'` on a landable body**: start the dive and return true.
         - Call `begin(id)`. `id` is the body's id, upper-case canonical.
         - The spot is `diveSpot({ n, track: velocityOf(ship), speed, R: r })`, in the map's frame.
         - The path is `divePath({ nE: n, hE: h, nS: spot.n, R: r, track })`.
         - Start the show with `reentry.start({ cloud: link.cover(of) })`.
         - With `reduced`, hand off at once (below) and ride nothing.
  - **`ride(dt, t) → boolean`.** The dive's own seconds, `τ = clock() − start`, are on the wall clock, never `dt`.
    - The ship is `at + path.at(τ).p`, with `at` read again each call (the body moves). Its heading and pitch follow the path's tangent and its speed is the step's.
    - It goes through `setShip`. `model()`'s group is placed and turned there, and `model().update(t)` called.
    - `holder.position` is set to `at`.
    - `show.update(dt, { ship: path.at(τ).p, dir, up: n, size: 0.26 × group scale, cam, fx: diveFx(τ), t: τ })`, and `roar(fx.burn + 0.45 × fx.cloud)`.
      - `ship` is the path's own point, from the planet's middle: `|ship|` is `r + h`.
      - `cam` is the camera in `map`'s frame minus `at`: `pos = map.worldToLocal(camera.getWorldPosition(v)) − at`, `look` the same for a point a unit ahead of the camera, and `up` the camera's up turned by the inverse of `map`'s world rotation. `map` is turned by a drag (`scene.js:503`), so the world's frame won't do.
    - At `τ ≥ DIVE.hand`, once: `emit({ type: 'land', what: 'hand', id, colour: link.cover(of), ...link.route(of, { dir, track }) })`.
      - `dir` and `track` are the spot's `n` and `f` taken into the body's own frame. That is the inverse of the body group's world rotation relative to `map`'s, so a body turned on its axis still names the ground under the spot.
    - At `τ ≥ DIVE.hand + DIVE.giveUp`: `cancel()`.
    - It returns true.
  - **`cancel()`**: the show stopped, `hush()`, the ship set at `airTop + ENTRY.clear` over where it went in with speed 0, `end()`, and `emit({ type: 'land', what: 'cancel', id })`, so the page can thaw (`Universe.jsx`'s `landed`).
  - **`forget()`**: the said-once flags cleared (the fandom block's `state.hotSaid = null`).
  - **`diving() → id | null`.**
  - **`debug`** gains `diveAt(id, …)` for a generated id: the registry's body, taken as Task 5's fandom one is. It also gains:
    - `nearest(kind) → id | null`: the registry's nearest landable body for `'rock'`, the nearest giant (by `typeOf`) for `'gas'`
    - `state() → { diving, id, τ, handed, turned, to }`, where `to` is the route the hand-off emitted (null before it)
  - **`dispose()`** also disposes the show (`show.dispose()`, which takes its group out of the holder) and takes the holder out of `map`.
- Produces: the scene's event `{ type: 'land', what: 'hand' | 'turned' | 'cancel', id, why?, to?, state?, colour? }`.
- Produces, in `universe/flight.js` (pure): **`landAction(e, { asked }) → { leave: { id, mode: 'dive', colour }, to, state } | { thaw: true } | null`**. A `'hand'` leaves. A `'cancel'` thaws while `asked` is false and is null once it's true. Anything else is null.

- [ ] **Step 1: Write the failing tests** in `sceneLanding.test.js`, with the fakes of Task 5:
  - a body built at `[1000, 0, 0]`, r 40, with `of` for a rock planet, and one for a gas giant at `[−1000, 0, 0]`
  - a fake `clock` the test moves
  - a fake link: `landable` by type, `route: (of, spot) => ({ to: '/to/' + of.row.id, state: { row: of.row }, spot })`, `cover: () => '#ffffff'`, `dispose: vi.fn()`. The path is neutral on purpose: this test is off the island, and `'/fly/'` in it would be an unmarked reference.
  - a fake `makeShow` whose `update` records its arguments (copied: the show's vectors are reused), with a real `THREE.Group` as its `group`
  - a `map` group turned 0.4 rad about y, and a camera in the scene

  The tests:
  - `'flies into a rocky planet’s air and dives, once'`:
    - a cruising ship just inside `airTop` on −x, sinking, gives `air` true and calls `begin` once with the body's id
    - `diving()` is that id
    - a second `air` call while diving makes no second `begin`
  - `'rides down toward the spot, never nearer than its hover, and hands off once behind the cloud'`:
    - over clock steps of 0.1 s, each `ride` keeps `|ship − at| ≥ r × (1 + DIVE.hover) − 1e−6`
    - `emit` got exactly one `what: 'hand'`, at the first call with `clock ≥ start + DIVE.hand`
    - its `spot.dir` is the spot's `n` in the body's frame: with the body's group turned 0.7 rad about y, it equals `n` turned −0.7 rad
  - `'rides on the wall clock, whatever the frame rate'`: `ride(0.05, …)` called with the clock moving a second a call hands off on the third call.
  - `'plays the entry round the planet’s middle'`, over the same ride:
    - the holder's parent is `map`, and its position equals the body's `at` after each `ride`
    - each `update`'s `ship` has `|ship|` within 1e−6 of `r + path.at(τ).h`, never `|at + p|` (about 1,000 here)
    - its `cam.pos` equals `map.worldToLocal(camera position) − at` within 1e−9, with the map turned
  - `'gives up and flies on if the page never goes'`:
    - at `start + DIVE.hand + DIVE.giveUp`, `end` is called
    - the last `setShip` puts the ship outside the air with speed 0
    - `diving()` is null
    - `emit` got one `what: 'cancel'` with the body's id, after the `'hand'`
  - `'lets the show go with the scene'`: `dispose()` calls the link's `dispose` and the show's, takes the holder out of `map`, and leaves `bodies()` empty (Task 5's test, extended).
  - `'turns back from a gas giant with its line, and never dives'`:
    - `begin` isn't called
    - `note` is called once with `LAND_WORDS.gas(name)` over three frames in the air
    - the ship given to `setShip` has `entering(…, [gas])` null
    - one `what: 'turned', why: 'gas'`
  - `'turns back from a body by the type its of gives'`: a body whose `of` is `{ id, row: { name }, rogue: true, type: 'gas' }`, with no `row.type`, is turned back with `LAND_WORDS.gas(name)`, and `begin` isn't called. With `link: null` too. (Task 15 hands rogues to `air` with such an `of`.)
  - `'turns back from what the link won’t land'`: a rocky-typed body with a fake link whose `landable` is false is turned back with `LAND_WORDS.gas` and `why: 'gas'`.
  - `'turns back in a pocket universe'`: `pocket: true` gives the rocky planet `LAND_WORDS.pocket`.
  - `'says when a ship is too fast to fly in'`: a speed of 12 gives `LAND_WORDS.hot(name)` once, and no `begin`.
  - `'without the flight, a rocky planet’s air takes nothing; a giant still turns you back'`: `link: null`.
  - `'hands off at once with reduced motion'`: `reduced: true` emits `'hand'` from `air`, and `ride` isn't needed.
  - `'flies into a fandom planet as it did'`:
    - `air` with a ship entering `LANDABLE`'s first planet calls `flyInto(id)` and returns its answer
    - with `open` false, the "has been removed" line once
    - boosting, `LAND_WORDS.hot(placeName(id))` once
  - In `flight.test.js`, `'leaves on a hand-off, and thaws on a give-up only before the route is asked for'`: `landAction({ type: 'land', what: 'hand', id, colour, to, state }, { asked: false })` is `{ leave: { id, mode: 'dive', colour }, to, state }`. A `'cancel'` gives `{ thaw: true }` with `asked: false` and null with `asked: true`. A `'turned'` gives null.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/universe/landing src/components/universe/flight.test.js`
Expected: FAIL.
- [ ] **Step 3: Implement, wire `scene.js` and `Universe.jsx`, and count `scene.js`'s lines.**
- [ ] **Step 4: Run the tests.**
Run: `npm test`
Expected: PASS.
- [ ] **Step 5: Add the endless check's steps, and run the island.**
  - **`dive`**, in the new marked block. It runs after lane 2's `system` step, inside a generated system with its bodies built.
    1. Wait until `__universeDebug.landing.nearest('rock')` is an id and `landing.pending() === 0`. If the system has no landable body, `teleport` into the next nearest system (lane 2's `expanse.nearestSystem`) and wait again, up to five systems.
    2. `diveAt(id, SHIP.cruise)`.
    3. Wait until `location.hash` starts with `#/fly/e:`. Don't poll `landing.state()` for the route: `Universe.jsx` navigates `landPlan`'s 350 ms after the hand-off, and at software GL's one or two frames a second a poll can land after the scene is disposed. The route is read from the hash:
       - its id, the path's last part before `?`, is the dived id (`sameSpaceId`, imported from `src/lib/space/address.js`)
       - its query carries `at=` (the dive's spot)
    4. Wait until `window.__FLIGHT__` is there and `__FLIGHT__.groundUnder()` is finite. Task 14 adds `__FLIGHT__.landing`; from then the step checks that:
       - `landing.spot` is not null, so the flight read the hash's `at`. That is also the end-to-end check that `Fly()` reads the router's search (Task 10), not the page's, which is empty under the `HashRouter`.
       - `landing.first`, the ship as the flight made it, is within 1 m of `landing.spot` in x and z. `first` is fixed at creation, so it can't drift with the frames.
    5. Shoot `arrive.jpg`. Record the hand-off's time from `diveAt`, on the wall clock.
  - **`gas`**, after the block, unmarked. Its code and comments name nothing of the flight (no `__FLIGHT__`, no flight route), since a giant turns you back with the flight gone too.
    1. Re-enter generated space as lane 2's `system` step does: open `#/universe`, wait for the scene, and `teleport` into the nearest generated system (`expanse.nearestSystem`). Wait until its bodies are built and `landing.pending() === 0`.
    2. If `landing.nearest('gas')` is null, `teleport` into the next nearest system and wait again, up to five systems, as `dive` does for rock. If none of the five has a giant, the step fails with the five ids, never passes empty.
    3. `diveAt(landing.nearest('gas'))`.
    4. Wait until `landing.state().turned` is that id.
    5. Over 30 frames, the hash stays `#/universe` and the ship stays outside the giant's air.
  - Run `node scripts/flight-island.mjs --check`. Expected: `ok` with the same files on the island and 1 more marked row (the endless check's block).
- [ ] **Step 6: Check it in the browser.**
  - Run `node scripts/universe-endless-check.mjs --quality mid --only system,dive,gas`, in the background (it starts its own server; `--only` runs `start` and the steps named).
  - Then, with the dev server up on 5192, `BASE=http://localhost:5192 node scripts/entry-check.mjs` and `PORT=5192 node scripts/landing-check.mjs`.
  - Expected: exit 0 each, no console errors, and the fandom entries as on the branch before this task.
- [ ] **Step 7: Commit.** `git commit -m "Fly down into a rocky generated planet and the entry takes you to its flight, over the spot; a giant turns you back"`. The body has `scene.js`'s count.

### Task 12: Setting down and lifting off, as rules

**Files:**
- Create: `src/lib/land/flight/touchdown.js`, `src/lib/land/flight/touchdown.test.js`

**Interfaces:**
- Consumes: lane 5a's `planetField`, `roundSpec` (fixture); `flightRules.js`'s `SHIP`, `forwardOf` (passed in, since lib can't import a component: `liftPath` takes `speedMin`).
- Produces:
  - `LAND = { alt: 450, speed: 160, reach: 700, step: 25, foot: 9, slope: 0.12, dry: 2, hover: 30, glide: 3.5, settle: 2, rest: 2.5 }`, `LIFT = { up: 60, rise: 2, climb: 5 }` and `LEAVE = { alt: 4000 }`.
  - **`canLand(ship, groundAt) → boolean`**: the ground is finite, `ship.y − ground ≤ LAND.alt` and `ship.speed ≤ LAND.speed`.
  - **`flatSpot(field, [x, z], { water = null } = {}) → { x, z, h } | null`.**
    - The candidates are the grid points `LAND.step` apart within `LAND.reach`, nearest first, ties by angle from +x.
    - It takes the first with a slope of at most `LAND.slope` and `h ≥ (water?.level ?? −Infinity) + LAND.dry`.
    - The slope is `max(|Δx|, |Δz|) / (2 × LAND.foot)` over central differences at `±LAND.foot`.
  - **`landPath(ship, spot, groundAt) → { T, at(t) → ship }`.**
    - **The glide**, over `LAND.glide` s: the ship's x, z goes straight to the spot's, eased, its yaw turned to face it.
    - Its height is the greater of the eased line and `groundAt + LAND.hover` under it, so a ridge on the way is flown over.
    - **The settle**, over `LAND.settle` s: straight down from `spot.h + LAND.hover` to `spot.h + LAND.rest`.
    - Its speed, pitch and roll ease to 0. `T = LAND.glide + LAND.settle`.
  - **`liftPath(ship, groundAt, speedMin) → { T, at(t) }`.**
    - `LIFT.rise` s straight up by `LIFT.up`, level.
    - Then `LIFT.climb` s with the nose easing up to 0.9 rad and the speed to `speedMin × 3`.
    - `T = LIFT.rise + LIFT.climb`.
  - **`leaving(ship, groundAt) → boolean`**: `ship.y − ground ≥ LEAVE.alt`.

- [ ] **Step 1: Write the failing tests:**
  - `'lands only low and slow over ground that’s in'`: `canLand` at 300 m and 100 m/s is true. At 600 m, at 200 m/s, or over `NaN`, it's false.
  - `'finds the nearest flat dry ground, or none'`:
    - on a flat field the spot is the start itself
    - on `roundSpec({ kind: 'ridges' })`'s field, every spot found has the slope rule and is dry
    - on a field that's all slope (`(x, z) => x`), the answer is null
    - with water at 50 over a flat field at 40, the answer is null
  - `'glides over a ridge, never into it, and settles on the spot'`: on a field with a 200 m ridge between the ship and the spot, `at(t).y ≥ groundAt(at(t).x, at(t).z) + LAND.rest − 1e−6` at 200 steps. `at(T)` is at the spot's x, z and `h + LAND.rest`, with speed 0.
  - `'lifts straight up, then climbs away'`: `at(LIFT.rise).y − y0` is `LIFT.up`. `at(T).pitch` is over 0.8.
  - `'says when the ship is out of the air'`: `leaving` is true at 4,000 m over the ground and false at 3,999.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/lib/land/flight/touchdown.test.js`
Expected: FAIL.
- [ ] **Step 3: Implement.** Pure, with the header in the house style.
- [ ] **Step 4: Run them to see them pass, and the island.** The same command, then `node scripts/flight-island.mjs --check`. Expected: PASS, under a second. Then `ok` with 2 more files on the island (`touchdown.js` and its test) and the same marked rows.
- [ ] **Step 5: Commit.** `git commit -m "The rules for setting a ship down on flat ground and lifting it off again"`

### Task 13: The universe's walker and camera, for any ground

**Files:**
- Modify: `src/components/universe/foot.js`, `src/components/universe/foot.test.js`
- Modify: `src/components/universe/footScene.js`
  - `CAM` (`:182`) moves to `foot.js` (−1)
  - `smooth` (`:133-136`) moves to `foot.js` as an export, since `chaseView` needs it, and footScene takes it on its `./foot` import line (`:98`), where its other 17 uses read it as before (−4, 0)
  - `view`'s on-foot branch (`:3053-3079`): its three cases, `'down'` (`:3060-3064`, "up and away, looking down on you"), first person (`:3065-3067`) and over the shoulder (`:3068-3076`), become one `chaseView` call writing `out.pos` and `out.look` (about −15). `const f` (`:3056`) goes with them; `n`, `head` and `out.up.copy(n)` stay.
  - **What stays where it is:** the kick (`:3080-3086`), which acts after every branch whenever `S.me` is set; the clamp over the sphere (`:3087-3090`); and the easing after it. The flight's walker has no guns, so it never kicks, and nothing of the kick is copied.
  - the party's motion (`:2847-2849`) and `turnRate` (`:1447-1452`) become `motionOf` (about −6)
  - the bound figure loader moves to `crewFigures.js`: `:128` (`const { loadParty, partyUrl } = figuresWith({ bodyAsset, bodyKind, dress });`) and its two-line comment (−3). The imports only it and `:1284` used go too: `:74` (`MESHY, createMeshyCast` from `../rickmorty/portal/meshyCast`) and `:80` (`bodyAsset, bodyKind, dress, withWardrobe` from `../rickmorty/wardrobe/wear`) (−2). One import takes their place: `import { MESHY, crewCast, loadParty, partyUrl } from './crewFigures';` (+1). `figuresWith` leaves `:117`'s import list (0).
  - `:1284`'s `cast ??= createMeshyCast(withWardrobe());` becomes `cast ??= crewCast();` (0). `export { loadParty as loadPartyFigure };` (`:3542`) stays, reading the imported `loadParty`, so the galaxy's surface keeps the name it takes from here.
- Create: `src/components/universe/crewFigures.js`
  - It holds the moved lines, `import { PARTY, figuresWith } from './footFigures';`, and `export const crewCast = () => createMeshyCast(withWardrobe());`.
  - It exports `PARTY`, `MESHY`, `loadParty`, `partyUrl` and `crewCast`.
  - This is how `galaxy/surface/nodes/figures.js` gets its figures without `footScene.js`: `footFigures.js`'s `figuresWith`, bound once with a wardrobe.
  - `crewFigures.js → rickmorty/…` are `footScene.js`'s two edges moved, so `boundary-breaks` doesn't move.
- Modify: `src/components/universe/scene.js`. `FOOT_FOV` (`:305`) moves to `foot.js`, and the scene imports it on its `./foot` import (−1).
- Create: `src/components/universe/shared/foot.js`, `src/components/universe/shared/crew.js`; modify `src/components/universe/shared/shared.test.js`
- Create: `src/components/expanse/flight/footing.js`, `src/components/expanse/flight/footing.test.js`

**Interfaces:**
- Consumes:
  - `foot.js`'s `walk`, `person`, `createJump`, `FOOT`, `METRE`, `rotate`, `flat`
  - lane 5a's `chartOf`, `dirOfLatLon`, `planetField`
- Produces, in `foot.js` (pure):
  - `CAM` (moved as it is), `FOOT_FOV = 56` (moved as it is) and `smooth(a, b, x)` (footScene's, moved as it is).
  - **`chaseView({ head, n, f, pitch, first = false, down = null, metre = METRE }) → { pos, look, up }`** (arrays). It is footScene's on-foot rule, its three cases word for word, in this order:
    - **Stepping down** (`down` a number, footScene's `S.t` in its `'down'` phase): `k = smooth(0, 1, down)`, `look = head` and `pos = head − f·CAM.dist·m + n·(1.5 + 3k)·m`.
    - **First person:** `pos = head + f·0.15·m` and `look = pos + f·6·m − n·pitch·4·m`.
    - **Over the shoulder:**
      - `look = head + f·CAM.look·m − n·pitch·0.8·m`
      - `pos = head − f·CAM.dist·m·cos(pitch) + n·(CAM.dist·m·sin(pitch) + CAM.up·m) + (f × n)·0.45·m`
    - `up = n`.
    - No kick: footScene keeps its own, after every branch (Files).
  - **`easeView(prev, want, dt, rate, reduced) → view`**: each of `pos`, `look` and `up` lerped by `1 − exp(−dt·rate)` (1 when `reduced` or with no `prev`), `up` normalised.
  - **`motionOf(w, prevF, dt, { hurt = 0, down = 0 } = {}) → { move, motion }`**: footScene's (`:2847-2849` with `turnRate`):
    - `move = min(1, |speed| / FOOT.run + |side| / FOOT.run)`
    - `motion = { speed, side, turn, air: h / METRE, hurt, knock: 0.5, down }`
    - `turn` is the signed angle from `prevF` to `w.f` about `w.n` over `dt`, and 0 with no `prevF` or `dt ≤ 0`
- Produces, the faces (each re-exports only):
  - **`universe/shared/foot.js`** (light): `FOOT`, `METRE`, `CAM`, `FOOT_FOV`, `walk`, `person`, `createJump`, `chaseView`, `easeView`, `motionOf` from `../foot`, and `SHIP_NAMES`, `FOOT_WORDS`, `LAND_WORDS` from `../words`.
  - **`universe/shared/crew.js`** (heavy, for a lazy `import()`): `PARTY`, `loadParty as loadPartyFigure` and `crewCast` from `../crewFigures`, and `SHIP_KEY`, `parseShip` from `../crews`. **Never from `../footScene`**: that would pull footScene's whole graph (gunplay, the fandom landings, the physics preload, the troops, the canopy) into the flight's lazy chunk. Its graph is `footFigures.js` (three's loaders, the rigs and clips), the wardrobe and the meshy cast.
  - Both faces' header comments say they are lent "to the planet flight's walk", in words: they are off the island.
- Produces, in `footing.js` (pure; it imports the light face and lib only):
  - `PLANE_R = 1e7` and `SHORE = 0.3`.
  - **`createFooting(spec, ground) → footing`**, where `ground.heightAt(x, z)` gives metres. The flight passes `{ heightAt: groundAt }` (`module.js:194-197`): the finest leaf drawn under the point, else the field. So the feet stand on what is drawn, as the ship crashes on what is drawn ("what the ship sees is what it hits", `groundCore.js:169-171`). The tests pass lane 5a's `planetField(spec)`.
    - `radius = spec.round?.radius ?? PLANE_R`, `R = radius × METRE`, and `chart = chartOf(spec.round?.at ?? dirOfLatLon(0, 0), radius)`.
    - The footing's members:
      - **`stand(x, z, yaw) → w`**: `person(chart.toDir(x, z), f)`, where `f` is the chart's `[−sin yaw, −cos yaw]` (the flight's forward) carried onto the sphere.
      - **`step(w, input, dt, obstacles = []) → w`**: `walk(w, input, dt, R, obstacles mapped to { n: chart.toDir(x, z), r: r × METRE })`.
        - A step whose new point's ground is under `water.level + SHORE` keeps `w.n`, takes the new `f`, and has speed and side 0.
      - **`at(w) → [x, y, z]`**: metres in the flight's frame. `[x, z] = chart.toChart(w.n)` and `y = ground.heightAt(x, z) + w.h / METRE`. A height that isn't finite counts as the last finite one under the walker (0 at first), so `at` is never NaN.
      - **`floor(x, z) → metres`**: `ground.heightAt(x, z)`, or that last finite height where it isn't finite. Never NaN. The walker's camera stands on it (Task 14).
      - **`yaw(w) → radians`**, the flight's yaw of `w.f`, read from `chart.toChart` of a point 1 m ahead.
      - **`frame(w, tall) → { head, n: [0, 1, 0], f: [fx, 0, fz] }`**: in metres, for `chaseView({ …, metre: 1 })`, with `head = at(w) + [0, tall × 0.92, 0]`.
      - `R`, `chart`.

- [ ] **Step 1: Write the failing tests.**
  - `foot.test.js`:
    - `'chases from over the right shoulder, as the landing camera did'`. The oracle is `footScene.js:3060-3078`'s three cases with `smooth` (`:133-136`), copied into the test file before the move as a plain function over `THREE.Vector3`, in map units. Over 100 seeded `{ head, n, f, pitch, phase, t }`, a third in each of `'down'` (with `t` in 0…1.5, so `k` reaches 1), first person and over the shoulder, `chaseView` with `first` and `down` set as footScene sets them equals the oracle to 1e−12.
    - `'leaves the kick to the scene'`: `chaseView` takes no `kick`, and `footScene.js`'s source still holds its kick block (`kick * 0.35 * k`, `kick * 0.05 * k`) after the `chaseView` call, read as text.
    - `'moves a figure as the landing did'`: the same for `motionOf` against `:2847-2849` and `turnRate` (`:1447-1452`), copied the same way.
    - `'eases a view, at once with reduced motion'`.
    - `'reads a walker’s motion'`: the turn is `+π/2 / dt` for a quarter turn left, and `move` is 1 running.
  - `shared.test.js`: `'the landing’s faces lend exactly their names'`, a test of its own beside `FACE`: `Object.keys` of each new face, sorted, equals its list, and each name is defined. (`FACE`'s `typeof` rule takes no string, and `crew.js` lends `SHIP_KEY`, a string.)
  - `shared.test.js`: `'the crew face never reaches footScene'`. Walk `crew.js`'s static imports, as lane 3's `universe/places/weight.test.js` walks them: none reaches `universe/footScene.js`. (It names only universe files, so it needs no mark.)
  - `footScene.figures.test.js`, unchanged, still passes: the moved binding is the same call. This file names nothing of the flight. The check that nothing under `expanse/flight/` imports `crew.js` statically is the flight's own, in Task 14's `walker.test.js`: in this file, off the island, the path `expanse/flight` would be an unmarked reference.
  - `footing.test.js` (with `roundSpec()` and hoth's plane spec):
    - `'walks the planet’s own sphere, at the universe’s pace'`: ten seconds of `{ move: 1 }` from `stand(0, 0, 0)` go `10 × FOOT.walk / METRE` m (±2%) north, along −z.
    - `'keeps its feet on the ground it’s given'`: at 200 steps of a walk, `at(w)[1] − ground.heightAt(x, z)` is `w.h / METRE`, and never under 0. A `ground` that answers NaN for a step keeps the last height, never NaN.
    - `'stops at the shore'`: on an ocean round spec, walking out to sea never puts `at(w)`'s ground under `level + SHORE − 1e−9`.
    - `'goes round the ship'`: an obstacle `{ x: 0, z: −10, r: 6 }` is never nearer than `6 + FOOT.radius / METRE − 1e−6` m.
    - `'walks a plane planet too'`: hoth's, ten seconds north is the same distance, and `at` is finite.
    - `'jumps and comes down where the ground is'`: on a slope, a jump lands with `h = 0`.
    - `'is never NaN'`: 1,000 random inputs, finite throughout.
    - `'answers a floor anywhere'`: `floor(x, z)` equals `ground.heightAt(x, z)` where that's finite, and the walker's last finite height where it's NaN.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/universe/foot.test.js src/components/universe/shared src/components/expanse/flight/footing.test.js`
Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Move the rules out of `footScene.js`, which then calls `chaseView` (`{ head: head.toArray(), n: w.n, f: w.f, pitch: S.cam.pitch, first: S.cam.first, down: S.phase === 'down' ? S.t : null }`), `easeView` and `motionOf` with `metre: METRE`, in the map's units, as it did. Its kick (`:3080-3086`), its sphere clamp (`:3087-3090`, `minR`) and its easing stay where they are, after the `chaseView` call, in that order.
  - Move the figure binding into `crewFigures.js`.
  - Count `footScene.js`'s and `scene.js`'s lines. Run `node scripts/health.mjs --only boundary-breaks,cycles`: both as before the task.
- [ ] **Step 4: Run the universe's and the flight's tests, and the island.**
Run: `npx vitest run src/components/universe src/components/expanse && node scripts/flight-island.mjs --check`
Expected: PASS, `footScene.figures.test.js` and every foot test unchanged. Then `ok` with 2 more files on the island (`footing.js` and its test) and the same marked rows; `universe/crewFigures.js`, `universe/shared/foot.js`, `crew.js` and `shared.test.js` name nothing of the flight, comments included.
- [ ] **Step 5: Check the hand-made landings in the browser.**
  - With the dev server up, run `node scripts/landing-check.mjs`, then `node scripts/entry-check.mjs`.
  - Expected: both pass as on the branch before this task, with no console errors. The rule is moved, not changed, and Step 1's oracle test is what pins that.
- [ ] **Step 6: Commit.** `git commit -m "The universe's walk, its camera behind you and its figures' motion, for any ground"`. The body has `footScene.js`'s and `scene.js`'s counts.

### Task 14: Landing, walking and taking off in the flight

Still to do on main: the flight's module, keys, crash rule, HUD and `lib/view.js` are as the October plan read them (unchanged since `cc5e2eaf`; `shared.js`'s lines moved by lane 5a's read-only rule, given below). The flight core's lanes (`lib/combat/flight/`, `runtime/hud/flight/`) are the maps' and touch none of it.

**Files:**
- Create: `src/components/expanse/flight/keys.js` (pure).
  - `KEYS`, `AXES` and `inputOf` move here from `module.js` (`:32-44`, `:120-130`) unchanged, and `module.js` re-exports them (`export { KEYS, AXES, inputOf } from './keys';`), so `module.test.js:3` and every importer read them where they did.
  - `SHARED_KEYS` moves here from `shared.js:44` unchanged, and `shared.js` re-exports it (`shared.test.js:2` and `:97` unchanged).
  - Why: `module.js` imports three (`:18`) and `shared.js` the durable client and Supabase (`:32-34`), so a pure `landing.js` can't take its keys from either. `module.js` importing `landing.js` importing `module.js` would also be a new cycle, and `cycles` is at its budget of 5.
- Create: `src/components/expanse/flight/landing.js`, `landing.test.js` (the phases, pure), `src/components/expanse/flight/walker.js`, `walker.test.js` (drawn)
- Modify: `src/components/expanse/flight/module.js`
  - `create` (`:137-314`) makes the landing and the walker, binds the keys by phase, and steps, anchors and draws by phase
  - the crash rule and the respawns act in `'fly'` alone
  - `world.landing` for the checks
- Modify: `src/components/expanse/flight/groundCore.js` and `ground.js`. `depthUnder(x, z) → d | −1`: the depth of the finest leaf shown under a point, from `heightUnder`'s own loop (`groundCore.js:172-176`). The check reads it; nothing draws by it.
- Modify: `src/components/expanse/flight/scene.js`. `createFlightScene` gains `look(view, at)`: the camera set from a walker's view, minus the origin, the sky and the sun round it, and `camera.fov` from `FOOT_FOV` (back to 62 in `place`). It also gains `park(ship, at)`: the ship's model placed, the camera untouched.
- Modify: `src/components/expanse/flight/FlightHud.jsx`
  - one prompt, by phase (below)
  - the way back, through the kit's `Objective`
  - the Menu's `Take off` item
- Modify: `src/components/guide/pages.js`. The new keys go in the `'/fly'` block (`:229-258`), already marked, so they go with the flight.
- Modify: `src/pages/Fly.jsx`
  - `onEvent` takes `'landing'` (HUD state, set only when it changes) and `'leave'`
  - on `'leave'`, `setLeaving(true)` (Task 10's): the cover, always drawn, comes up in its colour (the cloud's from the route, else `spec.palette.skyHigh`), for a flight entered from the universe and one reached by link alike. After `LEAVE_FADE` seconds (0 with reduced motion) it navigates to `universePathFor(pathname)` with `{ state: { from: 'fly' } }`
  - `onLanding(what)` is `api()?.landing?.[what]?.()`
- Modify: `src/lib/view.js`, `src/lib/view.test.js`.
  - `universePathFor` (`:35-39`) gains a marked block for `/fly/e:…`. Its import of `parseSpaceId` and `spaceId` from `./space/address` is a marked row too, since only the block uses them.
  - The new cases in `view.test.js` are a marked block of their own.
- Modify: `scripts/lib/flight-island.mjs`. `ISLAND.rows` gains `'src/lib/view.js'` and `'src/lib/view.test.js'`.
- Modify: `scripts/universe-endless-check.mjs`. The `ground` and `back` steps, inside Task 11's marked block.

**Interfaces:**
- Consumes:
  - Task 12's `LAND`, `LIFT`, `LEAVE`, `canLand`, `flatSpot`, `landPath`, `liftPath`, `leaving`
  - Task 13's `createFooting`, and the faces' `LAND_WORDS`, `FOOT_WORDS`, `SHIP_NAMES`, `chaseView`, `easeView`, `motionOf`, `FOOT_FOV`
  - `flightRules.js`'s `SHIP`, `crashed`; the HUD kit's `Prompt` (with `alt`), `Objective`, `MenuItem`, `far`
  - the runtime's snapshot: `snap.pressed`, the codes pressed since the last sample (`src/runtime/input.js:51`, `:171`), beside `snap.action`, which is a key held
  - `lib/hooks`' `local`; lane 5a's `canonicalId`; Task 0's `parseSpaceId`, `spaceId`
- Produces, in `keys.js` (pure): `KEYS`, `AXES`, `inputOf` and `SHARED_KEYS`, as they were.
- Produces, in `landing.js` (pure; it imports `keys.js`, `flightRules.js`, `lib/land/flight/touchdown.js` and the light face `universe/shared/foot.js`):
  - `LEAVE_FADE = 0.6` (s): the cover's fade on the way back up.
  - **The key sets:**
    - `flyKeys({ walkable, canLeave }) → keys`: `{ ...KEYS, ...SHARED_KEYS }`, with `land: ['KeyL']` when `walkable` and `takeoff: ['KeyT']` when `canLeave`. On a named world neither is added, so the flight binds exactly what it binds today, and `module.test.js:41` holds unchanged.
    - `DOWN_KEYS = { out: ['KeyG'], takeoff: ['KeyT'], faster: KEYS.faster }`
    - `WALK_KEYS = { forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], stepL: ['KeyQ'], stepR: ['KeyE'], run: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], board: ['KeyG'] }`, as the universe's `FOOT_KEYS` (`scene.js:304`)
    - `WALK_AXES = { move: ['back', 'forward'], turn: ['left', 'right'], strafe: ['stepL', 'stepR'] }`
  - **`pressed(snap, codes) → boolean`**: `codes.some((c) => snap?.pressed?.has?.(c))`. L, G, T and the throttle's lift-off act on a press, once, never while held. The walker's jump is `createJump`'s `hold(snap.action('jump'))`, which already makes a held key one jump.
  - **`walkInput(snap, jump) → { move, turn, strafe, run, jump }`**, the stick added in as `inputOf` adds it.
  - **`createFlightLanding({ spec, field, groundAt, footing, walkable, canLeave, climbOut, tell, now = () => performance.now() / 1000 }) → landing`** (`field` is the module's `planetField(spec)`, for `flatSpot`):
    - **Who lands.** `walkable` is a generated planet with ground (`Boolean(canonicalId(spec.id)) && !spec.soft`). `canLeave` is a generated place, which has an orbit to go back to (`Boolean(canonicalId(spec.id))`). The fifty named worlds have neither, and their flight is as today. A gas giant's cloud deck has no ground to land on.
    - **`climbOut`**: only a flight entered from the universe (`props.from === 'universe'`, Task 10) leaves it by climbing past `LEAVE.alt`. Today `/fly/e:…` has no ceiling (`flightRules.js:24-34`), so a visitor who came from the Menu or a link keeps flying as high as they like, and leaves by the Menu's Take off.
    - `phase`: `'fly' | 'land' | 'down' | 'walk' | 'lift' | 'leave'`.
    - **`keys() → { keys, axes }`** for the phase:
      - `'fly'`: `flyKeys({ walkable, canLeave })` and `AXES`
      - `'land'`, `'lift'` and `'leave'`: `{}` and `{}` (the path flies the ship; nothing is pressed)
      - `'down'`: `DOWN_KEYS` and `{}`
      - `'walk'`: `WALK_KEYS` and `WALK_AXES`
    - **`step(ship, snap, dt, touch = 0) → { ship, walker }`**. `touch` is the HUD's throttle button (−1, 0 or 1). By phase:
      - **`'fly'`**: the ship is the module's, flown as today; the landing only reads presses.
        - `L` pressed (or `land()`), with `walkable` and `canLand`: `'land'` toward `flatSpot(field, [ship.x, ship.z], { water: spec.water })`, on `landPath`. With no spot it tells `toast` `LAND_WORDS.rough` and stays.
        - `T` pressed (or `takeoff()`), with `canLeave`: `'leave'`.
        - `climbOut` and `leaving(ship, groundAt)`: `'leave'`.
      - **`'land'`**: `landPath` on the clock `now()`, then `'down'` at its end.
      - **`'down'`**: the ship held at rest.
        - `G` pressed: the walker is `footing.stand(…)` 9 m to the ship's left and 2 m back, facing as the ship does, and the phase is `'walk'`.
        - `T` pressed: `'lift'`, bound for `'leave'`.
        - `faster` pressed, or `touch > 0`: `'lift'`, bound for `'fly'`, so a visitor can fly on over the planet.
      - **`'walk'`**: `footing.step(walker, walkInput(snap, jump), dt, [{ x: ship.x, z: ship.z, r: 6 }])`. `G` pressed within `BOARD` m of the ship's middle goes back to `'down'`. Pressed further off, it does nothing.
      - **`'lift'`**: `liftPath` on `now()`, then the phase it was bound for.
      - **`'leave'`**: tells `toast` `LAND_WORDS.leaving(spec.name)` and `'leave'`, each once, and holds.
    - **`land() → [x, z] | null`**, `out()`, `board()`, `takeoff()`: the HUD's buttons and the checks press these, as the keys do. `land()` answers the ship's x and z as it was pressed when a landing starts, and null when none does. In `'fly'`, `takeoff()` with `canLeave` goes straight to `'leave'`.
    - **`info() → { phase, can: { land, out, in, takeoff, leave }, back: { dist } | null, rough }`**:
      - `land` is true in `'fly'` with `walkable` and `canLand(ship, groundAt)`
      - `out` and `takeoff` are true while `'down'`
      - `in` is true in `'walk'` within `BOARD`
      - `leave` is true in `'fly'` with `canLeave`
      - told as `'landing'` when it changes, at most four times a second
- Produces, in `walker.js`: `GROUND_CLEAR = 0.35` (m), and **`createWalker(root, { footing, load = () => import('../../universe/shared/crew') }) → walker`**:
  - **`kind`**: null until the crew face has loaded, then `parseShip(local.get(SHIP_KEY)) ?? 'falcon'`, the ship the visitor flies in the universe.
  - **`begin(w)`**: a code-built stand-in (a capsule 1.8 m tall), then the crew's lead figure. That is `PARTY[kind][0]` through `loadPartyFigure(spec, crewCast())`, scaled by `1 / METRE`, in place of the stand-in once loaded.
  - **`update(dt, w, at)`**: placed at `footing.at(w) − at`, turned to `footing.yaw(w)`, and animated with `motionOf` (`fig.update`, `fig.after`, `loco.drop`, as `footScene.js:2850-2857` does).
  - **`view(dt, w, at) → { pos, look, up }`**: `easeView(prev, want, dt, 12)`, minus `at`, where `want` is `chaseView({ ...footing.frame(w, tall), pitch: 0.22, metre: 1 })`.
    - **Never under the ground.** `GROUND_CLEAR = 0.35` m, as `footScene.js:3087-3090`'s `minR` keeps the camera over a sphere. `want.pos[1]` is lifted to at least `footing.floor(pos[0], pos[2]) + GROUND_CLEAR`, and so is the eased `pos`, so easing between two points over a ridge never dips under it.
    - `walk()` has no slope limit, and generated planets have ridges, canyons and mesas. Facing downhill with a rise behind you, the chase camera (`CAM.dist` 3.4 m back, about 2.9 m up) would otherwise be inside the hill.
  - **`info(w, ship) → { dist, near, who }`**: the distance on the chart to the ship's middle, whether it's within `BOARD`, and the figure's name.
  - `end()`, `dispose()`.
- Produces, in `module.js`:
  - `walkable`, `canLeave` and `climbOut` as above, from `spec` and `props.from`. The footing is `createFooting(spec, { heightAt: groundAt })`.
  - **Binding.** `const { keys, axes } = landing.keys(); rt.input.bind(keys, { axes });` at creation and again on every phase change. (`landing.keys()` is one object: spread into the call, it would throw.)
  - **The crash rule by phase.** In today's `step` (`:242-276`), the respawn after a crash (`:245-252`) and `crashed` with its 'Too low: back up you go.' (`:262-265`) run in `'fly'` alone. In every other phase `landPath`, `liftPath` or the parked ship own the ship, and `LAND.rest` (2.5 m) is under `SHIP.clearance` (3 m).
    - **One respawn.** Today there are two closures that set `down`: the shared world's (`respawn: () => (down = true)`, `:211`, a turret's bolt through your shield) and `world.respawn()` (`:228-230`, the checks'). Both become one, `const respawn = () => { if (landing.phase === 'fly') down = true; };`, declared before `createSharedWorld`, handed to it as `respawn` and given to `world` as `respawn`. So a parked ship is never sent 200 m up while you walk, by either path.
    - **`down` is cleared on every phase change**, with the rebinding, so a respawn asked for in one phase never fires in the next: a ship that lifts off (`faster` → `'lift'` → `'fly'`) flies on from where `liftPath` left it.
  - **The ground streams round who you are.** `ground.update` takes the ship in every phase but `'walk'`, and there `{ x, y, z }` of `footing.at(walker)`. `anchor()` is the walker's `at` in `'walk'`, else the ship's.
  - `shared.step(dt, ship, snap)` runs in every phase (the pilots, the turrets, the room). Its keys are bound in `'fly'` alone, so B, X and Space do nothing on foot, and its prompt shows in `'fly'` alone (below).
  - The told `'landing'` info gains `ship: SHIP_NAMES[walker.kind] ?? null`.
  - `world.landing = { get phase, land, out, board, takeoff, spot: props.landing?.start ?? null, first, walker }`:
    - `first` is a copy of the ship as `create` made it, fixed, for the checks
    - `walker` is `{ at: () => [x, y, z] | null, teleport(x, z), depth: () => ground.depthUnder(x, z), under: () => ground.heightUnder(x, z) }`. `depth` and `under` read at the walker's x and z while there is a walker (`'walk'`), and at the ship's otherwise. So in `'down'`, before `out()` has made a walker, they answer for the ground under the parked ship (the `ground` step's 3).
- Produces, in `FlightHud.jsx`. It takes `landing` (the told info) and `onLanding(what)`. **One prompt** at the foot, with at most one `alt`, by phase:
  - **`'fly'`**:
    - with `can.land`: `<Prompt k="L" verb={FOOT_WORDS.land} …>`. Its `alt` is the shared world's one action when it offers exactly one (`B Build turret` or `X Take down`).
    - When the shared world offers both, today's prompt stands as it is (B with X as its `alt`, `FlightHud.jsx:19-20`), and L still lands.
    - Without `can.land`, today's prompt as it is.
  - **`'down'`**: `<Prompt k="G" verb={FOOT_WORDS.out} alt={<Prompt k="T" verb={FOOT_WORDS.takeoff} …/>} …/>`.
  - **`'walk'`**: `<Prompt k="G" verb={FOOT_WORDS.in(landing.ship)} …/>` when `can.in`, else none.
  - **`'land'`, `'lift'`, `'leave'`**: none.
  - Each `Prompt` has `touch={touch}` and `onClick={() => onLanding(what)}`.
  - `<Objective text={FOOT_WORDS.back(landing.ship, far(back.dist))} />` while walking.
  - A `MenuItem` `FOOT_WORDS.takeoff` when `can.leave`.
  - On touch: while `'down'`, the throttle's `+` lifts off and flies on (`world.throttle(1)`, the `touch` above); while `'walk'`, the Stick walks (`walkInput` adds `snap.stick`) and the throttle buttons do nothing.
- Produces, in `guide/pages.js`'s `'/fly'` block (the copy rules: key first, sentence case, British spelling):
  - in its flying rows: `['L', 'Land, on a planet you came down to from the universe: low and slow, on the nearest flat ground']` and `['T', 'Take off, back out to orbit of that planet']`
  - a group `{ label: 'Landed', rows: [['G', 'Get out, and back in by the ship'], ['T', 'Take off to orbit'], ['Shift / R', 'Lift off and fly on']] }`
  - a group `{ label: 'On foot', rows: [['W S / ↑ ↓', 'Walk and back up'], ['A D / ← →', 'Turn'], ['Q E', 'Step aside'], ['Shift', 'Run'], ['Space', 'Jump']] }`
  - touch rows: `['Land', 'The button at the foot, low and slow']`, `['Get out', 'And get back in, by the ship']`, `['Take off', 'Back out to orbit']`, `['Stick', 'Walk, on foot']`
- Produces, in `lib/view.js`, two marked blocks and a marked import row:

  ```js
  import { parseSpaceId, spaceId } from './space/address'; // planet flight
  …
  // planet flight: begin
  // (a generated planet's flight goes back to that planet, in orbit)
  const FLOWN = /^\/fly\/(e:[^/?#]+)/i;
  const flownBack = (pathname) => {
    const p = parseSpaceId(FLOWN.exec(pathname)?.[1] ?? '');
    return p && p.planet !== undefined ? `/universe/${spaceId([p.sx, p.sy, p.sz], p.system, p.planet, ...(p.moon !== undefined ? [p.moon] : []))}` : null;
  };
  // planet flight: end
  ```

  and, first in `universePathFor`:

  ```js
    // planet flight: begin
    const back = flownBack(pathname);
    if (back) return back;
    // planet flight: end
  ```

  Any other `/fly` path falls through to today's rule. That is `/universe/starwars`, through the flight's page row in `universes.js:127`, for `/fly`, `/fly/hoth` and an id that doesn't parse.

- [ ] **Step 1: Write the failing tests.**
  - `landing.test.js` (a flat field at 40, a fake footing from Task 13 over it, a fake `now`, `tell` recorded; a snapshot is `{ keys, pressed, action, axis, stick }`, with a code in `pressed` on the frame it goes down only):
    - `'sets down where L finds flat ground, and only low and slow'`:
      - `L` at 600 m does nothing
      - at 300 m and 100 m/s it goes to `'land'`, then to `'down'` once `now` passes `landPath`'s `T`
      - the ship ends at the spot's `h + LAND.rest`, with speed 0
      - `land()` answers the ship's `[x, z]` as pressed, and null when it can't land
    - `'says when there’s nowhere flat'`: over an all-slope field, `L` tells `toast` `LAND_WORDS.rough` and stays `'fly'`.
    - `'gets out, walks, and gets back in only by the ship'`:
      - `G` while down gives `'walk'` with the walker 9 m to the ship's left
      - `G` 40 m off does nothing
      - `G` within `BOARD` gives `'down'`
    - `'acts on a press, never while held'`: `G` held for 10 frames from `'down'` (in `keys` all ten, in `pressed` on the first only) ends in `'walk'`, and the phase told changed once. The same for `L` (one landing) and `T` (one lift).
    - `'takes off and climbs out to orbit, telling the page once'`: `T` while down gives `'lift'` then `'leave'`, with `tell('leave')` and the `LAND_WORDS.leaving` toast exactly once each.
    - `'flies on from the ground'`: while down, `faster` pressed gives `'lift'` then `'fly'`, never `'leave'`. So does `touch = 1`.
    - `'leaves the air by climbing when it came from the universe, or at once from the menu'`: with `climbOut`, a ship at `LEAVE.alt` in `'fly'` goes to `'leave'`, and so does `takeoff()`.
    - `'keeps the sky open for a flight it didn’t come down to'`: with `canLeave` and no `climbOut`, a ship at `LEAVE.alt × 2` stays `'fly'`; `takeoff()` still goes to `'leave'`.
    - `'never lands on or leaves a named world'`: with `walkable` and `canLeave` false, `L`, `T`, `takeoff()` and the climb do nothing; `can.land` and `can.leave` are false; `keys()` in `'fly'` equals `{ ...KEYS, ...SHARED_KEYS }` exactly.
    - `'gives each phase its own keys'`:
      - in `'fly'`, no walking action is bound (`jump`, `board`, `stepL`, `stepR`), and `fire` is still `['Space']`
      - in `'walk'`, no flying action is bound (`fire`, `build`, `unbuild`, `faster`, `land`, `takeoff`)
      - `'down'` binds exactly `out`, `takeoff` and `faster`
      - `'land'`, `'lift'` and `'leave'` bind nothing
  - `walker.test.js` (Node, three; `load` a fake resolving a figure with `update`, `after` and a `model` group):
    - `'stands a stand-in at once, then the crew’s figure'`
    - `'sits the figure on the ground, minus the origin'`
    - `'views from over the shoulder, eased'`: on flat ground, the first `view` equals `chaseView(...)` minus `at`.
    - `'keeps the camera over the ground behind'`: on a ground stub flat at 0, with a step 2 m high starting 1 m behind the walker, the walker facing away from it, 60 `view` calls (walking, turning, standing) each give `pos[1] + at[1] ≥ floor(pos[0] + at[0], pos[2] + at[2]) + GROUND_CLEAR − 1e−9`.
    - `'says how far the ship is, and when it’s near'`
    - `'frees the figure on dispose'`
    - `'reaches the crew only lazily'`: walk the static imports of every file under `src/components/expanse/flight/` (as lane 3's `universe/places/weight.test.js` walks them). None reaches `universe/shared/crew.js` or `footScene.js`, and `walker.js` names the crew face in an `import()` alone. This test is on the island, so it may name the flight's folder.
  - `module.test.js`:
    - `'binds its keys, and flies the ship from them'` (`:38`) stays as it is: Hoth binds `{ ...KEYS, ...SHARED_KEYS }`.
    - `'rebinds the keys as the phases change, and unbinds on dispose'`: on a generated round spec where `flatSpot` finds ground from the start (the test picks one from lane 5a's fixtures first, and asserts it did), drive it through `world.landing.land()`, `out()`, `board()`. Use `vi.useFakeTimers({ toFake: ['performance'] })` to move the landing's clock.
    - **Real ground for the crash rule.** `fakeRt({ answer: true })`: its pool's `request` answers a leaf job in process, as `mapWorker.test.js` runs `terrain.worker.js`. The answer is `Promise.resolve({ ...makeLeaf(msg.spec, msg.leaf, { n: msg.n, field, tier: msg.tier }), key: msg.key })`, with one `planetField(spec)` per spec id. A `type: 'raster'` job stays pending, as today. Without `answer`, `request` never resolves (`module.test.js:24`), so no leaf is ever shown, `heightUnder` is NaN (`groundCore.js:194`) and `crashed(ship, NaN)` is false (`flightRules.js:41`): a crash test on that rig passes whatever the code does. Between steps the test awaits `new Promise((r) => setTimeout(r, 0))`, so the answers land and the next `update` shows them. (The test is on the island, so it may import `lib/land/flight/*`.)
    - `'puts a ship under the clearance back up, once the ground is in'`, written and run **before any change to `module.js`**, on Hoth with `answer: true`:
      - step until `world.groundUnder()` is finite, at most 200 steps, and assert it is
      - `world.ship = { y: world.groundUnder() + 2.5, pitch: 0, speed: SHIP.speedMin }`, then one step
      - the toast says `'Too low: back up you go.'` and the ship's `y` rose by more than 150 m
      - It passes on today's code, which shows the rig fires the rule. It passes after, since `'fly'` keeps the rule.
    - `'never sends a landed ship back up'`, on a generated round spec with flat ground under its start (as above), `from: 'universe'`, `answer: true`:
      - step until the ground under the ship is in, then `world.landing.land()`, then step (moving `performance`) until `phase` is `'down'`
      - **the premises**, asserted: `LAND.rest < SHIP.clearance`; `world.groundUnder()` is finite; `world.ship.y − world.groundUnder() < SHIP.clearance`. So today's rule would fire here.
      - in `'down'`, 60 steps, then `out()` and in `'walk'`, 60 steps: `world.ship.y` stays equal to its value on reaching `'down'` (that is `spot.h + LAND.rest`), and no toast says `'Too low: back up you go.'`
      - both paths to a respawn, each in `'walk'` and again after `board()` in `'down'`, then 10 steps each, leave `y` unchanged:
        - the turret's: the `respawn` option `createSharedWorld` was handed, read through a `vi.mock` of `./shared` that wraps the real `createSharedWorld` and records its options (so `SHARED_KEYS` and the rest are the real ones)
        - the checks': `world.respawn()`
      - then `faster` pressed (one frame in `pressed`), and steps through `'lift'` into `'fly'` and 60 more: no step moves `y` by more than 50 m. Without the clear on a phase change, the respawn asked for while parked would fire on the first step in `'fly'`, a jump of about 200 m.
      - again from `'down'`: `world.respawn()`, then `takeoff()`, and steps through `'lift'`: no step moves `y` by more than 50 m
    - `'anchors the origin and streams the ground round the walker'`: in `'walk'`, after `world.landing.walker.teleport` 300 m off, `anchor()` is the walker's `at`, and the next leaves the ground asks for (`rt.asked`) are round the walker's cell, not the ship's.
  - `view.test.js`, a new marked block (`// planet flight: begin` … `end`):
    - `'sends a generated planet’s flight back to it in orbit'`: `universePathFor('/fly/e:1,0:0:1')` is `'/universe/E:1,0:0:1'`, and `'/fly/E:2,-3,1:0:0:1'` gives `'/universe/E:2,-3,1:0:0:1'`.
    - `'keeps the other flights’ way out as it was'`: `'/fly'`, `'/fly/hoth'` and `'/fly/e:junk'` each give `'/universe/starwars'`, as they do today.
    - The file's existing cases are untouched, outside the block.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/expanse/flight src/lib/view.test.js`
Expected: FAIL, but `'puts a ship under the clearance back up, once the ground is in'` passes on the unchanged `module.js`. That pass is the rig's proof: the ground is in and today's rule fires.
- [ ] **Step 3: Implement and wire everything but the crash rule.** Leave `:245-252`, `:262-265` and the shared world's `respawn` (`:211`) as they are for now. `module.js` stays under 800 lines: the phases are `landing.js`'s, the keys `keys.js`'s and the drawing `walker.js`'s.
Run: `npx vitest run src/components/expanse/flight/module.test.js -t 'never sends a landed ship back up'`
Expected: FAIL, on the `'Too low: back up you go.'` toast in `'down'` and a jump of about 200 m. This is the failure the guard is for, seen with real ground.
- [ ] **Step 4: Act on the crash rule and the respawns in `'fly'` alone** (the Interfaces' "The crash rule by phase"). Run the same command. Expected: PASS. Then run `node scripts/health.mjs --only cycles,boundary-breaks`: both as before the task.
- [ ] **Step 5: Run the tests and the island.**
Run: `npm test && node scripts/flight-island.mjs --check`
Expected: PASS, then `ok` with 5 more files on the island (`keys.js`, `landing.js` and its test, `walker.js` and its test) and 4 more marked rows (`view.js`'s import row and two blocks, and `view.test.js`'s block). `pages.js`'s new rows are inside its existing block.
- [ ] **Step 6: Add the endless check's steps**, inside Task 11's marked block.
  - **`ground`:**
    1. Continue from `dive`.
    2. As soon as `__FLIGHT__.groundUnder()` is finite, `const from = __FLIGHT__.landing.land()`. If it answers null (no flat ground in reach: the toast says so), ask again as the ship flies on, waiting on the condition that it answers, up to 60 s.
    3. Wait until `phase` is `'down'`. The ship's x, z is within `LAND.reach + 1` m of `from`, the point it was pressed at, and its height is `walker.under()`'s ground there plus `LAND.rest`, within 0.5 m. (The arrival's own spot is the `dive` step's to check: the ship flies on between, a few metres a frame.)
    4. Shoot `down.jpg`.
    5. `out()`, then wait for `'walk'`.
    6. Hold `W` until the walker's `at` has moved 2 m, waiting on that condition, then let go. Its height is `walker.under()` within 0.01 m.
    7. Shoot `walk.jpg`, and the same at 390 × 844 (`walk-phone.jpg`) with the HUD's prompt in the frame.
    8. **A long way off.** Read `d0 = walker.depth()` by the ship, where the ground has long been in. `teleport` the walker 300 m along its heading, and wait until `walker.depth()` is `d0` again, up to 120 s: the finest leaves have followed. Its height is `walker.under()` within 0.01 m.
    9. `teleport` the walker 6 m from the ship, `board()`, and wait for `'down'`.
  - **`back`:**
    1. `takeoff()`.
    2. Wait until `location.hash` is `#/universe/E:…`, the same place (`sameSpaceId`) as the planet dived at.
    3. Wait until `__universe().place` (lane 3) is that id and the ship is within the planet's park distance plus 1 of it, facing it (`dot > 0.99`).
    4. Shoot `orbit.jpg`.
- [ ] **Step 7: Check it in the browser.**
  - Run `node scripts/universe-endless-check.mjs --quality mid --only system,dive,ground,back`, in the background.
  - Then `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --quality mid --routes /fly/hoth,/fly/<id>`, and the same with `--phone` for the touch HUD.
  - Expected: exit 0 both, no console errors, and `/fly/hoth`'s numbers as before.
- [ ] **Step 8: Commit.** `git commit -m "Set down on a generated planet, step out and walk it, get back in and climb out to orbit of the same planet"`

### Task 15: Rocky rogue planets land (after lane 4a)

Lane 4a's hand-on: a rocky rogue planet's card says `land: true` (`universe/things/cards.js:24`, `land: (row) => traitsOf(row).land`), but its id is a thing's, `E:…:w<n>`, which lane 5a's ids refuse. Lane 4a is on main, so this task no longer waits.

**What main has, against the October plan.** There is no `things/looks/rogue.js`, and lane 4a's drawers draw no rogue (`things/shapes.js`'s `DRAWN` has none). A rogue world is one of lane 2's lattice things (`expanse/gen/things.js`, kind `'rogue'`, `size` 100 to 260, its id `spaceId(…, { wonder: n })`), and lane 2's `expanse/scene/nearThings.js` draws every rogue within `MESH_NEAR` (30 sizes) as one instance of a plain ball (`shapeOf`'s sphere, `MeshStandardMaterial` in lane 2's `#4a3f38`). It is no `buildBody` body, so there is nothing for `dress` to wrap. Its traits are lane 4a's `traitsOf(row) → { type, land }` (`expanse/gen/catalogue.js:205-214`: rock, ice, desert or gas, and only gas unlandable), lent to the universe through `expanse/shared/gen.js`.

So a rocky rogue lands by the air rule over the near things' rows, not through `dress`, and **from orbit it stays lane 2's ball**: it wears no map, so for a rogue what you see from orbit isn't yet what you walk on (finding 50). Drawing a near rogue as a body that wears its map would change lane 2's drawing of every near rogue, a picture change for its own pull request and the owner's call. The legacy middle layer's wonder rogues (`nearThings.js`'s `WONDER_NEAR.rogue`, rows with no `row`) carry no traits and don't land.

**Files:**
- Modify (lane 2's): `src/components/expanse/scene/expanse.js`, `expanse.test.js`. The handle gains `things() → [{ id, kind, at, size, row }]`: the rows `pickNear` last handed `things.update` (`:310`), the same array, empty while hidden. Its header's signature line names it.
- Modify: `src/components/universe/landing/sceneLanding.js`, `sceneLanding.test.js`
  - its deps gain `things = () => []`, and `air` takes the near rogues as bodies (below)
  - `traitsOf` from `../../expanse/shared/gen` (lane 2's face, already in the scene's chunk through `things/drawers.js`)
- Modify: `src/components/universe/scene.js`. The creation line gains `things: () => expanse.things(),` (0).
- Modify: `src/components/expanse/flight/rows.js`, `rows.test.js`
  - `rogueRowOf(row) → Row`
- Modify: `src/components/expanse/flight/planets.js`. `expanseRow` takes a `'thing'` whose row's kind is `'rogue'` and whose traits land: `placeOf` answers `{ kind: 'thing', row: thingRow(…) }` for a lattice id (`expanse/gen/space.js`'s `wonderPlace`), and the row is `rogueRowOf(row)`. Anything else of `kind !== 'planet'` stays null.
- Modify: `src/lib/space/planetIds.js` (where `canonicalId` lives now; lane 5a's `lib/land/flight/expanse.js` re-exports it). `canonicalId` also reads `e:…:w<n>`, written `spaceId(…, { wonder: n })` lower-cased. Its other readers stay right: `variety.js` already falls back to the id lower-cased for one it refused, and `lifeTables.js` reads a rogue's system through its row (`rogueRowOf`'s, empty).
- Modify: `src/lib/land/flight/planetSpec.js`. `planetSpecOf` builds a wonder id only from a lookup row with `rogue: true`, and gives null for any other.
- Modify: `src/lib/space/variety.js` (lane 5a's `variety.js` moved there by `790da339e`). `slotOf(id, family)` reads the index after the last `:` as a number, and `w123` is `NaN`, which would pick no slot. For a row with `rogue: true`, the slot's system key is the row's id and its index 0 (a rogue has no siblings).
- Modify: `src/components/expanse/shared/flight.js`. `rowFor` takes `{ id, row, rogue: true, type }`, and `landable` reads `familyOf(rogueRowOf(row).type)`, so a gas rogue is `false`. `orbit` is null for a rogue (it's no body to wear a map).
- Modify: `src/lib/view.js`. `flownBack` writes `{ wonder: p.wonder }` for a `w` id, inside its marked block.
- Tests: `rows.test.js`, `planets.test.js`, `planetSpec.test.js`, `variety.test.js` (`lib/land/flight/`'s, which reads the moved file through its re-export), `flight.test.js`, `view.test.js`, `sceneLanding.test.js`, `expanse.test.js`.

**Interfaces:**
- Consumes: lane 4a's `traitsOf(row) → { type, land }` (through `expanse/shared/gen.js` in the universe, `expanse/gen/catalogue.js` on the flight's side), lane 2's `thingRow`, `placeOf` and `pickNear`'s rows.
- Produces:
  - **`rogueRowOf(row) → { id: lower-case canonical, name, type: traitsOf(row).type, seed: String(row.seed), radius: row.size, moons: 0, rings: false, system: { faction: null, traffic: 0, hazard: null }, rogue: true }`**. (`groundRadius` takes any size over 70 to 60 km.)
  - **`expanse.things()`**, as above.
  - **The rogues in `air`.** Each row of `things()` with `kind === 'rogue'` and a `row` is a body `{ id: row.id, at: r.at, r: r.size, of: { id: row.id, row, rogue: true, type: traitsOf(row).type } }`, in `map`'s frame as the rows are (lane 2 places them there), and goes through Task 11's rules with the registry's: a gas rogue is turned back by `typeOf(of)` with the flight there or gone, a rocky one dives. The ride reads its `at` again each call from `things()` (a lattice thing doesn't move, but the row is the same object only while it's near).
  - **The dev hooks.** `debug.nearest('rogue')` → the nearest rocky rogue's id, or null; `debug.diveAt` takes a rogue's id as it takes a body's.

- [ ] **Step 1: Write the failing tests:**
  - `'reads a rocky rogue as a planet to fly over, and refuses a gas one'`: over `E:1,0`'s lattice (`fullSector`'s `things`, through `thingRow`), for the first rock-typed rogue, `planetSpecOf(row.id.toLowerCase())` is a round spec, and `expanseRow` of it is `rogueRowOf(row)`. For the first gas-typed one, the spec is soft, and `link.landable` is false.
  - `'still refuses a wonder id that isn’t a rogue'`: lane 5a's `'e:1,0:w1'` case still holds, and a lattice id of a rock or a derelict is null.
  - `'gives a rogue its own colours, no sibling read'`: `varietyOf(rogueRowOf(row))` is a whole variety, the same twice, and no other row is read.
  - `'goes back to the rogue in orbit'`: `universePathFor('/fly/e:1,0:w123')` is `'/universe/E:1,0:w123'`.
  - In `expanse.test.js`, `'lends the near things it drew'`: after an `update` with a lattice rogue within its mesh reach, `things()` holds it with its `row`; hidden, it is empty.
  - In `sceneLanding.test.js`, `'dives into a rocky rogue, and turns back from a gas one'`, with `things` a fake giving one rogue row of each type:
    - the rocky one's air starts the dive (`begin` with its id), its spot on its own sphere of radius `size`
    - the gas one's turns the ship back with `LAND_WORDS.gas(name)` and never dives
    - It runs twice: with the real link, and with `link: null`. "The real link" means `link: undefined`: `sceneLanding`'s own marked default, made with no workers in Node. The test imports nothing of the flight: importing `createFlightLink` from the face would match `NAMES` (`/expanse\/shared\/flight\b/`) and be an unmarked reference off the island. With the flight removed, the marked default goes, `undefined` reads as no link, the gas case still passes by the giants' rule, and the rocky rogue's air takes nothing.
- [ ] **Step 2: Run them to see them fail.**
Run: `npx vitest run src/components/expanse src/lib/land/flight src/lib/space src/lib/view.test.js src/components/universe/landing`
Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them to see them pass.**
Run: `npm test && node scripts/flight-island.mjs --check && node scripts/health.mjs --only boundary-breaks,cycles`
Expected: PASS, `planetLook.test.js`, `variety.test.js`'s sibling tests and `ROSTER_LOCK` unchanged. Then `ok` with the same files and marked rows: the rogue's way back is inside `view.js`'s block, and its cases inside `view.test.js`'s. `boundary-breaks` and `cycles` as before the task.
- [ ] **Step 5: Check it in the browser**, at `--quality mid`: by hand in the endless check's way (a scratch run, not a new step), `teleport` to within 30 sizes of `landing.debug.nearest('rogue')`, `landing.debug.diveAt(<that id>)`, and wait until the hash is `#/fly/e:…:w<n>` with `at=`. Say in the README which rogue and how far it was.
- [ ] **Step 6: Commit.** `git commit -m "A rocky rogue planet can be landed on and walked, like any rocky world"`

### Task 16: The full measure, the island, and the hand-off notes

**Files:**
- Create: `docs/superpowers/evidence/endless-universe-lane-5b/HANDOFF-NOTES.md`
- Modify: `docs/superpowers/evidence/endless-universe-lane-5b/README.md`
- Modify: `scripts/universe-endless-check.mjs`. A `weigh` step inside Task 11's marked block (Step 6).
- Modify, only if Step 6's measure crosses 22 MB: `src/components/worlds/worlds.js` (`WORLD_MB['/fly']`, inside its marked block), `src/components/expanse/flight/module.js` (`mb`) and `module.test.js` (`expect(WORLD_MB['/fly']).toBe(22)`), together.

- [ ] **Step 1: The full measure, once.** Run these in the background, with the browser set-up of the Global Constraints, and wait on their exits (2 to 4 minutes a pose in software GL: about an hour a tier for the fourteen baseline poses):
  - `node scripts/universe-check.mjs --quality high --frames 3 --out lab/universe/after-5b/high`, then the same for `mid` and `low`. Three runs, since `--out` is ignored when more than one tier runs. Copy each JSON, and the shots as JPEG 80 under 1 MB, into the evidence folder's `after-5b/` (`lab/universe/*` is ignored).
  - **Expected:**
    - calls and triangles at every pose in `lab/universe/baseline/<tier>.json` no higher, and the hand-made poses equal to before this lane
    - their pictures changed on purpose (orbit maps), shown side by side
  - **The endless baselines, every pose in one run a tier.** `universe-check` writes one `<out>.json` a run holding only the poses that run measured (`scripts/universe-check.mjs:162`, `:310`, `:323`: `report.poses` is made fresh each run). A run of some of them would write over the rest. So:
    - list the poses Task 5's `before-5b/endless-mid.json` holds, `node -e "console.log(Object.keys(require('./docs/superpowers/evidence/endless-universe-lane-5b/before-5b/endless-mid.json').poses).join(','))"`: `poses.js`'s four `ENDLESS_POSES` (lane 2's `old-rim`, `above-core` and `expanse-system`, lane 3's `expanse-station`) and any a later lane added. (Lane 4a's `at-gargantuan` and `in-field` were never made.)
    - run `node scripts/universe-check.mjs --quality <tier> --frames 3 --poses <that list> --out lab/universe/endless/<tier>`, once for each of `high`, `mid` and `low`
    - copy each `lab/universe/endless/<tier>.json` to the evidence folder's `endless/<tier>.json`: the next lane reads the endless baselines there, since `lab/universe/endless/` is only in this checkout
    - Expected: every pose of the list in the new file, `mid`'s calls and triangles equal to `before-5b`'s (a skin is a define, not a draw; traffic moves calls by a few between runs, so compare as lane 3 did), and the planets in view wearing their maps. `high` and `low` are recorded as new (Task 5, Step 1), and the README says so.
  - `QUALITY=mid node scripts/perf-probe.mjs universe` and `QUALITY=low …`. Expected: p50 no worse than 2%.
  - `FLY=hoth node scripts/perf-probe.mjs fly`. Expected: as before this lane.
  - **The new baseline: on a generated planet's ground** (spec H's new pose).
    - Run `FLY=<id> node scripts/perf-probe.mjs fly` on Task 8's planet, and a shot at the `ground` step's walking pose.
    - Record both as the baseline for that pose, at mid and low, in the README.
- [ ] **Step 2: The endless check, whole.** Run `node scripts/universe-endless-check.mjs --quality mid`, then `--quality low`, in the background. Expected: exit 0 both times, with every lane's steps (lane 3's `travel`, `dock`, `pick`, `link`, `flat`, `terminal`; lane 4a's `gargantuan`, `kinds`, `act`; lane 4b's if it has merged) and this lane's `dive`, `ground`, `back` and `gas`. Copy the per-step table into the README.
- [ ] **Step 3: The repo's own checks.**
  - With the dev server up on 5192: `BASE=http://localhost:5192 node scripts/entry-check.mjs`, `PORT=5192 node scripts/landing-check.mjs` and `BASE=http://localhost:5192 node scripts/navmap-check.mjs`. `links-check.mjs` hard-codes 5173 (`:30`): run it on a server at 5173 only if nothing answers there (the other lane's may), else leave it to the coordinator and say so in the README.
  - Then `node scripts/autopilot-check.mjs --only smoke --skip lint,test,build --routes /universe,/fly`.
  - Expected: each as on the branch before the lane's first task. `navmap-check` has failed one step on main since lane 6a ("the site's jump plays over the map", the overlay's lazy chunk in dev: lane 6a's README); that one stays as it was.
- [ ] **Step 4: The contact sheet.**
  - Run `node scripts/planet-contact-sheet.mjs` (lane 5a's).
  - Look at `lab/planets/contact/sheet.png`. Each orbit map shows its biomes as the ground does.
  - Copy it, at JPEG 80 under 1 MB, into the evidence folder.
- [ ] **Step 5: The island.**
  - `node scripts/flight-island.mjs --check`. Expected: `ok`.
  - `node scripts/flight-island.mjs --remove --dry`. Expected:
    - `expanse/shared/flight.js` and its test are deleted
    - the marked rows in `sceneLanding.js`, `lib/view.js`, `lib/view.test.js` and the endless check are dropped; the endless check's `gas` step stays
    - nothing under `universe/` or `galaxy/` is deleted
    - no test is left behind naming the flight: `--check`'s `ok` says every file off the island that names it is marked, tests included, and the dry run lists each marked test block it drops
  - Paste the dry run's summary into the README.
- [ ] **Step 6: The bundle, and `/fly`'s download with a walk on a phone.**
  - `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir`, before (at the branch point) and after. Note the universe scene's chunk, `Fly`'s chunk and the crew face's lazy chunk. The crew chunk's modules don't include `footScene.js` (Task 13), and the universe scene's chunk includes no `FastNoiseLite` and no `planetTables` (Task 4's light face). Then `rm -rf /dev/shm/lane-5b-dist` and `git checkout -- public/github.json` if the prebuild rewrote it.
  - `WORLD_MB['/universe']` (`src/components/worlds/worlds.js:15`) changes only if the universe's download crosses its next whole megabyte. Say which.
  - **`/fly`, weighed.** Walking downloads a crew figure, which `/fly` never did. `WORLD_MB['/fly']` (22, `worlds.js:31`) and `module.js`'s `mb`, which `module.test.js` holds equal to it, were never measured with a walk. Add the `weigh` step to the endless check, inside the marked block. It runs only when `--only` names it:
    1. A fresh context at 390 × 844, `isMobile` and `hasTouch`, at `--quality low`, with the cache off (CDP `Network.setCacheDisabled`).
    2. Sum CDP's `Network.loadingFinished` `encodedDataLength` from the page's open.
    3. Open `#/fly/<Task 8's id>`. Wait until `__FLIGHT__.groundUnder()` is finite and no request has been in flight for 2 s, up to 120 s. Record the sum as **fly**.
    4. Land as the `ground` step does, `out()`, wait for `'walk'`, hold `W` for 3 s of walking, and wait again for 2 s with no request in flight. Record the sum as **walk**.
    5. Print both in MB, to one decimal.
  - Run `node scripts/universe-endless-check.mjs --quality low --only weigh`. Put both numbers in the README.
  - **Expected:** walk under 22 MB. Only generated planets walk, and their landmarks are 1.5 MB at most (`worlds.js:30`'s comment), well under Naboo's 16.8 (`:28`), which sets the 22. If it is over, `WORLD_MB['/fly']`, `module.js`'s `mb` and `module.test.js`'s literal change together to the next whole MB, with the measure in `worlds.js`'s comment. Say which in the commit.
- [ ] **Step 7: Write `HANDOFF-NOTES.md`.**
  - **"Landed":** every module above by path, each with its interface in one line; the four endless steps; the ground pose's baseline; `scene.js`'s and `footScene.js`'s counts; where the endless baselines are now (the evidence folder's `endless/`).
  - **"Left":**
    - Lane 4c: a take-off's `/universe/E:…` must start at that planet even when a saved position exists (spec C: "`/universe/<id>` behaves as today"); and `tp-universe-where` should say the planet you were at as you dived.
    - Lane 6b: nothing on the map changes for a landing. A landed pilot's crew could show on the chart, through the flight's own pose.
    - Lane 5a's hand-on not taken: re-centring the chart in flight past πR (finding 51).
    - A rogue's look from orbit: lane 2's ball, no map (finding 50).
    - The ships lanes' harvest (`market/harvest.js`, lane 8): "the planets' lane calls it from a landing or an orbit's action". A landing is a place to call it from, once `lib/space/traits.js`'s `traitsOfPlanet` exists; neither is this lane's.
    - The findings below.
- [ ] **Step 8: Run the gates and commit.**
  - Run `npm run lint`, `npm test`, `npm run build -- --outDir /dev/shm/lane-5b-dist --emptyOutDir` (then remove it, and put back `public/github.json`), `node scripts/health.mjs --check --skip build` and `node scripts/flight-island.mjs --check`.
  - Expected: all green, within budget, with `glsl-sites`, `loops`, `boundary-breaks` and `cycles` where the branch point's read left them (the README, Task 2's Step 0). Main's numbers at `0e6bad63d` (610, 473, 5, 55) are the measure unless lane 4b moved them first.
  - `git add scripts/universe-endless-check.mjs docs/superpowers/evidence/endless-universe-lane-5b` (and `worlds.js`, `module.js` and `module.test.js` if Step 6 moved `/fly`'s MB) `&& git commit -m "Lane 5b measured at every tier, on a generated planet's ground and walking it on a phone, and its hand-off notes"`.
    - Nothing under `lab/universe/` is added: it is ignored but for `baseline/` (`.gitignore:31-35`), and `git add` of an ignored path exits 1, so the chained commit would never run. This lane changes no pose in `lab/universe/baseline/`.
    - The evidence folder's `before-5b/` holds Task 5's shots and the endless baselines the lane started from, `after-5b/` this task's, and `endless/` the new baselines, so the comparison can be read again from any checkout.

---

## What later lanes consume

| Name | From | Used by |
|---|---|---|
| `buildBody(look, { orbit: { map, glow } })` (the look's own clouds and air stand), `body.orbitIn()`, `ORBIT_SKIN`, `skinBytes`, `skinRelief`, `withSkin(frag, { glow })`, `surfaceFrag(family, slots, { skin, glow })` | `galaxy/bodies.js`, `bodySkin.js`, `bodyShaders.js` | a later change to 4a's looks (a gargantuan wearing a baked map), anyone building a generated body |
| `createFlightLink({ workers, tier })`: `rowFor`, `landable`, `orbit` (`{ map, glow }`, none for a giant or a rogue), `cover`, `route`; light, by a test of its imports | `expanse/shared/flight.js` (on the island) | only `sceneLanding.js` (marked) |
| `createSceneLanding(deps)`: `dress(look, opts, build)`, `bodies`, `pending`, `air`, `ride`, `diving`, `cancel`, `forget`, `dispose`, `debug` (`diveAt`, `nearest('rock' \| 'gas' \| 'rogue')`, `state` with `to`, `pending`); a body's `of = { id, row, system?, planet?, rogue?, type? }`, `type` overriding `row.type`; the deps' `makeShow` and `things` | `universe/landing/sceneLanding.js` | 4c (`diving()`, so the arrival waits), a later look that builds a landable body (through `dress`), the endless check |
| the `dress` option: `createNear(group, { …, dress })`, `createExpanse(parent, { …, dress })`; `expanse.things()` (the near things drawn, with their rows) | `expanse/scene/near.js`, `expanse.js` | the scene, which passes `landing.dress` and `expanse.things` |
| `{ type: 'land', what: 'hand' \| 'turned' \| 'cancel', id, why?, to?, state?, colour? }` | the scene's `emit` | 6b (a landing in progress), 4c |
| `DIVE`, `diveFx`, `divePath`, `diveSpot`, `turnBack`; `landPlan`, `landAction(e, { asked })` | `universe/entry.js`; `universe/flight.js` | 4b (an event that throws you into a planet's air), 4c |
| `LAND_WORDS`, `FOOT_WORDS`, `SHIP_NAMES` | `universe/words.js` | 6b, 4c |
| `CAM`, `FOOT_FOV`, `smooth`, `chaseView({ head, n, f, pitch, first, down, metre })` (no kick: a caller with guns keeps its own), `easeView`, `motionOf`; `loadParty`, `partyUrl`, `crewCast`, `MESHY`, `PARTY`; the faces `universe/shared/foot.js` and `universe/shared/crew.js` | `universe/foot.js`, `universe/crewFigures.js` | any world that walks the universe's crews on its own ground |
| `rowOf`, `systemRowOf`, `moonRowOf` (`moonRowOf` also re-exported from `planets.js`), `rogueRowOf`, `isRow`; `expanseRow` (lane 5a's, in 3D) taking a rogue; `planetSpecOf(id, { row })`; `flightRoute(planet, { search, state }) → { spec (charted where it lands: the page's one spec), landing }` | `expanse/flight/rows.js`, `planets.js` | 6b (a visited planet's name and type without its sector) |
| `RELIEF_GAIN`, the bake's `relief`, the worker's `{ row }`, `createOrbitMaps(…).forRow`; `ORBIT_MAP_SIZE`, `orbitMapSize` in a light `orbitMapSize.js` | `lib/land/flight/orbitMap*.js` | anyone baking a generated planet's look from orbit |
| `BIOME_TINT`, `biomeTints`, `tintAt`, `planetField(spec).tintAt` | `lib/land/flight/biomeTint.js`, `field.js` | anyone colouring a generated planet |
| `spotQuery`, `readSpot` (light, `spot.js`; re-exported by `arrival.js`), `CHART_CELL`, `chartCellOf(lat, lon, radius) → { key, lat, lon }`, `windowPoint`, `landingOf → { spec, start, yaw, chart }`, `ARRIVE`, `arrivalShip` | `lib/land/flight/spot.js`, `arrival.js` | 4c (a link that lands you), the endless check |
| `netKeyOf(id, chart)`; `createSharedWorld({ net })` | `expanse/flight/flightProtocol.js`, `shared.js` | anything that names a flight room or its cells' tags |
| `LAND`, `LIFT`, `LEAVE`, `canLand`, `flatSpot`, `landPath`, `liftPath`, `leaving` | `lib/land/flight/touchdown.js` | the flight |
| `KEYS`, `AXES`, `inputOf`, `SHARED_KEYS` (moved; `module.js` and `shared.js` re-export them) | `expanse/flight/keys.js` | the flight |
| `LEAVE_FADE`, `flyKeys`, `DOWN_KEYS`, `WALK_KEYS`, `WALK_AXES`, `pressed`, `walkInput`, `createFlightLanding` | `expanse/flight/landing.js` | the flight |
| `createWalker`, `GROUND_CLEAR`; `createFooting(…).floor(x, z)`; `depthUnder(x, z)` | `expanse/flight/walker.js`, `footing.js`; `groundCore.js`, `ground.js` | the flight, the checks |
| `weatherOf`, `skyOf`, `FALL`, `FALLS`, `createPlanetWeather` | `expanse/flight/weather.js` | the flight's events |
| `__FLIGHT__.landing` (`phase`, `land() → [x, z] \| null`, `out`, `board`, `takeoff`, `spot`, `first`, `walker`: `at`, `teleport`, `depth`, `under`, the last two at the ship until there is a walker) | `expanse/flight/module.js` | the checks |
| the endless baselines, re-recorded: `docs/superpowers/evidence/endless-universe-lane-5b/endless/<tier>.json` | Task 16 | the next lane's before (`lab/universe/endless/` is ignored) |
| `universePathFor('/fly/e:…') → '/universe/E:…'` | `lib/view.js` | every way out of the flight (`wayOut`, `ViewSwitch`) |
| the `dive`, `ground`, `back` and `weigh` steps (in the marked block) and the `gas` step (outside it) | `scripts/universe-endless-check.mjs` | every later lane; `weigh` for any change to the flight's downloads |

## Assumptions about unmerged work

At the October revision these were guesses about lanes not yet merged. On 2026-11-29 every one was checked against `main` at `0e6bad63d`, where lanes 1, 2, 3, 4a, 5a and 6a have landed; lane 4b is being built beside this lane. Each item says what main has.

1. **Lane 5a** (PR #1298) is as its plan's Interfaces gave it, with these moves:
   - `planetSpecOf(id, { expanse })` (an array or a lookup), `chartedAt`, `chartOf`, `dirOfLatLon`, `latLonOfDir`, `uvOfDir`, `dirOfUv`, `frameAt`, `angleBetween`, `unit` are there (`sphere.js`, `generated.js`); `chartedAt` charts every POI again round `dir`.
   - `uvOfDir` lays u as `skinUv` does (`sphere.js`'s header: "u from −x round toward +z, … longitude 0 is u 0.5").
   - `groundRadius(row)` is `15000 + 45000 × clamp((radius − 18) / 52, 0, 1)` for a row with no `parent`, else 15,000. **A moon's row carries the generator's `radius`** (`moonRowOf` copies `m.radius`), which `groundRadius` ignores.
   - The flight's room is `ROOM(planetId)` over `spec.id`, and `lib/net/cells.js` is untouched (`TAG` as quoted).
   - `sphereField(spec).climateAt`, `sample`, `weightsAt` (`biomes.js`), `roundBiomes`, `ROUND_ROUGH`, `TYPE_BIOMES`, `WATER_LOOKS` (`planetTables.js`) are there.
   - **`varietyOf`, `familyOf`, `SEEDED_EXPANSE` and `canonicalId` moved to `lib/space/`** (`variety.js`, `worldTables.js`, `planetIds.js`, by `790da339e`), so the universe draws each planet from them; `lib/land/flight/` re-exports them.
   - `bakeOrbitMap` returns `{ width, height, rgba, biome }`; `groundColour(spec, { h, slope })`; `ORBIT_MAP_SIZE`, `orbitMapSize`, `PLANE_WINDOW`; `createOrbitMaps({ workers, make, cap }).get(spec, tier)`. Nothing outside the island calls them yet.
   - `rowOf` is private in `planets.js`; `moonRowOf(planet, systemRow, k)` is exported. `expanseRow` reads every layer (Task 1, done on main).
   - Spec fields `round`, `sky`, `weather`, `kind`, `parent`, `buildable` are there; generated worlds are read-only (`buildable: false`, `shared.js`).
2. **Lane 2's `near.js`** builds each planet with `build(planetLook(planetRowOf(p)), { r: p.radius, tier })` and each moon with `build(planetLook(moonRowOf(m, p)), { r: m.radius, small: true, tier })` (since `790da339e`, not `TYPE_LOOK`). `createNear(group, { budget, tier, build = buildBody, prepare, perFrame })`; `createExpanse` makes it without a `build` (`expanse.js:103`). Each body's `dispose` is called when its system is let go. The map's parents carry no turn or scale beyond `map`'s. **`expanse.update` hides the whole space in a dive** (`hidden`), which Task 11 guards.
3. **Lane 2's `placeOf(universe, id)`** answers `{ kind: 'system' | 'planet' | 'moon' | 'wonder' | 'thing' | 'extra' | 'station', row, sector }` (`expanse/gen/space.js:194-230`); a lattice thing is `kind: 'thing'` with `thingRow`'s row. `fullSector(…).legacy.systems` is the appended part's start.
4. **The orbit map's size** is `BUDGET[tier].planetMap` in lane 2's `budget.js`, `[256, 128]` on low and mid and `[512, 256]` above, pinned in `budget.test.js`'s `'holds the numbers the lanes read'` (low's and high's), and lane 5a's `ORBIT_MAP_SIZE` is pinned by its own literal.
5. **Lane 2's `scripts/universe-endless-check.mjs`** has `start`, `old-rim`, `boundary`, `system`, `climb`, lane 3's `travel`, `dock`, `pick`, `link`, `flat` and `terminal`, lane 4a's `gargantuan`, `kinds` and `act`, `--only`, `teleport` through `__universeDebug`, and `expanse.nearestSystem`. It has no `// planet flight` block: Task 11 adds one. It and `universe-check.mjs` start their own server on a free port.
6. **Lane 3's `/universe/<E: id>`** starts parked at that place with its card up, `__universe().place` is that id once arrived, and places include moons and lattice things (lane 4a's kinds). Its notes add one risk for a moon: a park off a moon can be swept by a sibling moon (lane 3's "Left"); a take-off to a moon may meet it.
7. **Lane 4a's things**: no `things/looks/rogue.js`, and its drawers draw no rogue. A rogue is lane 2's lattice ball (`nearThings.js`), its traits `traitsOf(row) → { type, land }` (`catalogue.js`), its card `land: traitsOf(row).land`. Task 15 is rewritten for it.
8. **The endless baselines** were never committed by a lane, and no checkout has `lab/universe/endless/`; `ENDLESS_POSES` is `old-rim`, `above-core`, `expanse-system`, `expanse-station` (lane 4a's two poses were never made). Task 5 records `mid`.
9. **Lane 4b's `events.clear()`** isn't on main; its plan asks 5b's landing to call it beside `hunters?.clear()` (Task 11's `begin`).
10. **React Router 7 navigations are transitions** (`react-router-dom` `^7.18.4`, `package.json:58`), under a `HashRouter` (`App.jsx:393`).
11. **The scene's lines.** `fly()`'s air block, `render()`'s guards and `diveAt` read as quoted; `flyInto`, `landingOpen(removed, …)`, `placeName`, `entrySound`, `quietRoar`, `warm`, `powers`, `unique`, `hunters` and `dropAuto` keep their names (`dropAuto` is lane 3's `createTrips`').
12. **`footScene.js`'s `view`** on-foot branch (`:3053-3079`), `smooth` (`:133-136`), the party's motion (`:2847-2857`), its figure binding (`:128`), its two wardrobe imports (`:74`, `:80`) and its cast (`:1284`) read as quoted, and nothing else in it uses `bodyAsset`, `bodyKind`, `dress`, `withWardrobe` or `createMeshyCast`.
13. **The flight's own code** is unchanged since `cc5e2eaf` but for `shared.js` (lane 5a's read-only rule moved its lines: `SHARED_KEYS` `:44`, `planetId` `:69`, the built hint `:165`, `makeOnline` `:255`) and comments in `terrain.worker.js`, `water.js` and `landmarks.js`. `module.js`'s keys (`:32-44`), `inputOf` (`:120-130`), binding (`:203`), the shared world's `respawn` (`:211`), `world.respawn` (`:228-230`) and the step's crash rule (`:242-276`), `flightProtocol.js`'s `ROOM` (`:27`) and `groundCore.js`'s `heightUnder` (`:172`) are where the plan cites them. The flight core (`lib/combat/flight/`, `runtime/hud/flight/`) and the ships lanes didn't touch the planet flight.

## Findings for the coordinator (spec against code)

1. **The island forbids what "the universe leans on it" needs, so the flight lends one face.**
   - `flight-island.test.mjs` asserts removal deletes nothing under `universe/`, and only `App.jsx` and `packs.js` may import island paths.
   - So the universe reaches the flight only through `expanse/shared/flight.js`. That face is on the island, under its own name pattern, and is imported by one marked row.
   - With the flight removed, generated planets keep a procedural look and don't land. Gas giants still turn you back.
2. **"Reuse footScene.js's walker, camera and HUD" can't mean footScene itself.**
   - `createFoot` is one 3,500-line closure over the map's spheres: smooth spheres with no terrain heights, the fandom landings, troops and lamps in the map.
   - This lane reuses `foot.js`'s `walk` on the planet's own sphere (the chart's), so the pace, turning, jump and obstacles are the universe's.
   - Its camera rule and figure motion move out of `footScene.js` into `foot.js` (`chaseView`, `motionOf`), with the old code kept as the test's oracle, so the hand-made landings frame you as they did (Task 13).
   - The crew's figures come through `footFigures.js`'s `figuresWith`, bound to the classic wardrobe in a new `universe/crewFigures.js` that `footScene.js` now imports too, not through `footScene.js` (finding 25).
   - The HUD kit's `Prompt` and `Objective` carry the universe's own words.
   - There are no troops or guns on the flight's ground.
3. **The flight's ship isn't the universe's.**
   - The flight flies its code-built wedge (`expanse/flight/scene.js:50-79`), so the Falcon you dove in lands as a wedge, and its crew step out of it.
   - Bringing the hero ships (`shipModels.js`) into the flight is a change to the flight's look, for the owner to call.
4. **A typed `/fly` link still makes a sector on the page's main thread.** A dive's route carries the row in `history.state`, and `planets.js` keeps it for `expanseRow` (Task 10), so the spec, its life, finds and events make none. A typed, shared or reloaded-in-a-new-tab link makes one through `placeOf` (45–130 ms), as `/fly/e:…` already does with `makeSector` today. Spec A's "never on the main thread" is kept for the universe, not the flight's page load.
5. **Bake time.**
   - A 256 × 128 bake samples every texel's height five times (lane 5a's `sample`).
   - If Task 2's median is over a second, a built system of twenty bodies takes tens of seconds to wear its maps.
   - Each body fades in when its map lands and stays procedural until then. The nearest system is built first.
6. **Weather costs a draw.** A generated planet's standing weather is one `Points` or `LineSegments` draw on `/fly/<id>`, as the flight's weather events already are. "Draw calls no higher" holds at `/fly/hoth` and the fifty, not at a generated planet with weather.
7. **Lava under the skin path lost its glow** (`bodySkin.js:84`: `s.emit *= 1.0 - k`). This lane lets an orbit map's lava glow through `withSkin(frag, { glow })`, which splices a different line only when asked. `SKIN_FRAG` itself is untouched, so the galaxy's painted skins compile byte for byte as before (Task 3's fixture).
8. **Gas giants turn you back at their air, not their cloud tops' solid.**
   - Lane 2 makes generated giants solid at their radius. The turn-back acts at `AIR = 1.2` radii, the same air a rocky planet's dive starts in, so a ship at landing speed never reaches the solid.
   - A boosting ship (`'hot'`) still crashes into it, as at a fandom planet.
9. **Pocket universes turn you back with a line** (spec: "need not land"). The `/fly` id can't carry the seed.
10. **Lane 2's finding 4 is taken here.** `planets.test.js`'s `'e:1,0:99:0'` null case moves past the sector's count (Task 1). (2026-11-29: lane 5a took it, as `'e:1,0:9999:0'`.)
11. **The 13 seeded planets land on their plane, at the window point** of lane 5a's plane bake. Their orbit map is that window, so the spot you dove at is the ground under you, with the edge mismatch the spec accepts.
12. **`footScene.js` is over the ceiling** and stays so. This lane takes about 30 lines out of it (the on-foot camera's three cases, `smooth`, the motion, `CAM` and the figure binding) and adds one import.
13. **The orbit relief's sign was the slope's; the skin reads a normal's** (review). `bodySkin.js:88-90` decodes `g = −(east·n.x + north·n.y)`, and `bodyShaders.js:666` and `:703-704` take `s.grad` as `+∇h`. The bake now stores `128 − 127·clamp(g·GAIN)` (Task 2), and an island test checks a baked ridge decodes uphill, its copy of the decode pinned to `SKIN_FRAG` (Task 3).
14. **Generated planets on painted base looks would have worn two skins** (review). Lane 2 builds forest, ocean and ringed planets with `'endor'`, `'kamino'` and `'bespin'` (`sectors.js:29-37`), all painted. With `orbit`, `buildBody` turns the painted path off (Task 3). (2026-11-29: `sectors.js` is gone and `near.js` builds on `planetLook`'s looks, which have no skin; the guard stays for a hand-named look. Finding 46.)
15. **The island reads tests too** (review). `repoTree` is `git ls-files`, so a test off the island that names the flight is `unmarked`, and one on the island that imports a component is `crossWorld`. The face's test goes on the island, `view.test.js` is marked and listed, the scene landing's fakes use `'/to/'`, and the crew-import check moved to the flight's own `walker.test.js`. Each task's island step now names the files and rows it expects.
16. **One table pinned twice, not compared** (review finding 1, half taken). The fix asked for a literal pin of `BUDGET[t].planetMap` in `budget.test.js`; lane 2's test already pins it (on main, `'holds the numbers the lanes read'`, low's and high's). Task 2 only drops the cross-import and names the twin in a comment.
17. **`/fly/hoth`'s way out is `/universe/starwars` today, not `/universe`.** `universes.js:127` lists `/fly` among the Star Wars gate's pages, so `placeFor` finds it. The plan's earlier `view.js` block returned `/universe` for any `/fly` path it couldn't read; it now falls through to today's rule, and its test says `/universe/starwars` for `/fly`, `/fly/hoth` and `/fly/e:junk` (Task 14).
18. **The dive's white-out peaked after the hand-off** (review). At `DIVE.quick = 1.3`, `fxAt`'s peak at 2.852 s lands at 2.19 s, after `DIVE.hand` (2.1). `quick` is now 1.4: the peak is at 2.04 s and the white at the hand-off 0.79.
19. **The flight's crash rule and its turrets would have thrown a parked ship back up** (review). `LAND.rest` (2.5 m) is under `SHIP.clearance` (3 m, `flightRules.js:13`), and a turret's bolt through the shield calls `respawn` (`module.js:211`). Both act in `'fly'` alone now (Task 14).
20. **Landing is for generated planets only, and climbing out for flights that came from the universe.** The fifty named worlds bind exactly the keys they do today (`module.test.js:41` unchanged) and show no new prompt. A flight reached from the Menu or a link keeps today's open sky and leaves by the Menu's Take off (review). Once down, Shift, R or the `+` button lifts off and flies on over the planet, so landing never ends the flight against your will.
21. **The walker stands on the ground that's drawn, not the field's exact height.** The spec says "the height from the flight's field". The drawn leaf is the field sampled at its vertices, and a feet-from-field walker floats over or sinks into it by up to the leaf's error. So the footing uses the flight's own `groundAt` (the finest leaf in, else the field), as the ship's crash does, and the ground streams round the walker (Task 14). Say if the owner reads the spec more strictly.
22. **A gas rogue's type rides in its `of`** (review). A rogue's row has no `type`; it is `traitsOf(row).type` (lane 4a). Task 15 gives the rogue's `of` that `type`, and the scene's landing reads `of.type ?? of.row.type`, so the giants' rule holds with the flight gone. (2026-11-29: there is no rogue look of lane 4a's to pass it; finding 50.)
23. **Rock planets and rocky moons stay airless from orbit** (review). Lane 2 builds rock planets on `'moon-dust'` (`sectors.js:30`) and rocky moons on `'moon-grey'`, and neither look has an `atmo`. `buildBody` adds a shell mesh only `if (atmo)` (`bodies.js:465-472`).
    - Lane 5a's haze is never 0 (rock 0.2–0.5). So the earlier "`L.atmo` replaced by `orbit.atmo`" would have given every rock planet and rocky moon one more draw and 1.5k–6k triangles once it wore its map, and moved its `reach` to `1.06 r`. That contradicted Task 5's and Task 16's "calls and triangles equal" and the Global Constraint, and no test caught it.
    - The orbit look now retints and rescales an air the base look has (colour and density only) and never adds one (Task 3, two new `bodies.test.js` cases).
    - The cost: a rock world's ground haze, which its flight sky shows, isn't seen from orbit. Every other family's base look has an air (`hoth`, `yavin`, `bespin`, `mustafar`, `kamino`, `endor`, `tatooine`), so they keep one, in their own colour.
    - (2026-11-29: `planetLook` now gives each generated planet its own air from its sky, only where its family's old look had one, so `orbit` carries no air at all and the rule holds by the look. Finding 46.)
24. **The scene's landing wraps the caller's build; it doesn't import one** (review). A `buildBody` default in `universe/landing/sceneLanding.js` would have been a new `universe → galaxy/bodies` break (`boundary-breaks.mjs`'s third rule: nothing under `universe/` imports `galaxy/bodies` today). The budget's headroom would have hidden it from `--check`.
    - Now `createNear` and `createExpanse` take a `dress(look, opts, build)`, and `near.js` hands it the `buildBody` it already imports. (Lane 4a's `createThingDrawers` builds no body, so it takes none: finding 50.)
    - Tasks 5, 13 and 14 run `--only boundary-breaks,cycles` against the task's start.
25. **The crew face doesn't go through `footScene.js`** (review). Re-exporting from `../footScene` would have put footScene's whole graph in the flight's lazy chunk: gunplay, the fandom landings, the physics preload, the troops, the canopy.
    - The galaxy already gets the figures without it: `galaxy/surface/nodes/figures.js` binds `footFigures.js`'s `figuresWith` to a wardrobe.
    - Task 13 moves footScene's own binding (`:128`) and cast (`:1284`) into `universe/crewFigures.js`, with the two `rickmorty/` imports only they used (`:74`, `:80`). So those cross-world edges move rather than multiply.
    - Walking downloads a figure on `/fly`, which nothing did before, and `WORLD_MB['/fly']` (22) had never been measured with a walk. Task 16 weighs it on a phone, and changes `WORLD_MB['/fly']`, `module.js`'s `mb` and `module.test.js`'s literal together if it crosses 22.
26. **The island reads comments** (review). `check()` counts a `NAMES` match in a comment line as a reference (`flight-island.mjs:262-269`; only `boundIn` strips comments). Also, `markRe` reads `// planet flight's page` as a marked row, which is then stale.
    - So comments off the island describe the flight in words, never by its paths or route (Global Constraints).
    - Each task that writes such a comment says so: `sceneLanding.js`, `entry.js`, `flight.js`, `Universe.jsx`, `bodies.js`, `bodySkin.js`, the faces, `crewFigures.js`, and the endless check's `gas` step.
27. **The module test's ground never came in** (review). `fakeRt`'s pool never answers (`module.test.js:24`), so `heightUnder` is NaN (`groundCore.js:194`) and `crashed(ship, NaN)` is false (`flightRules.js:41`). The crash-by-phase test would have passed on unchanged code.
    - The pool now answers leaves in process with `makeLeaf`, as `mapWorker.test.js` runs the worker.
    - A first test shows the old rule firing on that rig on today's code. The landing test asserts its premises (`LAND.rest < SHIP.clearance`, finite ground, the ship under the clearance), and Task 14 runs it before the guard to see it fail (Steps 2–4).
28. **Line numbers corrected** (review; again on 2026-11-29 against `0e6bad63d`).
    - `diveAt` with its comment is `scene.js:5926-5939` (14 lines). `:5924`'s `});` closes the warm-up above, and `:5925` is blank. Task 5 moves `:5925-5939` (−15), and the lane's total is −37, +4 (with Task 5's `landing.dispose();`, finding 35).
    - The air block's "Too fast" line is `:4507`.
    - The block's `state.removedSaid` is used nowhere else and never initialised, so it moves with the block at no line cost.
29. **The `/fly` page is under a `HashRouter`** (review, `App.jsx:393`). `window.location.search` is empty for `#/fly/e:…?at=…`. `Fly()` now reads `search` and `state` from `useLocation()`, through a pure `flightRoute`, and the endless `dive` step proves the `at` arrived (`landing.spot` not null).
30. **A row in `history.state` can be stale or hand-edited** (review). `planetSpecOf` keeps it only if `isRow(row)`: `name` and `type` strings, a known type, a digit-string `seed`, a finite `radius` and a `system` object. Otherwise it falls back to `expanseRow`, so a reload or Back after a deploy never throws (Task 10).
31. **The camera on foot is kept over the ground** (review). `footScene.js:3087-3090` clamps its camera over the sphere (`minR`). On the flight's ridged ground, `walker.view` lifts both the wanted and the eased camera to `GROUND_CLEAR` (0.35 m) over `footing.floor` (Task 14).
32. **The entry show was built in the wrong frame** (review). `reentry.js` is "in the planet's own frame" (`:9-11`): it builds its cloud deck on a sphere of `|ship|` round its group's origin (`:541`, `:446-447`, `:550`), and `uFloor` is a distance from the planet's middle (`:249`, `:573`). In `map`'s frame that deck would be a wall or a slant round the map's origin, and the float32 positions would shake far out. The show now sits in a holder at the body's centre and is handed the path's own point and the camera minus that centre, as `footScene.js` does (`:992-993`, `:1980-1983`). A test reads `|ship|` as `r + h` and the camera's offset, with `map` turned (Task 11).
33. **The HUD's map was handed the un-charted spec** (review). `FlightMap`, `PlanetMap`, `markersOf` and `poiRows` (`mapRules.js:115-132`) read `spec.pois[].at` in chart metres, and `chartedAt` charts them again. `flightRoute` now returns the charted spec as the one spec, and `Fly` hands that object to the module and the HUD alike. A page test (`src/pages/Fly.test.jsx`, on the island) pins that they are one object (Task 10).
34. **A dive's chart needs its own room, and a generated planet's room never heard a pose** (review, and found checking it).
    - The flight's room hears poses, shots and events in chart metres by chart cell (`online.js:1-13`), and the director rolls its events by chart cell (`director.js:7-17`). So two charts of one planet can't share a room, and re-framing the wire to a planet-wide chart wouldn't be enough: the director's silent agreement and its event ids (`director.js:50-51`) are by chart cell too.
    - So the room is named by the chart (`netKeyOf(id, chart)`), and charts are shared: a dive is charted round the middle of its 4 km cell, not the spot. Pilots who come down in one cell meet; two cells are two rooms, so a pilot just over a cell's edge isn't seen. The Menu's and a plain link's flights keep lane 5a's default chart and today's room.
    - **On `main` today, `/fly/e:…` drops every pose**, the thirteen seeded planets' included. `cellTag('e:1,0:0:1', key)` makes a tag that `cells.js:18`'s `TAG` (`[A-Za-z0-9_-]{1,64}`) doesn't parse, so `readPose` (`flightProtocol.js:57-60`) returns null for every one. Shots and events aren't checked by tag, so they come through. `netKeyOf` writes generated ids tag-safe (`e_1c0_0_1`). The fifty's named worlds are tag-safe already and keep their rooms.
35. **The landing's `dispose` was never called** (review, half taken). The scene's `dispose()` now calls `landing.dispose()` (+1, Task 5). The review's GPU leak is overstated, though: `scene.js:6517`'s `disposeTree(scene)` frees every geometry, material and texture under `map`, uniforms' textures included (`lib/three/renderer.js:203-219`), so the show's four draws' buffers were swept. What did leak was the link's orbit-map cache and its asks to the workers in flight, and a map landing on a body already gone, which Task 3 now drops.
36. **A moon's row has no radius** (review). Lane 5a's moon contract has `radius?`, and its `moonRowOf` test has none. Rather than have `moonRowOf` carry `m.radius` (lane 2's `moonsOf` has it, `systems.js:149`), `isRow` asks for a radius only on a row with no `parent`. A gas giant's moons reach 35 units (0.25 × 140, `tables.js:44`), and lane 5a's `groundRadius` is linear from 18, so carrying it could move a moon's ground off lane 5a's 15 km (Tasks 1, 10). (2026-11-29: lane 5a's `moonRowOf` does carry `m.radius`, and its `groundRadius` gives 15,000 to any row with a `parent`, so a moon's ground stays 15 km. `isRow` still takes a moon row without one, as the fixture's.)
37. **The crash rule's two respawns** (review). `module.js` has two closures that set `down`, the shared world's (`:211`) and `world.respawn` (`:228-230`), and the test called the unguarded one. There is now one, guarded by phase, and `down` is cleared on every phase change, so a respawn asked for while parked can't fire on lift-off (Task 14).
38. **`lab/universe/*` is ignored but for `baseline/`** (review, `.gitignore:31-35`), so `git add lab/universe/before-5b` would exit 1 and stop the chained commit. The measured JSON goes into the evidence folder, as lanes 1 and 2 do. `lab/universe/endless/` is ignored too, so the endless baselines exist only in the checkout that recorded them: this lane commits its copy to `evidence/…/endless/` for the next lane, and Task 5 says where to find the last lane's (Tasks 5, 16).
39. **Orbit matches ground through `skinUv` as well as the rows** (review). Lane 5a's `uvOfDir` and the skin's `skinUv` (`bodySkin.js:55`) agree today. Task 3 pins the GLSL line, and an island test ports it and checks it against `uvOfDir` (Task 2), so a mirror or a seam shift fails.
40. **The cover is always drawn** (review, refined). It comes up for any take-off, the Menu's on a flight reached by link included, in the sky's colour when no cloud came with the route. Coming in, it covers only a flight entered from the universe: shown on every load it would change `/fly/hoth`'s loading picture and the fifty's (Tasks 10, 14).
41. **footScene's on-foot camera has a `'down'` case** (review). `:3060-3064`'s "up and away" is in `chaseView` now, and the oracle samples it. The kick (`:3080-3086`) acts after every branch, so it stays in `footScene.js`, as do the clamp and the easing. The flight's walker has no guns and never kicks (Task 13).
42. **The tints' cost is timed** (review). Task 6 times the bake again and Task 7 a leaf, each against a 1.5 times bound. Task 7 spells out `vTint = aTint;` in the vertex shader's `main`, and adds every tint line only with `biome` (Tasks 6, 7).
43. **`walker.under()` before there is a walker** (review). In `'down'`, `under()` and `depth()` read at the parked ship (Task 14).
44. **A give-up that thaws the page** (review). `cancel()` now says `what: 'cancel'`, and `Universe.jsx` clears its fade, `frozen` and its timer, but only before it asked for the route. After that, React Router 7's navigation is a transition and the universe stays covered until the flight's lazy page arrives. A pure `landAction` decides, and `flight.test.js` pins it (Task 11).

### Found checking the plan against `main` (2026-11-29, `0e6bad63d`)

45. **Task 1 is done on main.** Lane 5a's `expanseRow` reads every layer, appended system and moon through lane 2's `placeOf` (`planets.js:50-58`), and `planets.test.js` holds it; Task 1's own tests, run against main, pass. What was left of it, a light `rows.js`, is Task 4's now, and its Step 0 is Task 2's.
46. **Generated planets already wear their own look from the one description.** The generated planets' first lane (`790da339e`, 2026-11-20, spec `2026-11-20-generated-planets-design.md`) builds every generated planet and moon in the universe on `planetLook(row)`: its colours, land's character, clouds and air from `varietyOf(row)`, the variety the flight's ground is made from. The owner chose that look from a sample. So:
    - `orbit` carries only the map and the lava's glow (Task 3). The clouds and air are the look's; findings 14 and 23 now hold by the look.
    - **A giant gets no map** (Task 4): its bands, turbulence and storm are the owner's pick, and there's no ground under its clouds for a map to match.
    - **On a landable body the map covers the sampled look once it lands.** The hues stay the variety's; the land's shapes become the real ones, which the spec's "what you see from orbit matches what you walk on" asks for. It is a picture change the owner should see (Task 5's pair). If he prefers the sampled look, dropping `orbit` is one line in `sceneLanding.dress`, and landing still works.
47. **The October glow was under the bloom.** The universe's bloom threshold is 1.7 (`universe/look.js`), and every lava planet's bake writes its lava at 0.672 red in linear light. `ORBIT_SKIN.glow` at 1.4 would glow at 0.94: a missed emissive by the owner's rule. It is 3.5 now (2.35), inside the lava family's own range, pinned on both sides of the island by literals (Tasks 2, 3).
48. **The face would have carried the flight into the universe's chunk.** `expanse/flight/planets.js` makes up to five sectors at import (`EXPANSE`), `orbitMaps.js` imported `orbitMap.js` (the field, FastNoiseLite, the planet tables) for one size table, and `arrival.js` would import `generated.js`. Nothing in the universe imports `lib/land/flight/` today. So `rows.js`, `spot.js` and `orbitMapSize.js` are light, the face imports only them and `lib/space/`, and a test walks its imports (Tasks 2, 4, 10). Task 16's bundle step checks the universe's chunk.
49. **The space hides in a dive.** Lane 2's `expanse.update` passes `ship: state.ship` always and hides everything while `state.dive` is set (`hidden`), handing the near systems nothing. A generated dive would have dived at nothing. Task 11's guard moves from `ship` to `hidden`.
50. **Rogue worlds aren't bodies.** Lane 4a drew no rogue and has no `things/looks/rogue.js`; a rogue is lane 2's instanced ball (`nearThings.js`), no `buildBody`. Task 15 lands a rocky rogue by the air rule over `expanse.things()`, and a rogue keeps lane 2's ball from orbit, wearing no map. Drawing near rogues as bodies that wear their maps changes lane 2's drawing; it is for its own pull request and the owner's call.
51. **Lane 5a handed on re-centring the chart in flight; this lane doesn't take it.** HANDOFF-universe: "Past πR from the landing spot the chart stretches sideways (re-centring it in flight is 5b's)." A dive's chart is its 4 km cell's (Task 10), so the stretch begins only past πR from where you came down: 47 km on the smallest planet, two and a half minutes at the flight's top speed. Re-charting in flight changes the room (`netKeyOf` names it by chart), the ground's leaves and the map at once. It is left, with this reason, in the hand-off notes.
52. **No lane committed its endless baselines**, and lane 4a's `at-gargantuan` and `in-field` poses were never made. Task 5 records `mid` at the four `ENDLESS_POSES`; Task 16 records `high` and `low` as new and commits all three for the next lane.
53. **The seeded thirteen look like their variety from orbit but fly their template.** `near.js` draws every generated planet, the thirteen included, on `planetLook` (variety's colours), while their flight is still their type's template plane (lane 5a's `ROSTER_LOCK`). Their orbit map is the window of that plane, so once it lands their look from orbit is the template's ground, as the spec accepts; the entry's cloud is the variety's (`cover`, Task 4), the colour of the clouds `planetLook` gave them.
54. **The browser checks follow the shared machine.** Chromium is `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`, the dev server 5192 (another lane may hold 5173; `links-check.mjs` hard-codes 5173), `universe-check` runs `--frames 3` in the background, and builds go to `/dev/shm`, never the checkout (a dist is 1.6 GB).

## Spec coverage

| Spec | Task |
|---|---|
| E, "Orbit matches ground": the universe's planet shader (`buildBody`) wears the baked map, with clouds and atmosphere from the same description | 2 (the relief's sign; the texels where `skinUv` reads them), 3, 4, 5; the clouds and atmosphere from the same description are on main already (`planetLook`, `790da339e`) |
| E, the map made when wanted, cached in memory, never stored | 2, 4 (lane 5a's cache); Global Constraints |
| E, "The on-foot biome lookup … reads the same map" | 6. The walker's ground is the flight's field, whose `biomeAt` lane 5a's texel test ties to the map's `biome`. Biomes now also show on the ground and from orbit by one tint. |
| E, Landing 1, Approach: the air as `entry.js`'s rule | 9, 11 |
| E, Landing 2, Entry: two to three seconds in the universe, heat then cloud in the planet's palette | 9 (`DIVE`, `diveFx`), 11 (`reentry.js`'s show, `link.cover`) |
| E, Landing 3, Hand-off: behind the cloud, `/fly/e:…` carrying the spot | 4 (`route`, `spotQuery`), 11 |
| E, Landing 4, Arrival: low over the spot, descending | 10 (on a chart shared by everyone who came down in the spot's cell; the map and the module on one spec) |
| E, Landing 5, Touchdown on ground flat enough, and walking with the universe's walker, camera and HUD, the height from the flight's field | 12, 13, 14 |
| E, Landing 6, Take-off: climb out or press Take off; `/universe/e:…` parked in orbit facing it | 12, 14 (T, the Menu's Take off, and the climb for a flight that came from the universe; with lane 3's start) |
| E, "What doesn't land": gas giants turn you back with a line; fandom planets keep their own; pockets need not | 9, 11 |
| E, "Moons land too" | 1 (done on main: lane 5a's ids), 4, 5, 11 |
| E, "The planet flight becomes a kept part", the remover learns the new links | 4, 5, 11, 14, 16 |
| Index gap: biomes, weather and sky clouds on the flight's ground, generated only; the fifty and the galaxy unchanged | 6, 7, 8 |
| Lane 4a's hand-on: rocky rogue planets land | 15 (their look from orbit stays lane 2's ball: finding 50) |
| Done 6: land, step out, walk, get back in, take off; in orbit of that planet after; orbit matches ground | 14's endless steps, 6, 16 (the contact sheet) |
| Done 6: "two neighbouring planets never look alike" | lane 5a's; this lane's tints and skies only add to it |
| Done 9: nothing lost | 3 (`orbit` touches no air or clouds; the galaxy's and `planetLook`'s shaders pinned), 5, 11 (`diveAt` and the fandom air as they were; a give-up thaws the page), 13 (the landing camera, its `'down'` case included, pinned to its old code; the kick left where it was; the figures bound as before), 7, 8 (the fifty's shaders pinned), 10 (the fifty's rooms and tags as they were; `/fly/hoth`'s loading picture unchanged), 14 (the crash rule in flight, on real ground, through both respawns), 16 |
| Done 10: phones still fly | orbit maps by tier (2); no new draw from orbit (3); weather counts by tier (8); the phone shot (14); the low-tier measure and `/fly` weighed with a walk on a phone (16) |
| H: the size of the planet maps in the one tier table | 2 |
| H: the new pose "on a generated planet's ground" | 16 |
| The spec's counts (20 kinds of thing, 15 events, density, pacing) | none is this lane's |
