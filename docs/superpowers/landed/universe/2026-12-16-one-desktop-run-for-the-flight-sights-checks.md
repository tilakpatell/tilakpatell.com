# One desktop run for the flight sight’s checks

On 2026-12-16, `claude/flight-sight-proof` added `scripts/flight-sight-proof.mjs`: the browser checks that read the flight sight’s marks, and its pictures, one after the other against one dev server, so the owner’s desktop can run them all in one proof.

The desktop’s `script` proof runs a single script and hands it its server (`BASE`, `PORT`), where to write (`OUT`) and its browser (`CHROME`). The wrapper runs twelve of `scripts/flight-probe.mjs`’s scenarios (`sides`, `galaxy-sides`, `lead`, `galaxy-lead`, `missile`, `galaxy-missile`, `arc`, `galaxy-arc`, `tablet-arc`, `banked-arc`, `tap`, `threats`), then `scripts/incoming-check.mjs`, `scripts/touch-flight-check.mjs` and `scripts/flight-sight-shots.mjs`, each as its own process with its output passed through, and ends with a line a check and `flight-sight-proof.json`. It exits 1 if any check did not pass, but runs every check whatever the last did. `ONLY` picks kinds of check and `PROBES` picks scenarios.

Run here once on one scenario in software GL (`ONLY=probe PROBES=sides`): the probe’s four findings ok, in 96 s. The whole run is for the desktop: none of these checks had been run since the sight’s marks moved into the scene (#3238 to #3257).
