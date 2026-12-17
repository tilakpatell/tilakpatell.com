# Astra: what one session left across the lanes on 2026-12-15

A session whose area was never named took all seven lanes of the morning index before it saw that each has a session of its own under the day's orchestrator. It stopped everything that doubled a lane. This file is what it holds that a lane may want; each lane's own state is in its own pull request and files, not here.

**Landed.** #2735: the judge's tools made right (`scripts/lib/judge-run.mjs`: `--size`, the tested settle wait, the lanes and the verdict; `scripts/lib/photoreal.mjs`: shimmer aligned to an eighth of a pixel, detail under two levels not counted, `shimmerExcess`). The earlier shimmer numbers at 2 km (83, 69 and 55%) were mostly the measure's own error: a perfectly stable picture read 13 to 51%. The judge lane's survey (#2712) changes the same scripts and has to merge them.

**Open.** #2745: the rivers under `drainage` (a table per ground, 512 nodes a face edge, a river's true share of a pixel, the relief's phase centred, the shader checks failing over tolerance). Its own left files are beside this one (the names beginning astra-rivers and astra-ground).

**Dropped, never pushed** (merges of the lanes' older branches onto the day's main, each now done by its lane): lava, clouds, plants, the sea's sky floor. Findings from them, each unproved until its lane measures it:

- **Clouds.** The hue-keeping film of the clouds pass keeps a gold cloud gold (scene light 2.6 : 1.7 : 1 at three times the exposure displays red over blue above 1.25, where the curve channel by channel gives cream), and the sun's disc no longer burns to pure white with it: 900 : 820 : 700 displays 1 : 0.99 : 0.95. A CPU twin of the film with a test of both would hold it.
- **The sea, in the site's own flight.** <!-- planet flight --> The depth read from the 128 m contact chart is wrong in very shallow water: an earlier run measured about 1 mm of water read as 5.81 m, which draws a dark seam at the waterline; after a fix a point 1 cm offshore read 2.5 cm, the rest being the chart's precision. That run's code was lost and the fix was not remade.
- **Rendering here.** With no graphics chip, one Astra ground frame at 640 × 360 takes about four minutes (2.5 of them the ground program's compile) and a native 3840 × 2160 one 38 minutes with the machine to itself; four lanes drawing at once ran a 16 GB machine out of memory. One render at a time.
