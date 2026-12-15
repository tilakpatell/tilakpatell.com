# The entry's volumes, what's left

2026-12-15, `claude/blissful-albattani-6cxbos`. The map's dive and the landing on foot draw their plasma as a shell of the ship's own hull and their cloud as a marched volume (`src/components/universe/entryShell.js`, `entryCloud.js`, `cloudNoise.js`; [the decision](../../../decisions/2026-12-15-the-entry-is-drawn-as-volumes.md)). Left:

- **A real chip's frame time.** Measured in software GL only (`scripts/entry-volume-shots.mjs`): the draws a frame are counted, but not the time. Time the dive's burn, cloud pass and held murk at each level on a desktop and a supported tablet (`scripts/perf-probe.mjs`'s way). If the cloud's march is over budget at a level, march it at half size into a target of its own and composite it, before taking steps off `MARCH`.
- **The node renderer.** The three shaders are GLSL, as the map is (`module.js`'s `shading: 'glsl'`); when the map ports, each gets its node twin and a `twin-parity` row.
- **The planet flight's own way in and out.** The flight's arrival and climb (`src/components/expanse/flight/arrive/`) draw neither the shell nor the volume yet; they take both, fed by `src/lib/land/flight/entry.js`'s `entryAt` (the first line of [the wiring](planet-entry-wiring.md)).
- **The plasma's light on the ground and the deck below.** The shell lights its own hull and the cloud round the ship; a burn low over a deck could light the deck's tops under it too (the cloud's `uPlasma`, carried down the deck's height).
- **Bigger hulls.** A hull of more than 24 parts wraps its largest 24 (`SHELL.most`); a capital ship whose model is one mesh wraps whole. Look at the Star Destroyer's shell once its way down (`hover`, `setdown`) is wired.
