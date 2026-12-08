# The Battlefront worlds go to the engine: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoth lands straight in `bf2-web`’s engine, the nine other worlds built on a 2017 level can’t be landed on until the engine plays them, every hand-made world is as it was, and the galaxy is streamed, not installed.

**Architecture:** One pure helper, `src/components/galaxy/gameLevels.js`, says what kind each world is (`engine`, `closed`, `world`) from `ENGINE_WORLDS` and a list of the worlds built on a level; `canLand`, the galaxy page, the panel, the briefing page, the mode menu and the surface page ask it. The galaxy’s pack leaves `src/components/worlds/packs.js`, and `src/runtime/install.js` clears an install the build no longer offers.

**Tech stack:** React 19, React Router, Vitest, Playwright (Chromium is installed; no `playwright install`).

**Spec:** `docs/superpowers/specs/2026-12-08-map-worlds-go-to-the-engine-design.md`

## Global constraints

- `gameLevels.js` stays loadable by Node as it is (the prerender reads it through `systems.js`): it imports nothing but `../../lib/bf2web/levels.js`, with the extension written out, and never `systems.js` or `surface/sites`.
- The nine `closed` worlds: `tatooine`, `endor`, `kashyyyk`, `naboo`, `kamino`, `geonosis`, `scarif`, `bespin`, `kessel`. The engine world today: `hoth`. All 34 other sites are `world`.
- The engine’s address is `gameMenuFor(id)`, today `/battlefront/hoth?from=%2Fgalaxy%2Fhoth`; a `closed` world’s typed surface goes to `/galaxy/<id>`.
- Copy, exactly: the panel’s line on a closed world “Coming with Battlefront II”; on an engine world “Down there: Battlefront II, in its engine”.
- Nothing of a closed world is deleted: its site, its quests, `src/components/galaxy/surface/level/`, `src/lib/level/` and the bucket’s levels stay.
- The house rules: British spelling, curly quotes in copy and docs, no model names in code, commits or the PR; one PR, merged with a merge commit once `CI`, `AI`, `Docs` and the three `Worlds` are green (`docs/SESSION.md`, steps 5 to 7).
- Phones never reach any of this: the galaxy is already held from phones, and `/battlefront/hoth` checks its own (`docs/health/RULES.md`, device support). Nothing here adds an entry.

## Review focus

1. **A crash into Hoth or Endor.** Flown into at speed, Hoth must go to the engine after the crash’s wash, not hang with no choice menu to open, and Endor must put the ship back in orbit. Task 3’s browser check crashes into both through the dev hook `window.__galaxyDebug`.
2. **A bookmarked district or mission link** (`/galaxy/tatooine/surface?district=jabba`, `/galaxy/endor/surface?mission=assault`, `/galaxy/hoth/surface?mode=free`) must land in orbit or the engine, never a half-built surface. Task 3’s check visits each.
3. **A world the engine adds later** (Endor in `play.json`) must become `engine`, not stay `closed`: Task 1’s test with `engine: ['hoth', 'endor']`.
4. **A visitor with Galaxy already installed** must get the space back without seeing a row they can’t remove: Task 5’s `list` test.
5. **The briefing and war pages of a closed world** must show no button into its ground (Geonosis and Scarif have a live main mission on their surface): Task 2’s `groundOpen` filters, checked in Task 3’s browser run on `/galaxy/scarif/mission`.

---

### Task 1: What kind of world each is

**Files:**
- Modify: `src/components/galaxy/gameLevels.js`
- Modify: `src/components/galaxy/surface/sites/index.js:112-113` (`canLand`, `LANDABLE`)
- Test: `src/components/galaxy/gameLevels.test.js`, `src/components/galaxy/surface/sites/sites.test.js`
- Create: `docs/decisions/2026-12-08-the-battlefront-worlds-go-to-the-engine.md`, its row in `docs/decisions/README.md`

**Interfaces:**
- Produces, in `gameLevels.js`:
  - `MAP_WORLDS: string[]`, the ten ids above with `hoth` (the sites with a `level`)
  - `landKind(id: string, { engine?: string[] } = {}): 'engine' | 'closed' | 'world'` (`engine` defaults to `ENGINE_WORLDS`)
  - `surfaceTo(id: string): string | null`: the engine’s address for `engine`, `/galaxy/<id>` for `closed`, `null` for `world`
  - `groundOpen(to?: string | null): boolean`: false when `to` is `/galaxy/<id>/surface…` and `landKind(id) !== 'world'`; true for every other string, and for null or undefined
  - `groundBattle(systemRow)`: null for a `closed` world
- Unchanged here: `GAME_MENU`, `gameMenuFor`, `freeRoamOnly` (`surface/missions/index.js` still asks it), and `wayDown` and `waysDown`, which `landChoice.js` imports until Task 2 deletes it.

- [ ] **Step 1: Write the failing tests** in `gameLevels.test.js`:
  - `landKind`: `hoth` → `'engine'`; each of the nine closed ids → `'closed'`; `yavin`, `dagobah`, `coruscant` → `'world'`; `landKind('endor', { engine: ['hoth', 'endor'] })` → `'engine'`; `worldsOf(['Hoth_01', 'Endor_01'], BOOK.worlds)` is `['endor', 'hoth']` (BOOK: `src/data/bf2017/modes.json`).
  - `surfaceTo`: `hoth` → `'/battlefront/hoth?from=%2Fgalaxy%2Fhoth'`; `tatooine` → `'/galaxy/tatooine'`; `yavin` → `null`.
  - `groundOpen`: `'/galaxy/endor/surface?mission=assault'` → false; `'/galaxy/hoth/surface'` → false; `'/galaxy/yavin/surface?mission=assault'` → true; `'/galaxy/endor?battle=starfighter'` → true; `null` → true.
  - `groundBattle(systemById('endor'))` → `null`; Hoth’s and Dagobah’s as today.
- [ ] **Step 2:** in `sites.test.js`, a test that `MAP_WORLDS` sorted equals `Object.keys(SITES).filter((id) => SITES[id].level)` sorted; `canLand` false for the nine closed ids and true for `hoth` and every other key of `SITES`; `LANDABLE` has no closed id.
- [ ] **Step 3: Run** `npx vitest run src/components/galaxy/gameLevels.test.js src/components/galaxy/surface/sites/sites.test.js`. Expected: FAIL (`landKind` is not a function, and so on).
- [ ] **Step 4: Implement** the interfaces above. `canLand = (id) => Boolean(SITES[id]) && landKind(id) !== 'closed'`; `LANDABLE` filters by `canLand`. Update the file’s head comment, which lists each export.
- [ ] **Step 5: Run** the two files again, then `npx vitest run src/components/galaxy src/pages`. Expected: PASS. A test that held a closed world landable or its ground battle (`groundBattle(systemById('endor'))` was the assault) is updated to the new rule, not skipped.
- [ ] **Step 6: Write the decision**, `docs/decisions/_template.md`’s shape, under 80 lines: Context (the owner’s words from the spec, the 11.3 GB), Decision (the three kinds, the engine without a choice, kept not deleted, the galaxy streamed), Consequences (the spec’s “What it costs”), Revisit when (the engine plays another planet: nothing to change; a map comes back to the site; Safari gets BC textures). It replaces `2026-11-30-the-way-down-asks.md`. Its row goes last in `docs/decisions/README.md`.
- [ ] **Step 7: Commit** with the message “The galaxy says which worlds go to the engine and which are closed”.

### Task 2: The galaxy page, the panel, the briefing and the modes

**Files:**
- Modify: `src/pages/Galaxy.jsx` (imports 17-25; `choosing` 227 and its uses at 256, 259, 321, 359, 726, 753, 815, 829; `onCrash` 357-372; `land` 387-446; `pickWay`, `wantWay`, `choice` 448-479; the prefetch effect 482-489; `districts` 693; the `LandChoice` render 839)
- Modify: `src/components/galaxy/GalaxyPanel.jsx` (`ModeTile` 63, `Mission` 99-106, the Land block 277-292)
- Modify: `src/pages/GalaxyMission.jsx` (the `also` links 81-85, the main mission’s `live` link 74-80, the land link 104-109)
- Modify: `src/components/galaxy/surface/modes.js` (`modesFor`’s `free` card and the engine’s `why`)
- Delete: `src/components/galaxy/LandChoice.jsx`, `LandChoice.test.jsx`, `landChoice.js`, `landChoice.test.js`, `landChoice.css`
- Test: `src/components/galaxy/GalaxyPanel.test.jsx`, `src/components/galaxy/surface/modes.test.js`
- Modify: `docs/architecture/galaxy.md` (the `surface/modes.js and ModeMenu.jsx` entry’s last sentences; any line naming `LandChoice.jsx`)

**Interfaces:**
- Consumes: Task 1’s `landKind`, `groundOpen`, `gameMenuFor`.
- Produces, in `gameLevels.js`: `wayDown(system: string, district?: string | null): { to: string, game: boolean }` without its `{ free }`; `waysDown` removed.

- [ ] **Step 1: Write the failing tests.**
  - `gameLevels.test.js`: `wayDown('hoth')` and `wayDown('hoth', 'base')` → `{ to: '/battlefront/hoth?from=%2Fgalaxy%2Fhoth', game: true }`; `wayDown('coruscant', 'level 1313')` as today; the `waysDown` and `{ free: true }` cases go.
  - `modes.test.js`: `modesFor('hoth')`’s `free` card has `state: 'none'` and `why` `'Battlefront II plays Hoth: its ground is the engine’s.'` (the place as `modesFor` names it); its `galacticAssault` card is still `'Play Battlefront'`, live, to the engine.
  - `GalaxyPanel.test.jsx`: rendered for `endor` with a crew and `onLand={null}`, the markup has “Coming with Battlefront II” and no “Land on”; rendered for `hoth` with `onLand` and its districts, it has “Down there: Battlefront II, in its engine”, one Land button and no “Free roam at”; rendered for `scarif`, no link has an `href` containing `/galaxy/scarif/surface`.
- [ ] **Step 2: Run** `npx vitest run src/components/galaxy/gameLevels.test.js src/components/galaxy/GalaxyPanel.test.jsx src/components/galaxy/surface/modes.test.js`. Expected: FAIL.
- [ ] **Step 3: `gameLevels.js` and `modes.js`.** `wayDown` drops `{ free }` (the engine’s address for an engine world whatever the district); `waysDown` goes, with its line in the head comment. On an engine world the `free` card is `{ state: 'none', why: \`Battlefront II plays ${place}: its ground is the engine’s.\` }`; the other withheld cards’ `why` becomes `` `Battlefront on ${place} is the engine’s, under Play Battlefront.` ``.
- [ ] **Step 4: `GalaxyPanel.jsx`.** The Land block: on `landKind(system.id) === 'engine'` the line is “Down there: Battlefront II, in its engine” and no district buttons are drawn; on `'closed'` (with a crew) the line “Coming with Battlefront II” stands where Land would; `freeRoamOnly` and `waysDown` leave its imports. `ModeTile` and `Mission` draw only a `to` that `groundOpen` passes (`g.to` with `live`, each `also` row).
- [ ] **Step 5: `GalaxyMission.jsx`.** Each `also` link and the main mission’s live link only where `groundOpen(to)`; a live mission whose `to` is shut shows the `mission-soon` span with “Coming with Battlefront II”. The land link: for an engine world `wayDown(sys.id).to` with “Play Battlefront II on {name}”; for a `world` as today.
- [ ] **Step 6: `Galaxy.jsx`.** Remove `choosing` and everything that reads it, `pickWay`, `wantWay`, `choice`, the `LandChoice` render, and the imports of `landChoice`, `LandChoice` and `engineSupport`. `land`: no choice branch; `wayDown(id, district)` and, for `game`, `leave(to, { land: true })` as now. `onCrash`: `const { to, game } = wayDown(id)`; `prefetchSurface()` only when `!game`; then the crash’s wash and `navigate(to)` as now. The prefetch effect: an engine world fetches `import('./Battlefront')`, any other landable world the surface as now. `districts`: `[]` for an engine world.
- [ ] **Step 7: Delete** the five `LandChoice`/`landChoice` files; `grep -rn "landChoice\|LandChoice\|waysDown" src` finds nothing.
- [ ] **Step 8: Run** `npx vitest run src/components/galaxy src/pages` and `npm run lint`. Expected: PASS, no lint errors.
- [ ] **Step 9: Docs.** `docs/architecture/galaxy.md`: the mode menu’s entry says an engine world lands in the engine with no choice and a closed world has no landing (link the decision); drop `LandChoice.jsx`.
- [ ] **Step 10: Commit** “Hoth lands in the engine; the worlds built on a level wait for it”.

### Task 3: The surface page’s way round, and the browser check

**Files:**
- Modify: `src/pages/GalaxySurface.jsx` (the default export, line 105)
- Create: `scripts/galaxy-land-check.mjs`, its boilerplate (server, page, `?software=on`) as `scripts/surfaces-check.mjs` has it
- Modify: `docs/architecture/galaxy.md` (the surface entry: the way round; the new check named where the galaxy’s checks are)

**Interfaces:**
- Consumes: Task 1’s `surfaceTo`; `parseSystem` as the page uses it.

- [ ] **Step 1: Implement** the route’s way round: the page’s current component is renamed `SurfacePage` (not exported); the default export reads `parseSystem(useParams().system)`, and when `surfaceTo(id)` is a string returns `<Navigate to={it} replace />`, else `<SurfacePage />`. No hook of the surface runs for a world that is sent away.
- [ ] **Step 2: Write `scripts/galaxy-land-check.mjs`.** Against `npx vite --port 5188` (or `BASE`), in software GL, it asserts, failing with the path and what it found:
  - `#/galaxy/tatooine/surface`, `#/galaxy/tatooine/surface?district=jabba` and `#/galaxy/endor/surface?mission=assault` end at `#/galaxy/tatooine` and `#/galaxy/endor`;
  - `#/galaxy/hoth/surface` and `#/galaxy/hoth/surface?mode=free` end on a path starting `/battlefront/hoth`;
  - on `#/galaxy/hoth`, the panel’s “Land on Hoth” click ends on `/battlefront/hoth`;
  - on `#/galaxy/endor`, the panel says “Coming with Battlefront II” and has no “Land on”;
  - on `#/galaxy/scarif/mission`, no link’s `href` contains `/galaxy/scarif/surface`;
  - `#/galaxy/yavin/surface` stays on it and its canvas comes up;
  - a crash: on `#/galaxy/hoth`, with `window.__galaxyDebug.state.ship` set just off the planet’s body and flying at it at the boost (`scene.js` 1485-1500 is the crash that calls `onCrash`), the page ends on `/battlefront/hoth` within 5 s; the same on `#/galaxy/endor` stays on `#/galaxy/endor`, with the ship flying again.
  With `TABLET=1` it runs the panel steps at 744 × 1133 with touch (`hasTouch`, `isMobile: false`), tapping rather than clicking, as `scripts/jobs-check.mjs` sizes a tablet.
- [ ] **Step 3: Run** `npx vite --port 5188` in the background, then `node scripts/galaxy-land-check.mjs` and `TABLET=1 node scripts/galaxy-land-check.mjs`. Expected: each line passes, exit 0. Record the two runs’ output for the PR.
- [ ] **Step 4: Docs** as listed, then **commit** “A world sent away from the surface goes before anything of it loads; a check of every way down”.

### Task 4: The stray links

**Files:**
- Modify: `src/data/todo.js` (rows `tatooine-surface` 426-436 and `greedo` 450-460), `src/data/todo.test.js` if it names them
- Modify: `src/components/worlds/looks.js:43`, `src/components/worlds/looks.test.js` if it names the route
- Modify: `.github/workflows/worlds.yml` (the default list, lines 29 and 50)

- [ ] **Step 1:** `tatooine-surface` becomes `galaxy-surface`, “Walk the jungle of Yavin 4”, `to: '/galaxy/yavin/surface'`, the rest as it was; `greedo` goes. `looks.js`’s `galaxy/surface` route is `/galaxy/yavin/surface`. The Worlds default list, in both places, is `["yavin","dagobah","mustafar","coruscant","nevarro","mandalore","lothal","sorgan"]`, and its comment’s “all seventeen” says eight.
- [ ] **Step 2: Run** `npx vitest run src/data src/components/worlds scripts/ai-e2e/agent/workflows.test.mjs`. Expected: PASS (the last holds `ci.yml` and `worlds.yml` alike).
- [ ] **Step 3:** `grep -rn -E "/galaxy/(tatooine|endor|kashyyyk|naboo|kamino|geonosis|scarif|bespin|kessel|hoth)/surface" src --include=*.js --include=*.jsx | grep -v '\.test\.'` finds only `systems.js`’s rows (kept, filtered by `groundOpen`) and comments.
- [ ] **Step 4: Commit** “The to-do list, the look check and the nightly worlds keep to the worlds you can land on”, its body ending `Docs: none, links and lists only; the decision covers why`.

### Task 5: The galaxy streams

**Files:**
- Modify: `src/components/worlds/packs.js` (the galaxy import and row), `src/components/worlds/packs.test.js`
- Delete: `src/components/galaxy/pack.js`
- Modify: `src/runtime/install.js` (`list`, 224-237), `src/runtime/install.test.js`
- Modify: `docs/architecture/runtime.md` (the installs line: the galaxy is streamed, and `list` clears an install the build dropped)

**Interfaces:**
- Produces: `STREAMED: string[]` in `packs.js`, `['/galaxy']`: a heavy world streamed and never installed.

- [ ] **Step 1: Write the failing tests.**
  - `packs.test.js`: the first test skips `STREAMED` and asserts `PACKS['/galaxy']` is undefined.
  - `install.test.js`, in the harness its other `list` tests use: with an index lacking `/galaxy` and caches for `/galaxy` and `/earth`, `list()` returns the earth row alone and `caches.keys()` no longer has the galaxy’s cache; with `localOnly: true`, both caches stay and both rows return.
- [ ] **Step 2: Run** `npx vitest run src/components/worlds/packs.test.js src/runtime/install.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** `packs.js`: the galaxy’s import and entry go, `STREAMED` is exported with its comment. `install.js`’s `list`: when `idx` is not null and a cache’s stored manifest’s `id` is not a key of `idx`, `caches.delete(name)` and no row. Delete `src/components/galaxy/pack.js` after `grep -rn "galaxy/pack" src scripts` shows only `packs.js` used it.
- [ ] **Step 4: Run** the two files, then `npm run build` and `node -e "const i=require('./dist/packs/index.json'); if (i['/galaxy']) process.exit(1); console.log(Object.keys(i).length, 'packs, no galaxy')"`. Expected: PASS, and “18 packs, no galaxy”.
- [ ] **Step 5: Docs**, then **commit** “The galaxy streams and is no longer installed; an install the build dropped is cleared”.

### Task 6: Hand-off, gates, pull request, merge

**Files:**
- Modify: `docs/superpowers/HANDOFF-galaxy.md` (its first paragraph: “a world to land on at every system but Alderaan” becomes every hand-made one, with Hoth in the engine and the nine closed; “Left”: the closed worlds wait on the engine, and the levels’ deletion is a change of its own)
- Modify: `docs/superpowers/landed/galaxy.md` (an entry at the end: what changed, the 11,273 MB before, the build’s pack count after)
- Delete: this plan, once its work is merged (`docs/README.md`: a plan goes once its work is merged)

- [ ] **Step 1:** write the hand-off and the record.
- [ ] **Step 2: Run the gates:** `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, `node scripts/docs-check.mjs`. Expected: all five green.
- [ ] **Step 3:** `git fetch origin main && git merge --no-edit origin/main`; rerun `npm test` if anything came in. Push: `git push -u origin claude/vigilant-goodall-8sr97r`.
- [ ] **Step 4:** open the pull request to `main` with `.github/pull_request_template.md`’s four headings (what changed, why, the checks that ran with Task 3’s two browser runs, the docs), ending with the session’s attribution lines.
- [ ] **Step 5:** wait for `CI`, `AI`, `Docs` and the three `Worlds`; read `Multiplayer` if red. Fix what is red; never merge red.
- [ ] **Step 6:** merge with a merge commit (`gh api -X PUT repos/tilakpatell/tilakpatell.com/pulls/<n>/merge -f merge_method=merge`), then a commit on a fresh branch from `main` removing this plan, or remove it in the PR’s last commit before merging.
