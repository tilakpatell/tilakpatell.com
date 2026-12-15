# The seven Astra lanes: where each stopped on 2026-12-15, and exactly what is left

One session took the seven lanes of the morning index (docs/superpowers/evidence/handover/INDEX-2026-12-15.md): ground, cover, clouds, weather, lava, sea and judge. The day's usage ran out twice. This file is the state at 20:00 UTC. It is rewritten by the session that carries on, and deleted when the last lane lands.

**What is on GitHub and what is not.** The session may push one branch (claude/gifted-franklin-klikqf), so each lane lands as one pull request after the last. Work that has not yet had its turn is on local branches in the session's container (lane/ground, lane/sea, lane/cover, lane/judge, lane/lava, lane/clouds) and nowhere else: if that container is gone, the lane starts again from its branch on GitHub named below, with the findings here.

The owner's bar for every lane (said in this session): photoreal at the current AAA standard; phones are no longer used for the worlds, so proof frames are native 3840 × 2160; every level draws Ultra's picture. This machine has no graphics chip. In software GL one Astra ground frame at 640 × 360 takes about four minutes with the machine to itself (2.5 of them the ground program's compile) and a native 4K one about an hour; four lanes drawing at once ran the machine out of memory (16 GB). So: one render at a time, and few 4K frames of the ground.

## Judge (first: it gates the world switch)

- **Landed or in a pull request:** the tools (#2735): the survey, the measures, 60 NASA reference photographs, `--size`, the tested settle wait, and the shimmer measure made right (it had read a stable picture as 13 to 51% shimmer).
- **Left:** the 30-world survey itself. It was running at 512 × 288 with one job when usage ran out; pelara-taiga and three more worlds have shots in the container's lab folder, which is not committed. Resume: `node scripts/astra-judge.mjs --jobs 1 --keep`, then `node scripts/astra-judge-measure.mjs` and `node scripts/astra-judge-sheet.mjs`; write the dated note in docs/superpowers/evidence/astra-judge/ with the ranked list, each fault sent to its lane. Then judge the open fixes: the grey haze with and without `--elevate air,clouds` (pelara-taiga, pelara-forest), black foliage with `--elevate plants` once the cover lane lands, and the shimmer at 2 km layer by layer (none, `relief`, `relief,drainage` at pelara-jungle). One more local commit (the survey starts a world again when its picture is lost) is on lane/judge after #2735's head.
- **The switch (ASTRA_WORLDS) stays off:** the survey is incomplete, and the haze fault is high and unjudged. A lost earlier run found nine of thirty sites with muted colour on Ultra and Low alike (the dwarf ice world, Pelara's glacier, tundra, taiga and grassland the worst): to be confirmed.

## Ground

- **Ready, local (lane/ground), next pull request:** a river table keyed to its ground (plates on after a table was built served another ground's rivers), the network at 512 nodes a face edge (20.3 km on Pelara, from 32.5), a river's true share of each pixel (`channelCover`: a stream near a pixel wide had broken into dots), the relief's lattice phase centred (5.81e-5 of the amplitude against the CPU, from 6.09e-5), both shader checks failing over tolerance, and `--size` and `--no-clouds` on the hosted shooter. Astra's suite passes; its landed entry and four left files are written.
- **Left before it merges:** its proof frames. The queue (the stream network from 120 km at native 4K, old and new, Ultra and Low; the 851 m river at 17.15S 26.9W from 2 km) was killed by the restart with no frame done. One small frame was seen: a river draws as one unbroken line; the ground from 120 km is washed blue by the air (the haze fault, the clouds lane's).
- **Left after it:** the four files beside this one whose names begin astra-rivers and astra-ground: a lake where the flood filled a hollow (a third of reaches cross ground under their own water line), the network built off the frame (7.1 s on the calling thread), the cover rule in Lean (no toolchain here), the waterline, the height cache and the shimmer re-measured.

## Sea

- **Local (lane/sea), not finished:** claude/sky-software-floor merged onto today's main (the sky's cube kept on a software renderer at Low). Uncommitted when usage ran out: a failing-first test in liquidContact.test.js for the shore depth, a pinned-clock option in scripts/flight-sea-shot.mjs, and a pixel-difference tool.
- **Left:** the fault to fix at its cause: in very shallow water the depth read from the 128 m contact chart is wrong (a lost earlier run measured about 1 mm of water read as 5.81 m, a dark seam at the waterline; after a fix 1 cm offshore read 2.5 cm). Then the sheet: open sea and shore at native 4K, Ultra and Low, old and new, noon and dusk, with the per-level pixel differences (the lost run: Ultra identical to old, Low differing by at most 11 of 255 in bright reflections; to be re-measured). Then docs/superpowers/evidence/handover/sea.txt's fault list.

## Cover and plants

- **Local (lane/cover), not finished:** claude/astra-plants merged onto today's main (one conflict, in docs/stack/astra.md). Uncommitted: a shade rule of its own with a test (leaf light in shade), a test of the far canopy cards' scale, a measure of black foliage with a test, and shot, measure and sheet scripts.
- **Left:** finish and measure black foliage on foot at noon (under 0.05% of the frame at luminance 4 or less, Ultra and Low; a lost earlier run saw near-black pixels fall 85 to 98% with the branch's leaf term); the far canopy cards against the true heights; the sheet and docs/superpowers/evidence/astra-plants/README.md; then variety, litter and alien flora (docs/superpowers/evidence/handover/astra-cover.txt, item 5). The `plants` switch stays off by default.

## Clouds

- **Local (lane/clouds), not proved:** claude/astra-clouds-2 merged onto today's main (shadows through the cumulus layer that soften with the cloud's height, a film that keeps a lit cloud's hue, 100 m turrets near, bluer shade), with a new CPU twin of the film and its test (a gold cloud at low sun stays gold: red over blue above 1.25 where the plain curve gives cream). Astra's suite passes.
- **Left:** no frame of this branch has been seen. Shoot the low-sun place first (docs/superpowers/evidence/handover/astra-clouds.txt: s3 -98 36 0.5), measure lit and shaded cloud colour, then the grouped sheet (noon, low sun, looking up, from 2 km, storm). Then bases, shafts, anvils, lightning inside cloud (the three astra-clouds files beside this one).

## Lava

- **Local (lane/lava), not proved:** claude/astra-lava-ground merged onto today's main with no conflict; Astra's suite passes.
- **Left:** the six frames of docs/superpowers/evidence/handover/lava.txt (eye height night and day, 150 m, each at two levels), with the day frame checked to show the flow. A lost earlier run's native 4K frame showed loose rocks nearly black and a hard edge to the glow: both to be fixed with tests before it merges. Then the four lava files beside this one.

## Weather

- **Not started this session.** claude/astra-weather-draw (drawing step 2: precipitation, lightning, the haboob wall; 16 files, never checked) conflicts with today's main in the planet flight's module and weather files, which the open #2698 also changes: merge after #2698 lands, keeping both. Then docs/superpowers/evidence/handover/weather.txt's list from item 1: the five checks, the fog, wall and halo looked at, the pictures, then every world kind, gas giants, and Rick and Morty's worlds in their own style with PBR. <!-- planet flight -->

## Order for the session that carries on

1. Merge #2735 once green. 2. Ground: shoot its frames, write its evidence file, open its pull request. 3. Sea. 4. Cover. 5. Judge's survey and ranked list (it can run under the others, one job). 6. Lava. 7. Clouds. 8. Weather, after #2698.
