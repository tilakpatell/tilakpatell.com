# Astra's haze is the measured aerosol: the horizon without a line

**Astra's haze is the measured aerosol: the horizon without a line** (2026-12-16, `claude/astra-haze`). The air lane's first step on the horizon ([the decision](../../../decisions/2026-12-16-a-planets-haze-is-the-measured-aerosol.md)).

- **The fault, measured.** A software frame from 60 m at dawn (Pelara, the forest site, the sun 3° up toward the camera). The sky's last row read 102 to 107 and the first row of ground 46, a step of 55 % in one row. The farthest ground was the darkest, the opposite of aerial perspective. The cause was the air's aerosol: 0.016, a South Pole's, on every world, so the land 28 km off kept most of its contrast.
- **`src/astra/aerosol.js`** (tested in `src/astra/tests/aerosol.mjs`):
  - the column is 0.03 + 0.6 × haze, 0.12 on an Earth-like world (MACv2);
  - over snow it is three fifths cleaner, and in damp air it grows up to 1.7 times;
  - its spectrum has an Ångström exponent of 1 over Astra's 680, 550 and 440 nm channels.
  - The visibility it gives: a clear day 45 km, polar air 90 km, a humid forest about 25 km, a calm desert 26 km and blowing dust 14 km.
- **The same column everywhere.**
  - `airtables.js`'s model takes it, with the spectrum, `mieTint`.
  - The march's `airMie` takes it under `air`, with `airHazeTint` for the background's share; dust and rain stay grey.
  - The path tracer (`tests/air-reference.mjs`) and its reference (`tests/air-reference.json`, re-traced) take it too.
  - So do the flight's `aerial.js`, `astraAir.js` and `skyLook.js` (held by `aerial.test.js`) and the galaxy's orbit shell `astraShell.js` (held by `astraOrbit.test.js`; `bodies.fixture.json`'s four generated cases were made again, their fragment alone changed).
  - With the switch off, the baseline text stands.
- **Tests restated, not loosened.**
  - Noon overhead stays within 6 % of the old picture, and is 1.019 of it. Toward the horizon it is 1.15 to 1.27 times as bright, and as blue or bluer.
  - The noon sky light is more than twice as blue as red: 2.27, from 3.58.
  - A clear day sees 30 to 60 km, where the old test said past 100 km.
  - The flight's closed-form air keeps over half of a hill 5 km off, as Koschmieder's 0.58 for 36 km says.
- **Found by it.** In the measured haze, light scattered more than once is most of the low sky: 2.5 times the single at noon near the horizon, and 20 times at sunset looking away. The tables' higher orders give 55 to 85 % of it there. Neither their quadrature nor delta-scaling is the cause.
  - `tests/air-tables.mjs` holds the measured worsts, so a loss fails: at noon and on the limb within 1.3 and 1.15, a low sun near the horizon within 1.9, below it 2.6.
  - The fix to try is `docs/superpowers/left/orbit-planets/astra-air-tables-higher-orders-in-measured-haze.md`.
  - The looking-down references were re-traced on the measured air (the test's own tracer, 60,000 paths a channel).
- **Shown.** The owner's pictures are the GPU's: `scripts/lib/cloud-shots.mjs`'s horizon and low-sun views, and two of desert dust on the dune sea (`desert-dust-ground`, `desert-dust-from-9km`): the dust in the march beside the measured haze, yellow-brown far off under a blue zenith, a layer near 1.6 km deep seen from above.
