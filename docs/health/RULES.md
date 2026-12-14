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
- `node scripts/docs-check.mjs --tree` (`scripts/docs-tree.mjs`; the `CI` job, the `Docs` check, the deploy) holds every page to its shape and its order: the decisions’ sections and their index oldest first, the architecture map’s index linking each of its parts and each part grouped and in path order, the map of the docs naming everything under `docs/`, `AGENTS.md` and `CLAUDE.md` saying the same.
- `doc-map` counts the folders under `src/components/`, `src/lib/` and `src/` that the map (`docs/architecture.md` and its parts under `docs/architecture/`) does not name by path; it is budgeted at 0, so a new folder fails CI until it has its entry.
- `doc-paths` counts the files the living docs name (the entry files, the pages straight under `docs/`, the map’s parts, `docs/health/`, `docs/assets/`, and the hand-offs) that are not there. It is budgeted at its count on the day it landed and may only fall: a path is fixed or, where the page is telling what went, written without its backticks. The dated records and the records of what landed are not read.
- `doc-size` counts the living pages, and the stack pages, over one read, all but the decisions’ index, which only grows and has no cap (64,000 bytes, about 24,000 tokens; `docs/DOCUMENTING.md`, “A page fits one read”); it is budgeted at 0, so a page that outgrows a read is split before it merges.
- `docs/docs.test.js` runs the tree’s checks in `npm test` and tests each rule on a tree made for it.
- Battlefront is left out of every one of these (`scripts/docs-scope.mjs`; `docs/DOCUMENTING.md`, “What is left out”).

## Evidence is pictures on the bucket

A binary over 1 MB under `docs/` goes to the bucket by hash through `scripts/assets-publish.mjs` and is linked from the lane’s evidence README, never committed: every clone carries a committed one forever. `doc-binaries` counts the committed files over 1 MB under `docs/` (git’s tree at `HEAD`, so an untracked or edited file in a checkout never moves it); it is budgeted at the count on the day it landed and may only fall.

## A repair changes no pixel

The steward's recipe for a split or a move: shoot the route before (`scripts/autopilot-check.mjs --before`), move the code, keep every export name, run the same route's check after, compare the two screenshots. A changed pixel means the repair is wrong, whatever the numbers say.

## UI

One house UI: the shell, the classic pages, the universe map and every world's HUD agree with one another. The spec is `docs/superpowers/specs/2026-10-07-audience-tours-and-ui-audit-design.md` (sections 5 and 8); the findings it rests on, checked against the code and a designer's eye, are in `docs/research/2026-10-07-tours-and-ui-audit/ui-shell-universe-verified.md`.

1. **Tokens are the only source of a number.** `src/index.css` holds depth (`--z-page` … `--z-top`), time (`--t-fast/base/slow`), type (`--fs-xs` … `--fs-display-1`), the floating shadows, the corner edges, `--page-top` and `--measure`. A page-level `z-index` names its depth (`src/styles/tokens.test.js` fails a bare one of 10 or more); any other hard-coded value carries a comment saying why.
2. **Spacing is the 4 px grid**: whole Tailwind steps; sections `py-14 md:py-20`; the last one `.section-last`; controls 44 px on a coarse pointer (a hit area may be wider than what is drawn), 36 px at least otherwise.
3. **One drawing per concept.** In the shell: `.btn`, `.chip` (and `button.chip`), `.switch` (a pill in a track), `.link` / `.link-quiet` / `.link-hover`, `.kbd`, `CloseButton`, `.notice`, `.dialog-title`, `CopyButton`, `Bullets`, and one icon per meaning from `src/components/icons.js`. On the map: `src/components/universe/hud.css`. In a world: `src/runtime/hud/`. A new surface reaches for these before it draws its own; `kbd-styles` (below) counts the key caps drawn anywhere else.
4. **One word per thing.** The glossary is `src/lib/words.js` (the site) and `src/components/universe/words.js` (the map). `src/lib/words.test.js` reads the shell's and the map's files as the browser would and fails on a retired word; crew lines, in-world signs and the fiction keep their own words.
5. **Text over 3D sits on glass**, never bare (a scrim, or the shadow the nav map gives its names).
6. **Dim by colour, never by fading text below 0.55**: a dimmed item's words read at `--muted` (4.5:1 on every theme); its pictures may go grey.
7. **Copy**: British spelling, curly quotes, sentence case, one sentence to a toast, the key first in a prompt (“G Go in · Burger Mart”), no Oxford comma.
8. **Themes and dark mode**: a shared surface reads the theme's tokens (radius, border, ink), so a square theme squares it and dark mode darkens its shadow; type on a photograph (`.on-photo`) is white in every theme. **A game's corners are its character's** (`docs/decisions/2026-12-07-corners-by-character.md`): its address names a look (`src/theme/themes.js`'s `ROUTE_CORNERS`: round, soft, tight, hairline, square), which sets the corner tokens over the colour's; round only where the place is (C-137). Every corner is one role, a surface alone `--r-card`, a block `--r-panel`, a row in it `--r-row`, a control `--r-btn`, a tag `--r-chip` (a key cap `min(4–6px, --r-chip)`); in a world the kit's `--hud-radius` and `--hud-pill` are the same two, on `:root`. Never a pill (`999px`) or a number over 3 px of a surface's own: round by nature (a dot, an avatar, a stick, a touch button, a disc map, a reticle), a ship's dress on the Esc menu (`--pause-btn-radius`, `--pause-tag-radius`) and the tributes (Dot Matrix, the block game, the N64) are the exceptions, each written where it is made. `src/styles/corners.test.js` holds the kit, the map's and the galaxy's sheets to it, and lets no world set the kit's corners but the two tributes and Dickansh's picture hall, which keeps its own; `src/theme/themes.test.js` keeps the pills to C-137. A new world takes a look in `ROUTE_CORNERS` as it takes a colour.
9. **Less motion is one rule.** A stylesheet writes what changes for less motion once, in `@media (prefers-reduced-motion: reduce)`; the build copies it under the site’s own setting (`html[data-motion='reduced']`, `scripts/lib/reduced-motion.mjs`), so never write the copy by hand. A script asks `prefersReducedMotion()` (`src/lib/hooks.js`), never the media query alone. Something that comes and goes (a toast, a title) is let off the house rule that cuts animations short, or it ends on its faded-out last frame, unseen.
10. **A floating thing goes where its kind does.** A cover takes the screen (fixed, inset 0, all four safe areas, `--z-cover` on the map, `--z-place` in a world); a dialog is centred in the room the HUD leaves and never taller than it (`max-height` from `--hud-under` and `--guide-clear`, its body scrolling); a sheet sits right under the top row, down to the guide's corner; a notice takes a corner, never the middle (the world gate's card opens where its pill folds, beside the ?). Heights are `dvh` or `svh`, never `vh`.

**Every device.** `node scripts/devices-check.mjs` (after `npm run build`) opens the built site on nine screens (two phones and one on its side, a tablet by touch both ways up, a short laptop, a desktop, a wide screen and an ultrawide; light and dark) at rest, scrolled and with the menu, the guide, ⌘K and the settings open, and fails, whoever’s surface it is on, on a page that scrolls sideways, a hit area under rule 2’s floor, two fixed things crossing, words under a notch or the home bar, cut-off text, prose under 14 px on a phone, a line of prose past `--measure` on a wide screen and a console error. Its rules are `scripts/lib/devices.mjs` (tested); its report and shots go to `lab/devices/`. A control drawn smaller than the floor takes the press on a pad, not a bigger drawing: `.hit-pad` in `src/index.css` (and `.link-hover`, `.link-quiet`, which have it built in), 36 px with a mouse and 44 by touch; never on a link inside a sentence, and never where it would reach into the control beside it (the check cuts two crossing pads at the midpoint and fails them as `overlap-hit`): there the control is a row of its own, `.tap-row`. The larger type and `.btn-sm`’s 44 px by touch are for the pages (`html[data-pages]`, set by the address: `src/lib/pages.js`), not the map or a world’s HUD. The page’s column is `--shell-w` (wider, with the type a step larger, from 1920 and from 2400 px); a short window (under 760 px) gets a smaller `--page-top`.

The measure's `kbd-styles` counts the CSS rules that draw a key cap outside the house `.kbd` (`src/index.css`); lower is better. It walks `src/**/*.css` itself (the context lists no CSS) and is budgeted at its value once the house `.kbd` and the world kit's cap were one (spec section 8, C1): it may only fall.

## The worlds' HUDs

A world's HUD is built from the kit in `src/runtime/hud/` (`index.js` lists the parts) and imports it from there only. The kit holds the rules (`hud.js`, tested), the frame (`Hud.jsx`), one part per idea (Menu, Prompt, Exit, Objective, Toast, Bubble, QuestList, PlayersChip, Stick, TouchButton, MiniMap, `fitCanvas`) and the tokens (`hud.css`). A world keeps its face: it skins the parts with its own classes, and the kit's rules weigh (0,0,2), `:where(…):not(hud-none):not(hud-nil)`: over any one element, so the base's reset (`button { padding: 0 }`, `h1 { color }`) loses to them whichever sheet the built page links first, and under any class, so any world class wins (`src/runtime/hud/weight.test.js`).

- **Menu last.** The kit’s Menu is the last of a world’s chips, whatever order the world lists its tools in (`hud.css`, `.hud-tools > .hud-menu`).
- **Rows, not sums.** The top row, the foot and the thumbs are laid out by `layoutRows` and measured. A position is a kit token (`--hud-pad`, `--hud-pad-b`, `--hud-pad-l/-r`, `--guide-reserve`, `--guide-clear`, `--hud-under`, `--hud-foot`) or a measurement, never a hand sum of other things' sizes.
- **One of each.** One Menu (the world's settings, Things to do, Controls opening the site's guide, the players chip, the way out read from the view: "Universe map" or "Classic site"); one prompt, key first ("E Go in · Burger Mart"), the button itself on touch; one way out of an inner place (the world's verb, or "Leave", with Esc); one toast, top centre under the top row.
- **Plain values in.** Kit parts take resolved values (a count, a callback, `{ label, to }`); `src/runtime` imports nothing from `src/components`.
- **Readable.** Nothing a player reads while playing is under 0.7 rem. Text over the 3D sits on glass at alpha 0.78 or more, never blurred (a blur over a canvas redrawn every frame costs a frame). A HUD’s type is three tokens on `:root` in `src/index.css`: `--hud-fs-label` (12 px), `--hud-fs-value` (13) and `--hud-fs-prompt` (16); words in the sans and in sentence case, the mono for figures (a speed, a count, a key cap), capitals only where a world’s own face asks for them. Its glass is one, `--hud-glass-ui` (the colour’s `--glass-solid` at 0.84), edged by `--hud-hairline` (a tenth of white) and lit along the top by `--hud-lift`, not a box’s border; a part that falls back to an accent falls back to `--hud-accent-0`. No glow on a bar, a pip or a label: one is kept for a state that matters (the shields low, the big power charged, a lock on).
- **Numbers through refs.** A frame loop writes the HUD's numbers into the elements it holds, not into React state.
- **The keys are written once**, in `src/components/guide/pages.js`; a world's Controls opens the guide.
- **Touch.** The kit's Stick (116/46, radial, a dead zone) and TouchButton (76 for one main action, 64, 52); the right column keeps the guide's corner.
- **The place's corners.** The kit's corners are `--hud-radius` (the place's `--r-panel`) and `--hud-pill` (its `--r-btn`), and every part derives from them: a sheet or a bubble four thirds, a row two thirds. Its look is its address's (UI rule 8), the same on its HUD, its menu and its nav. A skin never sets either but to square a hardware tribute.
- **One key cap.** A HUD's key is the house cap in `src/index.css` (`:where(.hud kbd, kbd.hud-prompt-key, kbd.hud-cap)`): a world sets its ink by colour and its face through `--hud-key-face`, `--hud-key-weight`, `--hud-key-border` and `--hud-key-radius`, never a `kbd` rule of its own.
- **Buttons in the frame take a tap.** The frame is `pointer-events: none`; a world card put inside it turns them back on.

`hud-kit` in the measure counts the worlds whose HUD imports nothing from the kit (its folder, or its own page); it only goes down. At 1: the Death Star, whose trench run is a game inside a scrolling page.

## The owner’s standing rules

Every change keeps these, whoever makes it: the owner’s, gathered from the hand-offs (they were the autopilot’s step 5 until the autopilot went, 2026-12-05).

- Quality over quantity: one piece of work finished before the next is started.
- **Photoreal** (2026-12-14), in the owner’s words: “we want it photorealistic”, “with amazing 4k-8k quality … it should aim to work for apple m chip macs but also 5090 rtx and scale it properly but it should be photorealisitc regardless. It shouldnt look … like 2010 game”. Everything drawn aims at a photograph: physically based materials with their colour, normal, roughness and metalness maps, light that comes from the scene’s own sources and sky, real shadows and reflections, a filmic tone map, native 4K to 8K sources where the device holds them. The house look’s shade colour, flat palettes and Lambert defaults are no longer the target: a world moves off them by spreading `PHYSICAL` (`src/lib/three/house.js`) into its look, the universe first. It scales by the device, never by looking drawn: a weaker chip gets fewer and lighter things, the same kind of picture. Battlefront’s own engine (`bf2-web`) is left out; anything else that draws the game’s assets is covered. This supersedes older specs, hand-offs and looks that say otherwise. [Decision](../decisions/2026-12-14-the-universe-is-photoreal.md)
- No sequel trilogy (Episodes 7–9) anywhere in the Star Wars content, no figure, place or name; after Episode 6, only The Mandalorian, Ahsoka, The Book of Boba Fett, Skeleton Crew and The Mandalorian and Grogu ([the decision](../decisions/2026-12-09-after-episode-six-the-mandalorians-shows-are-in.md)). `src/components/galaxy/sequel.test.js` reads every file under `src/` and `public/` for the sequel era’s names.
- The site’s own words: no copied dialogue beyond short famous lines; characters and marks as they are; new buildings, props and signs original.
- Content is data: the roles, projects and education in `src/data/` change only when the owner asks.
- **Nothing private in the public repo.** Private in-jokes (sexual or homophobic jokes, slurs) and the names of real people other than a world’s own subject never go in the code, tests, docs, scripts, commit messages or pull requests. In Dickansh’s world they live only inside the sealed value, as its `names` (`src/components/dickansh/names.js`: `nameOf(key)` with a neutral default in the code; the keys are in `docs/architecture/dickansh.md`), set by the owner with `node scripts/dickansh-seal.mjs --names <names.json> "<password>"`. `src/components/dickansh/private.test.js` fails on any of the known words in `src/components/dickansh/`, `src/pages/`, `public/games/` (the credits), `docs/` or `scripts/` (it keeps only their hashes); a test of a name uses a made-up one.
- **One cast, universe-wide** (2026-12-13), in the owner’s words: “a comprehensive universe wide system for ai logic and npc characters and dialogue… pocket universes and everything basically”. Who a person is, what they remember of the visitor, why they turn up, how hard they fight and what they say is the living cast’s, in every world ([its hand-off](../superpowers/HANDOFF-living-cast.md), read before adding an enemy, a creature, a talking character, a spawn or a line; [the design](../superpowers/specs/2026-12-13-the-living-cast-design.md)). The cast’s rules live in `src/lib/npc/` (persona, peoples, ledger, story, lines, offline, encounter, pressure; pure and tested): a world keeps its own brains and reaches them through an adapter of its own; it does not start a new table of names, memories or lines once the cast’s rules are on `main`. A meeting changes only the people who were in it ([the decision](../decisions/2026-12-13-the-cast-changes-only-who-was-there.md)); identity comes from the universe’s seed for every pilot and memory stays in each pilot’s browser ([the decision](../decisions/2026-12-13-the-cast-is-seeded-for-all-and-remembered-by-each.md)).
- No runtime calls to asset services. Everything is generated or fetched ahead of time and committed, credited in `public/cc0/README.md`, `public/games/credits.json` or `src/data/modelCredits.json`. Never print or commit a key: they live in `.env.local` and the environment, nowhere else.
- Game rules in a tested `rules.js`, apart from the drawing. New pure logic gets its tests first.
- **Maths is proved in Lean** (2026-12-09), in the owner’s words: “For any math and complexity use lean proofs”. A rule that is maths, or intricate enough to get wrong (a bound, a curve, a blend, an easing, a cost), is stated over the reals in `proofs/Proofs/<part>.lean` and proved, its constants as variables, and `cd proofs && lake build` ends “Build completed successfully” with no warning before it merges ([the page](../stack/lean.md)). A change to a proved rule changes its theorem in the same pull request. The proofs check the JS and GLSL; the tests beside them still run.
- **Device support.** Phones use the Classic site in either orientation. Every entry to the Universe, its worlds or their engines must stop before gameplay or downloads start. This applies to direct links, menus, saved visits, settings and test URLs alike. Check the Classic experience and the bigger-screen message on phones. Build and test touch gameplay on supported tablets. This rule supersedes phone gameplay tasks in older plans and evidence. [Decision](../decisions/2026-12-05-phones-stay-on-the-classic-site.md)
- Every scene starts from `lib/device`’s tier (`budget()`), loads only when near (`lib/three/useScene`) and is disposed on leave. Under load it lowers itself through `lib/three/pace` on Low and Mid only: a device drawn at High or Ultra keeps its sharpness (`lib/device`’s `holdsSharp`; the owner, 2026-12-14), and those two levels have no ceiling on triangles, draw calls or megabytes (`src/lib/budgets.js`). A world that downloads more updates `WORLD_MB` in `src/components/worlds/worlds.js`, so a supported device with a limited budget is asked before a heavy world downloads.
- **Use native texture detail across the site.** The owner removed the desktop 2K ceiling on 2026-12-14. This supersedes older specs and hand-offs. On Ultra, whether Auto selects it on a capable desktop or the visitor chooses it, keep the finest available source maps the device supports. Use `src/lib/detail.js` for the effective limits. Keep genuine high-resolution masters through export and delivery. Never enlarge a smaller image just to label it 4K or 8K. Retain lighter assets for lower settings and constrained devices. [How resolution is chosen and checked](../decisions/2026-12-14-native-texture-detail.md).
- Ship WebP or KTX2 where it pays, with mipmaps, the tier’s anisotropy, `SRGBColorSpace` on colour maps only and `RepeatWrapping` only where tiled. Report the dimensions and transfer sizes of new and replaced assets. Check the file fetched at each level and the maps the renderer actually uses. Keep frame timing, memory and download cost visible when increasing detail.
- **Piles are set by physics, as in Blender.** Anything heaped, poured or left lying (food in a pan, props on a shelf, debris) is placed by a rigid-body drop with hull colliders, settled and baked ahead of time into data the scene reads, never by a jittered grid or random heights whose pieces pass through each other. A pan of one thing is full of it, to the rim. Pieces are modelled with their own surfaces (colour variation, bumps, gloss), never left flat; where they're seen small, fewer and drawn bigger than life so each reads, in no more triangles than the screen shows (the owner, 2026-12-08: as close to 60 fps as can be), and what's buried where no eye reaches is left out of the bake. The pattern is the Tiffin Room’s pans (`scripts/tiffin-bins-bake.mjs`).
- Triangles and draw calls: instance anything repeated, merge what stands still, and use LOD or impostors far off (`scripts/hq-impostors.mjs` is the pattern). Measure with `renderer.info` before and after, and give the numbers.
- A change anyone will see is checked in a browser before it merges: `node scripts/autopilot-check.mjs --routes <the routes touched>`, and its screenshots looked at.
- A new dependency says why in its pull request.
- British spelling, curly quotes (’ “ ”), plain sentences, no run of exclamation marks. Comments say why, in the file’s voice. A commit message opens with one plain sentence about what changed.
- Don’t touch another session’s open work (an open pull request’s files), and don’t rename or reformat files you aren’t changing.

## Never

- Reformat lines you aren't moving.
- Rename for taste.
- Add a dependency to make a number move.
- Raise a budget without a sentence saying why in the commit.
- Skip, quieten or delete a test to get green.
- Change code and leave its page saying what it used to do.
- Push to `main`, or merge a pull request with a red check (`docs/SESSION.md`).
- Push with `--no-verify`, or take a hook out, to get past the docs gate.
