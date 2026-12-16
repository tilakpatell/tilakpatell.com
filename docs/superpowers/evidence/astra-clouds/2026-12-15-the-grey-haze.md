# The judge's grey haze, measured: what it is, before and after

Taken 2026-12-15 on `claude/astra-haze-chroma` (#2766) with the judge's own survey (`scripts/astra-judge.mjs`, its cameras and its measure, `scripts/lib/photoreal.mjs`'s `colour`: mean Lab chroma over the frame), software GL (SwiftShader), 512 x 288, Ultra, noon, Pelara (`u1:mw:0:2`). A diagnostic size: a measurement, never a proof frame. Software GL cannot show a frame time, and at this size it cannot show a cloud's edge or its near detail: those are for the owner's GPU (`scripts/astra-clouds-shots.mjs`).

## What the frames are

The judge's fault read "washed-out grey haze: chroma at 60 km and 2 km is 0.11 to 0.35 of the photographs'". At the survey's noon the tundra, taiga (and by the same numbers the glacier) sites are under an overcast deck. The 60 km camera looks down on cloud top; the 2 km camera is inside the deck. Neither frame shows the ground, and the photographs they were held against are of clear ground.

## Chroma, the frame's mean

| site | camera | main (every switch off) | `air` alone | `air,clouds` as merged (#2641) | `air,clouds`, this change | the judge's photographs |
| --- | --- | --- | --- | --- | --- | --- |
| tundra | 60 km | 1.18 | 1.29 | 8.44 | 1.93 | 8.4 (clear ground) |
| taiga | 60 km | 2.16 | 2.19 | 10.00 | 3.35 | 12.0 (clear ground) |
| tundra | 2 km | 0.93 | 1.42 | 6.44 | 1.46 | 8.4 |
| taiga | 2 km | 3.56 | 3.42 | 6.01 | 2.61 | 12.0 |
| forest | 60 km | 4.25 | | | 5.62 | 12.0 |
| savanna | 60 km | 18.00 | | | 14.73 | 8.6 |
| desert | 60 km | 15.64 | | | 20.32 | |
| forest | 2 km | 8.83 | | | 7.69 | |
| savanna | 2 km | 7.66 | | | 8.42 | |
| desert | 2 km | 16.76 | | | 11.69 | |
| forest | orbit | 6.61 | | | 8.83 | 12.0 |
| savanna | orbit | 7.08 | | | 8.14 | 12.0 |
| desert | orbit | 6.79 | | | 9.07 | 19.7 |

- **`air,clouds` as merged passed the judge's number for a wrong reason.** The deck's sunlit top was dim lavender: Lab L 62.8, b -8.4 (tundra) and L 60.4, b -9.9 (taiga), with snow through the gaps brighter than the cloud. Four octaves of scattering returned under a fifth of what a white surface does. With the two streams the same frames are L 73.7, b -0.6 and L 71.4, b -1.8: white cloud with grey-blue relief.
- **Photographs of decks from above** (NASA's image library, public domain, by id): `sl3-121-2371` (Skylab, near nadir, a closed stratocumulus deck) chroma 3.4, L 81; `as07-05-1644` (Apollo 7, a deck) 5.3; `iss034e016601` (a deck to the limb, a low sun) 7.5; `iss036e039811` (a broken deck over the sea) 9.3. A deck is a low-chroma subject: 1.9 and 3.4 are of its kind, 8.4 and 12.0 are not.
- **`clouds` needs 16 frames to fill.** The pass marches one pixel in sixteen a frame; the survey's default of 3 frames leaves it blocky. Every `clouds` number here is at `--frames 24`.
- **Orbit.** Pelara's disc from orbit goes from 6.6 to 7.1 on main to 8.1 to 9.1 with the switches (the photographs' 12.0; the judge's floor is 0.60 of that, 7.2): the three orbit faults it routed to this lane clear.
- **The desert at 2 km.** Main blends every ray, the sky too, toward a dust colour (chroma 16.8, b +16.3: one warm sheet, no horizon). With `air` the dust is aerosol in the march: a blue sky over the horizon, the ground to it (chroma 11.7, b +6.0).

## The clear air, from above

Over the savanna, the forest and the desert the land at 60 km is a mauve grey on main and with the switches alike (savanna, a patch of land: 117 119 130 of 255). In numbers, from the tables (`buildAirTables` on Pelara's air: molecular column 0.052, 0.122, 0.296; the camera 60 km up looking 26 degrees below level, the sun at 0.9; in Astra's units, a white level surface under the noon sun is 1):

| | red | green | blue |
| --- | --- | --- | --- |
| the air's own light, graded (`AIR_GRADE`) | 0.036 | 0.091 | 0.224 |
| tan ground (0.30, 0.22, 0.12) through it | 0.224 | 0.138 | 0.049 |
| together | 0.261 | 0.228 | 0.273 |

The two are near complements, so they sum to grey: that is the "grey haze" where the sky is clear. Three things are in it, none changed here (each is a line under `docs/superpowers/left/orbit-planets/`):

1. **The camera.** The judge's 60 km camera looks 26 degrees below level, through 2.3 air masses; its photographs of ground from above are long-lens frames looking straight down from the station, through one. Looking straight down the same air and ground give 0.268, 0.224, 0.230.
2. **The ground the tables bounce light off.** The many-times-scattered table assumes a ground that returns 0.3 of every colour (a planet's mean with its clouds). Against the path tracer (`src/astra/tests/air-reference.mjs`, 60,000 paths a channel) the tables read 0.73, 0.78, 0.82 of the reference from 60 km at that albedo, and 0.52 to 0.58 from 2 km: looking down they are under, not over. But the reference itself moves from 0.223 to 0.161 in blue when the ground returns 0.1 instead of 0.3: over real land, which returns little blue, the air's blue is a quarter less than the tables hold.
3. **The grade.** `AIR_GRADE` (0.82, 1, 1.22) is on all scattered light, to keep the noon sky's blue; it is also on the veil over the ground.

## Seen and not this lane's

- Trees draw through cloud at 2 km (dark crowns over white cloud), on main and with the switches: the ground cover's depth into the air.
- The forest site's land at 60 km is tan, not green, on main and with the switches.

## Commands

```
node scripts/astra-judge.mjs --jobs 2 --only pelara-tundra,pelara-taiga --shots ultra-high-noon,ultra-low-noon --out lab/astra-judge/haze-none
node scripts/astra-judge.mjs ... --elevate air --out lab/astra-judge/haze-aironly
node scripts/astra-judge.mjs ... --elevate air,clouds --frames 24 --out lab/astra-judge/haze-new1
node scripts/astra-judge.mjs --jobs 3 --only pelara-savanna,pelara-forest,pelara-desert --shots ultra-orbit-noon,ultra-high-noon,ultra-low-noon [--elevate air,clouds --frames 24] --out ...
```

"As merged" is main at c0900bd4; the frames are remade by these lines, not kept.
