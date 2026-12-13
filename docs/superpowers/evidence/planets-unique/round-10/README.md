# No two generated planets alike, round 10: a sea’s shore

Lane P1’s tenth round, 2026-12-13 ([the design](../../../specs/2026-12-13-planets-unique-round-10-design.md)). Every picture is headless software GL’s (SwiftShader), so its timings are relative only. Every count here is exact.

## The pictures

The before is `main` at `84db6ac93`, with its `ground.js`, `water.js` and `module.js` in place. The shore shots come from `node scripts/flight-shore-shot.mjs <world>@<lat>,<lon>@<name>` (new): the ship comes down at the spot, finds the nearest shore round it in the flight’s own ground, and hovers there, at mid, the page’s clock pinned (`FREEZE`) so before and after meet the same weather. The far sea comes from `QUALITY=mid node scripts/flight-sky-shot.mjs <world>@<lat>,<lon> --views north`, 250 m up, as round nine’s did.

| | picture |
| --- | --- |
| a beach and a cliff at mid, before (left) and after (right) | [shore-mid.jpg](shore-mid.jpg) |
| low along a beach, and a cliff from the sea, before and after | [low-mid.jpg](low-mid.jpg) |
| the whitecaps 250 m up, before and after | [whitecaps-mid.jpg](whitecaps-mid.jpg) |
| the beach on an emulated tablet (1024 × 768, touch, mid), after: as before | [tablet-mid.jpg](tablet-mid.jpg) |

**The two shores:**
- **A beach on Sturkskudro** (`e:2,3:7:0@35.5493,-150.3435`): open sea, chop 0.72. Before, the sea cut the sand in a hard line. After, a wide band of foam runs up the sand in lace, with a bright rim where the run-up stops, breathing in and out.
- **A cliff on Trorbrer** (`e:2,3:6:0@9.2775,140.3448`): glassy sea, chop 0.18, under a hill 30 m high. After, a thin lapping line at its foot, the band narrow by the slope.

**What it took to get there:**
- **Contours inland.** The first band was a height alone, and it painted lines of foam across flat ground a metre over the sea, far from it. The band is now cut by its height against the slope (`RUN`), so a flat plain wears none. A dry hollow just over the level near a coast can still wear a fleck.
- **Paper whitecaps.** Seen low over the sea, the round-nine whitecaps were flat white shapes, like paper. Where one breaks it is now torn by a third, finer reading of the crests, close by only: further out, a tear is finer than a pixel and only faded them, so there they stay whole, fewer and in larger clumps (the coordinator’s ask).

## The frame

**Mid**, three runs each, before and after alternated, the clock pinned, the mean of 180 frames, and the median of the three runs’ median and worst. The same draws and triangles on every pair; a draw call moves by one between runs either way.

| view | draws / triangles | mean (ms) | median | worst |
| --- | --- | --- | --- | --- |
| the beach, from the land (`out`) | 80 / 1,310,607 | 175.7 → 180.5 (+2.7 %) | 267 → 267 | 417 → 417 |
| the cliff, along it (`along`) | 107 / 1,069,280 | 170.0 → 166.8 | 250 → 250 | 400 → 383 |
| the cliff, from the sea (`in`), two pairs | 97 / 1,049,104 | 271.9 → 274.3, 294.9 → 255.2 | 300 → 300 | 433, 350 → 350, 333 |

The first version read the waves with the sea’s anisotropy, everywhere on the ground. It measured +7 % on the beach and +8.5 % on the cliff (mean 176.8 → 189.1 and 165.5 → 179.5 ms). Reading them only within the band’s reach, at a plain mip level, brought it to the table’s.

**The tablet** (1024 × 768, touch), three runs each, the band forced on for the after: the same build’s mean varied from 228 to 268 ms on the beach and from 146 to 221 on the cliff, so software GL can’t see a 5 % cost there. The cliff’s worst frame rose from 300 to 317 ms (+6 %), past the plan’s 5 %. So the shore stays off on a touch screen, as the waves do, and the tablet’s picture is as before.

**Unit tests** (`expanse/flight/shore.test.js`, new): the band is chained after the ground look’s splices, every one of the look’s markers still there, its anchor checked; its key is the look’s own with `|shore`, one for every chop and its own for every look; its reach rises with the chop; its level is in render space and its lace is fixed to the planet across a rebase of 50 km to 1,250 km; the fifty’s ground, the low tier, a touch screen, lava, a swamp, a sea without a chop and a plane ground are the look’s exactly, the same text and key.
