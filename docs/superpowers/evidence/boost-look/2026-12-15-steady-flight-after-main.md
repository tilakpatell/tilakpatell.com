# Steady flight, measured again after main was merged in

Measured on 2026-12-15 on `codex/steady-ship-flight` after merging `main` at #2708 (the flown Destroyer’s hull light, open sheets’ shadows in the galaxy, the planet entry as volumes, the deck tour). The pull request’s earlier numbers ([2026-12-15-steady-flight.md](2026-12-15-steady-flight.md)) were not taken on trust: each was run again on the merged branch.

The only conflict was in `docs/architecture/universe-flight.md`. Main’s entry text and its new `entryCloud.js` entry were kept, along with this branch’s line on what `proofs/Proofs/Boost.lean` bounds. `src/components/galaxy/scene.js` and `src/components/universe/scene.js` merged without conflicts, and their diff against `main` is this branch’s own.

## Framing

The script in the earlier file, run unchanged:

| Flight | Lens | Width against cruise |
| --- | ---: | ---: |
| Boost | 34° | 97.1% |
| Super speed at the limit | 34° | 97.1% |
| Back to rest | 34° | 101.1% |
| Boost or super speed with reduced motion | 34° | 100% |

## The Destroyer’s stock drive

`step` from `src/components/universe/ship.js` at 30 Hz in open space (`pulsedSpace(OPEN_SPACE, core.pulse)`), stock `coreStats('destroyer')` and `hullFlight('destroyer')`, with throttle and boost held:

- 13.37 map units/s after 2 s
- 109.25 map units/s top speed
- 16.33 s to reach 99.9% of top speed
- 2.08 local boost (`boostOf`)

## In Chromium, software GL

These runs used the dev server at `?quality=low#/universe`, offline, with software rendering. Each held W for 3 s, added Shift for 5 s, then released both and held S for 4 s. `camera.fov` and `state.ship.speed` were read on every frame.

| Ship | Frames | Lens | Peak speed | At the end |
| --- | ---: | ---: | ---: | ---: |
| X-wing | 15 | 34° throughout | 80.70 | 0 |
| Star Destroyer | 14 | 34° throughout | 1.51 | −0.45 |

The Destroyer starts by its home station, where the pulse drive is held to local speeds. Software GL drew about one frame a second, so these runs show the lens and the drive, not frame pacing. Neither page threw an error.

`node scripts/phone-entry-check.mjs`, run against the production build, passed. Phones open Classic in portrait, small portrait and landscape and request no world entry or asset. A tablet at 820 px and a desktop open the Universe.

## The five checks

`npm run lint`, `npm test` (3,317 files, 34,087 passed, 9 skipped, none failed), `npm run build`, `node scripts/health.mjs --check --skip build`, `node scripts/docs-check.mjs`, and `node scripts/flight-island.mjs --check` (406 files, 72 rows, 98 references) all passed.

Still unmeasured: frame pacing on a physical tablet.
