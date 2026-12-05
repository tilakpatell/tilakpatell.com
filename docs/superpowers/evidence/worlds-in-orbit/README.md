# Worlds in orbit: a world at two times, and the numbers

The pictures and numbers for the third part of `docs/decisions/2026-12-05-worlds-turn-and-light-goes-by-distance.md`: six hand-made worlds go round their stars on the shared clock. Software GL (SwiftShader), high, 1280 × 720. The before is `main` at 5efdbfb8; the after is this branch. In each picture the left is a moment on the shared clock and the right a quarter of Marvel’s year on (33,825 s: its year is 135,300 s, 1.57 days).

## Parked beside Marvel

![the Falcon parked beside Marvel, and a quarter of a year on](parked.webp)

`scripts/worlds-orbit-check.mjs --world marvel`: a link to `/universe/marvel` starts the ship at its park beside the world; the worlds’ clock is then moved on by the scene’s development hook (`__universe().worldsBy`).

| | the moment | a quarter of a year on |
| --- | --- | --- |
| Marvel, on the map | 190,118, 515, −152,311 | 186,308, 515, −147,882 |
| the ship, from Marvel | −88.93, 0.30, 50.21 | −88.93, 0.30, 50.21 |
| its ramp (`ramp:marvel`), from Marvel | 142.92, 0, −79.27 | 142.92, 0, −79.27 |
| the place the ship is at | `marvel` | `marvel` |

- Marvel is 5,842 from where it was (a quarter of a ring of 4,130 is a chord of 5,841). The ship is where it was beside it, to the last figure; so is the ramp. The world’s name is on it both times, and the prompt to fly down into its air.
- Left by itself for 12.4 s before the clock was moved, the world went 2.37 (0.19 a second) and the ship stayed at its park with it: the frame-by-frame carry.
- The planet shows another face in the second picture: it turned on its axis in the seconds between the two shots, as every world does.

## Down on it

![on foot on Marvel, and a quarter of a year on](on-foot.webp)

The same run, landed (`__universe().land()`), then the clock moved on another quarter.

| what | left behind when the world went 5,841 |
| --- | --- |
| the ground (the foot scene’s centre) | 0 |
| the ship where it stands | 0 |
| the camera | 0.0003 (a hundredth of a metre: it eases after you) |
| the ship’s place on the map | 0 |

It is evening in the first picture and night in the second: a quarter of the way round, the star is a quarter of the sky from where it was. Nothing on the ground moved.

## The flat map

![the flat map with 3D off, and a quarter of a year on](flat-map.webp)

3D off, a ship saved beside Marvel at the first moment (`tp-universe-where`, place `marvel`, the worlds’ clock as its `t`), the page’s clock held at each of the two times. At the whole universe’s scale a quarter of a year is a pixel or two: Marvel’s dot goes from 708, 284.9 to 706.7, 286.1 and the saved ship’s from 708, 282.7 to 706.7, 283.9, still beside it; Hero Reach’s three names are laid out again round the dots (Marvel was above Transformers, and is below it), and Earthside’s likewise.

## Draw calls and triangles

`scripts/universe-check.mjs --quality high --frames 5 --draws`, each pose held (the worlds where they were laid, so the pictures are the ones `main` draws), alone on the machine. The mean of five frames in ms: software GL, they compare only with each other and move by a tenth from run to run.

| pose | calls | triangles | frame |
| --- | --- | --- | --- |
| `marvel` | 48 → 48 | 130,889 → 130,889 | 273.9 → 276.2 |
| `caribbean` | 38 → 38 | 134,667 → 134,667 | 327.5 → 329.0 |
| `travel` | 38 → 38 | 130,287 → 130,287 | 300.2 → 316.5 |
| `middleearth` | 38 → 38 | 142,607 → 142,607 | 337.8 → 314.7 |

The two `--draws` lists are the same at every pose, object for object: 26 objects at `marvel`, 24 at each of the others, none with another count. Three of the four poses are at worlds that go round now; the fourth is at one held still.

![the marvel pose held where the world was laid, and at another time](held-two-times.webp)

Held at another time (`--at 1800050000`, eight days into a cycle: Marvel an eighth of the way round its ring, the pose worked out from there): `marvel` 45 calls and 105,257 triangles, `caribbean` 38 and 134,667. Ember is behind Marvel where it was laid and off to one side an eighth of a year on, and the day side has gone round to face it.

## The generator

The keep-outs are rings for the six. `fullSector` for the 136 sectors round the Core and the seven neighbourhoods (each neighbourhood’s sector and the 26 round it), before and after, every system, wonder, station, thing and extra compared:

- 134 sectors are the same byte for byte. No generated system moved, came or went anywhere; the old middle layer’s fingerprints hold (`fingerprint.test.js`).
- `E:2,-1` (Hero Reach): 7,944 → 7,942 things. Slots 1380 and 2201 lay in Marvel’s or Invincible’s band.
- `E:1,2` (Earthside): 7,958 → 7,950 things. Slots 2590, 3011, 3389, 3411, 3789, 3810, 3811 and 4211 lay in a band.
- The nearest generated system to any of the six rings is over 2,500 from it.

## The endless check

`scripts/universe-endless-check.mjs --only system,travel,link`, before (`main`) and after. It could not start in Node on `main`: `director.js` imported `./eventFlavour` without its `.js`; both runs have that one line fixed.

| step | before | after |
| --- | --- | --- |
| `start` | ok; 96 calls, 521,843 triangles; work 0.8 of 1.5 ms; no pops | ok; 96 calls, 521,927 triangles; work 0.9; no pops |
| `system` | ok; built `E:0,0:19` whole; 43 calls, 138,809 triangles; work 1.3; no pops | built `E:0,0:19` whole; 43 calls, 138,893 triangles; no pops; work 1.6, a tenth over its 1.5 |
| `travel` | parked at 131,792, 416, −4,335 by super speed and at 208,458, −333, −47,247 by the jump; a planet’s park carried 30 s; work 1.6, a tenth over | the same two parks to the unit; carried 30 s; work 1.2 |
| `link` | fails: “no card (the flight menu’s Map tab never came)”, twice; `/universe/marvel` starts at 182,309, 515, −150,182 | fails the same way, twice; `/universe/marvel` starts at 190,040, 515, −152,071, beside Marvel where it is now |

`link` fails on `main` in this container as it does after: the flight menu’s Map tab does not come in software GL within the step’s wait. The Expanse’s work time is its own update’s (`expanse.js`), which this lane does not touch: it is a tenth over its budget at one step in each run, `travel` before and `system` after, which is what one run moves by here. The triangles differ by 84 of half a million: this check flies on the live clock, where the generated planets and the traffic are never twice in the same place; the held poses above are the ones that compare.

A first before run was thrown away: the untouched copy of the tree reached its dependencies through a link out of its folder, the dev server refused the model decoders (403), and every ship was drawn as its built stand-in.

## Made again

```
node scripts/worlds-orbit-check.mjs --world marvel
node scripts/universe-check.mjs --quality high --frames 5 --draws --poses marvel,caribbean,travel,middleearth
node scripts/universe-check.mjs --quality high --frames 5 --poses marvel,caribbean --at 1800050000
node scripts/universe-endless-check.mjs --only system,travel,link
```

In this container the scripts want `CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`.
