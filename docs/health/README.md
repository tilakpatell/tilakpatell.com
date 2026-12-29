# Codebase health

The code is measured, the numbers may not rise, and a scheduled session makes one of them a little better at a time. Design: `docs/superpowers/specs/2026-10-06-codebase-health-design.md`. The rules of the architecture: `RULES.md`.

## The measure

```bash
node scripts/health.mjs                  # the table, and src/data/health/latest.json (`--check` leaves the file)
node scripts/health.mjs --check          # exit 1 when a number is over its budget (CI, on every pull request)
node scripts/health.mjs --ratchet        # lower the budgets to today's numbers; a line in history.jsonl
node scripts/health.mjs --only big-files --json
```

One module per number in `scripts/health/<id>.mjs`; `scripts/health.mjs` lists them in `METRICS`. Each returns `{ id, label, value, unit, better: 'lower', detail: [{ file, n }] }`, detail worst first. The test, `scripts/health.test.mjs`, runs each against the fixture tree in `scripts/health/fixtures/`.

## The ratchet

`budgets.json` here is a ceiling per number. CI fails a pull request that goes over. The steward lowers a budget after every merge that improves its number (`--ratchet`); nothing raises one but a person, in a commit whose message says why. A number without a budget is reported and never fails: a new metric lands measured first and is budgeted a merge later.

## The steward

The steward’s skill (a `health` skill under `.claude/skills/`, to come: the plan's task 6) is the protocol a Routine runs every eight hours: one repair, verified with `scripts/autopilot-check.mjs`, one pull request, merged, logged on `/changes` as `kind: "health"`, then the ratchet. `backlog.md` here is what it does next when nothing is over budget.

## Files

| Where | What |
| --- | --- |
| `scripts/health.mjs`, `scripts/health/*.mjs` | the runner and the metrics |
| `scripts/health.test.mjs`, `scripts/health/fixtures/` | their tests |
| `docs/health/budgets.json` | the ceilings |
| `docs/health/RULES.md` | core rules: layers, size, tests, docs gate and summary of standing rules |
| `docs/health/UI-RULES.md`, `COMBAT-UI.md`, `STANDING-RULES.md` | on-demand companion rule pages split out of `RULES.md` (shell/HUD UI, combat UI, full photoreal/canon standing rules) |
| `docs/health/GRAPHICS.md` | what everything drawn is held to: the owner’s picture standard, part by part |
| `docs/health/backlog.md` | the steward's queue |
| `scripts/health/doc-map.mjs`, `doc-paths.mjs`, `doc-size.mjs` | the docs’ three numbers: folders of `src/` with no entry in the map, files the living docs name that are gone, and living pages over one read (`docs/DOCUMENTING.md`) |
| `scripts/docs-check.mjs`, `scripts/docs-tree.mjs` | not numbers but the docs gate, before a push, on each pull request and before each deploy: code changed, so a page changed or a line says why; and every page in its shape and its order (`docs/DOCUMENTING.md`) |
| `src/data/health/latest.json`, `history.jsonl` | the latest numbers and every ratchet, for `/changes` |
| `.github/workflows/ci.yml` | `health.mjs --check` after the build; for a pull request of pages alone, with no build (`scripts/ci-scope.mjs`) |
