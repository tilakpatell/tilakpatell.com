# Astra's diamond dust: sundogs and the pillar in ice fog

**Astra's diamond dust: sundogs and the pillar in ice fog** (2026-12-16, `claude/astra-diamond-dust`, on `claude/astra-halos`). The air lane's third natural event of the air.

- **`src/astra/halo.js`** (tested in `src/astra/tests/halo.mjs`, the sundogs' curve proved in `proofs/Proofs/AstraHalo.lean`). In deep cold the ground's fog is ice: from −8 °C, all of it by −25 °C (`fog.js`'s `FOG.frost`).
  - Its crystals' shape is the temperature's (Bailey and Hallett 2009): plates from about −10 to −22 °C, columns colder. Columns and half the plates tumble and throw the rings; the other half of the plates fall level (`crystals`).
  - The sundogs: a ray inclined at e to a level plate crosses its 60° prism as a level ray would through Bravais's index, n' = √(n² − sin² e) / cos e. So they stand 21.9° off a sun on the horizon, 23.2° off one 20° up, 27.7° at 40° and 44.9° at 60°, as photographs measure them, and none past 60.75°. Red inside, at the sun's height. They are the 22° ring's light from the plates' sides, gathered from its circle into two spots as high as the plates' wobble.
  - The pillar: the sun reflected off level faces tilted by t stands at elevation 2t − e. A wobble of 2° spreads the subsun at −e into a column 4° high, over the sun only while it is within a few degrees of the horizon. It is as wide as the sun on the horizon, wider as it climbs. Its light is ice's Fresnel reflectance (1.8 % face on, most of the light at a graze) from the top face and through it the bottom one, by the share of the sun the faces take (thickness to radius 0.32, Auer and Veal 1970).
- **`src/astra/air.js`**, the fog block under `clouds`: the fog's first scattering adds the rings for what tumbles and `airPlates` for what falls level, the sun's beam to them as the two-stream passes it. Skipped where the fog has no ice.
- **`src/astra/render.js`**: the frame's `uFogIce` from the forecast's `fog.temp`, or the place's own temperature.
- **Cost.** Nothing where the fog is not ice. In ice fog, about 30 arithmetic operations, two `asin`, two `acos` and six exponentials a fog sample.
- **Seen.** Software GL only. The owner's pictures are the GPU's: `scripts/lib/cloud-shots.mjs`'s `diamond-dust-ground` and `diamond-dust-from-above`, each without and with the dust.
