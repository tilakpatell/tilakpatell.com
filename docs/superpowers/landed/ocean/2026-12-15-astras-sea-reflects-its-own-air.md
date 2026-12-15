# Astra's sea reflects its own air

**Astra's sea reflects its own air** (2026-12-15, `claude/astra-sea-colour`, behind the `sea-optics` elevation). `src/astra/ocean.js`'s `oceanColor` built the reflected sky from the air's column times a fixed blue tint, `(1-exp(-uRay·path))·(.48,.60,.91)`. That counts the blue twice. On a clear sky it reflects chroma 40 to 50 with a violet cast (Lab a +4 to +12). Under an overcast sky it leaves the sea cobalt where the sky above is a pale grey. With `sea-optics` on, the colour comes from the same air that lights the ground: `terrain.js`'s `skyDiffuse` term, `.023+.39·(1-exp(-uRay·path))`, at the reflected ray's own path, so it whitens toward the horizon. The old tint's luminance is kept, so only the colour changes. Clouds still mix over it as before. With the elevation off, the shader text is the baseline's, as `tests/elevate-baseline.mjs` requires. `tests/swell.mjs` holds the sea to the ground's air.

**Measured** with the judge's own cameras (`scripts/astra-judge.mjs --only pelara-ocean`, then again with `--elevate sea-optics`, 512 × 288, software GL). These are numbers, not the picture proof: the Ultra 3,840 px pictures are the desktop's to take. Mean Lab over the frame's sea (rows 170 to 288):

| view | before: chroma, a, b | sea-optics: chroma, a, b |
| --- | --- | --- |
| a person on the shore, noon | 29.2, +3.3, −28.9 | 17.8, −2.3, −17.6 |
| a person on the shore, dusk | 22.6, +5.6, −21.8 | 11.1, +0.1, −11.1 |
| low flight (2 km), noon | 22.6, −1.0, −22.4 | 20.4, −2.4, −20.1 |
| 60 km, noon | 3.2 | 3.2 (under cloud) |

For scale, the judge's photographs of the open sea from 60 km to orbit measure chroma 11 to 20 and a −0.4 to −5.7 over the water alone (`iss067e033271`, `iss028e009979`).

**What the judge's ocean faults were.** The judge faulted superearth-ocean (u1:mw:36:4) at noon for colour: 0.28× the photographs' chroma at 2 km, and 2.5× with b −24.6 at 60 km. Neither is the sea's shading. Painting the reflected sky a ×40 green there changed no pixel at 60 km and very little on the shore. The 2 km frame is uniform rain-grey: the world's noon weather at that spot hides the surface, so those faults belong to the air and the weather (the clouds-and-weather lane). For the same reason, the sea's horizon is not the grey haze's cause on that world.

**Cost.** One `exp`, two dot products and a divide a pixel, on water only. Nothing measurable in software GL (the frame times matched within noise). Not yet timed on a graphics chip.
