# The heavy checks ride the merge trains, not each lane's pull request

## Context

The owner, 2026-12-15: “reduce redundancy and merge all of them”. With about sixty pull requests and merge trains open, each asked for some twenty CI jobs. GitHub queued them: 45 runs waiting and 42 running at 03:30Z. A train's last check waited twenty minutes for a runner, and the deploy for `main` waited behind them. Each lane's own pull request ran the three heaviest jobs, and its merge train (a branch `claude/merge-train-N`) ran them again on the combination. Only the train's result decides a merge.

## Decision

`.github/workflows/ci.yml` runs `Worlds on the node renderer`, `AI, every model draws` and `Multiplayer` only where they decide something: a merge train's pull request, the merge queue and a run by hand. On a lane's own pull request they are skipped, and `Gate` reads a skipped job as passed, as it already did for what `Scope` leaves out. Everything else (`Scope`, `CI`, `Tests`, `AI`) still runs on every pull request. Branch concurrency was already in place: a new push cancels that branch's older run.

## Consequences

- A lane learns of a Worlds, render or Multiplayer fault when its train runs, not before. The train's log names the pull request.
- A pull request merged straight to `main`, without a train, gets those three only from the nightly worlds run and the next train. The deploy still runs lint, the suite and the build on `main`.
- Fewer runners in use, so the trains and the deploy start sooner.

## Revisit when

Fewer pull requests are open at once (a handful a day), or a fault the three would have caught reaches a train after its lane has stopped. Then run them on lane pull requests again, or on a label.
