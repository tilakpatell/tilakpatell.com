# Sea-optics on for the visitor

The site draws Astra with every elevation off (`src/components/expanse/flight/hosted/levels.js`), so `sea-optics` (the sea's sky reflected from its own air, `../../landed/ocean/2026-12-15-astras-sea-reflects-its-own-air.md`) shows only in the judge and on `?elevate=sea-optics`. To turn it on for every level: shoot old and new on the owner's RTX 5090 (`scripts/desktop/proof.mjs script --script sea-proof`; `scripts/sea-proof.mjs` runs the judge twice, elevations off and `sea-optics` on, and names each picture `<world>.<shot>.<old|new>`) from five angles: orbit, flight over open water, the shore at eye level, a close surface, and toward and away from the sun's glitter. Shoot Ultra at 3,840 × 2,160 and Low once, on a clear world (pelara-ocean) and an overcast one. Let the owner see the sheet, then add `sea-optics` to every row of `LEVEL` in one commit. It is the same code on every level, so Low draws Ultra's picture.

Still open on Astra's sea after this. These are seen in the software frames and none is measured yet:
- At dusk the near-horizon water reads dark grey-blue where photographs show the warm sky in it. The reflection's level is still the old tint's, not the air's own radiance (`airtables.js` has the sky light on level ground, not along a ray).
- The sun's glitter path and the waves' look up close are judged only by the desktop's pictures.
- The judge's superearth-ocean colour faults are the weather's (rain at the spot at noon), so the judge cannot see the sea there. Survey a clear ocean spot for the sea.
