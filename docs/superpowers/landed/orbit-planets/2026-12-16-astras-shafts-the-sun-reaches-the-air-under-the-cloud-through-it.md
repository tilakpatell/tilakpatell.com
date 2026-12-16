# Astra's shafts: the sun reaches the air under the cloud through it

**Astra's shafts: the sun reaches the air under the cloud through it** (2026-12-16, `claude/astra-shafts`, stacked on #3083). The air lane's first natural event of the air: crepuscular rays.

- **The fault.** The march lit each air sample by the sun through the air alone (`airSunAt`), never through the cloud. Shafts showed in fog, which reads the cloud along the sun (#3083), and nowhere else. The haze under an overcast deck glowed as if under an open sun, which shows seven times more with the measured haze (#3101).
- **The change** is in `src/astra/air.js`, under `clouds`:
  - `airCloudOver` gives the cloud's optical depth along the sun over a point, from two coarse taps on the deck and above it (one on Low). It is read once a sample below the cloud's tops (half a scale height, about 4 km on an Earth), in the body of the march, never in the clear-air fallback.
  - It shades the air's own single scattering (`shafted`). The fog takes the same value and reads nothing twice.
  - The light scattered more than once (`airPsi`) stays the clear sky's.
  - With `clouds` off, or under `air` alone, the text is as it was (`tests/clouds.mjs`).
- **Cost.** One or two coarse cloud reads a sample under the tops, each a weather fetch and a few noise fetches at a wide footprint, against none before. It is not yet timed on a chip; that is in the lane's PICTURE REQUEST.
- **Seen.** Software GL only, for the lane's eyes. The owner's pictures are the GPU's: broken cumulus at a low sun, toward and across it, and an overcast deck.
