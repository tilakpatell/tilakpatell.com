# Writing it down

This is mandatory for every session, whichever tool runs it (`docs/SESSION.md`). The site is too large for any session to read whole, and no session remembers the last one. What a session knows on arriving is what the docs say; what the next one knows is what this one wrote. So a change and its page travel in one pull request, each kind of page has one shape, and the checks at the foot of this page hold both.

Four rules come before the shapes:

1. **A page is a map, not a copy.** It says which file owns what, what is tested, what is saved, how to check it, and where the design is. It points at the code; it does not repeat it.
2. **One fact, one home.** A fact is written in the one page the table below gives it, and linked from anywhere else that needs it.
3. **A doc that stops being true is fixed or removed** in the pull request that made it untrue. The dated records are the exception: a decision, a design, a research note or an evidence folder says what was true on its day, and is answered by a new entry, never rewritten.
4. **A living page fits one read** ([below](#a-page-fits-one-read)). What is read whole is short enough to be; what is only ever searched, the record of what landed and the decisions’ index, is kept apart.

## Which page a change writes

| the change | the page | its shape |
| --- | --- | --- |
| a part of the site works differently, moved, or gained a save, a dev hook, a route or a check | its entry in its part of the map, `docs/architecture/<part>.md` (the index, `docs/architecture.md`, says which) | [an architecture entry](#an-architecture-entry) |
| a new folder under `src/components/`, `src/lib/` or `src/` | a new entry in its part of the map | the same; `doc-map` fails until it is there |
| a choice was made between ways of doing something, or an old choice reopened | a new file in `docs/decisions/`, and nothing else: the index is the folder | [a decision](#a-decision) |
| a feature or a lane is about to be built | a design in `docs/superpowers/specs/` before the code | [a design](#a-design) |
| work landed in an area, or was left unfinished | a new file in the area’s record, `docs/superpowers/landed/<area>/` (what landed); a new file under `docs/superpowers/left/<area>/` (a new line of what is left), or the line taken out of the area’s `docs/superpowers/HANDOFF-<area>.md` | [a record of what landed](#a-record-of-what-landed), [a hand-off](#a-hand-off) |
| a dependency added, upgraded or dropped | its page in `docs/stack/`, and the index (`node scripts/stack-census.mjs --write`) | `docs/stack/_template.md` |
| a proof in Lean | its file under `proofs/Proofs/` (no import to add: lake builds the folder) and its note, `docs/stack/lean/<Module>.md` | a `#` title naming the proof’s file, then what it proves and of which file of the site |
| something measured: a frame, a download, a count | the lane’s `docs/superpowers/evidence/<lane>/`: its README when the folder is new, a dated file of its own beside it after that; binaries over 1 MB go to the bucket | the numbers, the command that made them, the date |
| a technique or another site looked into | a dated note in `docs/research/` | the question, what was found with its sources, what the site should take from it |
| a rule every session must keep | `docs/health/RULES.md`; this page or `docs/SESSION.md` when it is about docs or sessions | a short section: the rule, its why, what enforces it |
| a third-party model, texture or kit | `docs/assets/`, and its credits file (`public/cc0/README.md`, `public/games/credits.json` or `src/data/modelCredits.json`) | where it came from, its licence |
| a new folder or top-level file under `docs/` | its row in `docs/README.md` | `docs/docs.test.js` fails until it is there |
| a new tool in `scripts/` that others will run | the header of the script (what it does, how to run it), and the architecture entry of the part it checks | — |
| something a visitor will notice | the ship’s log, when the owner asks for an entry (`node scripts/autopilot-log.mjs`) | `scripts/ai-e2e/agent/changes.test.mjs` holds every entry’s shape |

A change can write more than one page. A bug fix that restores what the page already says writes none, and says so:

```
Docs: none, <why no page changes>
```

in a commit message (read by every gate: the hook before a push, CI and the deploy) or the pull request’s body (read by CI and the deploy only). The reason is a real one in a few words (“a fix that restores what the entry already says”, “a test added, no behaviour changed”); “n/a” is refused.

## An entry is a file

Two pull requests never write the same line of a page ([the decision](decisions/2026-12-14-an-entry-is-a-file.md)). Whatever every change adds one of (an entry of what landed, a decision, a proof and its note, a new line of what is left, a measurement) is a small file of its own in a folder, named so that no other pull request’s file has its name, and the folder is read as one. Nothing is added to a list that every pull request shares:

| what is added | where it goes | what used to be edited, and is not now |
| --- | --- | --- |
| what landed in an area | `docs/superpowers/landed/<area>/<date>-<slug>.md` (`node scripts/docs-entries.mjs new landed <area> "<its name>"`) | `docs/superpowers/landed/<area>.md`, which stays as the history to 2026-12-14 |
| a decision | `docs/decisions/<date>-<slug>.md`, and no row | the table in `docs/decisions/README.md`: the index is the folder (`node scripts/docs-entries.mjs decisions`) |
| a proof | `proofs/Proofs/<Module>.lean` and `docs/stack/lean/<Module>.md` | `proofs/Proofs.lean` (lake builds every file in the folder) and the rows and lists of `docs/stack/lean.md` |
| a new line of what is left | `docs/superpowers/left/<area>/<slug>.md` | a line added to the hand-off’s “Left” |

The four pages on the right are frozen: they keep what they held and take no more lines. A change that still adds to one is told so by the docs gate until 2026-12-21 and refused from the day after; `node scripts/docs-entries.mjs unshare` moves a branch’s added lines into their files and puts the pages back as `main` has them. The living pages that are edited rather than added to (a part of the map, a hand-off’s paragraphs, a rule page) are as they were: change your own entry’s lines and no others.

## The shapes

### An architecture entry

One list item in its part of the map, a file under `docs/architecture/` (`shell`, `universe`, `galaxy`, `worlds`, `runtime`, `shared`; the index, `docs/architecture.md`, says which part maps what). It goes in the group its path belongs to under the part’s “Where things live”, **at the place its path sorts to** in that group (Battlefront’s group excepted: below). Its pieces go in this order; a piece that does not exist is left out, and the order stays.

```markdown
- `src/<the folder>/` or `<the files>` — <what it is, in a clause> ([the design](../superpowers/specs/…), [the decision](../decisions/…)). <Which file owns what, the pure and tested ones named so.> Saves: `tp-…`. Dev hook: `window.__…__`. Checked by `scripts/….mjs`.
```

- The path first, backticked, a folder with its trailing slash. That exact string is what `doc-map` looks for, and what the group’s order is sorted by.
- What a file *owns*, not what it contains: “`rules.js` (tested) is the whole island with no drawing in it”.
- Every storage key the part writes, every `window.__…__` hook, and the script that checks it in a browser. These are what a session cannot guess.
- A link to the design and the decision rather than their arguments again.
- A part too large for one item gets a section of its own in the same file (`## Minecraft’s world`), and the item points at it.
- The index holds no entries; it names the parts. A new part (rare: a part split in two, [below](#a-page-fits-one-read)) is a new file with its row in the index.

### A decision

`docs/decisions/YYYY-MM-DD-<slug>.md`, from `docs/decisions/_template.md`: a `#` title that is the decision as a sentence, then **Context**, **Decision**, **Consequences**, **Revisit when**, in that order, under 80 lines. It has no row to add: the index is the folder, oldest first by the date in each name, and `node scripts/docs-entries.mjs decisions` prints it with every title (the table in `docs/decisions/README.md` is the index as it stood on 2026-12-14, and is not added to). Never edited after a week; a change of mind is a new entry that links the old one.

### A design

`docs/superpowers/specs/YYYY-MM-DD-<slug>-design.md`, written before the code. It opens with what was asked, in the owner’s words where there are any, and what is wrong or missing today, measured where it can be. Then the design itself, by part. It closes with what is tested and how it is checked, and what is not in scope. A plan of tasks, when the work is long, goes in `docs/superpowers/plans/` and is removed once its work is merged.

### A hand-off

`docs/superpowers/HANDOFF-<area>.md`, one an area or a long lane. From `docs/superpowers/HANDOFF-_template.md`:

1. A paragraph: what the area is and the state it is in.
2. **The designs**: the specs, plans, decisions and research it rests on, by path.
3. **Landed**: one paragraph that points at the area’s record, `docs/superpowers/landed/<area>/` ([its shape](#a-record-of-what-landed)).
4. **Left**: what is not done, most wanted first, each with enough said to start on it; and, a file a line, whatever stands under `docs/superpowers/left/<area>/` (a `#` title that says what is left, then enough to start on it), which is where a new line goes.
5. **Checks**: the commands that show the area still works.
6. **The owner’s rules**: what the owner has said about this area, in their words, dated.

A session that lands work takes its line out of “Left” (or deletes its file under `left/<area>/`) and adds its entry to the area’s record, in the same pull request. A hand-off is read whole by the next session to work in the area, with the files under its `left/` folder (`cat docs/superpowers/left/<area>/*.md`), so it holds what is open and nothing that is only history. An older hand-off with other headings is brought to this shape when it is next reworked, not before; one with no record yet gets one when it nears the one read.

### A record of what landed

`docs/superpowers/landed/<area>/`, a hand-off’s other half: a folder, a file an entry, each a change on `main`, named `<date>-<slug>.md` for the day it landed and what it is. An entry opens with its name as a `#` title, then says the date, the branch, the files, the pull request’s number and the numbers measured. Nothing in it is rewritten: what stopped being so is said in a new entry, or in the hand-off. The entries up to 2026-12-14 are in one page beside the folder, `docs/superpowers/landed/<area>.md`, which takes no more. Both are searched rather than read whole (`grep -rn '<a file or a name>' docs/superpowers/landed/`), so a record has no size, and its paths are not held to the tree (a record says what was so on its day).

### A stack page

`docs/stack/_template.md`, its seven headings in order. `docs/health/RULES.md` (“A dependency has a page”) is the rule.

## A page fits one read

A session learns a living page by reading it, and one read hands back so much and no more (Claude Code’s Read stops at 25,000 tokens). A page past that is read in pieces, or half read and taken for whole. So every living page (the entry files; the pages straight under `docs/`; the map’s parts; `health/`, `assets/` and `stack/`; the hand-offs) stays under 64,000 bytes, about 24,000 tokens at the 2.65 bytes a token these pages run ([the decision](decisions/2026-12-08-a-page-is-64000-bytes.md)). `doc-size` (`scripts/health/doc-size.mjs`) counts the pages over, at a budget of 0. The decisions’ index is the exception: it only grows, a row a decision, and is searched for the decision you want rather than read whole, so it has no cap ([the decision](decisions/2026-12-11-the-decisions-index-has-no-size-cap.md)).

A page that outgrows it is split where it divides, never trimmed of what is still true:

- **A part of the map** along its groups: two files under `docs/architecture/`, each with its row in the index.
- **A hand-off** by its history first: what landed goes to its record. If “Left” is still too long, the lines that are done or stale go, then a lane’s share to a lane’s hand-off of its own.
- **Any other page** into a short page at the same path that links its pieces, beside it.

The records and the dated pages are left out: they are searched, or read a section at a time.

## What is left out: Battlefront

Battlefront is left out of these rules, on the owner’s word (2026-12-05: “Except for battlefront stuff”). It is `bf2-web`’s engine and the 2017 game’s data the site reads ([the decision](decisions/2026-10-29-battlefront-is-bf2-webs-engine.md)), worked on in its own lanes.

- **Its code needs no page.** A change to a Battlefront file passes every gate without a page or a `Docs: none` line; a change that touches Battlefront and something else still writes the page for the something else.
- **Its pages keep no shape.** Its hand-off, its asset notes and its decisions are held to no sections and need no row; the measure’s `doc-map`, `doc-paths` and `doc-size` do not count them.
- **Its entries keep their order.** The map’s Battlefront group (in `docs/architecture/galaxy.md`) stands as it was written, outside the path order.

What is Battlefront’s is one rule, `scripts/docs-scope.mjs`: a path named for it (`battlefront`, `bf2web`, `bf2-web`, `bf2017`, `bf2-…`: `src/components/battlefront/`, `src/lib/bf2web/`, `src/lib/bf2017/`, `src/data/bf2017/`, the `bf2017-*` and `bf2web-*` scripts and workflows, its decisions and hand-off), or the Worker’s files that serve the engine (`cloudflare/play.js`, `playReturn.js`, `playTimers.js`, `engineCache.js`). Writing Battlefront down is still welcome; it is only not required.

## The voice

British spelling, curly quotes, sentence case, plain sentences, no Oxford comma. A page says where its numbers come from. A path is backticked and written from the repository’s root (or as a link relative to the page), so the checks can follow it.

## What holds this

The same script answers at every gate: `scripts/docs-check.mjs` (the change) and `scripts/docs-tree.mjs` (the tree), Node alone, no install. `docs/SESSION.md` (“What holds this”) says where each gate stands; in short:

| the check | what it fails on | where it runs |
| --- | --- | --- |
| the change: `node scripts/docs-check.mjs` | code changed with no page changed and no `Docs: none` line | before every push (the git hook, `.githooks/pre-push`, and Claude Code’s own hook); the `Docs` check on every pull request; the deploy, on what each push to `main` brought |
| the tree: `node scripts/docs-check.mjs --tree` | an entry file that stops pointing at the rule pages, or `AGENTS.md` and `CLAUDE.md` that say different things; a file under `docs/` the map does not name; a decision without its title or its four sections, or a row of the old index that names what is not there; the map’s index missing a part or holding entries; an entry in a part outside a group or out of path order; `doc-map`, `doc-paths` or `doc-size` over budget | the `CI` job and the `Docs` check on every pull request; the deploy; `npm test` (`docs/docs.test.js`); a warning before a push |
| `doc-map` (`scripts/health/doc-map.mjs`) | a folder under `src/` with no entry in the map (`docs/architecture/`; budget 0) | the tree, and `node scripts/health.mjs --check` |
| `doc-paths` (`scripts/health/doc-paths.mjs`) | more missing files named by the living docs than its budget; the count only falls. A path another open pull request is writing is owed, not missing: followed by “(owed by #<its number>)” it is not counted, and the words go once that pull request has landed | the same |
| the frozen pages (`scripts/docs-entries.mjs`, read by `node scripts/docs-check.mjs`) | a change that adds a line to a page that takes no more ([above](#an-entry-is-a-file)): said until 2026-12-21, refused after | wherever the change is checked, but the deploy |
| the entries (`scripts/docs-entries.mjs`, in the tree) | an entry, a line of “Left” or a proof’s note out of its name or without its title; a note whose proof is gone | the tree |
| `doc-size` (`scripts/health/doc-size.mjs`) | a living page over one read, 64,000 bytes (budget 0) | the same |
| `stack-pages` | a package with no page | `node scripts/health.mjs --check` |
| `docs/stack/stack.test.js` | a stack page off its template, or naming a file that is gone | `npm test` |
| the Claude Code hook as a turn ends | code changed with no page and no line, said once a turn | every Claude Code session |

Whether the page written is the right one, and true, no script can tell. That is the session’s care and the reviewer’s.
