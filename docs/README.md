# The docs

What each folder under `docs/` holds, sorted by what you would come for, and where to start for a question. Every session reads the same pages, so a page is short, fits one read (`DOCUMENTING.md`, “A page fits one read”), says where its numbers come from, and points at the code rather than copying it. A doc that stops being true is fixed or removed; the code and the commit messages are the record.

## The rules: read these first

| where | what it holds | open it when |
| --- | --- | --- |
| `SESSION.md` | a session from its start to its merge: the branch, what to read, the checks, the pull request, the merge; mandatory for every agent, and held by hooks and checks | you start a session, or are about to push |
| `DOCUMENTING.md` | which page each kind of change writes, the shape each page keeps, and the checks that hold both | you changed how something works, or are adding a page |
| `health/` | the rules of the architecture (`RULES.md`), what everything drawn is held to (`GRAPHICS.md`), the one ruler everything made is sized on (`SCALE.md`), the budgets the measure holds (`budgets.json`), the backlog of repairs | you split a file, add an import, wonder what may import what, or are about to draw, generate or review anything in a scene |
| `health/` | the rules of the architecture (`RULES.md`), the world audit every planet is held to (`WORLD-AUDIT.md`), the budgets the measure holds (`budgets.json`), the backlog of repairs | you split a file, add an import or wonder what may import what |
| `PICKUP-PROMPT.md` | the prompt that starts a session on a lane | you start a new lane |
| `ORCHESTRATING.md` | work too large for one session: an orchestrator, managers that write no code, builders that are sessions of their own; where each runs, how they talk, how usage is saved and long work carried | you are asked to run or join several sessions on one ask |

## How the site is built: the map

| where | what it holds | open it when |
| --- | --- | --- |
| `architecture.md` | the map’s index: its forty-six parts, what each maps and where its open work is | you need to know how a part of the site fits together, and which part it is in |
| `architecture/` | the map itself, in forty-six parts (`shell`, `front-door`, `universe`, `universe-portals`, `universe-cast`, `universe-panes`, `universe-flight`, `planet-entry`, `universe-aboard`, `engines`, `planet-flight`, `universe-fight`, `universe-fight-rules`, `saber-fight`, `game-ui`, `fight-ui`, `universe-space`, `universe-bay`, `universe-nebula`, `universe-places`, `universe-work`, `universe-home`, `universe-home-stations`, `galaxy`, `galaxy-surface`, `galaxy-battlefront`, `worlds`, `cybertron`, `dickansh`, `dotmatrix`, `on-foot`, `tatooine`, `minecraft`, `rickmorty`, `cutscenes`, `runtime`, `destroyer-tour`, `astra-air`, `astra-ground`, `graphics`, `astra-city`, `shared`, `shared-three`, `rick-portal`, `light`, `models-and-tests`): the site’s pieces, a short entry each, grouped by area and in path order, shared by every session (edit only your part) | the index has named the part |
| `stack/` | one page per library, engine or framework, and an index of every package with the files that import it; `stack/lean/` holds a note a proof | you are about to use, upgrade or question a dependency |
| `asset-manifest.md` | the format of the manifest a world streams its assets from | you add an asset a world streams, or change the loader |
| `assets/` | where third-party asset kits come from, and their licence | you add a model or texture someone else made |
| `worldmaking/` | how a planet is made photoreal, step by step, from a 4K master world in Houdini to the website: the steps, who holds which part, a page a part (land, surfaces, models, placement, weather and light, the planet, assembly, port to web); for a new planet, the way in (`make-another-world.md`), the numbers and decisions, the assets, what worlds share, Houdini step by step, running the sessions with templates, and plans for Hoth, Kamino and Coruscant | you make or judge any part of Tatooine’s master world, or start another planet |

## Why it is so: the dated record

| where | what it holds | open it when |
| --- | --- | --- |
| `decisions/` | the record of choices made, one dated entry each, never rewritten; the index is the folder, oldest first by name (`node scripts/docs-entries.mjs decisions` prints it with every title) | you wonder why the site is built the way it is |
| `superpowers/specs/` | designs, one per feature or lane, dated | you start on a feature and need the why and the shape |
| `research/` | dated notes on techniques, other sites and audits | a design cites one, or you are about to research the same thing |
| `superpowers/evidence/` | the numbers behind a lane’s claims, a folder a lane, each with a README; data and text only, the screenshots are remade by the scripts | you want the numbers behind a hand-off’s claims |
| `superpowers/landed/` | what has landed in an area, a record a hand-off (`universe`, `worlds`, `galaxy`, `runtime`, `invincible-world`, `black-holes`, `great-portals`, `entry-cutscenes`, `flight-light`, `c137`, `living-cast`, `home-insides`, `asset-fidelity`, `ocean`, `one-picture`): an entry a change, a file an entry under `landed/<area>/` (the page `landed/<area>.md` holds the entries to 2026-12-14 and takes no more), searched rather than read whole | you want to know whether something was done, how, and what it measured |

## What is open: the work in hand

| where | what it holds | open it when |
| --- | --- | --- |
| `superpowers/HANDOFF-*.md` | the hand-offs (their shape is `superpowers/HANDOFF-_template.md`), five for the areas (`battlefront`, `galaxy`, `universe`, `worlds`, `runtime`) and thirty-three for lanes (`asset-fidelity`, `black-holes`, `c137`, `cargo-collect`, `combat-ui`, `crewed-ships`, `desktop-lanes`, `dickansh`, `docks`, `endless-universe`, `engine-floor`, `entry-cutscenes`, `flight-light`, `great-portals`, `hogwarts-grounds`, `home-insides`, `home-worlds`, `invincible-world`, `living-cast`, `middle-earth-towns`, `ocean`, `one-picture`, `orbit-planets`, `planet-powers`, `real-galaxy`, `sounds`, `space-exteriors`, `space-light`, `the-road`, `transitions`, `universe-flight`, `universe-space`, `worlds-hd`): what is left, the checks, the owner’s rules; what landed is in the area’s record under `superpowers/landed/` | you continue work in an area |
| `superpowers/left/` | what is left, a file a line, a folder a hand-off (`left/<area>/`): where a new line of a hand-off’s “Left” goes, so two pull requests never add at the same place | you read an area’s hand-off, or have something to leave |
| `superpowers/plans/` | the task-by-task plans still being carried out; a plan goes once its work is merged | you are carrying one out |

## Pictures, nothing to read

| where | what it holds | open it when |
| --- | --- | --- |
| `gen3d/` | reference pictures for models generated on the owner’s desktop, and the words a world’s asks are made from (`gen3d/marvel/asks.md`, the Citadel’s) | you request or check on a generated model |
| `readme/` | pictures for the README | never, unless you change the README’s pictures |

## How the docs are sorted

- **Three kinds of page.** A *living* page (the rules, the map, a stack page, a hand-off, an index) has a fixed path, is kept true, and is read whole: the pull request that makes it untrue fixes it, and it stays within one read. The decisions’ index is the folder itself; the table in `decisions/README.md` is that index as it stood on 2026-12-14, with no cap, searched for the row you want. A *dated* page (a decision, a design, a plan, a research note, an evidence folder) is named `YYYY-MM-DD-<slug>.md` for the day it was written and is never rewritten; a change of mind is a new one that links the old. A *record* (`superpowers/landed/<area>/`) is a folder a new entry is added to as a file of its own, never rewritten, and is searched, not read whole.
- **The map in parts, each in path order.** `architecture.md` is the index of forty-six parts under `architecture/`, each a file read in one go. A part groups its entries by area (`###` headings); in each group the entries stand in the order of their paths, so a new entry goes where its folder sorts. Battlefront’s group keeps the order it was written in.
- **Open work apart from what landed.** A hand-off holds what is open in its area, its checks and the owner’s rules, and is read whole at the start of work there; what landed goes to the area’s record.
- **An entry is a file.** What every change adds one of (what landed, a decision, a proof’s note, a new line of what is left) is a file of its own in a folder, never a line added to a page other pull requests add to (`DOCUMENTING.md`, “An entry is a file”). A folder’s order is its names’: the decisions and the records by date, oldest first.
- **New things get their row.** A new file or folder straight under `docs/` gets its row on this page, in the section it belongs to.

`scripts/docs-tree.mjs` holds these (`node scripts/docs-check.mjs --tree`), with the measure’s `doc-size` for the one read, in CI and before the deploy. Battlefront is left out of all of it (`DOCUMENTING.md`, “What is left out”).

## Where to start

- **Starting a session?** `SESSION.md`, then `architecture.md` for your part’s file, then its hand-off.
- **Changed something?** `DOCUMENTING.md` says which page it writes; `node scripts/docs-check.mjs` says whether you did.
- **A library?** `stack/`: its page says how the site holds it, and `stack/README.md` lists every package.
- **Why is it like this?** `decisions/`, then the spec the entry links.
- **A feature?** Its spec in `superpowers/specs/`, then the area’s hand-off.
- **An enemy, a creature, a talking character, a spawn or a line of dialogue, in any world?** `superpowers/HANDOFF-living-cast.md` first: who the universe’s people are, what they remember and what they say is one system, the living cast.
- **What is left in an area?** The “Left” section of its hand-off.
- **Was it done already?** Search the area’s record: `grep -rn '<a file or a name>' docs/superpowers/landed/`.
- **What may import what?** `health/RULES.md`; `node scripts/health.mjs` measures it.
- **The site’s pieces?** `architecture.md`, the index, then the part it names; or search them all for a path, `grep -rn '<a path>' docs/architecture/`.

## What is not here

The site holds no game engine’s source. The Battlefront II (2017) material is data the site reads (`decisions/2026-10-10-battlefront-2017-assets.md`, `assets/battlefront-2017.md`); the engine is three’s renderers, TSL and Rapier (`decisions/2026-10-10-the-engine-in-place.md`), but Battlefront, which is `bf2-web`’s alone: its compiled engine on the visitor’s GPU, published by the owner (`decisions/2026-10-28-hoth-on-bf2-web.md`, `decisions/2026-10-29-battlefront-is-bf2-webs-engine.md`).
