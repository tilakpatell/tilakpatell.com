# The stars are the place’s own, and the band is made again in the open

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/universe/sky/{stars,starField,cube,fields,gasPass,shaders,index}.js`, `src/components/universe/mapSky.js`, `src/components/galaxy/sky.js`

It amends [the sky is what is out there](2026-12-03-the-sky-is-what-is-out-there.md), whose “Cruising never rebakes it” and “The live stars are still Kashyyyk’s set” are the two things this changes. The lanes’ design is `docs/superpowers/specs/2026-12-05-worlds-space-sky-free-roam-design.md` (S1).

## Context

Three things were left of the map’s sky, and one was found on the way.

- **The stars were one world’s.** The map borrowed the galaxy’s live stars as Kashyyyk has them: one set, thick toward where the heart lies from home, wherever the ship was. At the heart they were still strewn as from the rim.
- **They were an even salt.** Every live star was white or near it, most of a brightness, and the band’s own stars (the look’s `dustStar`) had three in ten within half of the brightest. A one-pixel point also hops from pixel to pixel as the ship turns.
- **A cruise kept an old band.** Its shapes were made again only behind a jump. The pulse drive covers a sector in 400 seconds, super speed in 133, so a long flight ended under the band it left with.
- **Found:** the gas’s whole face in one frame was the map’s worst frame on a cruise. In software, a frame at rest took about 470 ms and each of the six frames a gas sky was made in about 1,300 to 1,800.

## Decision

- **Stars have places** (`sky/stars.js`, pure; `sky/starField.js` draws). One catalogue fills a cell of space 32 sectors across, and the cells go on for ever, each cell’s stars of their own brightness. A star’s way on the sky is the way to it from the ship; its light falls with the square of how far it is. Half the stars are strewn through the cell, half lie in a thin sheet level with the ship, which from inside is the band. The vantage the band has (the heart’s way, how near, the empty side at the rim) thickens and warms them toward the heart. The vertex shader does the sums for every star from two small uniforms worked out in doubles, so no buffer is written after the first and nothing is made again as the ship flies.
- **No star is a place you could reach.** None comes nearer than 1.4 sectors (the generated sectors round the ship are places; these are the stars past them), and each is out before it wraps to the cell’s other side.
- **A star is a round light, not a lit pixel.** Three pixels across at least, its middle where the star truly is, so it moves a part of a pixel at a time; one too small for the pixels is dimmed and not widened.
- **Colour and brightness as a sky has them.** Colour by how hot: deep orange, gold, near white, blue-white, blue; one in twenty-five a cool giant. Brightness by the light that arrives, a fixed gain a doubling. The band’s own stars take a fourth and a sixth power where they took squares.
- **The band is made again in place, a strip a frame** (`cube.js`’s `part`, `mapSky.js`’s `CRUISE`). Every 1,500 units the ship flies, the two cubes are drawn again for where it is, 1, 2, 4 or 7 strips a face by tier. The step moves the noise by 0.0016, about one step of a field’s 255, so a face part made shows no edge and no second pair of cubes is held. A jump still makes it whole in its dark.
- **The gas is made in strips too** (`gasPass.js`’s `gasParts`: 1, 5, 12 and 21 a face). A sky begun in the open is finished before the next is begun. Whole faces only behind a jump.
- **The pace makes the strips finer** (`mapSky.setStep`, one line in `scene.js`’s `paceTo`): each step down, one more time the strips a face.
- **`galaxy/sky.js`** gains `stars: false`. `/galaxy` and its twin draw as they did.

## Consequences

- Draw calls and triangles are level: one set of points replaces one set of points, the same count a tier (12,000, 7,000, 3,000).
- The worst frame of a hop that makes a new sky, software GL, high: 1,836 ms on `main`, 797 here, against 470 to 560 at rest. The band’s strips do not show in the frame times at all.
- The home sky’s stars are other stars than they were. The band, the heart and the gas at home are as they were.
- A cruise slides the nearest stars past the far ones: about one pixel a second on the pulse drive at 720 rows, three at super speed.
- Memory is as it was: no cube was added.
- The numbers and pictures are in `docs/superpowers/evidence/sky-in-space/`.

## Revisit when

- A real chip shows the stars’ slide as a shimmer, or a strip of the gas as a hitch: `STAR_LOOK`, `gasParts` and `fieldParts` are the numbers.
- The map moves to the node renderer: `sky/` still has no twin, and the stars’ shader is one more to port.
- The galaxy’s own live stars are wanted round and coloured as these are: its `STAR_FRAG` and its twin’s `starMaterial` would both change, under `twin-parity galaxy:sky:`.
