# The band’s noise is baked only as fine as its cubes can hold, and the rest is added at the screen’s pixels

## Context

The owner, 2026-12-09: “it’s really fuzzy in the sky with textures”. The band is fbm baked into two cubes with no colour (`sky/fields.js`) and coloured every frame (`sky/shaders.js`). The camera sees 34° up and down, so a face needs H / tan 17°, about 3.27 times the screen’s height, of texels for one a pixel: about 3,500 at 1080p. The field cubes are 304, 608, 928 and 1,216 a face (low to ultra), so at 1080p and up each texel was spread over about 4 to 6 pixels. The bake held all seven octaves of the clouds, lanes and dust (A) and all four of the knots, threads, red knots and blue clusters (B), the finest of them cells smaller than a texel. They aliased into blotches a texel across, and bilinear filtering smeared those blotches over the pixels: the soft, mottled “texture” look. A grain added over the top hid it at the lanes’ edges and nowhere else.

What sharp sky renderers do: a sky cube is made big enough for one texel a pixel (a game’s skybox is 2,048 to 4,096 a face), or the noise is band-limited, so a texture holds only the frequencies it can and the finer ones are worked out per pixel, each faded out before it is finer than a pixel (filtering procedural noise, after Inigo Quilez); a magnified texture is read with a cubic filter, not a linear one (Catmull-Rom in five bilinear reads, after Jorge Jimenez and Matt Pettineo). A face of 3,500 is about 290 MB a cube even in bytes, two of them, baked again behind every jump: too much for the phones the map runs on.

## Decision

The frequencies are split. Each cube holds only the octaves with two and a half texels a cell or more (`sky/fine.js`’s `fineCut`: 4 of A and 3 of B on mid and high, 5 and 4 on ultra), the rest standing at their mean, so the bake has nothing finer than it can hold. The look reads the cubes with Catmull-Rom on each face’s own texel grid (`cubeSharp`) and adds the missing octaves at the screen’s pixels from a 64³ tiling noise volume made in code (`skyFine`, four channels of value noise, 1 MB), each at its share of its fbm and faded in only where its cells are 1.5 to 3 pixels or bigger (`fineShown`), so none shimmers as the view turns. The low tier and a small screen bake every octave and read the cubes as before.

## Consequences

- The band is as sharp as the pixels at any cube size, and a bigger cube is still better: it holds more octaves along the domain warp. The grain the look laid over the band (its old `SKY_FINE` block) is gone with the blotches: at 2,560 × 1,440 the clouds are clean where they were a sandy speckle, and measure 10 to 15% less energy at 1.5 to 4 pixels, which was the speckle’s ([the evidence](../superpowers/evidence/sharp-sky/README.md)).
- A lane’s, the dust’s and a thread’s edge take the added octaves at their own share (`sky/index.js`’s `LOOK.fineEdge`, 1): at 2.5, the old grain’s gain, they broke into spots a few pixels across.
- No draw is added: the same mesh, five reads a cube where there was one, and up to three volume reads an octave added. The volume takes about 38 ms to make, once, on the first sky that wants it; the nebulae’s own volume takes 80 to 148 ms.
- The added octaves follow the band’s tilt but not the bake’s domain warp, which isn’t known per pixel: close up, the finest detail is less stretched along the filaments than the bake’s.
- Proved in Lean (`proofs/Proofs/Fine.lean`): with every octave shown whole at a gain of 1, the cube’s held octaves and their means plus the octaves added are the whole fbm again; what is added never outweighs what it stands for; `fineShown` lies in [0, 1], never more for a finer octave; and `cubeSharp`’s five reads’ weights sum to between 63/64 and 1, never nothing. The cubic overshoots a hard step by up to 0.29 of it, so its read is held to what a cube stores.
- Seen in software GL only: wants a look on a real chip, a phone and a 4K screen.

## Revisit when

- The phones the map runs on can bake a face of 3,500 a jump.
- The domain warp is wanted on the finest detail too (a warp channel in a cube).
- A real chip shows the cubic reads costing a frame on a mid device.
