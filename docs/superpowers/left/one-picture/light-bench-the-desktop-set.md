# Run the light bench’s heavier set on the desktop

Nothing of the light bench has been drawn on a graphics chip: every real-time number in its evidence is software GL. Once its pull request is on `main`, ask for one run: `node scripts/desktop/proof.mjs script --ref main --script light-bench` (1,280 × 720, 256 samples, maps to 4,096; `scripts/light-bench.mjs`). Compare the GPU’s numbers to the software ones in `docs/superpowers/evidence/light-ground-truth/README.md`; where they differ past `NOISE`, the CI baseline is software GL’s, and says so.
