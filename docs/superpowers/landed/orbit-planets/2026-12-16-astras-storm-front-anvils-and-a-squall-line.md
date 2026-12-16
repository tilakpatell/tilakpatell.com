# Astra's storm front: anvils, and a squall line a host places

**Astra's storm front: anvils, and a squall line a host places** (2026-12-16, `claude/astra-storm-front`). The air lane's fourth natural event of the air. The split with the snow and weather lane: where and when a front is stays theirs (weather.js and the chart); how it looks in the march is the air's.

- **Anvils** (`src/astra/air.js`'s `airDensity`, under `clouds`). Where the broad cells are strong, the towers reach the tropopause and spread under it.
  - The tropopause is at 1.4 scale heights, 11 km on Earth.
  - The anvil is a flat-topped sheet of ice from about 1.13 to 1.4 scale heights, as wide as the broad storm and far wider than the towers.
  - Its edges are drawn out along the cirrus band's fibres, the high wind's.
  - Over the strongest towers the top overshoots in a dome, about half a kilometre on Earth.
  - Its density is 0.36 of the weather's, about 7 per km on Earth: an optical depth near 14 through 2 km at its core, thinning to its edge.
  - It is ice, so it throws the halos where it is thin.
- **A squall line** (`src/astra/squall.js`, tested in `src/astra/tests/squall.mjs`). A host or a shot gives the frame `squall: { along, across, power }`:
  - the compass heading the line runs;
  - its distance to the right of that heading, in km;
  - its strength, 0 to 1.

  Within 25 km either side of that great circle (squall lines' convective bands are 20 to 50 km across), the weather's cover rises by 0.45 and its storm strength by 0.7. So:
  - cloud fills the band;
  - its towers reach the tropopause and spread their anvils;
  - the far cells rain under it (`precip.js` reads the same weather).

  Astra's own polar front and cyclones stay `fronts.js`'s.
- **Shown.** `scripts/lib/cloud-shots.mjs`'s `storm-front-from-above` (a line 60 km ahead from 14 km) and `storm-front-from-below` (from the ground 30 km ahead of it), old against new. The shot page passes a view's `squall` to the frame.
- **Cost.** With no line given, the squall line adds one uniform test a weather read. The anvil adds a smoothstep and a few multiplies a cloud sample over 0.92 scale heights, reusing the cirrus's fibre noise, with no new texture read.
