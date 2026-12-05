# tilakpatell.com

A portfolio site: a classic page and a universe of 3D worlds, built on React and three.js, deployed as a static site.

This file is for every agent that works here (Claude Code, Codex and any other); `CLAUDE.md` says the same. It does not copy the rules, it says where they are.

## Every session

1. **Start** from today’s `main`, on a branch of your own: `docs/SESSION.md`, steps 1 and 2.
2. **Read** `docs/README.md`: it maps every folder under `docs/` and says where to look for a question.
3. **Write it down.** A change to how the site works changes its page in the same pull request: `docs/DOCUMENTING.md` says which page, and the shape it keeps.
4. **Check**, then **open a pull request** to `main`, and **merge it** once every check is green: `docs/SESSION.md`, steps 5 to 7. Nothing is pushed to `main`.

## The rules

- `docs/SESSION.md`: a session from its start to its merge.
- `docs/DOCUMENTING.md`: what a change writes down, and where.
- `docs/health/RULES.md`: layers, size, tests, UI, and what may import what.
- `.claude/skills/autopilot/SKILL.md`: the standing rules every change keeps (its step 5), whichever tool you are.

Every library has a page under `docs/stack/`; a new one gets its page before it is imported.

## Before a change is done

```
npm run lint
npm test
npm run build
node scripts/health.mjs --check --skip build
node scripts/docs-check.mjs
```
