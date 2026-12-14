# What landed: the sea

The record of [the sea’s hand-off](../HANDOFF-ocean.md): an entry a change, the newest at the end. Search it; it is not read whole.

- **The sea’s rules** (2026-12-14, `claude/photoreal-ocean`). `src/components/expanse/flight/ocean/`: `spectrum.js` (three cascades of 64 waves, 960 m, 240 m and 24 m, from Astra’s `lattice` and `shapeModes` with a longer cascade added), `seaState.js` (Astra’s `seas.js`, and `seaOf` for a planet’s spec and weather), `tides.js`, `currents.js` and `levels.js`. 31 tests; `proofs/Proofs/Ocean.lean` holds eleven theorems. Nothing drawn changed: no picture, no frame time. The audit’s “four wave targets” in Astra are two cascades, each with a second target for foam.
