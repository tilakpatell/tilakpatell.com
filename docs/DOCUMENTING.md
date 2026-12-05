# Writing it down

The site is too large for any session to read whole, and no session remembers the last one. What a session knows on arriving is what the docs say; what the next one knows is what this one wrote. So a change and its page travel in one pull request, each kind of page has one shape, and the checks at the foot of this page hold both.

Three rules come before the shapes:

1. **A page is a map, not a copy.** It says which file owns what, what is tested, what is saved, how to check it, and where the design is. It points at the code; it does not repeat it.
2. **One fact, one home.** A fact is written in the one page the table below gives it, and linked from anywhere else that needs it.
3. **A doc that stops being true is fixed or removed** in the pull request that made it untrue. The dated records are the exception: a decision, a design, a research note or an evidence folder says what was true on its day, and is answered by a new entry, never rewritten.

## Which page a change writes

| the change | the page | its shape |
| --- | --- | --- |
| a part of the site works differently, moved, or gained a save, a dev hook, a route or a check | its entry in `docs/architecture.md` | [an architecture entry](#an-architecture-entry) |
| a new folder under `src/components/`, `src/lib/` or `src/` | a new entry in `docs/architecture.md` | the same; `doc-map` fails until it is there |
| a choice was made between ways of doing something, or an old choice reopened | a new file in `docs/decisions/`, and its row in that folder’s index | [a decision](#a-decision) |
| a feature or a lane is about to be built | a design in `docs/superpowers/specs/` before the code | [a design](#a-design) |
| work landed in an area, or was left unfinished | the area’s `docs/superpowers/HANDOFF-<area>.md` | [a hand-off](#a-hand-off) |
| a dependency added, upgraded or dropped | its page in `docs/stack/`, and the index (`node scripts/stack-census.mjs --write`) | `docs/stack/_template.md` |
| something measured: a frame, a download, a count | the lane’s `docs/superpowers/evidence/<lane>/README.md`; binaries over 1 MB go to the bucket | the numbers, the command that made them, the date |
| a technique or another site looked into | a dated note in `docs/research/` | the question, what was found with its sources, what the site should take from it |
| a rule every session must keep | `docs/health/RULES.md`; this page or `docs/SESSION.md` when it is about docs or sessions | a short section: the rule, its why, what enforces it |
| a third-party model, texture or kit | `docs/assets/`, and the credits file the autopilot’s skill names | where it came from, its licence |
| a new folder or top-level file under `docs/` | its row in `docs/README.md` | `docs/docs.test.js` fails until it is there |
| a new tool in `scripts/` that others will run | the header of the script (what it does, how to run it), and the architecture entry of the part it checks | — |
| something a visitor will notice | the ship’s log, when the autopilot or the owner asks for an entry (`node scripts/autopilot-log.mjs`) | the skill’s step 7 |

A change can write more than one page. A bug fix that restores what the page already says writes none, and says so:

```
Docs: none, <why no page changes>
```

in the pull request’s body or a commit message. The reason is a real one in a few words (“a fix that restores what the entry already says”, “a test added, no behaviour changed”); “n/a” is refused.

## The shapes

### An architecture entry

One list item in `docs/architecture.md`, under the heading its part belongs to, in this order. A piece that does not exist is left out; the order stays.

```markdown
- `src/<the folder>/` or `<the files>` — <what it is, in a clause> ([the design](superpowers/specs/…), [the decision](decisions/…)). <Which file owns what, the pure and tested ones named so.> Saves: `tp-…`. Dev hook: `window.__…__`. Checked by `scripts/….mjs`.
```

- The path first, backticked, a folder with its trailing slash. That exact string is what `doc-map` looks for.
- What a file *owns*, not what it contains: “`rules.js` (tested) is the whole island with no drawing in it”.
- Every storage key the part writes, every `window.__…__` hook, and the script that checks it in a browser. These are what a session cannot guess.
- A link to the design and the decision rather than their arguments again.
- A part too large for one item gets a section of its own (`## Minecraft’s world`), and the item points at it.

### A decision

`docs/decisions/YYYY-MM-DD-<slug>.md`, from `docs/decisions/_template.md`: **Context**, **Decision**, **Consequences**, **Revisit when**, in that order, under 80 lines, with a row in `docs/decisions/README.md`. Never edited after a week; a change of mind is a new entry that links the old one.

### A design

`docs/superpowers/specs/YYYY-MM-DD-<slug>-design.md`, written before the code. It opens with what was asked, in the owner’s words where there are any, and what is wrong or missing today, measured where it can be. Then the design itself, by part. It closes with what is tested and how it is checked, and what is not in scope. A plan of tasks, when the work is long, goes in `docs/superpowers/plans/` and is removed once its work is merged.

### A hand-off

`docs/superpowers/HANDOFF-<area>.md`, one an area or a long lane. From `docs/superpowers/HANDOFF-_template.md`:

1. A paragraph: what the area is and the state it is in.
2. **The designs**: the specs, plans, decisions and research it rests on, by path.
3. **Landed**: what is on `main`, a bold name and the files, the pull request’s number, the numbers measured.
4. **Left**: what is not done, most wanted first, each with enough said to start on it.
5. **Checks**: the commands that show the area still works.
6. **The owner’s rules**: what the owner has said about this area, in their words, dated.

A session that lands work moves its line from “Left” to “Landed” in the same pull request. An older hand-off with other headings is brought to this shape when it is next reworked, not before.

### A stack page

`docs/stack/_template.md`, its seven headings in order. `docs/health/RULES.md` (“A dependency has a page”) is the rule.

## The voice

British spelling, curly quotes, sentence case, plain sentences, no Oxford comma. A page says where its numbers come from. A path is backticked and written from the repository’s root (or as a link relative to the page), so the checks can follow it.

## What holds this

| the check | what it fails on | where it runs |
| --- | --- | --- |
| `node scripts/docs-check.mjs` | code changed with no page changed and no `Docs: none` line | the `Docs` check on every pull request; by hand before a push |
| `doc-map` (`scripts/health/doc-map.mjs`) | a folder under `src/` with no entry in `docs/architecture.md` (budget 0) | `node scripts/health.mjs --check`, in CI |
| `doc-paths` (`scripts/health/doc-paths.mjs`) | more missing files named by the living docs than its budget; the count only falls | the same |
| `stack-pages` | a package with no page | the same |
| `docs/docs.test.js` | a decision without its four sections or its row in the index; a file under `docs/` the map does not name; an entry file (`AGENTS.md`, `CLAUDE.md`) that stops pointing at the rule pages | `npm test` |
| `docs/stack/stack.test.js` | a stack page off its template, or naming a file that is gone | `npm test` |

Whether the page written is the right one, and true, no script can tell. That is the session’s care and the reviewer’s.
