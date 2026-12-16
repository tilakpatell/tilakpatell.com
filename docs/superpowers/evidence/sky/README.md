# The map's sky: pitch black, the stars its subject (2026-12-15)

The owner, of a 4K Ultra frame on main: the space background too bright, the band and a grey speckle overwhelming the stars; "twinke it"; nebulae more natural; then "not too overwhelming and not too underwhelming", a sky that looks like space as space simulators draw it.

## The sheets

Taken with `node scripts/sky-views.mjs --quality high --pose far-rim --seen "<settings>"`: one page, the `far-rim` pose held, its camera turned round the Falcon (ahead, left, behind, right, up, down), the HUD hidden, 1280 × 720. Headless Chromium draws in software (SwiftShader), so this is the frame's content, not a real GPU's picture: no 4K, no real precision; the owner's RTX 5090 run (`scripts/desktop/proof.mjs`) is owed. The twinkle does not show in a still.

- `options-toward-band.jpg`: the two views with the band in them (behind, right). Rows top to bottom: main today, then options A, D, E, F and G.
- `options-off-band.jpg`: two views off the band (ahead, left), the same rows.

Each option is sky/seen.js's `{ dim, lit, band, sat }`: `band` the diffuse light's share (the band, the regions' gas, the galaxies) before Astra's decode (about x^2.2, so a share counts about twice over), `sat` the share of its colour the band and gas keep, `dim` the points' cut in magnitudes (lower: more faint stars).

| option | dim | band | sat |
| --- | --- | --- | --- |
| A dark | 4.5 | 0.06 | 0.4 |
| D | 3 | 0.40 | 0.65 |
| E quiet | 2.5 | 0.55 | 0.6 |
| F balanced (the branch's default) | 2 | 0.70 | 0.65 |
| G fuller | 1.5 | 0.85 | 0.7 |

## The numbers

`scripts/sky-exposure.mjs` over each whole frame (ship and bodies included): luma 0 to 255, `black` the share at 3 or under, `diffuse` the median of 8 × 8 blocks' medians (so a star is not counted).

| view | main: median / black / diffuse | F: median / black / diffuse |
| --- | --- | --- |
| behind (into the band) | 30.1 / 0.053 / 29.1 | 17.1 / 0.093 / 17.0 |
| right (along the band) | 21.1 / 0.055 / 20.6 | 11.8 / 0.160 / 11.4 |
| up (off it) | 3.1 / 0.484 / 2.1 | 1.0 / 0.664 / 0.1 |
| down (off it) | 3.8 / 0.476 / 2.9 | 1.0 / 0.662 / 0.8 |

The band's mean saturation goes from 0.25 to 0.17 to 0.19. Main's count of points standing 32 over their floor (10,569 behind) is mostly the band's own grain; F's (4,610) are stars, over a black floor.
