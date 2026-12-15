# CI runs what a change can break, on runners side by side, and every job that runs is a gate

## Context

The owner, 2026-12-14: “Solve the docs issue for ci cd and to merge things much faster”. CI took about twenty minutes a head, and started again for every open head each time `main` moved.

Measured from two whole runs that day (49419933223 and 49419567906; the jobs’ and steps’ own times from the Actions API):

| job | time | of which |
| --- | --- | --- |
| `CI` | 15.6 and 16.0 min | `npm test` 719 and 724 s; the checkout 79 and 85 s; two builds 92 s |
| `Multiplayer` | 17.9 and 20.4 min | five two-browser checks one after another: 189–232, 134–143, 234–237, 202–305, 155–165 s |
| `AI` | 13.0 and 18.9 min | the render tier 508 and 827 s; the contract tests 102 and 161 s |
| `Worlds` (three) | 4.0 to 6.9 min each | the checkout 79 to 193 s; the world 92 to 214 s |

So a run was as long as its longest job, `Multiplayer` or `AI`, and each of the three long jobs was one long step done in a line. Superseded runs were cancelled already (`concurrency`, a group a pull request), and a pull request of pages alone ran the pages’ half ([2026-12-09](2026-12-09-ci-for-pages-alone.md)): 2.4 minutes.

`Multiplayer` was “evidence, not a gate” (`continue-on-error`). On 2026-12-14 a train merged while it ran, and `main` was red on it for hours: a real regression (Low’s multisampling on a software renderer) that the job had caught and the rule let through. Over 2026-12-11 to 13 it was red in 3 of 23 runs.

## Decision

- **Side by side.** The suite runs a quarter a runner (`Tests (1/4)` … `(4/4)`, `vitest --shard`). `Multiplayer` is a job a check (`universe`, `fly`, `party`, `grid`; the fly-to check, which is reported and never red, rides with the shortest). The AI’s render tier is a job of its own, a third of the models a runner (`AI_RENDER_SHARD`), beside the contract tests.
- **Only what the change can break.** `scripts/ci-scope.mjs` answers twice: `code` (false for pages alone, as before) and `site` (false when nothing a browser is served changed: pages, proofs, tests, the tooling of the docs and the sessions, by a short list of names). `Worlds` and `Multiplayer` run only when `site` is true; scene and level code always is. A test walks the imports of the dev server and the browser checks and fails if the list names one of them.
- **Every job that runs is a gate.** `Multiplayer` loses `continue-on-error`. A check that can catch a regression in what a pull request touches is required for it; one that cannot is not run. A job that failed in the harness is run again once, alone.
- **The merge queue’s trigger.** `ci.yml` runs on `merge_group` too, whole; `Docs` too, the tree alone (a queue’s commit has no pull request to read).
- **One name to require.** `Gate`, the last job of `ci.yml`, needs every other and is red when one failed or was cancelled, green when each passed or was skipped for the change. A matrix’s rows and a skipped job have names GitHub would need one by one; the queue requires `Gate` and `Docs`.

## Consequences

- A whole run should be as long as its longest job: by the steps’ times above, about 7 to 8 minutes (a `Multiplayer` check of up to 305 s, or a quarter of the suite, plus about 2.5 minutes of checkout, install and browser), where it was 18 to 21. The first runs of this pull request are the measurement; the record says what they took.
- It costs more runner minutes, not fewer: each job pays the checkout (79 to 193 s: `public/` is 1.4 GB) and the install again. Sixteen jobs a whole run, where there were seven.
- The docs’ own tooling, a proof or a test alone no longer waits on seven browser jobs.
- A flaky two-browser check now holds a merge until it is run again. At 3 red in 23 that is one pull request in eight, for the price of never again merging a real one.
- The checks’ names changed (`Multiplayer` is four, `Tests` is new); a list of required checks names `Gate` and `Docs` alone.
- Not done: the checkout itself. A sparse one would save a minute a job, but the suite and the dev server read `public/`, and which parts is not known.

## Revisit when

The checkout is the longest step of every job; or the suite’s quarters drift far apart (a shard by file is not a shard by time); or `Multiplayer` is red for the harness’s sake more than one run in ten.
