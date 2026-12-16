# Astra's air: the tables bounce light off the world without its clouds

**Astra's air: the tables bounce light off the world without its clouds** (2026-12-15, `claude/astra-air-surface-albedo`). Under the `air` switch the many-times-scattered table took a ground that returns 0.3 of every colour, a planet's mean with its clouds. Under clear air the ground is far darker, and a third of the veil over land seen from above is the ground's own light scattered back: the table laid a cloud deck's brightness under every clear sky. It is the part of the judge's grey haze that is the air's own.

- `src/astra/airtables.js`: `surfaceAlbedo(o)`, the world's surface by its own shares (open water 0.06, land 0.18, ice 0.6: Pelara, 0.79 sea and 0.117 ice, is 0.145); `airModel` takes it for a generated ocean world. A world that states its albedo, a world with no seas named, a giant and Earth (whose reference sky was traced over 0.3) keep what they had.
- Held to the path tracer (`tests/air-reference.mjs`'s `makeMC`, 60,000 paths a channel, Pelara's air, from 60 km, the sun at 0.9; the numbers are in `tests/air-tables.mjs`): over a ground of 0.1 the tables read 0.84 to 0.95 of the reference looking 26 degrees below level and straight down; over 0.3 they read 0.63 to 0.82. The reference's own blue falls from 0.223 to 0.161 between the two grounds.
- What it moves on Pelara, from the tables (a white level surface under the noon sun is 1; tan ground 0.30, 0.22, 0.12):

| | before (0.3) | after (0.145) |
| --- | --- | --- |
| the air's light from 60 km, 26 degrees below level (graded) | 0.036, 0.091, 0.224 | 0.029, 0.074, 0.195 |
| with the ground through it, red over blue | 0.95 | 1.04 |
| the same, looking straight down | 1.16 | 1.24 |
| from 2 km, 16 degrees below level | 1.56 | 1.71 |
| sky light on level ground (over pi), luminance | 0.090 | 0.078 |
| the zenith sky from the ground | 0.039, 0.069, 0.136 | 0.035, 0.061, 0.122 |

- The sky is about a tenth darker and no bluer or greyer in hue (each channel falls 10 to 12%). No picture has been taken: a table's number, to be seen in the lane's proof shots (`scripts/astra-clouds-shots.mjs`, `ground-horizon` and `above-the-deck-60km`) once #2766 is in.
- Cost: none in a frame; the tables are built once a world, as before.
