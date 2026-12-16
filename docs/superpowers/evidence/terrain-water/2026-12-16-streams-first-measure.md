# Streams, first measure: valleys where there were none; the numbers not yet a proof

2026-12-16, branch `claude/terrain-water-and-city-ground`. `src/astra/streams.js` (the `streams` switch): three levels of drainage below `drainage.js`'s network, about 2.5 km, 320 m and 40 m apart on Pelara (u1:mw:0:2, r 6,626 km), each a function of the point. A river's bed rises from its receiver's water at S = 0.026 A^-0.45 (A in km²), never above a minimum cut under its own ground and never below its receiver's water, so profiles are concave, valleys deepen where the ground rises faster than that, and a hollow it cannot leave fills to its rim.

## What it looks like

Hillshades of `terrainHeight` at one land site of Pelara, today's ground on the left and with `streams` on the right (light from the north-west, no relief switch, no drainage switch):

- [20 m a pixel, 5 km across](2026-12-16-streams-hillshade-20m.png): the uplands cut by branching valleys up to about 130 m deep; today the same window is a smooth slope (32 m of relief in all).
- [5 m a pixel, 1.3 km across](2026-12-16-streams-hillshade-5m.png): valleys of the 320 m level with tributaries of the 40 m level running into them.
- [1 m a pixel, 256 m across](2026-12-16-streams-hillshade-1m.png) (streams only): channels that branch and join at an angle, valley sides that round over at their shoulders.

## The numbers

`CELLS=5,40,320 SITES=3 [STREAMS=1] node scripts/terrain-water-measure.mjs u1:mw:0:2 128`: 128 × 128 grids at three sites; each grid filled from its edge first; a hollow is land the fill raises by more than 2% of a cell; θ is fitted where 0.01 km² or more drains (the channel regime). A grid resolves a level at an eighth of its spacing (5 m for the 40 m level, 40 m for the 320 m level).

| ground | grid | hollows, share of land | θ |
| --- | --- | --- | --- |
| today | 5 m | 2.12% | −0.01 |
| | 40 m | 0.27% | 0.11 |
| | 320 m | 2.86% | 0.10 |
| `streams` | 5 m | 2.35% | 0.05 |
| | 40 m | 3.63% | 0.09 |

What it says, without dressing it up:
- The hillshades show valleys that drain, branch and deepen where today's ground has none. The tests hold that no stream returns to where it began and that water never rises downstream to where a stream ends.
- The measure does not yet show a gain. θ is about where today's ground has it, and at 40 m a grid sees more hollows (3.6% against 0.3%). Two reasons I can name. Channels a few metres wide on a 40 m grid alias into chains of pits. And the measure has never been run on real ground, so I don't know what a real 40 m grid scores. Today's ground scores well on hollows because a tilted plane drains perfectly.
- A Copernicus 30 m tile of the Appalachian Plateau (N37 W082: humid, forested, fully dissected hill country) was downloaded for that calibration. Reading it needs a GeoTIFF reader, which this session could not install. It is the first thing to do next.
- On very gentle ground the 40 m level leaves a fine dotted texture of small hollows (the 20 m hillshade, lower half). It should become flat lake beds or be left uncut.

## The shader against the CPU

`node src/astra/tests/streams-gpu.mjs` (software GL, 320 points round two sites, from `window()`'s tables of 64 × 64 nodes a level): depth worst 0.35 m (p95 0.18 m), nearest channel's distance worst 0.22 m. The shader places a point on its window's tangent plane in floats, a few decimetres on a world of Earth's size.

## Cost

CPU: about 0.02 ms a sample inside a grid, where neighbours share nodes; a lone sample far from any asked before builds its nodes, about 4 ms. A window of 64 × 64 nodes a level takes about a second to build. Nothing is drawn yet: `trStreams` is not called from `trHeight` and no window is baked in `render.js`.
