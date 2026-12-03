# The sky is a galaxy seen from inside, and the far lights are suns

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/components/galaxy/sky.js` and `nodes/sky.js`, `src/components/universe/{farStars,deepspace,sun,sunNodes,lighting,scene}.js`, `src/components/expanse/scene/giants.js`

## Context

The owner asked for the background of the universe map and of every system’s sky in the galaxy to look far better, then for the lighting and the bloom to be fixed with it. Looked at on `main` (headless, 1280 × 720, high; the pictures are `docs/superpowers/evidence/universe-sky/`):

- The galaxy’s band was one even haze, grey toward the rim and khaki toward the core, its dust a darker smear of the same colour. The live stars were white pins of one size.
- Far suns and the supergiants were flat cream discs with a hard edge. The far galaxies were dots scattered on a glow.
- Near the home sun a tan haze lay over a third of the frame. It read as bloom and was not: with the bloom off (`post.glowing(false)`) the picture was the same. It was the corona’s own light between its streamers, falling off too slowly.
- A rock’s or a hull’s far side was a flat lilac, with little dark to it: a fill of 0.45 and an ambient of 0.4, both violet, under a key of 2.35.

## Decision

- **The bake** (`BAKE_FRAG`): star clouds that stand apart with the dark between them, drawn out along the disc. The young blue-white of the arms toward the rim, old gold toward the core. Dust takes the blue first, so what is behind it goes amber, then rust, then out, and thin threads tear off the lanes. Red knots where stars are born, blue clusters beside them. The core runs ember to amber to gold. A nebula has a second colour at its thin edge and bright threads where its fronts fold. Faint far galaxies sit in the dark off the disc. What is brighter than the cube’s 8 bits is eased under 1 whole, its hue kept: cut a channel at a time, the core went green.
- **The look-up** (`LOOK_FRAG`): the band’s light breaks into stars at the screen’s own pixels, one to a cell of the cube’s faces at two sizes, tinted by the cloud each is in, never finer than a pixel. The map’s deep mode holds its colour as it dims.
- **The live stars**: the few biggest are hotter, on a wider sprite, with a halo and thin spikes; every tint is told apart more.
- **The far layer** (`farStars.js`): a self-lit disc is darker toward its limb with a corona past it; a supergiant is banded across its own turning, with a storm (`giants.js` hands it a `rough` under nought).
- **The far galaxies’ sheet** (`deepspace.js`’s `galaxyAtlas`): built from soft blobs along logarithmic arms, with dust down each arm’s inner edge, pink knots and a gold bulge.
- **The home sun**: the corona’s light between the streamers is gone within a radius of the edge; the streamers reach as far as they did. Its hottest patches go whiter.
- **The shade**: the fill at 0.36 and the ambient at 0.31, a fifth less of each and nearer the sky’s own blue. The key and the floor stay.

## Consequences

- No new draw, uniform, attribute, texture or dependency. Draw calls at the checked poses are level or lower (the numbers are in the evidence).
- `sky.test.js`’s fixture is untouched: the bake’s uniforms and the stars’ numbers are what they were. The picture moved on purpose.
- The bake reads about a tenth more noise a texel, once a system. The look-up reads two hashed cells a pixel every frame.
- `nodes/sky.js` carries all of it (`scripts/twin-parity.mjs galaxy:sky:` at 48.7 to 51.5 dB). `sunNodes.js` has the corona; its surface still waits, as it did.
- The bloom’s numbers (`look.js`’s `CHAIN`) are as they were: the wash was never the bloom’s.

## Revisit when

- A real chip shows the look-up’s stars shimmering as the camera turns, or under FSR at a low sharpness.
- A phone’s arrival in a system hitches on the bake.
- The map moves to the node renderer: `sunNodes.js` takes the sun’s surface.
