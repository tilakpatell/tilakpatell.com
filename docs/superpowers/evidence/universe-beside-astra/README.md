# The universe map beside Astra, on the film

The map on `main` at `75c465b2` (the film curve and fixed exposure in, #2458; the night side, #2480, not yet) beside the vendored Astra viewer, for the owner’s “The sky still does not look like astra” and “Astras background looks so much better in the pictures” (2026-12-14).

## How they were made

2026-12-14, in a container with no graphics chip (SwiftShader), 1280 × 720.

- The map: `node scripts/universe-check.mjs --url <a dev server> --quality high --level 0 --poses overview,station,middleearth-limb,heartward --frames 3`.
- Astra: `/astra/explorer/index.html` on the same server, its opening view (Pelara, a generated ocean world), its controls hidden with H. The viewer takes no address, and its star and its Explore view were not reached by a script’s clicks, so there is one Astra picture: it stands beside the planet for the planet, and its background beside the sky.

## The pictures

| the file | what it is |
| --- | --- |
| `planet-astra.jpg` | Astra: a generated world and the sky behind it |
| `middleearth-limb-universe.jpg` | the map: a hand-made world across its terminator |
| `heartward-universe.jpg` | the map: the sky toward the galaxy’s heart |
| `overview-universe.jpg` | the map: the home system from above |
| `station-universe.jpg` | the map: a home station against the sun |

## What differs, by the picture

- **The sky’s level and colour.** A 300 px square of sky with no body in it, mean r/g/b of 255 (corrected 2026-12-15: the first figures here were the means of whole pictures; [the squares](../universe-empty-sky/README.md)): Astra’s dark sky 10/9/9 to 17/15/15 and its band 34/29/28, neutral; the map beside a world 97/63/68, and toward the heart 106/74/109: several times as bright, and magenta. The gas of a region is what colours the frame, not the stars.
- **The stars.** Astra’s are a fine dust of points, most at the edge of sight, on a band of faint light with dark lanes. The map’s bright stars are discs several pixels across with a halo; toward the heart they are white blobs.
- **The planet.** Astra’s: a thin blue limb a pixel or two wide, cloud in layers with a cyclone and its own shadow, a terminator that falls to black. The map’s: a wide violet rim, cloud as flat white shapes, a sun’s glint as a white star on the sea, a night half still lit (until #2480), a marker drawn in the picture (the Ring).
- **What is the same now.** The tone: both are mapped through a film curve at one exposure, so a lit face and a sun sit at like levels.

## Whose each is

The sky’s gas, the band and the stars are the stars’ and the real galaxy’s lanes’. The night half is #2480. The rim’s width and colour and the cloud are this lane’s air’s shell and the planet surfaces lane’s. The markers in the picture are the owner’s to rule on.
