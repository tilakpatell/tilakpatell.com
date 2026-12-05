# The docs

What each folder under `docs/` holds, sorted by what you would come for, and where to start for a question. Every session reads the same pages, so a page is short, says where its numbers come from, and points at the code rather than copying it. A doc that stops being true is fixed or removed; the code and the commit messages are the record.

## The rules: read these first

| where | what it holds | open it when |
| --- | --- | --- |
| `SESSION.md` | a session from its start to its merge: the branch, what to read, the checks, the pull request, the merge; mandatory for every agent, and held by hooks and checks | you start a session, or are about to push |
| `DOCUMENTING.md` | which page each kind of change writes, the shape each page keeps, and the checks that hold both | you changed how something works, or are adding a page |
| `health/` | the rules of the architecture (`RULES.md`), the budgets the measure holds (`budgets.json`), the backlog of repairs | you split a file, add an import or wonder what may import what |
| `PICKUP-PROMPT.md` | the prompt that starts a session on a lane | you start a new lane |

## How the site is built: the map

| where | what it holds | open it when |
| --- | --- | --- |
| `architecture.md` | the site’s pieces, a short entry each, grouped by area and in path order, shared by every session (edit only your area) | you need to know how a part of the site fits together |
| `stack/` | one page per library, engine or framework, and an index of every package with the files that import it | you are about to use, upgrade or question a dependency |
| `asset-manifest.md` | the format of the manifest a world streams its assets from | you add an asset a world streams, or change the loader |
| `assets/` | where third-party asset kits come from, and their licence | you add a model or texture someone else made |

## Why it is so: the dated record

| where | what it holds | open it when |
| --- | --- | --- |
| `decisions/` | the record of choices made, one dated entry each, never rewritten; the index oldest first | you wonder why the site is built the way it is |
| `superpowers/specs/` | designs, one per feature or lane, dated | you start on a feature and need the why and the shape |
| `research/` | dated notes on techniques, other sites and audits | a design cites one, or you are about to research the same thing |
| `superpowers/evidence/` | the numbers behind a lane’s claims, a folder a lane, each with a README; data and text only, the screenshots are remade by the scripts | you want the numbers behind a hand-off’s claims |

## What is open: the work in hand

| where | what it holds | open it when |
| --- | --- | --- |
| `superpowers/HANDOFF-*.md` | the hand-offs (their shape is `superpowers/HANDOFF-_template.md`), five for the areas (`battlefront`, `galaxy`, `universe`, `worlds`, `runtime`) and three for lanes (`engine-floor`, `invincible-world`, `the-road`): what landed, what is left, the owner’s rules | you continue work in an area |
| `superpowers/plans/` | the task-by-task plans still being carried out; a plan goes once its work is merged | you are carrying one out |
| `autopilot/` | the self-improvement loop’s readme, backlog and budget | you run or review the autopilot |

## Pictures, nothing to read

| where | what it holds | open it when |
| --- | --- | --- |
| `gen3d/` | reference pictures for models generated on the owner’s desktop | you request or check on a generated model |
| `readme/` | pictures for the README | never, unless you change the README’s pictures |

## How the docs are sorted

- **Two kinds of page.** A *living* page (the rules, the map, a stack page, a hand-off, an index) has a fixed path and is kept true: the pull request that makes it untrue fixes it. A *dated* page (a decision, a design, a plan, a research note, an evidence folder) is named `YYYY-MM-DD-<slug>.md` for the day it was written and is never rewritten; a change of mind is a new one that links the old.
- **The map in path order.** `architecture.md` groups the parts by area (the shell and the classic pages, the front door, the universe map, the galaxy, Battlefront, the worlds, what every part shares); in each group the entries stand in the order of their paths, so a new entry goes where its folder sorts. Battlefront’s group keeps the order it was written in.
- **Indexes oldest first.** The decisions’ index is by date, oldest at the top; a new entry is the last row.
- **New things get their row.** A new file or folder straight under `docs/` gets its row on this page, in the section it belongs to.

`scripts/docs-tree.mjs` holds all four (`node scripts/docs-check.mjs --tree`), in CI and before the deploy. Battlefront is left out of all of it (`DOCUMENTING.md`, “What is left out”).

## Where to start

- **Starting a session?** `SESSION.md`, then the rows below for your part.
- **Changed something?** `DOCUMENTING.md` says which page it writes; `node scripts/docs-check.mjs` says whether you did.
- **A library?** `stack/`: its page says how the site holds it, and `stack/README.md` lists every package.
- **Why is it like this?** `decisions/`, then the spec the entry links.
- **A feature?** Its spec in `superpowers/specs/`, then the area’s hand-off.
- **What is left in an area?** The “Left” section of its hand-off, and `autopilot/backlog.md`.
- **What may import what?** `health/RULES.md`; `node scripts/health.mjs` measures it.
- **The site’s pieces?** `architecture.md`.

## What is not here

The site holds no game engine’s source. The Battlefront II (2017) material is data the site reads (`decisions/2026-10-10-battlefront-2017-assets.md`, `assets/battlefront-2017.md`); the engine is three’s renderers, TSL and Rapier (`decisions/2026-10-10-the-engine-in-place.md`), but Battlefront, which is `bf2-web`’s alone: its compiled engine on the visitor’s GPU, published by the owner (`decisions/2026-10-28-hoth-on-bf2-web.md`, `decisions/2026-10-29-battlefront-is-bf2-webs-engine.md`).
