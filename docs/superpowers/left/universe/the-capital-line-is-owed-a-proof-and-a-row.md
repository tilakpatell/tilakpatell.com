# The capital line is owed a proof and a row

2026-12-17, after `src/lib/capital/line.js` landed. Left:

- **The Lean proof of its spacing** (the owner’s rule; the engagement’s design §7, owed by #3298): that two hulls laid `gapOf` apart across the line’s plane never meet as either turns at its helm’s rate. Not proved: this cloud container has no Lean toolchain, and the project builds against Mathlib, several GB to fetch and build here. To be written in `proofs/Proofs/` where the toolchain stands (the owner’s desktop, or a session with it).
- **The Mon Calamari cruiser’s parts row** (`moncal`, 1,200 m): every light side of the galaxy’s Galactic Civil War and Remnant templates hands one in, and it has no parts row, so `layLine` refuses it and `src/components/galaxy/capitalLine.test.js` lays those sides without it (its `OWED`). The row is the ships’ detail and destruction lane’s (`src/lib/combat/shipParts.js`); asked on #3001.
- **The guns’ rows.** `bearingOf` reads bare mounts as bearing to their own side until the guns builder’s rows carry each gun’s facing and arc (#3001, 7798489721).
