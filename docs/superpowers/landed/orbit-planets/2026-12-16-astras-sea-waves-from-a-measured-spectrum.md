# Astra's sea: waves from a measured spectrum, engine-free, and the water's proof views

**The sea's waves from a measured spectrum** (2026-12-16, `claude/water-surface`, the water lane on coordination issue #3001). The new folder `src/astra/sea/` holds pure code that draws nothing yet. It serves both Astra's `ocean.js` (behind `sea-spectrum`, still read nowhere) and the new planet engine.
- `spectrum.js` holds a JONSWAP wind sea with cos-2s spreading by frequency, dispersion with depth and capillarity, and the sea's moments.
- `fft.js` is a radix-2 FFT.
- `field.js` is Tessendorf's tile: the height, the slopes, the choppy push and its Jacobian. A seed and each wavenumber are hashed together, so one seed gives the same sea on every machine.
- `stockham.js` and `packed.js` are the GPU's passes. Each is held to the CPU reference.

The numbers:
- JONSWAP's α of 0.076 with this shape holds 1.6 to 1.7 times the energy that the experiment's own growth law measured. Hs came out 1.27, 1.30 and 1.30 times the law at 8, 12 and 20 m/s. α is set to 0.6 × 0.076, so a sea reaches the measured height (`spectrum.test.js`).
- The packed spectrum plus the Stockham passes reproduce `seaField`'s eight fields at any time and choppiness (`packed.test.js`).

**The water's proof views.** `scripts/astra-judge.mjs --plan water` (`judge-run.mjs`'s `waterPlan`) shoots four views:
- from orbit;
- from 1 km, 2.5 km out, looking at the shore;
- from 20 m, 300 m out;
- from the beach, 30 m up from the waterline, looking out.

The host finds the shore by walking downhill to the waterline. It measures heights against the tide as drawn: at pelara-ocean's noon the tide is −3.4 m, which bares hundreds of metres of flats where `terrainHeight` with no tide puts the sea. `scripts/astra-water-proof.mjs` runs the plan on the desktop. The real photographs beside its pictures are in `docs/superpowers/evidence/astra-water/`.

Tests: `src/astra/sea/*.test.js` (28) and `scripts/lib/judge-run.test.mjs`. What is left: `docs/superpowers/left/orbit-planets/astra-water-*.md`.
