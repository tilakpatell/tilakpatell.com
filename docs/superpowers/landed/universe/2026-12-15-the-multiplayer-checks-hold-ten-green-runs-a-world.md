# The Multiplayer checks hold, ten green runs a world

**The Multiplayer checks hold, ten green runs a world** (2026-12-15, `claude/multiplayer-checks-ten`, #2711). The four Multiplayer checks (fly, grid, party, universe) were run on every CI run of `main`'s code since #2683 (the steps wait in the pages' frames) and #2695 (the Fly to check's start) merged. Every check passed in all ten runs, 40 of 40 jobs. The other dispatched run since then (`codex/destroyer-hull-light`) is one of the ten, and no other run took the Multiplayer jobs. No code changed: the reds in `docs/superpowers/evidence/handover/merge-issues.txt` were all from before #2683, #2659 and #2660, and none came again. No test was skipped, loosened or given a bigger budget.

| run | branch, all at or after `main` with #2683 | fly: Alpha's frame draws Bravo's ship (of 2.5 s) | universe: warm-up |
| --- | --- | --- | --- |
| [49498038520](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49498038520) | `codex/handoff-audit` | 1.2 s | 45 s |
| [49505218743](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49505218743) | `codex/destroyer-hull-light` | 0.5 s | 70 s |
| [49572748379](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49572748379) | `claude/multiplayer-checks-ten` | 0.4 s | 43 s |
| [49572754997](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49572754997) | `claude/multiplayer-checks-ten-r2` | 1.0 s | 50 s |
| [49572759819](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49572759819) | `claude/multiplayer-checks-ten-r3` | 0.8 s | 51 s |
| [49577230298](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49577230298) | `claude/multiplayer-checks-ten` | 0.7 s | 76 s |
| [49577236353](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49577236353) | `claude/multiplayer-checks-ten-r2` | 0.7 s | 43 s |
| [49577240483](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49577240483) | `claude/multiplayer-checks-ten-r3` | 0.7 s | 52 s |
| [49581843159](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49581843159) | `claude/multiplayer-checks-ten`, with `main` merged in | 0.8 s | 45 s |
| [49581847342](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49581847342) | `claude/multiplayer-checks-ten-r2`, the same commit | 0.7 s | 47 s |

The grid check said `ALL OK` in each, and party passed in each. The fly step's widest draw was 1.2 s of its 2.5 s. Before #2683 it was 2.7 to 3.5 s red. The universe warmed in 43 to 76 s, against the 149 s that timed out on [49487485188](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49487485188).

What could still go red on a slower runner is in `docs/superpowers/left/universe/2026-12-15-multiplayer-checks-on-slow-runners.md`, and it stands. The fly step's 2.5 s and the grid's waits are still wall time, not frames. The cause of party's one join red (#2623) is not found. None of them came again in these ten, so nothing was changed for them: a fix without a red to measure would be a guess.
