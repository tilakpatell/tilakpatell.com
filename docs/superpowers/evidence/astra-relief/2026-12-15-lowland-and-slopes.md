# Lowland from 1.5 km, and slopes at every scale (2026-12-15)

Astra's explorer page from Astra's tree (now `src/astra/`), Chromium with `--use-angle=swiftshader`, 960 × 540. Pelara (`u1:mw:0:2`), 1.5 km above 35.15N 68.44W, looking 0.6 rad down from the default, heading 0, at the explorer's start clock, clouds off, reduced motion. Left the baseline (every switch off: Astra at a9405ee), middle `?elevate=relief`, right the ridges and valleys of the upper Mississippi from the ISS (NASA ISS070-E-34898, public domain; Earth Science and Remote Sensing Unit, NASA Johnson Space Center).

![Baseline, relief, the upper Mississippi](relief-3up.jpg)

What it is: fourteen octaves anchored to the world, 6 km down to 0.75 m, the same sum on the CPU (`reliefAt`) and in the shader (`trReliefDetail`), whose lattice positions under the eye are kept in doubles so a metre is a metre on a planet. On sloping ground each octave turns into gullies that run with the fall, and slopes already built quiet the finer octaves, so the land reads as worn, not lumpy. The near patch's own swells give way to it (its stones, dunes and ripples stay), so there is no bubble of hills round the viewer and no seam at 340 m. Its character comes from the kind of ground: plains, uplands and mountains, with provinces of each.

The numbers, from `node --test src/astra/tests/relief.mjs`:

| median slope on Pelara | at 1 m | at 16 m | at 64 m |
| --- | --- | --- | --- |
| a lowland (66W 20N), baseline | 0.12° | 0.39° | 0.57° |
| the same lowland, relief | 1.58° | 1.38° | 1.23° |
| a mountain belt (52W 30N), relief | — | 18.7° | 14.2° |

From the frames above: the mean change of a pixel between the baseline and relief is 2.8 levels of 255; at 2 m over a dune field it is 9, and at 12 km it is 0.2, because the haze hides the ground with relief on or off (sent to the air lane). The shader's sum is within 6 × 10⁻⁵ of its amplitude of the CPU's at 64 random points (`node src/astra/tests/relief-gpu.mjs`, run by hand: it needs Chromium).

Cost with the switch on: up to fourteen octaves of four texel reads each, where the march steps near the ground and three times in the shading pass for the slope; octaves under two pixels are not read. Nothing with it off.
