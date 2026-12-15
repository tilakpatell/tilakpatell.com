# The gunner’s ride: how smooth a crewmate’s ship feels from its guns

2026-12-09, for [the design](../../specs/2026-12-09-ship-interiors-and-crewed-ships-design.md). The gunner sits in the pilot’s ship on another machine, so the ship they see is drawn from the poses the pilot sends ten times a second. The map draws other players with `protocol.js`’s `sample`, a straight line between two poses 140 ms back. That is fine for a ship seen from outside. From inside it, every pose is a corner the gunner feels.

`src/lib/flight/ride.js` draws the ride instead:

- **On the pilot’s clock.** Each pose is stamped by how long the pilot took to fly from the last one (distance over mean speed, lengthened for the arc a turn flies against the chord), not by when it arrived. A pose that comes late or early no longer bends time.
- **A Hermite cubic between poses,** through each pose’s own velocity (heading, pitch, speed and climb), so the path and its speed run on across every pose (proved: `proofs/Proofs/Crew.lean`).
- **Drawn back far enough** that a pose is nearly always in hand: the mean gap and lag between poses, plus twice the lag’s spread, held to [110, 320] ms. When that changes, the draw-back eases by no more than 5% of real time, so a change never steps.
- **The camera’s own correction** (`follow`): a jump in the ridden pose is held as an offset and faded with a 40 ms time constant, so the gunner’s view never jumps, and a jump too big to be a correction (a jump, a respawn) is taken whole.

## The numbers

A pilot flying a steady circle, poses sent every 100 ms, each one arriving up to `jitter` ms late at random. Over seven seconds at 120 frames a second, the worst acceleration each way of drawing the ship gives the camera (the second difference of position, units per second²). The true one is the circle’s, speed × turn rate.

| speed (u/s), turn (rad/s), jitter | true | `sample` (the map’s line) | `rideAt` (the ride) | the camera (`follow`) | frames past the newest pose |
| --- | --- | --- | --- | --- | --- |
| 300, 1.2, none | 360 | 3,452 | 360 | 388 | 0% |
| 300, 1.2, 40 ms | 360 | 22,672 | 3,618 | 778 | 0.2% |
| 600, 1.5, 40 ms | 900 | 45,708 | 7,256 | 1,771 | 0.2% |
| 2,000, 0.6, 60 ms | 1,200 | 233,841 | 24,030 | 4,688 | 0.4% |

With poses on time the ride is the true circle. With them late at random, what the camera feels is two to four times the true turn, against sixty to two hundred times by the map’s line. Past the newest pose the ride runs on for at most a quarter of a second along its velocity, then holds.

`ride.test.js`’s “what the gunner feels” keeps the camera under three times the true turn at 600 u/s, 1.5 rad/s and 40 ms.

## How to run it

```
npx jiti docs/superpowers/evidence/crewed-ships/measure.mjs
```

[measure.mjs](measure.mjs) prints the four rows above. Its jitter is seeded, so a run gives the same numbers.

## The stations from the seat

![The four gun stations from the gunner’s seat, three aims each](stations.jpg)

Rows: the Falcon’s quad-laser well (Chewie), Artoo’s dome on the X-wing, Morty’s bubble under the cruiser, Jesse’s ring mount on the RV’s roof; each at three aims round the ship, the gunner’s HUD over it. Shot on high in software GL (SwiftShader) with `node scripts/crew-shots.mjs <out> high`, the station seated through the dev preview (`window.__universeDebug.gunner(kind, aim)`): no errors in 12 shots. A whole frame there, the map and the station together, came to 49 to 156 draws and 36,000 to 254,000 triangles (the most with a ringed planet in view); the station alone is held under 150 draws and 150,000 triangles by `stations.test.js`.

## The cockpits’ light

![The four cockpits in flight: as seated, the star behind, the shields low](cockpits.jpg)

Rows: the cruiser, the Falcon, the RV, the X-wing, each in flight from the pilot’s seat. Left, the ship as it sat, the star ahead through the glass; middle, the ship turned about, the star behind the hull, the cabin darker and lit by its lamps; right, the shields knocked under 35, the lamps pulsing red. Each cockpit hands its own lights to the rig (`cockpit/rigLights.js`’s `bindRig`), which turns its key toward the map’s star, colours it the star’s colour and scales it by the glass that faces it and the cabin’s exposure; the cruiser’s flat hemisphere is taken to 0.45 of what it was, so its shapes turn from the light. A first run drew the Falcon and the cruiser black: their fill’s colour had gone NaN. `rigLights.test.js` now holds every light a real number.

## The seat in flight

2026-12-11. The owner: “First person mode in the ships is super laggy.” From the pilot’s seat the map was shaded whole behind the cockpit, then the cockpit drawn over it. The universe’s `post.js` now lays the cockpit’s solid parts into the depth buffer at the near plane first (`src/lib/three/depthMask.js`), so the map behind the dash and the frame fails the depth test, and masks the cockpit’s own hidden faces before it is drawn.

Software GL (SwiftShader), 960×540, high, the middle frame of three seconds, three rounds a mode, after 25 s of warming:

| cockpit | cover on (ms) | cover off (ms) | draws on / off | parts in the cover |
| --- | --- | --- | --- | --- |
| Falcon | 120, 122 (34) | 158, 160 (31) | 248 / 162 | 51 |
| X-wing | 66, 70, 34 | 85, 83, 87 | 171 / 143 | |
| RV | 210, 153, 153 | 239, 181, 185 | 242 / 192 | |
| cruiser | 72, 28, 80 | 49, 99, 46 | 323 / 257 | |

A round in brackets is one where the map idled and drew little; the cruiser’s rounds are too scattered to call either way. The cover costs 28 to 86 draws a frame; in software GL, where a pixel’s shading is dear and a draw is cheap, it pays. On a GPU it may not: that is left (the hand-off). The Falcon’s row was taken again with `seat.mjs` once the arms were rigged; the others are from the same measure run by hand before it was a file.

The cruiser’s arms were twelve rigid pieces, each with its ink; they are one skinned rig: Rick’s arms 6 draws with their ink where they were 24, Morty’s 4. A frame of the cruiser’s seat with a crew of two aboard, looking ahead, came to 304 draws and 479,845 triangles at 1280×720 on high (`__universeDebug.crewAs` seating each crew in turn).

```
node docs/superpowers/evidence/crewed-ships/seat.mjs falcon high
```

[seat.mjs](seat.mjs) needs the dev server up (`npx vite --port 5173`).
## Falcon canopy and console, 2026-12-11

![The Falcon from Han’s seat on a landscape tablet, before on the left and after on the right](falcon-glazing.webp)

Both frames use the launch at 1024 × 768 in Chromium with SwiftShader and touch emulation. The daylight now catches the bevels between each hoop and glazing seal. The dark strip below the glass resolves into recessed vents, and the instrument lamps sit inside their bezels. The seated scene used 30 shader programs and 42 textures in both captures.

![The updated launch cockpits from the four pilot seats](cockpits-2026-12.webp)

The Falcon was captured with a touch viewport. The X-wing, cruiser and RV were captured at 1100 × 680. These frames show the instruments and window sightlines from the seat. Boarding fade and idle animation mean they should not be used to measure exposure.

![Galaxy cockpit comparison for the Falcon and X-wing](galaxy-cabins.webp)

The two imported Galaxy cockpits were also rendered against a fixed background at 720 × 440. Each row compares the previous material, the new material facing the sun and the new material with the sun behind the hull. The Falcon used 3 draws and 22,353 triangles in all three views. The X-wing used 3 draws and 15,366 triangles. In the Falcon, one amber lamp stayed at RGB (245, 152, 56) across both new light angles, while the switch beside it went from (78, 71, 72) to (36, 25, 35).

## The seat reflects the sky, 2026-12-12

![The RV and the Falcon from the pilot’s seat, before on the left and after on the right](seat-reflects.webp)

The seat’s metal and glass now read a live cube of the cabin and the map’s own sky ([the design](../../specs/2026-12-12-the-seat-reflects-the-sky-design.md)). Above, the RV: before, its gauge glass carried a yellow-green glare from its intro’s desert sky; after, it reflects the cabin and space. Below, the Falcon: the bezels and the levers catch the cabin’s own light. The two Falcon frames are a moment apart, so the hand on the throttle has moved. Across the shots the cabin’s mean brightness moved by under 1.5 grey levels: the cube changes what is reflected, not how bright the cabin is.

Software GL (SwiftShader), 960×540, high, the middle frame of three seconds, three rounds a mode, after 25 s of warming (`seat.mjs`; `NOLIVE=1` for the painted sphere):

| cockpit | painted sphere, cover on (ms) | live cube, cover on (ms) | draws painted / live | parts in the cover |
| --- | --- | --- | --- | --- |
| Falcon | 126.6, 126.7, 136.7 | 140.7, 134.7, 141.1 | 270 / 278 | 51 / 51 |
| X-wing | 70.0, 72.6 (31.3) | (31.2) 76.0, 75.6 | 205 / 213 | 37 / 37 |
| RV | 153.7, (31.0), 154.6 | 224.6, 155.3, 156.0 | 260 / 261 | 33 / 33 |

A round in brackets is one where the map idled. The RV’s first live round, 224.6 ms, is one run’s first: its other two sit within 2 ms of the painted sphere’s. The cube’s first take is behind the blink. After that a retake is a face a frame for six frames, at most every three seconds flying straight: one background draw and the cabin’s draws within that face. A frame with no retake draws nothing extra: the draws above differ by no more than the map alone does from one run to the next (with the cockpit not drawn, 134 / 124, 152 / 150 and 144 / 148 painted / live), since a run does not start from quite the same place. The Falcon’s painted row is from the run before the last; the last one’s was too scattered to read (206.7, 30.6, 132.1). The X-wing pays about 3 to 6 ms and the RV about 2 ms. The Falcon pays most, about 8 to 14 ms in software GL, and that cost is the box projection’s arithmetic on every pixel of the cabin, which SwiftShader pays on the CPU. A first run without the cover’s mask safety drew 0 parts in the cover and took 181 to 267 ms: `cockpit/liveProbe.js`’s `boxed()` now marks what it boxes as safe to cover.

The rows above were taken before the last two changes: the first cube taken of the sky alone, and a face drawn with the shadows held. Taken again on the final code, the Falcon’s one full round with the cover on was 143.9 ms at 284 draws; the other two idled (35.4, 31.6). Those changes are about what is compiled on the way into the seat, not the frame. In development the frame guard warns of each shader compiled outside a frame, and the console carries the driver’s warnings too. Taking the first cube with the cabin in it, the console carried 37 against the painted sphere’s 18: among them ten standard materials and their depth shaders, every cabin material compiled unboxed all at once in the middle of the flight, and again boxed in the warm. On the final code it carries 16, the cube’s own background and filter shaders and no cabin material, with no GL errors. Holding the shadows before the cabin had cast any gave 43 GL errors, one for each draw that read a shadow map not yet made, so they are held only once it has one. Each tally is from one 20-second run with the ship turning.

```
NOLIVE=1 node docs/superpowers/evidence/crewed-ships/seat.mjs falcon high
node docs/superpowers/evidence/crewed-ships/seat.mjs falcon high
```

## The galaxy’s seat and the gun stations, 2026-12-12

The galaxy’s seat and the four gun stations read the same live cube as the map’s seat ([the design](../../specs/2026-12-12-the-galaxy-seat-the-stations-and-the-cruiser-crew-design.md)). Software GL (SwiftShader), high, `NOLIVE=1` for the painted sphere.

The galaxy’s RV, from its seat in the first system, 960×540, the middle frame of three seconds, three rounds (`MAP=galaxy node seat.mjs rv high`):

| | painted sphere (ms) | live cube (ms) | draws | parts in the cover |
| --- | --- | --- | --- | --- |
| cover on | 223.2, 219.6, 225.2 | 200.7, 207.4, (17.2) | 130 / 162 | 2 / 29 |
| cockpit not drawn | 62.1, 65.9, 63.3 | 63.6, (21.0), 65.7 | 34 / 34 | |

With the painted sphere the galaxy’s cover took only 2 of the RV’s parts. What the live cube boxes is marked safe to cover, so it takes 29, and the frame is about 15 to 20 ms quicker. The 32 draws more are the cover’s own: the parts drawn into its depth first, which then spare the pixels behind them. With the cockpit not drawn the two are the same. The galaxy’s Falcon and X-wing cockpits are the game’s models (`/models/galaxy/surface/*cockpit.glb`), which are not in a fresh checkout: they did not load either way, so they are left to a machine that has them (the hand-off). Pictures of the RV painted and live showed no difference in brightness and no error.

The stations from the seat, 1280×720, one frame’s draws at each of `crew-shots.mjs`’s three aims (`NOLIVE=1 node scripts/crew-shots.mjs <out> high falcon,rv`):

| station | painted | live |
| --- | --- | --- |
| Falcon’s quad-laser well | 222, 130, 136 | 204, 128, 136 |
| RV’s roof gun | 173, 73, 93 | 160, 82, 93 |

The aim straight ahead looks at whatever of the map is there as the preview flies on, so its draws follow the map. A frame with a retake’s face in it adds that face: one background draw and the station’s draws within it, the 9 more at the RV’s second aim. No errors in either run. The cruiser’s station with Morty flying and Morty at the gun (`__universeDebug.gunner('cruiser', aim, { pw: 'morty', gw: 'morty' })`) showed Morty’s face in both places and “You’re Morty, on Morty’s guns”.


## The cruiser and its crew, 2026-12-14

These are the [cruiser](../../../assets/cruiser.md) and three figures on disk. The two ship counts exclude the occupants, live controls and flight effects. The figure counts exclude wardrobe accessories.

| File in `public/games/meshy/` | Triangles | Bytes |
| --- | ---: | ---: |
| `cruiser.glb` | 290,016 | 10,635,452 |
| `cruiser-hq.webp` | — | 5,654,378 |
| `cruiser.lo.glb` | 290,016 | 4,063,060 |
| `saucer.glb` | 26,816 | 385,136 |
| `rick.glb` | 42,817 | 1,027,212 |
| `rick.lo.glb` | 31,991 | 668,116 |
| `morty.glb` | 39,888 | 908,544 |
| `morty.lo.glb` | 29,328 | 582,408 |
| `evilmorty.glb` | 27,890 | 489,316 |

The previous `cruiser.glb` was 235,040 bytes. The previous `saucer.glb`, also used for the pilot’s ship, was 388,616 bytes. The new cruiser’s six [WebP maps](../../../assets/cruiser.md) would take **576 MiB** decoded as RGBA8 at full size and **18 MiB** in the lighter file. A full mip chain brings those estimates to about 768 and 24 MiB respectively. The calculation below assumes four bytes per texel before any device reduction. It excludes geometry, temporary copies, the crew and the rest of the scene.

For a first visit on High, `WORLD_MB` in `src/components/worlds/worlds.js` estimates **24 MiB** for `/curve` and **42 MiB** for `/c-137`, including the detailed ship in each estimate. The full C-137 install list counts every quality level together. `listedBytes` in `scripts/pack-check.mjs` reports 284.76 MiB for the list in `src/components/rickmorty/pack.js`. An actual install selects files for one level with `src/lib/packLevels.js`.

The 29 other full models listed below use 748,978 triangles and 16,537,868 bytes in total. To repeat the counts from the repository root, decode the files with the same reader the asset tests use.

```sh
node --input-type=module - <<'JS'
import { inspect } from './scripts/ai-e2e/assets/glb.mjs';
for (const name of ['cruiser', 'cruiser.lo', 'saucer', 'rick', 'rick.lo', 'morty', 'morty.lo', 'evilmorty']) {
  const { tris, bytes, textures } = await inspect('public/games/meshy/' + name + '.glb');
  const baseMiB = textures.reduce((sum, { w, h }) => sum + w * h * 4, 0) / 2 ** 20;
  console.log(name, tris, bytes, textures.map(t => t.w), baseMiB, baseMiB * 4 / 3);
}
const cast = [
  'beth', 'bigmorty', 'birdperson', 'campaignmorty', 'constructionrick', 'cop', 'copmorty',
  'councilrick-a', 'councilrick-b', 'councilrick-c', 'cowboyrick', 'detectiverick', 'evilrick',
  'factoryrick', 'jerry', 'meeseeks', 'mortyjr', 'pickle', 'poopybutthole', 'rickd3', 'rickprime',
  'simplerick', 'slickmorty', 'spacebeth', 'squanchy', 'suitrick', 'summer', 'sweaterrick', 'tinyrick',
];
let triangles = 0;
let size = 0;
for (const name of cast) {
  const { tris, bytes } = await inspect('public/games/meshy/' + name + '.glb');
  triangles += tris;
  size += bytes;
}
console.log(cast.length, triangles, size);
JS
```


## The RV and its wings, 2026-12-14

The [RV](../../../assets/rv.md) and its one wing, before and after `scripts/build-rv.mjs`, read with `inspect` in `scripts/ai-e2e/assets/glb.mjs`. Map widths are in pixels in the file’s order.

| File | Triangles | Bytes | Maps |
| --- | ---: | ---: | --- |
| `universe/rv-wings.glb`, before | 13,306 | 862,660 | 2,048 colour |
| `universe/rv-wings.glb` | 219,653 | 21,025,308 | six of 8,192: colour, normal and ORM for the body and for the wings; two of 16 for the glass |
| `universe/rv-wings.lo.glb`, before | 13,306 | 609,396 | 1,024 colour |
| `universe/rv-wings.lo.glb` | 219,653 | 2,701,356 | six of 1,024, two of 16 |
| `cockpit/rv-wing.glb`, before | 4,803 | 216,616 | 1,024 colour |
| `cockpit/rv-wing.glb` | 6,841 | 8,071,528 | three of 8,192 |
| `cockpit/rv-wing.lo.glb`, new | 6,841 | 456,312 | three of 1,024 |

The WebP maps inside the full RV are 2.72, 6.16 and 1.62 MiB for the body’s colour, normal and ORM and 1.97, 4.52 and 1.13 MiB for the wings’. As RGBA8 with mips the six take about 2 GiB on the card and the lighter cut’s six about 32 MiB. Occlusion is ray traced into the atlases at build time, 737,684 texels of the body and 493,787 of the wings at 32 rays each. The corners’ bake (`scripts/bake-ao.mjs`) has a mean of 0.723 over 200,316 corners, the inside’s shut corners among them, so the map raises the RV’s ambient by its cap of 1.35. A pilot near you used to draw `saucer.glb` (26,816 triangles, 512 colour, no normal) and now draws the cruiser you fly yourself: `cruiser.glb` on High and Ultra (290,016 triangles, 10,635,452 bytes and its 8,192 hull map) and `cruiser.lo.glb` on Mid and Low (4,063,060 bytes, maps of 1,024 and 512), the same model either way and the file a visitor flying the cruiser has already fetched.

Looked at in headless Chromium with software GL: the model from eight sides beside the old one (`scripts/glb-shot.mjs`), the map’s exhaust sheet (`scripts/exhaust-shots.mjs rv`, flames at both pods at idle and on boost) and the launch from the driver’s seat on Ultra (`scripts/cockpit-shots.mjs rv`, the wing through the side window and the RV from outside with its jets and wingtip lamps in place). Frame times and texture memory on a real GPU are not measured.

The second pass (2026-12-14, `claude/rv-moving-shadow`) took the RV from 165,773 to 219,653 triangles in form: eighteen ribs along each side’s lower panels, the skin’s rivets, four rows of tread blocks on each tyre and wheels turned in 96 steps. The pictures are pairs at one camera, drawn by `scripts/glb-shot.mjs` in neutral light in software GL, 1,280 by 720: the model before (the 13,306-triangle camper) and after.

| Pair | What to look at |
| --- | --- |
| `rv-nose-before.jpg`, `rv-nose-after.jpg` | the whole ship from the nose: a cab-over camper became the Bounder of the driver’s seat, with glass you see through |
| `rv-wing-side-before.jpg`, `rv-wing-side-after.jpg` | the wing’s root, the windows and a back wheel close up: plate, bolts and strut, frames, tread |
| `rv-door-before.jpg`, `rv-door-after.jpg` | the door side close up: the door’s frame and step, the taped bullet holes, the cab through the glass |
| `rv-clay-before.jpg`, `rv-clay-after.jpg` | every surface one grey with no maps (`&look=clay`): what is form and what was paint |
| `rv-shadow-before.jpg`, `rv-shadow-after.jpg` | the real map on Ultra, the key from below: the wing’s shadow on the body as it was on `main` and with the tighter fit, the 4,096 map and the softer edge |

What got worse: the full RV is 21.0 MB where the camper was 0.86 MB, and its six 8,192 maps take about 2 GiB on the card. The camper’s hand-painted look had more character in its colour than the Bounder’s cleaner paint.

The third pass (2026-12-14, `claude/rv-levels-and-wear`) gave the RV its levels and its wear. One painting writes two files, and `scripts/lighter-cuts.mjs` the third.

| File | Level | Triangles | Bytes | Each of six maps | On the card |
| --- | --- | ---: | ---: | ---: | ---: |
| `universe/rv-wings.hq.glb` | Ultra | 219,653 | 20,876,372 | 8,192 | about 2,048 MiB |
| `universe/rv-wings.glb` | High | 219,653 | 8,775,092 | 4,096 | about 512 MiB |
| `universe/rv-wings.lo.glb` | Mid, Low | 219,653 | 2,750,120 | 1,024 | about 32 MiB |
| `cockpit/rv-wing.hq.glb` | Ultra | 6,841 | 7,736,904 | 8,192 (three) | about 1,024 MiB |
| `cockpit/rv-wing.glb` | High | 6,841 | 3,176,388 | 4,096 (three) | about 256 MiB |
| `cockpit/rv-wing.lo.glb` | Mid, Low | 6,841 | 487,512 | 1,024 (three) | about 16 MiB |

The memory is width times height times four bytes times four thirds for the mips, not measured on a card. `rv-wear-side-before.jpg` and `rv-wear-side-after.jpg` show the wing side close up, and `rv-wear-whole-before.jpg` and `rv-wear-whole-after.jpg` the whole ship: the paint as #2514 had it, and with the fade, the scuffs, the chips, the streaks and the dust. Both are the 8,192 level in neutral light, software GL.

