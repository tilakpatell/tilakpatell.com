# Shimmer: the survey

16 December 2026, on `main` at `6e350a123`. The owner: no shimmer anywhere, the Star Destroyer first. This is the measure before anything is changed: where the picture shimmers, by how much, and from what. Nothing is fixed here; each fix is a pull request of its own with this measure before and after ([what is left, in order](../../left/universe-flight/shimmer-the-fixes-the-survey-names-in-order.md)).

## How it is measured

`node scripts/shimmer-survey.mjs --quality high --out <dir>` with the dev server up (`npx vite --port 5173`): the flown Star Destroyer on the universe map, held at seven views (`scripts/lib/destroyer-views.mjs`, the hull measure's). At each, three frames: one, the same camera a few frames later, and the camera turned 0.004 radians (0.23 degrees, four to five pixels of this frame) where it stands. `scripts/lib/photoreal.mjs`'s `shimmerExcess` lays the frames over each other to an eighth of a pixel and gives the fine detail that changed as a share of the fine detail there is, less what changed with the camera still.

- **What the number means.** The measure reads a picture whose finest detail is a pixel wide as 4%, one whose detail is half a pixel wide as 24% and one a third of a pixel wide, or a point snapped to the nearest pixel, as about 60% (points drawn as Gaussians of that width, moved 4.58 pixels). The Astra judge calls 3 to 17% stable and over 25% a fault; the same line is used here. So a number over 25% says detail finer than a pixel is reaching the screen.
- **The hull's pixels alone.** The map's stars are points and read as shimmer by themselves, and its sky changes with the camera still where the star is in the frame. The hull is drawn once in a flat green and every hull number counts those pixels and two round them (`hullMask`).
- **The cause, by taking one thing away** and measuring again: the highlights (every hull material rough, unmetalled, no sky reflection), the normal maps, the bloom, the anisotropy (16 to 1), and last the maps and the light altogether (the hull in `MeshNormalMaterial`: the bare mesh).
- **What was drawn.** A 1,280 x 720 window at a pixel ratio of 1, quality High, software GL (SwiftShader), the classic renderer. High's row draws the map's scene at 1.25 times the canvas at the least (`lib/device.js`'s `minRatio`), so the scene was 1,600 x 900 with 2 samples a pixel (`samplesAt`: 2 from a drawn ratio of 1.25), folded down to the canvas by the finish, with no SMAA pass; the hull's maps asked for an anisotropy of 16. The hull was 28 meshes and 963,000 triangles, 33,000 instanced boxes among them. Software GL runs the same shaders and takes the same samples as a chip; a chip's own filtering can differ, and nothing here has been seen on one.
- Two runs of one view differ by under a point on the hull (in sun 39.8 and 39.2%, from below 41.7 and 41.4%), so a difference under four is not read as a cause. The sky's own number is steady where the sky has detail (in sun 53.7 and 54.1%) and is not where it has next to none (from below, 5% of the frame: 30 and 51%).

## The Star Destroyer on the universe map

Share of the hull's fine detail that changed from the turn alone, in per cent ([the numbers](2026-12-16-destroyer-high.json)). "Bare mesh" is the same with no map and no light; "maps" is the rest. The four columns after it are how far the shimmer fell with that one thing taken away.

| view | hull, share of frame | shimmer | at rest | bare mesh | maps | no highlights | no normal maps | no bloom | anisotropy 1 | cause |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| in sun, 1.4 lengths off | 12 | **40** | 0 | 29 | 11 | -1 | -2 | -2 | -1 | mesh |
| its shadowed side | 14 | **42** | 1 | 30 | 12 | 4 | 2 | 2 | 2 | mesh |
| against the star | 10 | **32** | 0 | 22 | 10 | 2 | 3 | 2 | 1 | mesh |
| from the side, 1.5 lengths | 9 | **28** | 0 | 21 | 7 | -1 | -1 | -1 | -1 | mesh |
| from below | 37 | **42** | 0 | 33 | 9 | 0 | 0 | -1 | 0 | mesh |
| close on the plates | 74 | **27** | 0 | 28 | -1 | -1 | 2 | 0 | 3 | mesh |
| close on the engines | 31 | **32** | 0 | 24 | 8 | 3 | 2 | 2 | 2 | mesh |

What it says:

1. **Every view is over the line, 27 to 42%, and the mesh is most of it.** With no map and no light the hull still shimmers 21 to 33%: edges and parts under a pixel across (the galleries' instanced boxes, tubes and castings, the ports, the terraces' lips), drawn with two samples a pixel and folded down by a quarter. This is the first fix, and its first question is which of the three it is: the samples, the fold, or parts no sample count can hold.
2. **Highlights, normal maps, bloom and anisotropy are not causes on this hull at this size.** None moved a view by more than four points. The hull is rough, so there is little highlight to crawl; specular work belongs to smaller, glossier ships (below).
3. **The maps add 7 to 12 points** at range and nothing close up, and it is not the paint layer (`lib/three/hullSurface.js`): with the layer off (`--variants base,nopaint`, a second run) the view in sun read 43% against 39% and the view from below 41% against 41%. What is left is the colour map's own detail under a pixel (the plating's dark ports and panel lines).
4. **The hull holds still with the camera still** (0 to 1%).

## The sky behind it

The same frames with the hull hidden, the whole frame counted.

| view | fine detail, share of frame | shimmer from the turn | changed at rest |
| --- | --- | --- | --- |
| in sun | 8 | **54** | 1 |
| its shadowed side | 24 | 22 | **44** |
| against the star | 28 | 23 | **55** |
| from the side | 22 | **32** | 1 |
| from below | 5 | 30 (51 on a second run: too little sky to read) | 2 |
| close on the plates | 4 | **69** | 2 |
| close on the engines | 27 | 24 | **27** |

5. **The stars shimmer, 32 to 69%** where there is sky enough to read. They are point sprites, down to a pixel across (`lib/three/starLook.js`, `universe/farStars.js`, `universe/sky/catalogDraw.js`); which layer of the sky it is has not been told apart.
6. **Looking towards the star, a quarter to a half of the sky's fine detail changes with nothing moved.** Not placed: what is drawn only that way is the star itself, its shafts (`ShaftsPass`) and the dust it lights.

## Every renderer's edges, as the code has them

| where | how its edges are smoothed |
| --- | --- |
| the universe map, the galaxy's classic picture (`universe/post.js`) | multisampling by the drawn ratio, `lib/three/finish.js`'s `samplesAt`: 4 samples under 1.25, 2 to 1.75, none over; SMAA after the grade on High and Ultra where there are none; FSR 1 (EASU and RCAS) where the scene is drawn under the canvas |
| a classic world on the runtime (`runtime/chain.js`, `webgl.js`) | High and Ultra as above; Mid and Low SMAA alone; a software renderer on Low neither |
| a node world (`lib/three/light/post.js`) | TRAA, or TAAU where it upscales, and no multisampling with either; SMAA where TRAA cannot run (the node renderer on WebGL) or beside FSR 1 |
| the galaxy's node picture (`galaxy/nodes/post.js`, `surface/nodes/post.js`) | multisampling by the drawn ratio, as the map |
| Astra (`src/astra/render.js`) | its own edge resolve, after its host's `beforeResolve` |
| the Imperial tour (`runtime/imperial/`) | the budget's samples on its half-float target; the view outside 4 samples, none past 15 million pixels |
| a canvas of its own (the hero stage, the shipyard, the cruiser, the wardrobe, Metherria) | the context's own multisampling; Cybertron's backdrop, the mist, the dot matrix and the jump: none |

## Places not measured yet

Each is a row to measure with the same triple before it is touched; where a number exists it is another lane's, with its date.

| place | what is suspected or known | measure |
| --- | --- | --- |
| the Star Destroyer at Ultra (3,840 x 2,160) and Low, on a chip | the same mesh with 4 samples (Ultra at a ratio of 1) or SMAA alone (Low, and Ultra folded down) | owed: the desktop's run of this script |
| small ships on the map (fighters, the Falcon) | highlights crawling on glossy hulls ([the space light's hand-off](../../HANDOFF-space-light.md), "Specular shimmer on small ships") | none |
| Astra's far tree cards from 2 km | cards a pixel or two across, drawn or dropped by where the samples fall | 53 to 61% at 512 x 288 in software, 24.5% at 4K on the chip ([left](../../left/orbit-planets/astra-cover-the-far-tree-cards-shimmer-from-2km.md)) |
| Astra's bare ground (alpine, glacier, desert) | not placed | 93, 74, 58% at 512 x 288 ([left](../../left/orbit-planets/astra-ground-relief-and-drainage-on-by-default-the-measurements-owed.md)) |
| a ring's shadow strip far off | read at its finest level ([the space light's hand-off](../../HANDOFF-space-light.md)) | none |
| the Road, Hogwarts' grounds, Cybertron's trenches at Low | grass and thin bars; seen in software only ([the Road's](../../HANDOFF-the-road.md) and [the worlds'](../../HANDOFF-worlds.md) hand-offs) | none with this measure |
| aboard the Star Destroyer (the decks, the hangar) | lamps and gratings; another lane's rooms | none |
