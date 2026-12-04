# The sky is what is out there

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/lib/space/gas.js`, `src/components/universe/sky/`, `src/components/universe/{mapSky,lighting,scene,poses}.js`, `src/components/universe/nebula/{shaders,expanse}.js`, `src/components/galaxy/sky.js`, `src/pages/Universe.jsx`

## Context

The owner liked the map’s sky and said three things were wrong with it.

- **It was blurry.** The galaxy was baked into one cube and looked up through the map’s 34° lens, so a texel of it covered two to six pixels of the screen.
- **It was nowhere.** The cube was baked once, as Kashyyyk sees the galaxy. The gold stayed in the west-south-west however far you flew at it. The Expanse’s regions, which have kinds and colours on the chart, had nothing on the sky.
- **It had to be real space.** His words: it should flow with the universe, be the same for every pilot, be generated for each place and not one picture recoloured, change on long journeys, and load during the jump. Later: a nebula on the sky must not be a round bubble.

Open projects were read first (`docs/research/2026-12-03-generated-skies.md`): space-3d makes a sky from a seed, each nebula with numbers of its own; Pioneer fills its sky from the systems really near; Gaia Sky draws a galaxy in channels.

## Decision

- **The gas of space is numbers** (`lib/space/gas.js`). A region has a shade of its kind’s colour and one to three great bodies of gas. Their count, places, sizes, forms, fineness, dust and colours come from the region’s own seed and nothing else, so every machine makes the same gas. A field blends neighbouring regions along borders that wander.
- **The heart is a place** (`sky/place.js`). Home is where Kashyyyk is in the galaxy; the heart is four sectors on along that bearing. The band’s uniforms come from the ship’s distance and bearing to it, by the same curves `setSystem` uses, so at home the picture is the one it was.
- **Shapes baked, colour live** (`sky/fields.js`, `sky/shaders.js`). The galaxy’s noise goes into two 8-bit cubes with no colour in them. Every frame one pass turns them into colour: the thresholds that make a cloud’s edge or a dust lane are taken at the screen’s pixels, after the stretch and not before it. Where a cube’s texel is wider than a pixel, finer grain is added before the threshold.
- **The gas is marched from where you are** (`sky/gas.js`, `sky/gasPass.js`). The sixteen bodies that count from the ship’s place are stepped through by the nebulae’s own field into a small cube, a face a frame. It is made again as the ship moves (every 2,000 units in thick gas, up to 12,000 in the open) and eased across over a second. A body’s density is raised to its own power, space-3d’s falloff: the same noise is a haze at 1 and filaments at 3.
- **A jump loads the sky** (`mapSky.js`, `Universe.jsx`). The band’s noise is read at the direction plus the place over eight sectors, so a long journey ends under another band. It is made again where a jump comes out, twelve faces at one a frame behind the flash and the tunnel, and the page holds the tunnel until the scene says the sky is made (two and a half seconds at most). A portal or a rift is taken for a jump too. Cruising never rebakes it.
- **The shade leans to the place** (`lighting.js`). The ambient goes up to 45% of the way to the colour of the space you are in, and the cool fill 40%. The key is not touched. In the Core the numbers are the old ones to the last digit.
- **No bubbles.** A far nebula’s painting (`nebula/shaders.js`’s `nebPainted`) had light left at the circle that bounds it, and read as a disc. How far it reaches each way is now a slow noise’s, so it has lobes and bays and ends before the circle. The sky’s gas bodies are drawn in and pushed about the same way. An Expanse nebula’s second colour is the field’s where it lies.
- **`galaxy/sky.js`** gains `band: false` and lends its noise and seed. `/galaxy` draws as it did.

## Consequences

- Software GL, high, 1280 × 720, full resolution (`--level 0`): a frame at `far-rim` 117.5 ms before and 120.9 after, at `above-core` 118.9 and 116.7; on the low tier at the step a weak chip settles on, 136.1 and 132.8, 133.8 and 128.1: the same, to the three or four in a hundred these move by run to run. The first draft read nineteen textures a pixel and cost 40 ms more; the grain went into one map and the gas into one read unless it is easing.
- Memory: two cubes at 0.6 of the old side and two at 0.375 are the pixels of the one they replace.
- The glsl-sites budget takes one site (`sky/shaders.js`’s `skyMaterial`, the one place the sky’s GLSL becomes a material); boundary breaks take one, a test’s: `mapSky.js` already imported the galaxy’s sky, and `mapSky.test.js` now holds home’s bearing to the galaxy’s own systems.
- The live stars are still Kashyyyk’s set and do not follow the ship.
- The near volume of a nebula keeps its ellipsoid envelope; only its far painting and the sky’s gas were reshaped.
- No line of Pioneer’s source is here (GPL 3): its ideas were re-made and it is credited in `CREDITS.md`.

## Revisit when

- A real chip shows a hitch when a face of the gas is drawn, or the jump’s tunnel visibly held.
- The band going stale on a long cruise on the pulse drive (no jump, so no rebake) is noticed.
- The map moves to the node renderer: `sky/` needs a node twin, as `galaxy/nodes/sky.js` is to `galaxy/sky.js`.
- The live stars should thin toward the rim and thicken toward the heart as the band does.
