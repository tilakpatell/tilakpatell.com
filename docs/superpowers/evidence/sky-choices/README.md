# Sky choices, and the pick

Branch `claude/universe-sky-emptier` (#2493, the empty sky and the landmarks at their true size merged in, and a
`sky/seen.js` shift not yet committed: every point on the map's sky drawn `dim` magnitudes fainter, the whole sky
`lit` magnitudes fainter when a sunlit thing sets the exposure, the band times `band`). 2026-12-15, software GL
(SwiftShader), 1280 × 720, High, the pace held at its whole picture, the HUD hidden. One shot each.

| file | what |
| --- | --- |
| `A-main-today-4-limb.jpg` | `main` today by Middle-earth (`middleearth-limb`) |
| `B-curve-today.jpg` | the Curve today, its sky away from its sun |
| `C-astra.jpg` | Astra's viewer, its opening view |
| `styles/S1-1-core.jpg`, `-2-away`, `-3-pole` | S1, the eye in a dark ship (`dim` −0.5: a third fewer points than the Curve), from home toward the heart, away from it, and up out of the plane |
| `styles/S1…S6-4-limb.jpg` | the six styles by Middle-earth, the exposure set by the lit planet (`lit` 3; S3 `lit` 5; S2 `dim` −2.5, `band` 2.5; S6 `dim` −1.25, the Curve's amount) |

Points standing 16 of 255 above their floor in a 400 × 300 square of empty sky (about 268 square degrees at the
map's 34° lens): the Curve 42 to 59; `main` today 50 to 58; this branch at `dim` −1.25 44 to 50, −0.5 30 to 39, 0
22 to 28.

Still to come: A, D, E, F and G from one home camera, and S1 to S6 from all four angles (S4 by a region's gas, S5
between the galaxies). The first home shots were taken with a camera that had not moved and were dropped.

## The pick: B, and the map and the galaxy made like it (2026-12-15, later)

The owner: “B and C and S1 look better than A for sure”; shown B beside an emptier map, “Left for sure”, “Left looks
more high def as well”; then “both should be similar, and the same with the Star Wars galaxy”. So the Curve's sky (B)
is left as it is, the map's takes B's count (`sky/seen.js`'s `SEEN`: `dim` 1.4, `band` 0.6) and the galaxy's its
floor (`galaxy/scene.js`'s `GALAXY_DEEP`, 2). The three, each from an open-space camera with nothing lit in frame:
`B-curve-today.jpg`; `map-after.jpg`, the map from home looking away from the galaxy's heart (the home system's far
bodies and the Maw in it); `galaxy-before.jpg` and `galaxy-after.jpg`, over Endor, across from the sun and the moon.

Measured with `scripts/sky-measure.mjs`, two 400 × 300 squares of empty sky each:

| | points over 32 | FWHM, px (median) | floor |
| --- | --- | --- | --- |
| B, the Curve | 34, 39 | 1.72, 1.76 | 1 |
| the map on `main` (an earlier home shot, another camera) | 65, 58 | 2.31, 2.23 | 0.9 |
| the map after (`dim` 1.4) | 41, 28 | 1.51, 1.50 | 0 |
| the map at `dim` 0.75, 2.25, 3 | 53 to 69, 12 to 18, 6 to 8 | | |
| the galaxy before | 40, 53 | 2.04, 1.94 | 11.9, 12.9 |
| the galaxy, `GALAXY_DEEP` 1.5 | 45, 66 | 2.10, 1.99 | 2.9, 2.1 |
| the galaxy after (2) | 36, 48 | 2.08, 1.99 | 1.2 |

Points over 16 count the band's own grain and the galaxy's faint scatter of stars too: B 42 and 59, the map 103 and
71, the galaxy after 218 and 258. Still open: that faint scatter in the galaxy, and its stars a third of a pixel
wider than B's. The Curve was halved for one picture and put back. No real space photograph is set beside it here.
