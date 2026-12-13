# No two generated planets alike, round 10: a sea’s shore

Lane P1’s tenth round, 2026-12-13 ([the design](../../../specs/2026-12-13-planets-unique-round-10-design.md)). Every picture is headless software GL’s (SwiftShader), so its timings are relative only. Every count here is exact.

## The pictures

The before is `main` at `c22572955`, with its `ground.js`, `water.js` and `module.js` in place (the flight lit by its own sky, landed the same day, in both). The shore shots come from `node scripts/flight-shore-shot.mjs <world>@<lat>,<lon>@<name>` (new): the ship comes down at the spot, finds the nearest shore round it in the flight’s own ground, and hovers there, at mid, the page’s clock pinned (`FREEZE`) so before and after meet the same weather. Its `here` view hovers over the spot itself. The far sea comes from `QUALITY=mid FREEZE=… node scripts/flight-sky-shot.mjs <world>@<lat>,<lon> --views north`, 250 m up, as round nine’s did.

| | picture |
| --- | --- |
| a beach and a cliff at mid, before (left) and after (right) | [shore-mid.jpg](shore-mid.jpg) |
| low along a beach, and a cliff from the sea, before and after | [low-mid.jpg](low-mid.jpg) |
| the whitecaps 250 m up, before and after | [whitecaps-mid.jpg](whitecaps-mid.jpg) |
| the open sea beside the beach, main (left) and this branch (right), the same view and clock, the patch and the sea beside it boxed and measured | [open-sea-mid.jpg](open-sea-mid.jpg) |
| two shallow banks far from any coast: before, the first version, and after | [banks-mid.jpg](banks-mid.jpg) |
| the lace’s reach along a beach seen from 108 m up (`VIEWS=far`): a step at 600 m (before) and faded from 480 to 600 m (after), the two distances dotted at sea level | [lace-ring-mid.jpg](lace-ring-mid.jpg) |
| the same, where the beach crosses the rings, cropped and doubled | [lace-ring-close.jpg](lace-ring-close.jpg) |
| the beach on an emulated tablet (1024 × 768, touch, mid), after: as before | [tablet-mid.jpg](tablet-mid.jpg) |

**The two shores:**
- **A beach on Sturkskudro** (`e:2,3:7:0@35.5493,-150.3435`): open sea, chop 0.72. Before, the sea cut the sand in a hard line. After, a wide band of foam runs up the sand in lace, with a bright rim where the run-up stops, breathing in and out.
- **A cliff on Trorbrer** (`e:2,3:6:0@9.2775,140.3448`): glassy sea, chop 0.18, under a hill 30 m high. After, a thin lapping line at its foot, the band narrow by the slope.

**What it took to get there:**
- **Contours inland.** The first band was a height alone, and it painted lines of foam across flat ground a metre over the sea, far from it. The band is now cut by its height against the slope (`RUN`), so a flat plain wears none. A dry hollow just over the level near a coast can still wear a fleck.
- **Under the water, the same.** The band reached a metre under the level with no such cut, so a flat seabed a hand under the surface, far from any shore, could foam and show through the water. Its depth now counts three times over in the same cut (`UNDER`). The banks (Sturkskudro `e:2,3:7:0@52.9853,-103.3847`, 0.19 m under the surface; Vurkki `e:3,3:12:2@68.7442,-166.9669`, 0.75 m), with nothing over the level within 800 m, show no foam in any of the three builds.
- **The lighter patch on the open sea** in the first round’s picture, left of the beach, is not the band’s. It is in `main`’s own picture of that view: patch against the sea beside it, (49, 104, 141) against (43, 95, 128). It is there after the fix as well, (47, 103, 141) against (43, 95, 128). It is gone in the first version’s run, (43, 94, 127) against (43, 95, 128). It comes and goes with which ground leaves are in when the shot is taken: a coarse leaf’s shallow seabed seen through the clear water. It is noted in the hand-off.
- **Paper whitecaps.** Seen low over the sea, the round-nine whitecaps were flat white shapes, like paper. Where one breaks it is now torn by a third, finer reading of the crests, close by only: further out, a tear is finer than a pixel and only faded them, so there they stay whole, fewer and in larger clumps (the coordinator’s ask).
- **Jumps** (the flying lane’s review). The lace and the tear were read at scales that turned the origin’s kilometre and the sheet’s snap into a fraction of a tile, and the drift wrapped at one tile; and the shore read the texture mirrored in z against the sea. Every reading is now whole tiles at a rebase, a snap and a wrap, and the shore reads (x, −z) as the sea does (tested).

## The frame

Three runs each, before and after alternated, the clock pinned; the mean of 180 frames at mid and 60 at high (a high frame takes two seconds in software), and the median of the three runs’ mean, median and worst. A draw call moves by one or two between runs either way.

**Mid**, the final build:

| view | draws / triangles | mean (ms) | per pair | median | worst |
| --- | --- | --- | --- | --- | --- |
| the beach, from the land (`out`) | 80 / 1,310,607 | 202.1 → 180.4 | +5.1, −10.7, −1.4 % | 267 → 267 | 533 → 417 |
| the cliff, along it (`along`) | 107–108 / 1,069,840 | 176.6 → 167.5 | +1.0, −5.2, −1.3 % | 250 → 250 | 450 → 400 |

The machine sped up across these runs, which flatters the afters, so read them as no cost seen. Against the earlier base, three pairs each: the beach 175.7 → 180.5 ms (+2.7 %), the cliff 170.0 → 166.8, the same draws and triangles. The very first version read the waves with the sea’s anisotropy everywhere on the ground: +7 % on the beach and +8.5 % on the cliff (176.8 → 189.1 and 165.5 → 179.5 ms).

**Low** and a touch screen: the shore is off, the ground’s and the sea’s materials the same text and key as before (tested), so there is nothing to time.

**High**, the final build:

| view | draws / triangles | mean (ms) | per pair | worst |
| --- | --- | --- | --- | --- |
| the beach | 86 / 1,688,403 | 2,734.3 → 2,831 | +2.5, +0.2 % | 3,117 → 3,217 |
| the cliff | 106–108 / 1,549,547–1,558,811 | 1,953.8 → 2,039.9 | +1.6, +5.5, +0.4 % | 2,300 → 2,350 |

The beach’s first after came in at 79 calls and 1,638,169 triangles, the flight’s ladder having shed some of the frame, so it is left out. An earlier set at high put the beach at +8.8 %. In it, every run of 87 calls, before or after, was some 7 % slower than one of 86, and two of the afters had 87. A split test on the beach at high, two runs each, couldn’t place the cost inside a 6 % spread between runs of one build. Mean (ms) and draw calls, first run then second: neither (main) 2,860.2 (86) and 3,107.9 (87); the band alone 2,836.0 (86) and 3,179.9 (87); the whitecap tune alone 2,834.6 (86) and 3,020.7 (87); both 2,965.4 (86) and 3,170.1 (86). So the band was made cheaper anyway: its lace is read only within 600 m, faded into the crests from 480 m (a step there showed as a ring round the camera, crossing a long beach: the coordinator’s review), and neither reading is taken where the slope’s cut keeps none of it. The fade costs nothing measurable: the beach at high, step against fade, 2,711.8 → 2,709.1 ms, 86 calls both.

**Draws and triangles at mid** (`FREEZE=1797163200000 QUALITY=mid node scripts/flight-sky-shot.mjs e:2,3:7:0@36.1494,-147.4298 --views north`, 250 m up, before and after alternated): 96 / 1,370,915 before and 96 / 1,370,915 after in the first pair, the same. The second pair gave 96 / 1,370,915 before and 96 / 1,369,943 after, and the first set 96 / 1,369,943 before and 97 / 1,373,219 after. The count moves between runs of one build either way (the streaming ground’s leaves), and the shore’s view holds 80 / 1,310,607 in every run, before and after.

**The tablet** (1024 × 768, touch), three runs each, the band forced on for the after: the same build’s mean varied from 228 to 268 ms on the beach and from 146 to 221 on the cliff, so software GL can’t see a 5 % cost there. The cliff’s worst frame rose from 300 to 317 ms (+6 %), past the plan’s 5 %. So the shore stays off on a touch screen, as the waves do, and the tablet’s picture is as before.

**Unit tests** (`expanse/flight/shore.test.js`, new; `water.test.js`):
- **Chained:** the band comes after the ground look’s splices, every one of the look’s markers still there, its anchor checked. It comes before the sun’s own shade on the strong tiers, every line of each kept, key `<look>|shore|flightShade:horizon`.
- **Keyed:** the look’s own key with `|shore`, one for every chop, its own for every look.
- **Reach:** it rises with the chop.
- **Placed:** its level is in render space; it reads the texel the sea reads; its lace and the whitecaps move by whole tiles at a rebase, a snap and a wrap.
- **Underwater:** no foam on a flat seabed under the water or a flat plain over it, with the shader cut by the same rule.
- **Left alone:** the fifty’s ground, the low tier, a touch screen, lava, a swamp, a sea without a chop and a plane ground are the look’s exactly, the same text and key.

**Corrected in round eleven.** The lighter patch on the open sea was not a seabed: it was a hole in the ground, a square no leaf had drawn yet after the shot’s jump, the sky showing through the clear sea ([round eleven](../round-11/README.md)).
