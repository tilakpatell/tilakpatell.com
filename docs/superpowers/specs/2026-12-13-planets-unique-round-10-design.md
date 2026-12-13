# No two generated planets alike: a sea’s shore

Lane P1’s tenth round, planned and landed 2026-12-13. It takes up [the ninth round’s](2026-12-13-planets-unique-round-9-design.md) “not in scope”. It was planned with the coordinator and the flying lane, whose `ground.js`, `water.js` and `module.js` it touches with their yes.

## What was wrong

A generated sea had waves and whitecaps since round nine, but where it met the land it simply stopped: the water’s plane cut the ground in a hard line, the same on a calm sea as a rough one, on a beach as on a cliff.

## The design

- **The ground draws its own waterline** (`expanse/flight/shore.js`, spliced into the ground’s material by `ground.js`). The water’s plane doesn’t know the depth under it, but the ground knows its own height. So the ground’s shader paints a band of foam from a metre under the sea’s level to a reach above it:
  - **Reach:** 0.6 m on a glassy sea, plus 2.5 m times the chop (`REACH`), so a calm sea laps and a rough one runs far up the sand.
  - **Broken up:** the round-nine wave texture (`waveMap.js`) read twice, the second time larger and turned (`LACE`, 0.4 of the tile, within 600 m: `LACE_FAR`, faded into the crests from 480 m so no ring shows where the reading stops), breaks the band into lace and its top into a ragged edge, with a brighter rim where the run-up stops. It is read where the sea reads it: the sheet’s v runs along −z (a plane turned −90° about x), so at (x, −z) over the tile, drifting with the sea’s own drift (`water.js`’s `DRIFT`), so the shore’s crests are the sea’s.
  - **Breathing:** the band’s top runs up and back about every eight seconds, each stretch of shore at its own beat.
  - **Beach and cliff for free:** the band is a height, so a gentle beach wears it wide and a cliff a thin line, by its slope alone.
  - **Never far from the waterline:** a height alone would paint contours of foam across a flat plain a metre over the sea, and foam on a flat seabed a hand under it, far from any shore, showing through the water (the first version did, in a hard-edged patch on open sea where a coarse leaf’s heights fell in that metre). So the band is cut where its height over the level, or its depth under it counted three times over (`UNDER`), against the ground’s slope, says it lies more than a swash’s run from the water (`RUN`: 8 m on a glassy sea, plus 32 m times the chop; `runOf` is the same rule in JavaScript, tested).
  - **Distance:** it fades out from 1.5 to 4 km, as the whitecaps do.
  - **Cheap away from the shore:** the rest of the ground pays a compare: the waves are read only within the band’s widest reach and where the cut keeps any of it, at a mip level taken before the branch, plainly, without the sea’s anisotropy (lace needs none, and anisotropic reads cost most in software).
- **Chained, not replaced.** The band’s `onBeforeCompile` calls the ground look’s (`lib/three/groundLook.js`, untouched) and then edits the result, after the look’s `#include <normal_fragment_maps>` anchor. A test holds that the anchor survives the look’s own splices, so a later change there fails a test, not the foam silently.
- **One program a look.** Its key is the look’s own with `|shore` added, so the layered look of the strong tiers, the biome tint and the others keep programs of their own. Its numbers are uniforms (`uShore`: level, chop, swash phase, reach), so two seas of different chop share one program.
- **The floating origin.** The ground is drawn in render space. So the band compares with the level less the origin’s height, and reads the waves at the render position plus the origin (`shoreAt`), wrapped at 25 tiles, so the lace stays put on the planet across a rebase. `createGround(…).setTime(t, at)` takes both once a frame, beside the water’s `place`. **Whole tiles, always:** every reading’s scale makes 25 tiles a whole number of its own once turned by its 3-4-5 rotation (the lace’s 0.4: 25 × 0.4 = 10 tiles, turned (8, 6)), and the drift wraps at 25 tiles, not 1, so neither a rebase, nor a kilometre of the origin, nor the drift’s wrap moves the lace by a fraction (tested). Time is wrapped to whole cycles of the swash, so a long flight keeps its fine steps.
- **The whitecaps, fewer and larger, and torn.** The second reading of the crests is now five tiles across (`CLUMP`, 0.2 of the tile, from 0.37). It weighs 0.45 (from 0.3) against a higher base edge (1.2, from 1.05), with a softer edge (0.16, from 0.1). So the whitecaps gather in fewer, bigger clumps, with wide calm between. Seen low over the sea a solid white shape reads as paper, so where one breaks the crests are read a third time, finer and turned the other way (`TEAR`, 4 tiles to the tile), and tear it into foam (only there, at an explicit mip level, and only within about 700 m: further out a tear is finer than a pixel and would only fade it). Both readings make the sheet’s 1 km snap (25 tiles) whole tiles of their own, and the sea’s drift now wraps at 25 tiles, not 1, so the whitecaps never jump at a snap or a wrap (tested).
- **What doesn’t change:**
  - **The rule the waves keep:** a generated sea or lake with a chop, never on the low tier or a touch screen, nor on the fifty’s or a site’s ground, nor lava or a swamp. There the ground’s material is exactly the look’s, the same text and key (tested).
  - **Depth and shadows:** the ground casts no shadow and has no depth material of its own, so no depth program carries the band. On High and Ultra it receives the sun’s shadow map and draws its own baked shade (`flightShade.js`’s `teachShade`, landed the same day): that chain comes after the shore’s, on the same program, its key `<the look’s key>|shore|flightShade:horizon`. Neither touches the other’s lines (tested).
  - **Draws and textures:** no new draw, mesh, geometry or texture. The ground reads the wave texture the sea already holds.
  - **The ocean from space:** untouched.

## Measured

On SwiftShader through `scripts/flight-shore-shot.mjs` (new: it finds the nearest shore round a spot and hovers low over it), with the page’s clock pinned so every run meets the same weather events (they go by the wall clock, and a storm’s rain swamped the difference), before and after alternated, three runs each:

- **Mid**, the mean of 180 frames: a beach on a rough sea 202.1 → 180.4 ms, worst 533 → 417; a cliff on a glassy sea 176.6 → 167.5 ms, worst 450 → 400. The medians are unchanged. Against the morning’s base, the beach was +2.7 %. No new draw or triangle.
- **High**, the mean of 60 frames (two seconds a frame in software): the beach +2.5 % and +0.2 % per pair, worst 3,117 → 3,217 ms; the cliff +1.6, +5.5 and +0.4 %, 1,953.8 → 2,039.9 ms, worst 2,300 → 2,350.
- **The first version** read the waves with the sea’s anisotropy everywhere on the ground: +7 to +8.5 % at mid, so it now reads them only near the shore, at a plain mip level. A first set at high put the beach at +8.8 %, mostly a flight state that runs 7 % slower either way. The band was made cheaper there anyway: its lace only within 600 m, and no reading where the slope’s cut keeps none.
- **The tablet**, the band forced on: runs of the same build varied by half, and the worst frame on the cliff rose 6 %, so it stays off on touch, as the waves do.

The numbers are in [the evidence](../evidence/planets-unique/round-10/README.md).

## Not in scope

Waves breaking: the band is painted on the ground, so it has no height of its own and no spray.
