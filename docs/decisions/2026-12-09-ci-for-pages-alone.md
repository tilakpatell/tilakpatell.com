# A pull request of pages alone runs only the pages’ half of CI

## Context

The owner asked for a documentation change not to run the whole of CI (2026-12-09: “if it's just a document commit/upgrade it doesn't have to run the whole CI”). Every pull request ran five jobs, whatever it changed. On run 48187659861 (2026-12-08): `CI` 10.5 minutes (`npm test` 7.5 of them, the two builds 1.3), `Multiplayer` 10.5, each of the three `Worlds` about 4, `AI` 3.5; about 37 runner-minutes. Each job's whole checkout took about 50 s, as `public/` is 1.4 GB.

Three ways were weighed:

- **`paths-ignore` on the workflow.** A pull request of pages would start no CI at all, and its checks would be missing rather than green. `docs/SESSION.md` forbids a merge with a missing check, and the docs’ shapes and the measure would no longer run on the pull request.
- **Reuse the last green run** when a push adds only pages to a pull request already tested. Measured on the last 200 pull-request runs: 21 of 154 pushes added only pages, and the run before every one of them had been cancelled by that same push (`cancel-in-progress`), so there was never a green run to reuse. It would have saved nothing.
- **Ask what the pull request changes against `main`, and leave out what no page can break.** Of the last 80 merges, 1 was pages alone. That is rare today, partly because a page’s change costs as much CI as code does.

## Decision

`scripts/ci-scope.mjs` (tested) reads the pull request’s merge commit against `main`. When every file is a page (Markdown, pictures and records under `docs/`, and the entry files `README.md`, `AGENTS.md`, `CLAUDE.md` and `CREDITS.md`), CI runs only the pages’ half. The `CI` job keeps the docs’ shapes, the tests that read the pages (`PAGE_TESTS`), the Battlefront ledgers and the measure. It leaves out lint, the whole suite, the builds and the WebAssembly check. A new `Scope` job answers the same question for `AI`, the three `Worlds` and `Multiplayer`, which are skipped. Anything in doubt runs everything: a run by hand, a checkout that is not the merge commit, a scope that does not answer.

## Consequences

- A pull request of pages takes about two minutes of `CI`, and the browser jobs show as skipped, which is not red: it merges on `Scope`, `CI` and `Docs` green (`docs/SESSION.md`, step 7). GitHub shows the three skipped `Worlds` as one row named with its matrix expression.
- `Scope` checks out the one script and git’s trees two commits deep, without the files’ contents. It takes seconds, and the `CI` job asks the script itself rather than wait for it, so a code pull request is no slower.
- A test that reads a page and is not in `PAGE_TESTS` would not run on a pull request of pages. Every test under `docs/` is held to the list by `scripts/ci-scope.test.mjs`. The deploy still runs the whole suite on `main` before it builds, so such a miss stops the deploy and never reaches the site.
- The deploy is unchanged: a merge of pages still runs every check on `main` and publishes an identical build.

## Revisit when

- A test outside `docs/` starts reading the pages: it joins `PAGE_TESTS`.
- The build starts reading a file under `docs/`: that file stops being a page.
- Merges of pages alone become common enough that the deploy’s twelve minutes for an identical build are worth leaving out too. That needs the deploy to compare against the last successful deploy, not the push before, so that a queued code deploy that was replaced is not lost.
