# The universe’s sky, sharp and seen from where you are. The design

> “I like the space background, it just seems blurry. And if we travel in the infinite universe, a yellow portion of the universe, if we go closer to it, becomes more yellow, etc. It should just be like the east part of the universe is yellow because the background is like that.” Asked which, of the sky alone or the sky and the light on things: “Both, but with balance obviously.”

The owner chose the approach below over two others: repainting today’s sky bigger as you travel, and a glow laid over it.

## What is wrong today

Measured on `main` at `648d493f`, headless, 1280 × 720, high (`scripts/universe-check.mjs --poses far-rim,old-rim,above-core`):

- **The clouds are stretched.** `galaxy/sky.js` paints the galaxy once into a cube (`bakeSize`: 2,048 px a face on ultra, 1,536 high, 1,024 mid, 512 low or small) and the sphere looks it up. The map’s lens is 34° tall (`flight.js`’s `FOV`), so a face’s middle gives N / 2 painted pixels a radian against 1.635 H screen pixels: each painted pixel covers 3.27 H / N screen pixels each way. That is 2.3 at 1,080 rows on high, 3.5 on mid, and 5 to 6 on a 2× screen. Only what `LOOK_FRAG` draws live (the stars, the grain) is sharp.
- **The sky knows no place.** `mapSky.js` sets the sky once as Kashyyyk’s. The gold in it is that galaxy’s core, west and a little south of home (`coreBearing`: −0.937, 0, 0.348). Fly a hundred sectors toward it and it is the same size and the same colour.

## What done looks like

1. **Sharp.** The band’s clouds, lanes and threads have edges at the screen’s own pixels on every tier and at any canvas size, a 2× screen included. At the home poses the picture is today’s, sharper: the same shapes in the same places in the same colours.
2. **A place.** The galaxy’s gold heart is a point in the universe. Fly toward it and its bulge grows, brightens and goes from ember to gold; at it, the whole sky glows. Fly away and it shrinks to a far glow, the band cools to the arms’ blue-white, and past the disc’s edge the galaxy hangs off to one side. It changes smoothly, every frame, with no repaint and no hitch.
3. **Lit by it, a little.** Toward the heart the shade on a hull or a rock warms: the ambient and the map’s cool fill lean toward gold, by no more than a third. The key light (each world’s own star, 2.35) is untouched. At home and anywhere further out than home, the light is exactly today’s.
4. **No dearer.** The sky’s cubes hold no more pixels than today’s one, a frame costs no more at the checked poses, and draw calls are level.

## The design

### A. Where the heart is (`src/components/universe/sky/place.js`, pure, tested)

The sky stays the Star Wars galaxy’s, and home stays where Kashyyyk is in it, so the picture at home does not move.

- `HEART`: 480,000 units (four sectors) from the home sun along the bearing the sky already has, at the plane’s height: about `[−449,964, 0, 167,130]`. The Old Roads lie most of the way along that line.
- `REACH`: the disc’s radius, 1,388,461 units, so that home’s distance over it is Kashyyyk’s over the galaxy’s `RIM` (0.3457).
- `vantageAt([x, y, z]) → { core, near, side, inside }`:
  - `core`: the unit way to the heart from there, in three dimensions.
  - `near` and `side`: `sky.js`’s own curves (`setSystem`’s) of the distance over `REACH`.
  - `inside`: 0 until the last tenth of the way in, then up to 1 at the heart, where the way to it means nothing.
- `glowAt([x, y, z]) → { colour, k }`: the galaxy’s light there, for the lighting. `k` is 0 at home’s distance and beyond, rising smoothly to 1 at the heart; `colour` is the band’s old gold, linear.

Four sectors is one number (`HEART_OUT`). It is far enough to be a journey at the pulse drive and near enough that each sector crossed shows.

### B. Shapes baked, colour live (`sky/fields.js`, `sky/shaders.js`, `sky/index.js`)

Today’s `BAKE_FRAG` does two things at once: it reads noise (dear, and the same wherever you are) and it turns the noise into colour (cheap, and what depends on where you are). The map’s sky splits them.

- **Baked, once** (`fields.js`): the noise alone, into two 8-bit cubes, with no colour in them. One holds the clouds, the lanes, the drifting dust and the band’s slow warp across; the other the fine knots, the threads, the red knots’ field and the blue clusters’ field. Same noise, same seed, same warp as today, so every shape lands where it does now.
- **Live, every frame** (`shaders.js`): `BAKE_FRAG`’s colour sums and `LOOK_FRAG`’s finish in one pass, in float:
  - the band’s width, the two star colours and how one-sided the galaxy is, from `near`, `side` and `core`;
  - the core’s bulge round `core`, sized and heated by `near`, widened to the whole sky by `inside`;
  - the dust’s reddening, the far galaxies (a hash, as now), the easing under 1 that keeps the core’s hue;
  - then the grain, the map’s deep mode, the band’s own stars and the dither, as `LOOK_FRAG` has them.
- **Why this is sharp.** A cloud’s edge is a threshold (`smoothstep`) on a smooth field. Stretched after the threshold, as now, the edge is a blur; thresholded after the stretch, it is an edge at the screen’s pixels. Where the cube runs out (a pixel of it over more than one of the screen’s, by `fwidth`), two finer octaves from the tiling grain map are added to a field before its threshold, so a stretched edge has detail of the right kind and an unstretched one is as baked.
- **Sizes.** Two cubes at about 0.7 of today’s side a tier (1,440, 1,088, 720, 360): no more pixels than the one they replace. They are never baked again.
- `createBand({ renderer, small, level }) → { mesh, prepare(), bake(), setVantage(v), setDeep(k), dispose() }`. The mesh takes the sphere’s place at its render order.

`galaxy/sky.js` gains one option, `band: false`: the sphere is not drawn and nothing is baked. The map keeps `createSky` for what is still right: the live stars, their sizes by the post’s ratio. The galaxy passes nothing and draws as it does; `nodes/sky.js` is not touched.

### C. The map’s sky follows the ship (`mapSky.js`, one line in `scene.js`)

`createMapSky` makes the stars and the band, bakes the fields where it baked the cube (under the intro, through `prepFrame`), and gains `update(camLocal, dt)`: `vantageAt` of the camera’s place in the map, eased over about a second so a hyperspace jump’s arrival is a swell and not a cut, handed to `setVantage`. `scene.js` calls it where it already moves the sky to the camera. Under reduced motion it is set at once.

### D. The light (`lighting.js`)

`lightAt(point, { galaxy })`, `galaxy` being `glowAt(point)`, as `nova` is passed now:

- the ambient goes `0.35 k` of the way to the gold and is `1 + 0.25 k` as strong;
- the map’s own cool fill (the one used when no second star counts) goes `0.3 k` of the way to the gold; a second star’s fill is left alone;
- the key is not touched, and inside a nebula its tint is laid over this as now.

With `k` at 0 the numbers are today’s to the last digit, and a test says so.

### E. What does not change

- The `/galaxy` world’s sky and its node twin.
- The nebulae, which are places already (`universe/nebula/`).
- The live stars’ places: they are at infinity.
- What metal reflects (`createSpaceEnvironment`, the `sky-glow` map).
- The rule that the band rides the camera. Its clouds have no parallax; it is the heart that is a place.

## Tests and checks

- `sky/place.test.js`: at the home sun `vantageAt` gives the numbers `setSystem` gives Kashyyyk; `near` only rises along the line to the heart; nothing jumps crossing the heart; past `REACH` the galaxy is to one side; `glowAt` is 0 at home and beyond, 1 at the heart.
- `lighting.test.js`: no `galaxy`, or `k` at 0, changes nothing; at the heart the ambient and the cool fill are warmer by what D says and no more; the key is the same.
- `mapSky.test.js`: the sky is made with `band: false`, the fields are baked after `prepFrame`, `update` hands the vantage on.
- `sky/index.test.js`: the uniforms a vantage sets; `setDeep`; `dispose` frees both cubes.
- Poses (`poses.js`, named only, as the endless ones are): `heartward` (two sectors along the line, facing the heart), `heart` (at it) and `rimward` (six sectors the other way, facing back).
- `scripts/universe-check.mjs` before and after, on high, mid and low, at `far-rim`, `old-rim` and `above-core`, and once at `--dpr 2`: the after as sharp or sharper by the sky’s edge density, the mean colour of each ninth of the frame within a few steps of the before, draw calls level, frame time within the run’s noise. The three new poses after only.
- The pictures and numbers go in `docs/superpowers/evidence/sky-where-you-are/`.
- `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`.

## Docs

- A decision, `docs/decisions/2026-12-03-the-skys-heart-is-a-place.md`. It amends section D of the endless universe’s design (“only what is truly at infinity rides the camera”): the band still does, the heart does not.
- `docs/architecture.md`’s lines on the map’s sky, and the universe’s hand-off: what landed, and under Left, the node twin this sky will want when the map moves to the node renderer.

## Risks

- **The look drifts at home.** The colour maths is `BAKE_FRAG`’s moved, not rewritten, and the check above compares the home poses. A drift is a bug in the move.
- **Eight bits a field.** A threshold spans about sixty steps of a field, and the fields are dithered as the cube is now. If steps show in the faint band, the cubes go to half floats where the chip can draw to them, at twice the bytes on those tiers.
- **A weak chip.** A sky pixel costs one more cube read and six more reads of the grain map than now. If the low tier’s frame time moves, the added octaves are left off there.
