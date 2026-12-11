# The entry cutscenes, measured

Hogwarts’ dive, the first world with an entry cutscene ([the design](../../specs/2026-12-10-entry-cutscenes-design.md), [the decision](../../../decisions/2026-12-11-a-world-is-entered-on-film-with-your-own-ship.md)). Measured in this container: Chrome for Testing 158 in software GL (SwiftShader through ANGLE), 4 cores, the Vite dev server. Software GL is slow, so the times are long but comparable with each other; a reading on a real chip and a tablet is asked for in [the hand-off](../../HANDOFF-entry-cutscenes.md).

## The films

`node scripts/cutscene-film.mjs hogwarts` (2026-12-11), drawn from the world itself at 1920 × 1080, 24 frames a second, on a faked page clock. The world opens with `quality=high&calibrate=off`; each clip opens its own page, about 90 s to load, then 4 to 7 s a frame.

| clip | seconds | 1080p | 720p |
| --- | --- | --- | --- |
| `dive-in` | 3.0 | 936 KB | 423 KB |
| `dive-towers` | 3.0 | 1,017 KB | 491 KB |
| `dive-water` | 3.0 | 904 KB | 421 KB |
| `dive-hold` | 4.0 | 1,177 KB | 547 KB |
| `dive-station` | 3.5 | 1,039 KB | 484 KB |

The rest of the clips are being rendered; each is committed as it is encoded.

## In the browser

`OUT=lab/cutscene-check node scripts/cutscene-check.mjs`: not run yet.
