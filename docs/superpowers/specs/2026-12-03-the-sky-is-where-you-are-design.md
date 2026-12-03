# The universe’s sky, sharp, and a picture of what is really out there. The design

> “I like the space background, it just seems blurry. And if we travel in the infinite universe, a yellow portion of the universe, if we go closer to it, becomes more yellow, etc. It should just be like the east part of the universe is yellow because the background is like that.”
>
> Asked which, of the sky alone or the sky and the light on things: “Both, but with balance obviously.”
>
> Of a first draft that made one gold place on the sky: “Don’t just make sectors and directions gold. It should flow with the universe, and remember it’s multiplayer, so this should generate the worlds and stuff and save what each direction looks like. It’s like actual space.”

The owner chose the way the sky is drawn below (shapes baked, colour live) over two others: repainting today’s sky bigger as you travel, and a glow laid over it.

## What is wrong today

Measured on `main` at `648d493f`, headless, 1280 × 720, high (`scripts/universe-check.mjs --poses far-rim,old-rim,above-core`):

- **The clouds are stretched.** `galaxy/sky.js` paints the galaxy once into a cube (`bakeSize`: 2,048 px a face on ultra, 1,536 high, 1,024 mid, 512 low or small) and the sphere looks it up. The map’s lens is 34° tall (`flight.js`’s `FOV`), so a face’s middle gives N / 2 painted pixels a radian against 1.635 H screen pixels: each painted pixel covers 3.27 H / N screen pixels each way. That is 2.3 at 1,080 rows on high, 3.5 on mid, and 5 to 6 on a 2× screen. Only what `LOOK_FRAG` draws live (the stars, the grain) is sharp.
- **The sky is a picture of nowhere.** `mapSky.js` sets it once as Kashyyyk’s in the Star Wars galaxy. Its gold is that galaxy’s core, west and a little south of home; fly a hundred sectors toward it and it is the same size and colour. Meanwhile the universe does have a geography: past the Core and the neighbourhoods it falls into regions of 3 × 3 sectors (`lib/space/regions.js`), each of a kind (a nebula reef, a star nursery, the Rime, a graveyard, a haven, a forge, the Quiet) that shapes what is generated there (`expanse/gen/extras/region.js`) and has a colour on the nav map (`chart/regionMarks.js`’s `AREA_COLOURS`). None of it shows on the sky.

## What done looks like

1. **Sharp.** The band’s clouds, lanes and threads have edges at the screen’s own pixels on every tier and at any canvas size, a 2× screen included.
2. **What is out there.** Every region round you glows on the sky in the direction it really lies, in its own colour: a nursery’s gold, a reef’s violet, the Rime’s pale blue. The nearer, the bigger and brighter; inside one, its light is all round you. The galaxy’s gold heart, already on the sky, is one of those places, the biggest. Fly at any colour on the sky and you arrive in it.
3. **It flows.** Colour runs from one region into the next along wandering borders, never a square of sectors. As the ship moves the sky changes smoothly, with no repaint and no hitch; after a jump it swells in over about a second.
4. **One universe for everyone.** The colours are the universe’s own, worked out from where a place is and nothing else: no dice at runtime, no clock, nothing a pilot’s machine decides. Two pilots at one place see one sky, on every visit, with nothing to send or store. It is how the Expanse’s worlds are shared already.
5. **What is there wears it.** A region’s colour on the sky, its colour on the nav map and what is generated in it agree: a reef is where the nebula pockets are thick, a nursery where stars are forming, and the Expanse’s nebulae take a colour from the region they are in.
6. **Lit by it, a little.** In a region’s light the shade on a hull or a rock leans toward its colour, by no more than a third. Each world’s own star (the key, 2.35) is untouched. In the Core the light is exactly today’s.
7. **Home is still home.** At the home poses the sky is today’s picture, sharper, with faint tints low on the sky toward the regions round it.
8. **No dearer.** The sky’s textures hold no more pixels than today’s cube, a frame costs no more at the checked poses, and draw calls are level.

## The design

### A. The colour of space (`src/lib/space/colour.js`, pure, tested)

The one source the sky, the chart and the light read. It sits beside `regions.js` and knows no world.

- `KIND_COLOURS`: the seven kinds’ colours, moved here from `chart/regionMarks.js` (which re-exports them as `AREA_COLOURS`, so the chart is as it was), and `KIND_GLOW`: how much each kind lights its space, from the Quiet’s almost nothing to a reef’s and a nursery’s most.
- `regionLook(rx, rz) → { colour, glow }`: a region’s own shade, its kind’s colour turned a little by the region’s numbers (the integer hash `regions.js` already uses), so two reefs are not one violet. Linear `[r, g, b]`.
- `spaceColourAt(x, z) → { colour, glow }`: the field. The four regions round a point are blended smoothly, and the point is first pushed about by a slow noise, so a border wanders by up to about a sector. The noise is a hash of whole numbers, as everything in `lib/space` is.

The Core’s sector has no glow, and the field comes up from nothing over the sector round it.

### B. The galaxy’s heart (`src/components/universe/sky/place.js`, pure, tested)

The band and its gold core stay the sky’s far ground, and the core becomes a place, so the picture at home does not move.

- `HEART`: 480,000 units (four sectors, `HEART_OUT`) from the home sun along the bearing the sky already has, about `[−449,964, 0, 167,130]`. The Old Roads lie most of the way along that line. `REACH`, the disc’s radius, is 1,388,461, so that home’s distance over it is Kashyyyk’s over the galaxy’s `RIM`.
- `vantageAt([x, y, z]) → { core, near, side, inside }`: the unit way to the heart, `sky.js`’s own curves (`setSystem`’s) of the distance over `REACH`, and `inside`, 0 until the last tenth of the way in and 1 at the heart, where the way to it means nothing.
- `spaceLightAt([x, y, z]) → { colour, k }`: the light of space at a point for the lighting: the field’s there and the heart’s, `k` from 0 to 1.

### C. Shapes baked, colour live (`sky/fields.js`, `sky/shaders.js`, `sky/index.js`)

Today’s `BAKE_FRAG` does two things at once: it reads noise (dear, and the same wherever you are) and turns it into colour (cheap, and what depends on where you are). The map’s sky splits them.

- **Baked, once** (`fields.js`): the noise alone, into two 8-bit cubes with no colour in them. One holds the clouds, the lanes, the drifting dust and the band’s slow warp; the other the fine knots, the threads, the red knots’ field and the blue clusters’. Same noise, seed and warp as today, so every shape lands where it does now.
- **Live, every frame** (`shaders.js`): `BAKE_FRAG`’s colour sums and `LOOK_FRAG`’s finish in one pass, in float:
  - the band, its two star colours and the heart’s bulge, from the vantage (B);
  - the regions’ light, from the glow map (D), cut by the same clouds and dust so it is gas with edges and never an airbrush;
  - the dust’s reddening, the far galaxies, the easing under 1 that keeps a hue;
  - then the grain, the map’s deep mode, the band’s own stars and the dither, as `LOOK_FRAG` has them.
- **Why this is sharp.** A cloud’s edge is a threshold on a smooth field. Stretched after the threshold, as now, the edge is a blur; thresholded after the stretch, it is an edge at the screen’s pixels. Where the cube runs out (a pixel of it over more than one of the screen’s, by `fwidth`), two finer octaves from the tiling grain map are added to a field before its threshold, so a stretched edge has detail of the right kind and an unstretched one is as baked.
- **Sizes.** Two cubes at about 0.7 of today’s side a tier (1,440, 1,088, 720, 360): no more pixels than the one they replace. Never baked again.
- `createBand({ renderer, small, level }) → { mesh, prepare(), bake(), setVantage(v), setGlow(texture), setDeep(k), dispose() }`.

`galaxy/sky.js` gains one option, `band: false`: its sphere is not drawn and nothing is baked. The map keeps `createSky` for the live stars. The galaxy passes nothing and draws as it does; `nodes/sky.js` is not touched.

### D. The glow map: what each direction looks like (`sky/glow.js`, pure, tested)

`skyGlow(point, out)` fills a small picture of the whole sky, 48 directions round by 24 up: for each, the field (A) summed along the way out from `point`, nearer gas counting for more, thinning with height off the plane (the regions lie on the level) and with distance, out to about twenty sectors. A region ahead is a glow on the horizon; alongside, a wide one; round you, the whole map.

- It is plain numbers from plain numbers: the same `point` gives the same picture on every machine.
- It is made a slice a frame (under a millisecond), started again when the ship has moved a few thousand units, and the picture drawn eases toward the newest, so nothing pops.
- The shader reads it smoothly; it is 1,152 pixels of colour, and the sharp shapes are the cubes’.

### E. The map’s sky follows the ship (`mapSky.js`, one line in `scene.js`)

`createMapSky` makes the stars and the band, bakes the fields where it baked the cube (under the intro, through `prepFrame`), and gains `update(camLocal, dt)`: the vantage and the glow map for the camera’s place in the map, eased, set at once under reduced motion. `scene.js` calls it where it already moves the sky to the camera.

### F. The light (`lighting.js`)

`lightAt(point, { space })`, `space` being `place.js`’s light there, passed as `nova` is now:

- the ambient goes `0.35 k` of the way to the colour and is `1 + 0.25 k` as strong;
- the map’s own cool fill (the one used when no second star counts) goes `0.3 k` of the way to it; a second star’s fill is left alone;
- the key is not touched, and a nebula’s tint is laid over this as now.

With `k` at 0, as it is all through the Core, the numbers are today’s to the last digit, and a test says so.

### G. What is there wears it (`universe/nebula/expanse.js`)

A region’s kind already decides what its sectors make. One thing is added, in the drawing and not in the generator’s rows (the fingerprinted sectors stand): an Expanse nebula’s second colour is the field’s where it is, in place of a hue from its own seed. So the gas you fly into is the colour you saw on the sky.

### H. What does not change

- The `/galaxy` world’s sky and its node twin.
- The generator’s rows, ids and fingerprints, and the nav map’s colours.
- The live stars’ places: they are at infinity. So are the band’s cloud shapes; it is their colour and the heart that are places.
- What metal reflects (`createSpaceEnvironment`, the `sky-glow` map).

## Tests and checks

- `lib/space/colour.test.js`: a region’s look is the same every time and within its kind’s family; the field is continuous across a region’s border and across a sector’s; no glow in the Core; the chart’s colours are the ones it had.
- `sky/place.test.js`: at the home sun `vantageAt` gives the numbers `setSystem` gives Kashyyyk; `near` only rises along the line to the heart; nothing jumps crossing it; `spaceLightAt` is 0 in the Core.
- `sky/glow.test.js`: the same point gives the same picture; a bright region east of the point lights the east of the picture and not the west; nearer, it is brighter and wider; inside, all round; a slice at a time gives the picture made at once.
- `lighting.test.js`: no `space`, or `k` at 0, changes nothing; at `k` 1 the ambient and the cool fill move by what F says and no more; the key is the same.
- `mapSky.test.js`, `sky/index.test.js`, `nebula/expanse.test.js`: the sky made with `band: false`; the fields baked after `prepFrame`; `update` handing the vantage and the glow on; `dispose` freeing both cubes; a nebula’s second colour its region’s.
- Poses (`poses.js`, named only, as the endless ones are): `heartward` (two sectors along the line, facing the heart), `heart`, and `region-edge` and `region-in` (outside and inside the nearest bright generated region to home).
- `scripts/universe-check.mjs` before and after, on high, mid and low, at `far-rim`, `old-rim` and `above-core`, and once at `--dpr 2`: the after sharper by the sky’s edge density, draw calls level, frame time within the run’s noise. The new poses after only. The pictures and numbers go in `docs/superpowers/evidence/sky-where-you-are/`.
- `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`.

## Docs

- A decision, `docs/decisions/2026-12-03-the-sky-is-what-is-out-there.md`. It amends section D of the endless universe’s design (“only what is truly at infinity rides the camera”): the stars and the band’s shapes still do; its colours and its heart do not.
- `docs/architecture.md`’s lines on the map’s sky, and the universe’s hand-off: what landed, and under Left, the node twin this sky will want when the map moves to the node renderer.

## Risks

- **The look drifts at home.** The colour maths is `BAKE_FRAG`’s moved, not rewritten, and the regions’ light is faint from the Core. The home poses are compared before and after; a drift past those tints is a bug in the move.
- **Colour everywhere is mud.** A sky lit from every side is grey. The Quiet is the commonest kind and glows least, far light thins, and the glow map’s strength is one number; the check’s pictures decide it.
- **Eight bits a field.** A threshold spans about sixty steps of a field, and the fields are dithered as the cube is now. If steps show in the faint band, the cubes go to half floats where the chip can draw to them.
- **A weak chip.** A sky pixel costs two more texture reads and six more of the grain map than now. If the low tier’s frame time moves, the added octaves are left off there.
