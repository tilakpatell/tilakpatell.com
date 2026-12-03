# The universe’s sky, sharp, and generated from what is really out there. The design

> “I like the space background, it just seems blurry. And if we travel in the infinite universe, a yellow portion of the universe, if we go closer to it, becomes more yellow, etc. It should just be like the east part of the universe is yellow because the background is like that.”
>
> Asked which, of the sky alone or the sky and the light on things: “Both, but with balance obviously.”
>
> Of a first draft that made one gold place on the sky: “Don’t just make sectors and directions gold. It should flow with the universe, and remember it’s multiplayer, so this should generate the worlds and stuff and save what each direction looks like. It’s like actual space.”
>
> Of a second draft that washed one set of baked clouds in each region’s colour: “I want it so it uniquely generates, not just baked. Look at GitHub repos and video game code to help you.”
>
> And of the far band, which that draft made once: “Change on long journeys as well, and make it so we load when we do the jump animation.”

What other games and tools do, and what this takes from each, is `docs/research/2026-12-03-generated-skies.md`.

## What is wrong today

Measured on `main` at `648d493f`, headless, 1280 × 720, high (`scripts/universe-check.mjs --poses far-rim,old-rim,above-core`):

- **The clouds are stretched.** `galaxy/sky.js` paints the galaxy once into a cube (`bakeSize`: 2,048 px a face on ultra, 1,536 high, 1,024 mid, 512 low or small) and the sphere looks it up. The map’s lens is 34° tall (`flight.js`’s `FOV`), so a face’s middle gives N / 2 painted pixels a radian against 1.635 H screen pixels: each painted pixel covers 3.27 H / N screen pixels each way. That is 2.3 at 1,080 rows on high, 3.5 on mid, and 5 to 6 on a 2× screen. Only what `LOOK_FRAG` draws live (the stars, the grain) is sharp.
- **The sky is a picture of nowhere.** `mapSky.js` sets it once as Kashyyyk’s in the Star Wars galaxy. Its gold is that galaxy’s core, west and a little south of home; fly a hundred sectors toward it and it is the same size and colour. Meanwhile the universe does have a geography: past the Core and the neighbourhoods it falls into regions of 3 × 3 sectors (`lib/space/regions.js`), each of a kind (a nebula reef, a star nursery, the Rime, a graveyard, a haven, a forge, the Quiet) that shapes what is generated there (`expanse/gen/extras/region.js`) and has a colour on the nav map (`chart/regionMarks.js`’s `AREA_COLOURS`). None of it shows on the sky.

## What done looks like

1. **Sharp.** The band’s clouds, lanes and threads have edges at the screen’s own pixels on every tier and at any canvas size, a 2× screen included.
2. **What is out there.** Every region round you is on the sky in the direction it really lies, as gas of its own: a nursery’s gold pillars, a reef’s violet veils, the Rime’s thin pale haze. The nearer, the bigger and brighter; inside one, it is all round you. The galaxy’s gold heart, already on the sky, is one of those places, the biggest. Fly at anything on the sky and you arrive in it.
3. **Generated, each its own.** No region’s gas is a picture, and no two are alike: how many bodies it has, their size, how twisted and how fine their gas is, and their colours all come from the region’s own numbers. The sky at a place is that gas seen from the place, made on the spot.
4. **It flows.** Gas and colour run from one region into the next along wandering borders, never a square of sectors. As the ship moves the sky is made again a little at a time and eased in, with no hitch; a jump arrives under a sky made behind its flash.
5. **One universe for everyone.** The colours are the universe’s own, worked out from where a place is and nothing else: no dice at runtime, no clock, nothing a pilot’s machine decides. Two pilots at one place see one sky, on every visit, with nothing to send or store. It is how the Expanse’s worlds are shared already.
6. **What is there wears it.** A region’s colour on the sky, its colour on the nav map and what is generated in it agree: a reef is where the nebula pockets are thick, a nursery where stars are forming, and the Expanse’s nebulae take a colour from the region they are in.
7. **Lit by it, a little.** In a region’s light the shade on a hull or a rock leans toward its colour, by no more than a third. Each world’s own star (the key, 2.35) is untouched. In the Core the light is exactly today’s.
8. **Home is still home.** At the home poses the sky is today’s picture, sharper, with the nearest regions’ gas faint and low on the sky.
9. **No dearer.** The sky’s textures hold about what today’s cube does, a frame costs no more at the checked poses (the gas is made a slice a frame, under a millisecond of the chip), and draw calls are level.

## The design

### A. The gas of space (`src/lib/space/gas.js`, pure, tested)

The one source the sky, the chart and the light read. It sits beside `regions.js` and knows no world.

- `KIND_COLOURS`: the seven kinds’ colours, moved here from `chart/regionMarks.js` (which re-exports them as `AREA_COLOURS`, so the chart is as it was), and `KIND_GLOW`: how much each kind lights its space, from the Quiet’s almost nothing to a reef’s and a nursery’s most.
- `regionLook(rx, rz) → { colour, glow }`: a region’s own shade, its kind’s colour turned a little by the region’s numbers (the integer hash `regions.js` already uses), so two reefs are not one violet. Linear `[r, g, b]`.
- `regionGas(rx, rz) → [{ at, r, colours, seed, form, fine, dust }]`: the region’s gas, one to three bodies from the region’s numbers, each a place in the world with a radius (a third to two thirds of a region), three colours round the region’s shade, a seed, a form the nebula renderer already knows (`'cloud'`, `'shell'`, `'nursery'`: a reef mostly clouds, a graveyard shells, a nursery nurseries), how fine its gas is (haze to filaments, space-3d’s falloff) and how much dust lies in it. The Quiet has none, or one faint one.
- `gasNear([x, y, z], most) → [body]`: the bodies that count from a point, the biggest on its sky first.
- `spaceColourAt(x, z) → { colour, glow }`: the field, for the light and for what is generated. The four regions round a point are blended smoothly, and the point is first pushed about by a slow noise, so a border wanders by up to about a sector. The noise is a hash of whole numbers, as everything in `lib/space` is.

The Core’s sector has no glow and no gas of its own, and the field comes up from nothing over the sector round it.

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
  - the regions’ gas (D) laid over it, behind the band’s own dust;
  - the dust’s reddening, the far galaxies, the easing under 1 that keeps a hue;
  - then the grain, the map’s deep mode, the band’s own stars and the dither, as `LOOK_FRAG` has them.
- **Why this is sharp.** A cloud’s edge is a threshold on a smooth field. Stretched after the threshold, as now, the edge is a blur; thresholded after the stretch, it is an edge at the screen’s pixels. Where the cube runs out (a pixel of it over more than one of the screen’s, by `fwidth`), two finer octaves from the tiling grain map are added to a field before its threshold, so a stretched edge has detail of the right kind and an unstretched one is as baked.
- **Sizes, to start from.** Two cubes at 0.6 of today’s side a tier (1,216, 928, 608, 304), and the gas’s two (D) at 0.375 (768, 576, 384, 192): together the pixels of the one they replace. The check’s pictures settle them.
- **The band changes on a long journey.** Its noise is read at the direction plus the place over eight sectors (`BAND_DRIFT`), so at home it is today’s band to the pixel, four sectors on its clouds have plainly moved, and sixteen on it is another band. It is made again only behind a jump (E), when the ship is half a sector or more from where it was last made; cruising, it stays as it is and its colour, its heart and the gas (D) do the changing.
- `createBand({ renderer, small, level }) → { mesh, prepare(), bake(), setVantage(v), setGas(a, b, mix), setDeep(k), dispose() }`.

`galaxy/sky.js` gains one option, `band: false`: its sphere is not drawn and nothing is baked. The map keeps `createSky` for the live stars. The galaxy passes nothing and draws as it does; `nodes/sky.js` is not touched.

### D. The gas, generated where you are (`sky/gas.js` pure and tested, `sky/gasPass.js`)

The sky’s gas at a place is the regions’ bodies (A) marched from that place, as the map’s nebulae are marched, by the same field (`nebula/shaders.js`’s `FIELD`, the tiling noise volume): the gas you see on the sky is the gas, and one maths draws both.

- `gasFor(point) → { bodies, key }` (`gas.js`): the sixteen bodies that count from there, written round the point (so nothing in a uniform is bigger than the sky), and a key that changes when the picture would.
- `gasPass.js` draws them into a small cube from the point: for each direction, steps out through the bodies, light added and dust taking it by its depth (Beer–Lambert, the blue first), nearer gas over further. It keeps colour, and how much gas lies that way.
- **A face a frame.** Six frames make a sky. It is made again when the ship has moved a few thousand units (less in thick gas, more in the open), into a second cube, and the two are eased across over a second. A jump’s sky is made in the dark of its tunnel, whole (E).
- **Sharp all the same.** The gas is soft by nature and its cube is small. Each frame the look-up wears its edges away with the fine grain (the amount of gas is a field, the edge a threshold on it, as C), so a wisp’s edge is at the screen’s pixels.
- The same `point` gives the same bodies and so the same sky on every machine: the numbers are A’s, and the pass has no clock and no dice in it.

### E. The map’s sky follows the ship (`mapSky.js`, a few lines in `scene.js` and `pages/Universe.jsx`)

`createMapSky` makes the stars and the band, bakes the fields where it baked the cube (under the intro, through `prepFrame`), and gains `update(camLocal, dt)`: the vantage and the gas for the camera’s place in the map, eased, set at once under reduced motion. 

**A jump loads the sky.** The scene already puts the ship where it comes out under the jump’s flash, 1.2 seconds in (`HYPER.flash`), with the tunnel covering the view until 1,950 ms (`hyperspace3d/timeline.js`). At that moment it calls `jumpTo(point, { done })` with the real park. From then the band’s two cubes are drawn again in place for that place’s drift, a face a frame, twelve in all (none when the jump is under half a sector from where they were last made), the gas of the place beside them, and `done` is called once both are in. `Universe.jsx` takes a hold on the tunnel at `jump` (`holdJump`, as the galaxy holds it while a system is built) and lets it go when the scene says `{ type: 'sky' }`, or after two and a half seconds whatever happens, so the tunnel clears onto the finished sky. Any other leap of half a sector or more in a frame (a portal, a rift) is taken for a jump too, with no hold. *(As built: the first draft made the sky from 450 ms into the jump, at a guessed park; the crews’ other jumps, Rick’s portal and the RV’s Blue Sky, are only surely dark at their flash, and the park is only known at the arrival.)*

### F. The light (`lighting.js`)

`lightAt(point, { space })`, `space` being `place.js`’s light there, passed as `nova` is now:

- the ambient goes `0.45 k` of the way to the colour and is `1 + 0.25 k` as strong (first `0.35 k`: at the heart the hull stayed slate blue against a gold sky, so both leans went up a tenth, still under half);
- the map’s own cool fill (the one used when no second star counts) goes `0.4 k` of the way to it; a second star’s fill is left alone;
- the key is not touched, and a nebula’s tint is laid over this as now.

With `k` at 0, as it is all through the Core, the numbers are today’s to the last digit, and a test says so.

### G. What is there wears it (`universe/nebula/expanse.js`)

A region’s kind already decides what its sectors make, and now its gas too. One more thing is added, in the drawing and not in the generator’s rows (the fingerprinted sectors stand): an Expanse nebula’s second colour is the field’s where it is, in place of a hue from its own seed. So the small clouds you fly into are the colour of the great one you saw on the sky.

### H. What does not change

- The `/galaxy` world’s sky and its node twin.
- The generator’s rows, ids and fingerprints, and the nav map’s colours.
- The live stars’ places: they are the far galaxy’s.
- The nebula renderer: the regions’ gas is the sky’s, not sixteen more clouds marched every frame.
- What metal reflects (`createSpaceEnvironment`, the `sky-glow` map).

## Tests and checks

- `lib/space/gas.test.js`: a region’s look and its gas are the same every time; two regions of a kind differ in bodies, size, fineness and shade; every body lies within its region’s reach; the field is continuous across a region’s border and a sector’s; no glow and no gas in the Core; `gasNear` puts the biggest on the sky first; the chart’s colours are the ones it had.
- `sky/place.test.js`: at the home sun `vantageAt` gives the numbers `setSystem` gives Kashyyyk; `near` only rises along the line to the heart; nothing jumps crossing it; `spaceLightAt` is 0 in the Core.
- `sky/gas.test.js`: the same point gives the same bodies and key; a body east of the point is written to the east; the key holds while the ship drifts a little and changes when it has gone far enough, sooner in thick gas; never more than sixteen.
- `sky/gasPass.test.js` (a fake renderer, as `galaxy/sky.test.js` has): a face a frame, the cubes swapped only when all six are drawn, a jump’s sky made whole, the renderer left as it was, both cubes freed.
- `lighting.test.js`: no `space`, or `k` at 0, changes nothing; at `k` 1 the ambient and the cool fill move by what F says and no more; the key is the same.
- `mapSky.test.js`, `sky/index.test.js`, `nebula/expanse.test.js`: the sky made with `band: false`; the fields baked after `prepFrame`; `update` handing the vantage and the gas on; `jumpTo` making a place’s gas at once and the band only once dark and only half a sector on, then saying it is ready; `dispose` freeing both cubes; a nebula’s second colour its region’s.
- Poses (`poses.js`, named only, as the endless ones are): `heartward` (two sectors along the line, facing the heart), `heart`, and `region-edge` and `region-in` (outside and inside the nearest bright generated region to home), and `region-other` (inside the next one of the same kind, to see that it is another).
- `scripts/universe-check.mjs` before and after, on high, mid and low, at `far-rim`, `old-rim` and `above-core`, and once at `--dpr 2`: the after sharper by the sky’s edge density, draw calls level, frame time within the run’s noise. The new poses after only. The pictures and numbers go in `docs/superpowers/evidence/sky-where-you-are/`.
- `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`.

## Docs

- The research, `docs/research/2026-12-03-generated-skies.md` (in this commit).

- A decision, `docs/decisions/2026-12-03-the-sky-is-what-is-out-there.md`. It amends section D of the endless universe’s design (“only what is truly at infinity rides the camera”): the stars and the band’s shapes still do; its colours and its heart do not.
- `docs/architecture.md`’s lines on the map’s sky, and the universe’s hand-off: what landed, and under Left, the node twin this sky will want when the map moves to the node renderer.

## Risks

- **The look drifts at home.** The colour maths is `BAKE_FRAG`’s moved, not rewritten, and the regions’ light is faint from the Core. The home poses are compared before and after; a drift past those tints is a bug in the move.
- **Gas everywhere is mud.** A sky lit from every side is grey. The Quiet is the commonest kind and has all but none, far gas thins, and the gas’s strength is one number; the check’s pictures decide it.
- **A stale sky.** Between two makings the gas does not shift as the ship moves. The bodies are a hundred thousand units and more across, and a ship at the pulse drive covers a few thousand between makings, so the step is under a degree; if it shows, the makings come closer together.
- **A long jump’s load.** Twelve faces and the gas’s six in the tunnel’s dark is about a second of a middling chip, and the hold lets a slow one take up to two and a half. A ship that crosses sectors on the pulse drive alone keeps the band it left with until its next jump.
- **Eight bits a field.** A threshold spans about sixty steps of a field, and the fields are dithered as the cube is now. If steps show in the faint band, the cubes go to half floats where the chip can draw to them.
- **A weak chip.** A sky pixel costs three more texture reads and six more of the grain map than now, and one frame in a few draws a face of the gas. If the low tier’s frame time moves, the added octaves are left off there and the gas’s steps are fewer.
