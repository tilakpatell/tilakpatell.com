# Astra's ice halos: the 22 and 46 degree rings in cirrus

**Astra's ice halos: the 22 and 46 degree rings in cirrus** (2026-12-16, `claude/astra-halos`). The air lane's second natural event of the air.

- **`src/astra/halo.js`** (tested in `src/astra/tests/halo.mjs`, proved in `proofs/Proofs/AstraHalo.lean`). Light through two faces of a hexagonal ice crystal meeting at A leaves turned by at least D = 2 asin(n sin(A/2)) − A, and piles up just past it.
  - Ice's refractive index at Astra's 680, 550 and 440 nm is 1.3073, 1.3110 and 1.3163 (Warren 1984; Warren and Brandt 2008).
  - So the 22° ring stands at 21.6°, 21.9° and 22.3° and the 46° ring at 45.2°, 45.9° and 47.1°: red inside, as halos are photographed.
  - Each is sharp at its inner edge (a quarter of a degree, the sun's half width) and fades outward over 1.2° and 1.8°.
  - The rings are 0.6 and 0.12 over the cloud's own phase, under 1 % of the scattered light.
- **`src/astra/air.js`**, the cloud block under `clouds`: the cirrus band (0.92 to 1.05 scale heights and up) is ice. Its first scattering adds `airHalo(muView)`, weighted by the sun's column to it. The ring depends on the view's direction alone, so it is crisp at any march step.
- **Cost.** One `acos` and two exponentials a cloud sample.
- **Seen.** Software GL only. The owner's picture is the GPU's: thin cirrus with the sun 20 to 40° up, looking toward it.
