# The scale gate

**The scale gate** (2026-12-17, `claude/one-scale-gate`, #3292). The owner, 2026-12-17: “make sure that whatever gets generated and stuff that things are to scale … that things all go through proper scaling and so it makes snese”. Every model under `public/` is now held to the real size it declares, on the ruler [the size audit](../../evidence/real-galaxy/2026-12-16-size-audit.md) set (`MAP_METRE`, `src/data/hulls.js`).

- `scripts/scale/glb.mjs` (tested): a GLB’s bounds from its JSON chunk alone, through its nodes. A skinned model is read whole and measured through its bones (`scripts/lib/surface-model.mjs`’s `bounds`): read from its mesh node alone, 32 of the galaxy’s rigged figures came out 100 times small.
- `scripts/scale/rule.mjs` (tested): the classes of real size (a person 1.5 to 2.1 m, a door 1.9 to 3.5 m, a storey 2.4 to 4.5 m, a ship its row of `HULLS` within a tenth, and so on) and the judge.
- `scripts/scale/declared.mjs`: what each folder is and the scale its scene draws it at, read from each loader on the day. The galaxy’s surface is held to its catalogue’s `metres` and `along`; the hulls to their rows.
- `scripts/scale-check.mjs`: the report (`--md`, `--json`), one file before upload, and `--check` against `scripts/scale/known-failures.json` (373 files), which only shrinks.

Measured over `main` at `7f61c14e4`, in 12 s: 3,633 models. 802 pass, 40 out of range, 400 undeclared, 1,417 fitted in code by a figure the gate does not read yet (238 of them not made in metres), 974 not measured (clips alone, Battlefront’s levels). The ranked table went to the coordination issue (#3001), each row to its lane.

Left: [the fitted folders’ figures read in](../../left/real-galaxy/the-scale-gate-reads-the-fitted-sizes.md), and the gate in CI ([the same file](../../left/real-galaxy/the-scale-gate-reads-the-fitted-sizes.md)).
