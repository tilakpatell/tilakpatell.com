# Astra's storm front: anvils, and a squall line a host places

**Astra's storm front: anvils, and a squall line a host places** (2026-12-16, `claude/astra-storm-front`). The air lane's fourth natural event of the air. The split with the snow and weather lane: where and when a front is stays theirs (weather.js and the chart); how it looks in the march is the air's.

- **Anvils** (`src/astra/air.js`'s `airDensity`, under `clouds`). Where the broad cells are strong, the towers reach the tropopause and spread under it.
  - The tropopause is at 1.4 scale heights, 11 km on Earth.
  - The broad cells feed the anvils unevenly, so along a line they merge and part rather than standing as one slab.
  - Each anvil is a wedge of ice: about 2 km deep over its storm, thinning to a ragged edge a few hundred metres deep.
  - Its top is flat at the tropopause, rippled where towers punch it, and overshot in a dome over the strongest (about half a kilometre on Earth).
  - Its density is 0.36 of the weather's, about 7 per km on Earth: an optical depth near 14 at its core.
  - It is ice, so it throws the halos where it is thin.
  - The strongest towers (storm strength over 0.85) no longer round off a third below their top, so they rise into their anvils.
- **A squall line** (`src/astra/squall.js`, tested in `src/astra/tests/squall.mjs`). A host or a shot gives the frame `squall: { along, across, power }`:
  - the compass heading the line runs;
  - its distance to the right of that heading, in km;
  - its strength, 0 to 1.

  Within 25 km either side of that great circle (squall lines' convective bands are 20 to 50 km across), the weather's cover rises by 0.45 and its storm strength by 0.7. So:
  - cloud fills the band;
  - its towers reach the tropopause and spread their anvils;
  - the far cells rain under it (`precip.js` reads the same weather).

  Astra's own polar front and cyclones stay `fronts.js`'s.
- **Shown.** `scripts/lib/cloud-shots.mjs`'s `storm-front-from-above` (a line 60 km ahead from 14 km) and `storm-front-from-below` (from the open tundra 30 km ahead of it), old against new. The shot page passes a view's `squall` to the frame.
  - In software GL from the tundra, the old view is a clear sky with thin cirrus. The new one has the line's lit towers filling the sky ahead, a grey anvil overhead, a dark base, and rain on the horizon under it.
- **The compass.** Astra's body frame is mirrored: `catalog.js`'s frame has determinant −1. So the camera's north (`nav.js`) is east × up in it, not up × east. A line first asked for ahead stood as far behind. `tests/squall.mjs` now turns a heading as `nav.js` does, through a mirrored frame.
- **Cost.** With no line given, the squall line adds one uniform test a weather read. The anvil adds a smoothstep and a few multiplies a cloud sample over 0.92 scale heights, reusing the cirrus's fibre noise, with no new texture read.
