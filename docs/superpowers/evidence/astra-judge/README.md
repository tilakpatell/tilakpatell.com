# Astra photoreal judge

The independent eye on Astra's generated worlds (`src/astra/`): each world shot from the same cameras every run and measured against real photographs of its type and view, with numbers. It finds, measures and routes; it fixes nothing.

## How it is made (2026-12-15)

- `node scripts/astra-judge-refs.mjs`: the photographs in `references/`, from `scripts/astra-judge/references.json`, at 768 pixels, each with its title, centre, date, source and licence in `references/sources.json`. All are NASA's (public domain, used as references only; never shipped in the site). Wikimedia Commons, Openverse and USGS refused this survey's network on the day.
- `node scripts/astra-judge.mjs [--jobs 3]`: the survey, the worlds in `scripts/astra-judge/worlds.json` (Astra's own Pelara biome sites and Vey, and a world of every other kind it makes), each from orbit, 60 km, 2 km and on foot, at dawn, noon, dusk and night on Ultra; the four views at noon on Low; and a still recapture and a 0.23 degree turn at 2 km for shimmer. 512 x 288, software GL. Pictures go to `lab/astra-judge/shots/` and are remade, not committed.
- `node scripts/astra-judge-measure.mjs`: every measure in `scripts/lib/photoreal.mjs` (pure, tested in `photoreal.test.mjs`) on every shot and photograph; `faults.json` and `faults.md` here, ranked, each with its world, camera, picture, measure, threshold and owning lane.
- `node scripts/astra-judge-sheet.mjs`: grouped sheets a type ("Reference photographs: desert", "Astra today: desert", and "Astra after" on a re-run).

The run's numbers and the ranked list are in the dated notes beside this README.
