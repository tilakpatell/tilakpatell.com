# Every ship’s engines listed and measured, and the engine kinds one table

2026-12-15, `claude/engines-measure`, #2716. No pixel of the site changes.

- `src/lib/flight/engineKinds.js` (pure, tested): the four kinds of engine (ion, rocket, jet, plasma) and what each does, [the engines’ page](../../../architecture/engines.md).
- `scripts/engine-shots.mjs`, `scripts/preview/engines.html`, `scripts/engine-samples.mjs` (pure, tested) and `scripts/engine-table.mjs`: any ship drawn as the universe map draws it, shot and measured.
- [The numbers](../../evidence/engines/README.md): 151 ships listed; the map’s 58 measured at Ultra and Low on software GL. Of 250 bells at boost, 135 are flat discs, 165 have no steady falloff, 28 are white past the lip, 111 bloom over one bell’s width (the worst 7.47). The flown Star Destroyer’s bells read 0.98 / 0.96 / 0.95 from centre to rim with bloom 2.2 to 4.6 bell widths.

Left: [every engine onto one system](../../left/universe-flight/every-engine-onto-one-system.md).
