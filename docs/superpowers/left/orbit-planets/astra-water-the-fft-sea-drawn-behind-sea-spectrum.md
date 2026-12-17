# Astra water: the FFT sea drawn, behind `sea-spectrum`

`src/astra/sea/` has the spectrum, the FFT and its GPU passes (`stockham.js`, `packed.js`), each held to the CPU reference, but nothing draws them yet; `sea-spectrum` is declared in `elevate.js` and read nowhere.

To do, in `ocean.js` behind `elevated('sea-spectrum')` (off: the text byte-equal, `tests/elevate-baseline.mjs`):
- build h0 per body from `seaState`'s `wind × air` (m/s), `reach` (fetch, m), `windHeading` and `depth` (`initialSpectrum`, a tile each for the swell's 240 m and the chop's 24 m; Low's grid 128, Ultra's 512: the same spectrum, its shortest waves left to the detail map);
- run, each frame, `SPECTRUM_FRAGMENT` into two float targets, then `passes(n)` of `STOCKHAM_FRAGMENT` on each, with `omegaOf`'s loop of 1,000 s so `uTime` wraps;
- resolve into the tiles the sea shader already reads (`maps`: r the height, gb the gradient, a the lingering foam), in their units: height over `1.42 × strength` (the swell) and `strength` (the chop), as `seaHeight` decodes them, and foam from the Jacobian (below the breaking threshold, kept by the `uPersistence` decay it has now);
- check it in a browser against `seaField` at the same seed and time (a `tests/sea-fft-gpu.mjs`, by hand, as `tests/walk-gpu.mjs` is), then the desktop proof: `node scripts/desktop/proof.mjs script --ref <branch> --script astra-water-proof --serve none --args "WORLDS=pelara-ocean,superearth-ocean ELEVATE=sea-spectrum TAG=spectrum"`, beside the `before` run.
