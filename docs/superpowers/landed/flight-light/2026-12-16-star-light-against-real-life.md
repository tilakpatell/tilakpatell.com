# The site's star light against real life

**The site’s star light against real life, 41 cases** (2026-12-16, `claude/star-light-real`, the owner: “make it so light form stars have much better and PHOTOREALISTIC AND REAL LIKE REAL LIFE affect and test heavily and show how it does”). `src/lib/light/realStar.js` is real life’s side (a black body through the CIE 1931 observer, white-balanced to the Sun; the inverse square; a disc’s size at equal light; the shade with nothing near), held by `realStar.test.js` to the Planckian locus as tabled. `src/components/universe/starCases.js` reads the map’s own light against it, and `starCases.test.js` holds every case as a ratchet. The standing on `main` 76efe0a05, 7 of 40 numbers passing (colour in CIE u′v′, target 0.006, a seven-step lamp tolerance; light in stops, target a third):

| case | what | site | real | off | target | |
| --- | --- | --- | --- | --- | --- | --- |
| `colour-key-O` | O star (38000 K): the light on a ship | 0.86 1.00 1.39 | 0.60 1.00 2.21 | 0.047 duv | 0.006 | FAIL ×7.9 |
| `colour-disc-O` | O star: its drawn disc | 0.33 0.43 1.00 | 0.60 1.00 2.21 | 0.007 duv | 0.006 | FAIL ×1.1 |
| `colour-same-O` | O star: disc and light one colour | 0.33 0.43 1.00 | 0.86 1.00 1.39 | 0.047 duv | 0.006 | FAIL ×7.8 |
| `colour-key-B` | B star (17000 K): the light on a ship | 0.88 1.00 1.31 | 0.66 1.01 1.92 | 0.038 duv | 0.006 | FAIL ×6.3 |
| `colour-disc-B` | B star: its drawn disc | 0.40 0.52 1.00 | 0.66 1.01 1.92 | 0.005 duv | 0.006 | pass |
| `colour-same-B` | B star: disc and light one colour | 0.40 0.52 1.00 | 0.88 1.00 1.31 | 0.035 duv | 0.006 | FAIL ×5.8 |
| `colour-key-A` | A star (8750 K): the light on a ship | 0.94 1.00 1.15 | 0.81 1.01 1.44 | 0.019 duv | 0.006 | FAIL ×3.2 |
| `colour-disc-A` | A star: its drawn disc | 0.59 0.68 1.00 | 0.81 1.01 1.44 | 0.004 duv | 0.006 | pass |
| `colour-same-A` | A star: disc and light one colour | 0.59 0.68 1.00 | 0.94 1.00 1.15 | 0.020 duv | 0.006 | FAIL ×3.4 |
| `colour-key-F` | F star (6600 K): the light on a ship | 0.97 1.00 1.06 | 0.92 1.01 1.15 | 0.007 duv | 0.006 | FAIL ×1.1 |
| `colour-disc-F` | F star: its drawn disc | 0.94 0.93 1.00 | 0.92 1.01 1.15 | 0.007 duv | 0.006 | FAIL ×1.2 |
| `colour-same-F` | F star: disc and light one colour | 0.94 0.93 1.00 | 0.97 1.00 1.06 | 0.002 duv | 0.006 | pass |
| `colour-key-G` | G star (5772 K): the light on a ship | 1.00 1.00 1.00 | 1.00 1.00 1.00 | 0.000 duv | 0.006 | pass |
| `colour-disc-G` | G star: its drawn disc | 1.00 0.90 0.82 | 1.00 1.00 1.00 | 0.009 duv | 0.006 | FAIL ×1.5 |
| `colour-same-G` | G star: disc and light one colour | 1.00 0.90 0.82 | 1.00 1.00 1.00 | 0.009 duv | 0.006 | FAIL ×1.5 |
| `colour-key-K` | K star (4600 K): the light on a ship | 1.06 0.99 0.88 | 1.17 0.98 0.74 | 0.012 duv | 0.006 | FAIL ×1.9 |
| `colour-disc-K` | K star: its drawn disc | 1.00 0.64 0.36 | 1.17 0.98 0.74 | 0.025 duv | 0.006 | FAIL ×4.1 |
| `colour-same-K` | K star: disc and light one colour | 1.00 0.64 0.36 | 1.06 0.99 0.88 | 0.036 duv | 0.006 | FAIL ×6.0 |
| `colour-key-M` | M star (3300 K): the light on a ship | 1.18 0.98 0.68 | 1.51 0.91 0.39 | 0.031 duv | 0.006 | FAIL ×5.2 |
| `colour-disc-M` | M star: its drawn disc | 1.00 0.46 0.15 | 1.51 0.91 0.39 | 0.022 duv | 0.006 | FAIL ×3.7 |
| `colour-same-M` | M star: disc and light one colour | 1.00 0.46 0.15 | 1.18 0.98 0.68 | 0.053 duv | 0.006 | FAIL ×8.8 |
| `colour-sun` | the Sun, white-balanced to itself | 1.00 0.92 0.83 | 1.00 1.00 1.00 | 0.009 duv | 0.006 | FAIL ×1.5 |
| `colour-sun-d65` | the Sun, on a daylight (D65) camera | 1.00 0.92 0.83 | 0.95 1.00 1.09 | 0.001 duv | 0.006 | pass |
| `square-4` | the Sun's light at 4 radii, against home | 1.000 | 681.081 | 9.412 stops | 1/3 | FAIL ×28.2 |
| `square-mercury` | the Sun's light at Mercury, against home | 1.000 | 3.124 | 1.644 stops | 1/3 | FAIL ×4.9 |
| `square-venus` | the Sun's light at Venus, against home | 1.000 | 1.476 | 0.562 stops | 1/3 | FAIL ×1.7 |
| `square-earth` | the Sun's light at Earth (home), against home | 1.000 | 1.000 | 0.000 stops | 1/3 | pass |
| `square-mars` | the Sun's light at Mars, against home | 0.869 | 0.603 | 0.526 stops | 1/3 | FAIL ×1.6 |
| `square-jupiter` | the Sun's light at Jupiter, against home | 0.383 | 0.138 | 1.470 stops | 1/3 | FAIL ×4.4 |
| `square-neptune` | the Sun's light at Neptune, against home | 0.383 | 0.017 | 4.504 stops | 1/3 | FAIL ×13.5 |
| `square-heliopause` | the Sun's light at heliopause, against home | 0.383 | 3.2e-3 | 6.904 stops | 1/3 | FAIL ×20.7 |
| `shade-rock-deep` | a rock's dark side, deep space | 0.043 | 1.5e-9 | 24.769 stops | 1/3 | FAIL ×74.3 |
| `shade-hull-deep` | a hull's dark side, deep space | 0.192 | 1.5e-9 | 26.927 stops | 1/3 | FAIL ×80.8 |
| `shade-hull-leo` | a hull's dark side low over a lit Earth | 0.192 | 0.300 | 0.644 stops | 1/3 | FAIL ×1.9 |
| `earthshine` | the Moon's night side by earthshine | – | 7.5e-5 | – | 1/3 | not a number |
| `penumbra-M` | a shadow's soft edge under a M star, at the Sun's light | 1.000 | 3.059 | 1.613 stops | 0.5 | FAIL ×3.2 |
| `penumbra-K` | a shadow's soft edge under a K star, at the Sun's light | 1.000 | 1.574 | 0.655 stops | 0.5 | FAIL ×1.3 |
| `penumbra-G` | a shadow's soft edge under a G star, at the Sun's light | 1.000 | 1.000 | 0.000 stops | 0.5 | pass |
| `penumbra-A` | a shadow's soft edge under a A star, at the Sun's light | 1.000 | 0.435 | 1.200 stops | 0.5 | FAIL ×2.4 |
| `penumbra-B` | a shadow's soft edge under a B star, at the Sun's light | 1.000 | 0.115 | 3.117 stops | 0.5 | FAIL ×6.2 |
| `penumbra-near-sun` | a shadow's soft edge four of the Sun's radii out | 1.000 | 26.377 | 4.721 stops | 0.5 | FAIL ×9.4 |

What it says, by group:
- **Colour.** The light on a ship under a generated star (`starSpectrum.js`, a three-band Planck curve taken to the power 0.52) is about half as coloured as a camera balanced to the Sun records: an M dwarf’s is a pale cream, where real life gives the orange of a tungsten lamp on daylight film (0.031 off, five times the line). The drawn disc (`tables.js`) is another colour again: under a K or M star the disc and the light it casts disagree by six to nine times the line. The named Sun (`#fff6eb`) is right for a daylight camera and warm for the camera the generated stars use, where a G star is white: one balance is to be chosen.
- **Distance.** The Sun’s light is whole from its face to 1.2 of Earth’s orbit and floored at 0.38 of home past Jupiter: 9.4 stops too dim four of its radii out, 4.5 too bright at Neptune. The held `claude/sun-square-law` is the fix in waiting.
- **Shade.** A rock’s dark side is 25 stops brighter than starlight alone gives, a hull’s 27: kept on purpose (the owner: “very very dark”), a named stopgap.
- **Soft edges.** A shadow’s edge is the same width under every star and at every distance: real life is three times wider under an M star at the same light, 26 times four of the Sun’s radii out.

**The colour fixed** (same branch): `starSpectrum.js` is now `realStar.js`’s black body at each class’s temperature (one table, `CLASS_KELVIN`), and `starHex` gives the disc the same colour (`near.js`), so the 21 colour cases pass (each 0.000 u′v′, from up to 0.054). An M dwarf’s light on a ship goes from linear 1.18 0.98 0.68 to 1.51 0.91 0.39, its disc from `#ffb56c` to `#ffc885`; the flown sky’s daylight (`skyLook.js`) takes the same light. `colour-sun` (the named Sun, `lighting.js`’s `#fff6eb`, a daylight camera’s reading where the generated G star is white) is left to the ship-light lead.

**A glint of the Sun, and the held square law** (same branch): `starCases.js`’s `glint` group. The map draws a star as a point light, so a polished glint peaks at F0 · E / (4π α²) however near the star is; a real disc caps it (`physics.js`’s `glintPeak`). At home the two agree (0.06 stops); four of the Sun’s radii out, by the square law, the point’s peak is 5.0 stops over the disc’s and about 230,000 in the map’s unit, over what the half-float frame holds (65,504, `universe/post.js`): an Inf, and NaN through the lens’s blur. That is the likely cause of `claude/sun-square-law`’s black hull with white speckles; handed to the ship-light lead (the key’s glint by `discAlpha`, or pre-exposure). Not yet seen on a GPU.
