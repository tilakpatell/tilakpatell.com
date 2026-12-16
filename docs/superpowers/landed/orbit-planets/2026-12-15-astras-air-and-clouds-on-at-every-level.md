# Astra's air and clouds on at every level

**Astra's air and clouds on at every level** (2026-12-15, `claude/astra-air-clouds-on`, on #2766, #2806 and #2809). `src/components/expanse/flight/hosted/levels.js` names `air` and `clouds` beside `plants` and `sea-optics` in every level's row, on the owner's word through the orchestrator; `levels.test.js` expects both.

- What a hosted planet gains (measured in `docs/superpowers/evidence/astra-clouds/2026-12-15-the-grey-haze.md`, software GL, the judge's cameras): an overcast deck white with relief where the baseline is a flat sheet, cumulus where the baseline smears wisps, a sky over the desert where the baseline blends every ray to dust, the disc from orbit at chroma 8.1 to 9.1 from 6.6 to 7.1; and what falls, as a lit volume.
- Every level draws the same cloud: the sun taps fall with Astra's quality (6 on Mid, High and Ultra, 3 on Low), the march's steps with its square. A device without half-float targets keeps the baseline march (`src/astra/cloudgate.js`).
- Cost, counted from the code and not timed: about 115 density evaluations a pixel a frame in cloud at Ultra against the baseline's 135. A frame time on a real chip is the desktop run's to say.
- The judge's survey must be run with the same switches (`--elevate plants,sea-optics,air,clouds --frames 24`) to judge what a visitor sees.
