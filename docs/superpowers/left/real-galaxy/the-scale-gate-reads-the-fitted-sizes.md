# The scale gate reads the fitted sizes, and runs in CI

`scripts/scale-check.mjs` passes 802 models and fails 40, but 1,417 more are fitted to a size in code that it does not read yet (`fit: true` in `scripts/scale/declared.mjs`): the crews’ `tall` (`src/lib/cast/bodies.js`), Cybertron’s `metres`, Hogwarts’ `size`, the gen3d callers, Astra’s plant heights and stones. Each is read in a folder at a time, as the surface catalogue is, so its figure is held to its class. 400 files are undeclared: the lane that owns each declares it (the table on #3001 names them).

Then the gate becomes a check: a step in `.github/workflows/ci.yml` (the `CI` job, with the tools-alone scope) running `node scripts/scale-check.mjs --check`, which fails a new failure and a mended one still listed in `scripts/scale/known-failures.json`, so the list only shrinks. It reads only each GLB’s JSON and the skinned ones whole: 12 s over the whole of `public/` once the files are on disk.
