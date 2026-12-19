# Astra judge: the two old high faults on real-GPU frames (2026-12-15)

Run https://github.com/tilakpatell/tilakpatell.com/actions/runs/49633934601 on the owner's desktop: RTX 5090, ANGLE Direct3D 11, 3,840 x 2,160, Ultra, the branch at 2163212c. Astra as `main` draws it, every elevation switch off. Every shot settled. The pictures are the run's artifact `desktop-proof-49633934601` (`full/<world>/ultra-<high|low|foot>-noon.jpg`). Measured here with `node scripts/astra-judge-measure.mjs --shots <the artifact's full/>`.

**Verdict: both stand, so a high fault stands.** The `ASTRA_WORLDS` flip waits.

| world | height | chroma | the photographs' | ratio | severity | lane |
| --- | --- | --- | --- | --- | --- | --- |
| pelara-taiga | 60 km | 2.2 | 12.0 | 0.18x | high | ground lighting; air and clouds |
| pelara-forest | 60 km | 4.4 | 12.0 | 0.37x | high | ground lighting; air and clouds |
| pelara-taiga | 2 km | 3.7 | 12.0 | 0.31x | high | ground cover; ground shape |
| pelara-forest | 2 km | 9.1 | 12.0 | 0.76x | in range | (the ground mirrors the sky like water, with no relief or trees: by eye) |
| pelara-taiga | foot | 18.6 | | | none | |
| pelara-forest | foot | 24.4 | | | none | |

The threshold is 0.54x. Software GL gave the same numbers to within 0.1 ([the interim note](2026-12-15-interim-survey-software-gl.md)), so haze chroma is safe to judge in software.

Trees with `plants` off: Pond cypress 8.9 m (60% of the true 15 to 25 m, high), Maple 68%, Red oak 73%, Ash 75%, Water tupelo 77%. Lane: ground cover. They are fixed behind `plants`, which is off.

The judge started no further runs: the owner asked for features over proofs. The same two worlds with `--elevate air,clouds,plants` is the next run, when one is wanted.
