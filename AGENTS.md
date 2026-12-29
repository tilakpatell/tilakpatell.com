# tilakpatell.com

A portfolio site: a classic page and a universe of 3D worlds, built on React and three.js, deployed as a static site.

This file is read by Codex and any other agent; `CLAUDE.md` says the same for every other reader. Neither file copies the rules; they say where the rules are.

## Keep usage low (read on demand)

This repository is large (33,000+ files, 5+ GB). **Never read big docs or generated data whole:**

- **Search first, then read only the matching slice.** Use `rg -n '<path>' docs/architecture/` instead of reading `docs/architecture.md` or a 60 KB part whole; in `docs/superpowers/HANDOFF-*.md`, read only `## Left` and `## Checks`.
- **Read `#3001` bounded:** run `node scripts/coord.mjs --area <area>` or `--prs`. Never run `gh issue view 3001 --comments` (2,200+ comments, 4+ MB).
- **Never read generated/asset/archive blobs:** `.ignore` hides `public/`, `src/data/galaxyAssets.json` (20 MB), `src/data/bf2017/`, `docs/superpowers/evidence/`, `docs/superpowers/landed/`, `package-lock.json`, `CREDITS.md` and `.gitignore` (7 MB). Search `docs/superpowers/landed/` explicitly with `grep -rn` only when checking prior work.
- **Run targeted tests** (`npx vitest run <file>`) while iterating; use `npm run test:quiet` (`--reporter=agent --silent=passed-only`) for concise output and run the full checks once before marking a pull request ready.

## Mandatory, every session

1. **Start** from today’s `main`, on a branch of your own, and run `npm ci`: `docs/SESSION.md` (open only when you need step details).
2. **Orient on demand:** `docs/README.md` maps `docs/`; `docs/health/RULES.md` holds core rules and links `UI-RULES.md`, `COMBAT-UI.md` and `STANDING-RULES.md` (open only what your change touches).
3. **Write it down.** Update the page that describes what changed in the same commits (`docs/DOCUMENTING.md`), or put `Docs: none, <why>` in a commit message. New entries (landed, decisions, proofs, left) are new files, never lines added to shared pages. Battlefront (`bf2-web` and 2017 data) needs no page.
4. **Check, PR, merge.** Open a pull request to `main` and merge with a merge commit once every check is green. Never push to `main` or use `--no-verify`.
5. **Post and push.** Post `CLAIM`, `PR`, the owner’s words verbatim, `STATE` and `HANDOVER` on [#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001); commit and push at every green step and at least every 30 minutes.

**Standing rules that bite first:** Phones use Classic only (block all Universe entries; test touch on a supported tablet). Anything drawn is photoreal (`docs/health/STANDING-RULES.md`, `GRAPHICS.md`, `SCALE.md`). Every new dependency gets a `docs/stack/` page before import. Multi-session work follows `docs/ORCHESTRATING.md`.

## Before a change is done

```
npm run lint
npm test
npm run build
node scripts/health.mjs --check --skip build
node scripts/docs-check.mjs
```
