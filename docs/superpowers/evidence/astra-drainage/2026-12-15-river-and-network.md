# A river from 1.5 km, and the network (2026-12-15)

Astra's explorer page from Astra's tree (now `src/astra/`), Chromium with `--use-angle=swiftshader`, 960 × 540. Pelara (`u1:mw:0:2`), 1.5 km above 35.15N 68.44W, over the largest river near its western mountain belt, looking 0.6 rad down from the default, heading 0, at the explorer's start clock, clouds off, reduced motion. Left the baseline (every switch off: Astra at a9405ee), middle `?elevate=relief,drainage` (drainage stands on relief), right the meandering Mississippi from the ISS (NASA ISS062-E-121160, public domain; Earth Science and Remote Sensing Unit, NASA Johnson Space Center).

![Baseline, relief and drainage, the Mississippi](drainage-3up.jpg)

What it is: one node a cell on a cube-sphere grid of 6 × 320 × 320 (about 32 km on Pelara), each on the world's ground; a priority flood from the sea (Barnes, Lehman and Mulla 2014, method only) fills closed hollows to their spill, each node drains to its steepest lower neighbour, and every river merges with the next one down to the sea. A reach bends and meanders between its nodes. The ground is cut down to its channel (1.2 √(km² drained) metres wide), a floodplain six channels wide and walls of 9 to 24 degrees, never deeper than the area drained can cut; the relief flattens on the floodplain and the shading draws water in the channel. The table rides in the `uDEM` unit, which only Earth's grid reads, so no sampler is added.

The numbers, from `node --test src/astra/tests/drainage.mjs`:

- on Pelara, 2397 confluences of rivers that each drain 16 cells or more; the largest river drains 2896 cells (about 3 million km²)
- every land node checked (36 176) reaches the sea with its filled height falling at every step
- 43 of 60 reaches sampled are cut at their middle; the others already lie under their river's line
- the network builds in about 2.5 s on this machine, once a world
- the shader cuts within 8 cm of the CPU at 64 points along rivers (`node src/astra/tests/drainage-gpu.mjs`, run by hand: it needs Chromium)

From the frames above: the mean change of a pixel between the baseline and drainage is 5.4 levels of 255.

Cost with the switch on: up to eighteen texel reads and nine reaches per height sample on an ocean world, and the network's build when a world is first drawn. Nothing with it off.
