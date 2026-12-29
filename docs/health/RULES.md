# The rules of the architecture

What the code should look like, for a session that has to split a file or decide where something goes. The measure (`scripts/health.mjs`) checks what it can; the lint config and the steward enforce the rest.

## Layers

```
src/data  ←  src/lib  ←  src/lib/three  ←  src/runtime  ←  src/components/<area>  ←  src/pages  ←  App.jsx
```

An arrow points from a module at who may import it. `src/lib` knows no React and no page. `src/lib/three` knows Three.js and nothing about any world. `src/runtime` is the world runtime. `src/data` is imported by anyone and imports nothing but other data.

A renderer, a loop and a post chain are the runtime’s alone. `src/runtime` makes the one renderer (the node renderer, WebGPU first and WebGL 2 under it), asks the browser for frames and steps every world inside them; a world hands it a scene and a step. The measure counts what is left to port: `renderers`, each `new WebGLRenderer(` or `new WebGPURenderer(` in code outside `src/runtime/`, and `loops`, each file that calls `requestAnimationFrame(` outside `src/runtime/`, `src/lib/three/loop.js` and `src/lib/shownLoop.js` (tests left out of both). Each is budgeted and only falls (the engine floor’s design, §4.6).

## Worlds are islands

A world (`src/components/<world>/`) imports from `src/lib`, `src/runtime`, `src/data`, its own files, and another world only through that world's `index.js` or `shared/` folder. Something two worlds need moves down to `src/lib` or `src/runtime`. A world that reaches into another world's props can't be split, lazy-loaded or deleted on its own. The galaxy and the universe lend through `src/components/galaxy/shared/` and `src/components/universe/shared/` (re-exports, a test pinning each face's names). A world the site may drop keeps every row outside its folders that names it marked, and a tested remover that knows them all: the planet flight is the example (`scripts/flight-island.mjs`).

One art a world. Each world and page game says in a `look.js` beside its scene what it is drawn as (`painted`: flat colours on the house look, its code-built props from one palette strip, `lib/three/palette.js`; `scanned`: the core kit's and the CC0 sets' PBR on the house look; `own`: a renderer of its own kind, with its why), which tone mapper it takes and which bloom (`src/components/worlds/looks.js`; `looks.test.js` holds every folder to it). It doesn't wear two: a scan is an import of `lib/three/core`, `lib/cc0` or `lib/hdri`'s `loadPbr`, a ramp is a `MeshToonMaterial` or a `gradientMap`, and a world whose scenes reach both (its whole import closure, other worlds' files included) counts in `art-mix`.

One finish, every world ([the house style](../decisions/2026-12-06-the-house-style.md)). Whatever its `look.js` says, a thing a visitor stops at is a model, credited; what code builds is round where the thing is round (no flat shading; a cylinder twelve segments round at least, sixteen where it fills the view; a sphere sixteen by twelve; a lump is `lib/three/grain.js`’s `lumpy`, never a polyhedron of no detail), creased where it turns hard (`creased()`), and grained where it has no maps of its own (`grain(material, kind)`). Faceted only where the thing is (a cut gem, a crystal, a folded sheet, a spark, the low tier’s cheaper rock), with a `faceted: <why>` comment where it is made; Dot Matrix, the 64 and the block game draw as their hardware did. The measure’s `faceted` counts the rest and only falls.

## Size

A file stays under 800 lines; 1,500 is the ceiling the measure counts (`big-files`). A prop file over that splits by what it draws:

```
towns/moria/props.js            →  towns/moria/props/index.js   (re-exports, same names)
                                   towns/moria/props/halls.js
                                   towns/moria/props/bridge.js
                                   towns/moria/props/furniture.js
```

Each part exports builders with the signatures they had; the old path becomes a barrel, so no caller changes in the same pull request. Callers move to the parts in a later run, if ever.

## Logic apart from drawing

A game's rules live in a pure `rules.js` with tests; a scene file composes and draws. Anything that can be tested without a canvas is tested: `rules.js`, `kinds.js`, `budget.js`, anything under `src/lib` or `src/runtime` that imports neither `react` nor `three`.

## Tests go beside the file

`x.js` has `x.test.js`. A test runs under a second and touches no network. A fixture lives in a `fixtures/` folder beside the test.

## A dependency has a page

Every package in `package.json` has a row in `docs/stack/README.md` and a page under `docs/stack/` made from `_template.md`, written before the package is first imported. The measure’s `stack-pages` counts the packages with no row and is budgeted at 0, so a new dependency fails CI until it has one. `node scripts/stack-census.mjs --write` rewrites the index’s counts; `docs/stack/stack.test.js` fails when a page names a file that no longer exists.

A record a world reads is a slice. A `.json` imported statically becomes an object literal in the chunk, which every visitor’s engine parses as JavaScript before the first frame. `client-json-kb` sums the kilobytes of each record over 64 KB a file under `src/` imports so (tests and scripts left out). A big record is sliced at build to the keys its readers read (`scripts/library-slice.mjs`’s shape) or fetched with `?url` and parsed by the browser’s JSON parser.

## A change leaves its page

Mandatory for every session, whichever tool runs it. A pull request that changes how the site works changes the page that describes it, in the same pull request: `docs/DOCUMENTING.md` says which page each kind of change writes and the shape it keeps, and `docs/SESSION.md` how a session reaches `main`. The docs are the only memory a session has, so a part with no page is found by a grep and understood by reading it whole.

- `node scripts/docs-check.mjs` fails code changed with no page changed, unless a commit (or, for CI and the deploy, the pull request’s body) says `Docs: none, <why>`. It runs before every push (git’s `pre-push` hook, which `npm ci` puts in place, and Claude Code’s own hook in `.claude/settings.json`), as the `Docs` check on every pull request, and before every deploy, on what the push to `main` brought.
- `node scripts/docs-check.mjs --tree` (`scripts/docs-tree.mjs`; the `CI` job, the `Docs` check, the deploy) holds every page to its shape and its order: the decisions’ title and sections, the entries that are files of their own (`scripts/docs-entries.mjs`: what landed, what is left, a proof’s note), the architecture map’s index linking each of its parts and each part grouped and in path order, the map of the docs naming everything under `docs/`, `AGENTS.md` and `CLAUDE.md` saying the same.
- `doc-map` counts the folders under `src/components/`, `src/lib/` and `src/` that the map (`docs/architecture.md` and its parts under `docs/architecture/`) does not name by path; it is budgeted at 0, so a new folder fails CI until it has its entry.
- `doc-paths` counts the files the living docs name (the entry files, the pages straight under `docs/`, the map’s parts, `docs/health/`, `docs/assets/`, and the hand-offs) that are not there. It is budgeted at its count on the day it landed and may only fall: a path is fixed or, where the page is telling what went, written without its backticks; a path another open pull request is writing is followed by “(owed by #<its number>)” and not counted. The dated records and the records of what landed are not read.
- `doc-size` counts the living pages, and the stack pages, over one read, all but the decisions’ index, which only grows and has no cap (64,000 bytes, about 24,000 tokens; `docs/DOCUMENTING.md`, “A page fits one read”); it is budgeted at 0, so a page that outgrows a read is split before it merges.
- A change adds no line to a page that takes no more (the records `docs/superpowers/landed/<area>.md`, the table in `docs/decisions/README.md`, `proofs/Proofs.lean`, the rows of `docs/stack/lean.md`): what it adds is a file of its own (`docs/DOCUMENTING.md`, “An entry is a file”). `node scripts/docs-check.mjs` says so until 2026-12-21 and refuses the change after.
- `docs/docs.test.js` runs the tree’s checks in `npm test` and tests each rule on a tree made for it.
- Battlefront is left out of every one of these (`scripts/docs-scope.mjs`; `docs/DOCUMENTING.md`, “What is left out”).

## Evidence is pictures on the bucket

A binary over 1 MB under `docs/` goes to the bucket by hash through `scripts/assets-publish.mjs` and is linked from the lane’s evidence README, never committed: every clone carries a committed one forever. `doc-binaries` counts the committed files over 1 MB under `docs/` (git’s tree at `HEAD`, so an untracked or edited file in a checkout never moves it); it is budgeted at the count on the day it landed and may only fall.

## A repair changes no pixel

The steward's recipe for a split or a move: shoot the route before (`scripts/autopilot-check.mjs --before`), move the code, keep every export name, run the same route's check after, compare the two screenshots. A changed pixel means the repair is wrong, whatever the numbers say.

## UI, HUDs and combat screens (read on demand)

Read only the companion page your change touches:

- **Shell, classic pages, tokens, corners, devices and world HUDs**: [`UI-RULES.md`](UI-RULES.md) (tokens in `src/index.css`, 4 px grid, `src/runtime/hud/` kit, `scripts/devices-check.mjs`).
- **Combat UI and fight HUDs**: [`COMBAT-UI.md`](COMBAT-UI.md) (presence table `src/runtime/hud/presence.js`, `src/runtime/hud/fight/`, clutter and cost checks).

## The owner’s standing rules

Full wording, dates and citations live in [`STANDING-RULES.md`](STANDING-RULES.md) — read it before drawing, generating or reviewing any 3D scene, planet or asset. The core rules every session keeps:

- **Phones use Classic only.** Block all Universe entry points on phones; test touch gameplay on supported tablets ([decision](../decisions/2026-12-05-phones-stay-on-the-classic-site.md)).
- **Photoreal by default** (`joinPicture`, full PBR WebP maps at native 4K–8K on Ultra, Low/Mid keep every feature via `src/lib/shed.js`, `GRAPHICS.md`, `SCALE.md`). Rick and Morty keeps its drawn style with full PBR lighting.
- **Made ahead of time with the best tool** (Houdini, Blender, Meshy, real scans); Astra planets pass [`WORLD-GENERATION.md`](WORLD-GENERATION.md) and [`WORLD-AUDIT.md`](WORLD-AUDIT.md).
- **Canon and privacy:** no Star Wars sequel trilogy (`sequel.test.js`); Rick’s green portal is exclusive (`rickPortalOwners.test.js`); no private names/jokes in the public repo (`private.test.js`); `src/data/` personal content changes only when asked; one living cast in `src/lib/npc/`.
- **Maths is proved in Lean** (`proofs/Proofs/<part>.lean`, `docs/stack/lean.md`). Pure rules go in tested `rules.js`.
- **Coordination and pushing:** read `#3001` via `node scripts/coord.mjs`, post `CLAIM`, `PR`, `OWNER` words, `STATE` and `HANDOVER` there, and push at every green step and at least every 30 minutes ([decision](../decisions/2026-12-16-everything-is-posted-to-one-issue.md)).
- **British spelling, curly quotes, plain sentences.** Check visible changes in a browser (`scripts/autopilot-check.mjs`). Don’t touch open PRs’ files.

## Never

- Reformat lines you aren't moving.
- Rename for taste.
- Add a dependency to make a number move.
- Raise a budget without a sentence saying why in the commit.
- Skip, quieten or delete a test to get green.
- Change code and leave its page saying what it used to do.
- Push to `main`, or merge a pull request with a red check (`docs/SESSION.md`).
- Push with `--no-verify`, or take a hook out, to get past the docs gate.
