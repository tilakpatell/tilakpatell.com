# tilakpatell.com

A portfolio site: a classic page and a universe of 3D worlds, built on React and three.js, deployed as a static site.

This file is read by Codex and any other agent; `CLAUDE.md` says the same for every other reader. Neither file copies the rules; they say where the rules are.

## Mandatory, every session

These steps are not advice. They bind every session in this repository: Claude Code on the web, in the desktop app, in a terminal or an IDE; Codex; any other agent; a person. A step is skipped only where it does not apply, never because the work is small.

1. **Start** from today’s `main`, on a branch of your own (the one the harness names, when it names one), and run `npm ci`: `docs/SESSION.md`, steps 1 and 2.
2. **Read** `docs/README.md`: it maps every folder under `docs/` and says where to look for a question.
3. **Write it down.** A change to how the site works changes its page in the same commits: `docs/DOCUMENTING.md` says which page, and the shape it keeps. What a change adds (what landed, a decision, a proof, a line of what is left) is a new file of its own, never a line added to a page other pull requests add to (`docs/DOCUMENTING.md`, “An entry is a file”). When no page describes what changed, a commit says `Docs: none, <why>`. Battlefront (`bf2-web`’s engine and the 2017 game’s data) is left out: its changes need no page.
4. **Check**, then **open a pull request** to `main`, and **merge it** with a merge commit once every check is green: `docs/SESSION.md`, steps 5 to 7. Nothing is pushed to `main`.
5. **Post** everything to the coordination issue ([#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001)) and push often: a claim as you start, every pull request, the owner’s words as received, decisions, blockers, one state comment kept current and a hand-over; commit and push at every green step and at least every 30 minutes: `docs/SESSION.md`, steps 2, 3 and 8.

Phones use the Classic site in both orientations. For any Universe change, read the device support rule in `docs/health/RULES.md` before working from older specs or hand-offs. Test touch gameplay on a supported tablet.

The site is photoreal. For anything drawn, read “Photoreal” under the owner’s standing rules in `docs/health/RULES.md` before working from an older spec, hand-off or look.

## Where to look

| you want | read |
| --- | --- |
| how a part works, found by its folder | `docs/architecture.md`, then the part it names under `docs/architecture/`; or `grep -rn '<path>' docs/architecture/` |
| what is open in an area, its checks, the owner’s rules | its hand-off, `docs/superpowers/HANDOFF-<area>.md` |
| whether something was done, and what it measured | the area’s record, a file an entry under `docs/superpowers/landed/<area>/` (to 2026-12-14, the page `docs/superpowers/landed/<area>.md`): search it, `grep -rn '<a name>' docs/superpowers/landed/` |
| who the universe’s people are: an enemy, a creature, a talking character, a spawn, a line of dialogue, in any world | the living cast’s hand-off, `docs/superpowers/HANDOFF-living-cast.md` |
| why it is so | `docs/decisions/README.md`, oldest first |
| a library | its page, `docs/stack/<library>.md` |
| how to run work too large for one session: managers that write no code, builders that are sessions of their own, and how usage is saved | `docs/ORCHESTRATING.md` |
| anything else under `docs/` | `docs/README.md` |

Every living page fits in one read; a part, a hand-off or a rule page that outgrows it is split (`docs/DOCUMENTING.md`).

## What holds it

The same docs gate (`scripts/docs-check.mjs`) runs at each of these, so a step skipped is caught at the next:

- **This machine.** In Claude Code, `.claude/settings.json`’s hooks: the brief as a session starts, the gate before every `git push` (a push that fails it does not run), a reminder as a turn ends. For any tool, git’s `pre-push` hook (`.githooks/`, put in place by `npm ci`). Never `--no-verify`.
- **The pull request.** The `Docs` check (the change and its pages) and the `CI` job (every page in its shape).
- **The deploy.** Every push to `main` is held to the same rule before it is built.

## The rules

- `docs/SESSION.md`: a session from its start to its merge, and every gate.
- `docs/DOCUMENTING.md`: what a change writes down, where, and in what shape.
- `docs/health/RULES.md`: layers, size, tests, UI, what may import what, and the owner’s standing rules every change keeps, whichever tool you are.

Every library has a page under `docs/stack/`; a new one gets its page before it is imported.

## Before a change is done

```
npm run lint
npm test
npm run build
node scripts/health.mjs --check --skip build
node scripts/docs-check.mjs
```
