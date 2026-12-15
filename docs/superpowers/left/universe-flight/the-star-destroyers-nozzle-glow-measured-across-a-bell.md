# The Star Destroyer's nozzle glow, measured across a bell

From block 3 of `docs/superpowers/evidence/handover/LEFT-2026-12-15.md` and `docs/superpowers/evidence/handover/exhaust-review.md`. On main (after #2699), the mouth shader in `src/components/universe/engines.js` (around line 612) peaks in the throat and darkens toward the lip. The flown hull's `Engine core` and `Engine liner` keep their authored strengths (3.6 and 1.2). What is missing is the proof:

- luminance sampled across one bell (throat, mid wall, rim, one bell width past the lip), on Low and Ultra, close on the stern, side and below
- the bloom radius, which must stay under one bell's width, with nothing past the lip going over white
- a grouped sheet (reference / old / new) and the numbers beside it

A software GL frame cannot show the real bloom mip chain or a GPU's half-float precision. Measure on a real GPU, or say which numbers come from software.
