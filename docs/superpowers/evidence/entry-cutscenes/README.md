# The entry cutscenes, measured

Hogwarts’ dive, the first world with an entry cutscene ([the design](../../specs/2026-12-10-entry-cutscenes-design.md), [the decision](../../../decisions/2026-12-11-a-world-is-entered-on-film-with-your-own-ship.md)). Measured in this container: Chrome for Testing 158 in software GL (SwiftShader through ANGLE), 4 cores, the Vite dev server. Software GL is slow, so the times are long but comparable with each other; a reading on a real chip and a tablet is asked for in [the hand-off](../../HANDOFF-entry-cutscenes.md).

## The films

`node scripts/cutscene-film.mjs hogwarts` (2026-12-11), drawn from the world itself at 1920 × 1080, 24 frames a second, on a faked page clock. The world opens with `quality=high&calibrate=off`; each clip opens its own page, about 90 s to load, then 4 to 13 s a frame.

| clip | seconds | 1080p | 720p |
| --- | --- | --- | --- |
| `dive-in` | 3.0 | 936 KB | 423 KB |
| `dive-towers` | 3.0 | 1,017 KB | 491 KB |
| `dive-water` | 3.0 | 904 KB | 421 KB |
| `dive-hold` | 4.0 | 1,177 KB | 547 KB |
| `dive-station` | 3.5 | 1,039 KB | 484 KB |
| `dive-lawn` | 3.5 | 1,098 KB | 506 KB |
| all six | 20.0 | 6.2 MB | 2.9 MB |

A visit plays four clips: the first, a branch, the hold and its outro, about 4.2 MB at 1080p and 1.9 MB at 720p (`du -cb` over `dive-in`, `dive-towers`, `dive-hold` and `dive-station`). Drawing all six took about 80 minutes here with other work beside it, the hold the longest (24 minutes for its 108 frames, the castle close).

## In the browser

`OUT=lab/cutscene-check node scripts/cutscene-check.mjs`: not run yet.
