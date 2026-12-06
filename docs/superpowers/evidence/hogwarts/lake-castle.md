# The castle and the Black Lake

Chromium on software WebGL 2, 5 December 2026. The starting revision was `41c1479`. The close views use the castle’s actual geometry and materials with a fixed camera and light. The upper row shows the starting revision. The lower row shows the open Astronomy Tower gallery, the cloister arcade and the Great Hall tracery.

![The same three castle details before and after the change](lake-castle-comparison.jpg)

## Movement at the waterline

| Isolated scene | Measurement | Before | After |
| --- | --- | ---: | ---: |
| Distant lit castle, 36 frames at 800 × 500 | Brief pixel brightness reversals | 1,134 | 510 |
| Lamp reflected in the lake, 480 × 300 | Pixels changing by over 25 red levels when the reflection refreshes | 2,554 | 385 |
| Leaded glass, daylight | Mean absolute channel change per quarter-pixel camera step | 17.56 | 6.31 |
| Leaded glass, dusk | Mean absolute channel change per quarter-pixel camera step | 28.48 | 3.80 |

Run the moving-camera regression with `node scripts/hogwarts-window-shimmer.mjs` from the repository root. It renders the same geometry twice and checks the number of both flashing and lit pixels. The filtered pass retains 886 warm pixels on average, compared with 1,118 in the control.

The castle camera bobs and rolls at the boats’ position while the windows remain lit. A reversal counts a pixel that changes by more than 30 levels and returns within 10 levels of its starting brightness one frame later. The lake camera pans 3.7 degrees and then holds still across the next mirror refresh. The glass test covers eight metres with 96 pixels and freezes animation to isolate sampling.

## The Highland skyline

From the boats at 720 × 450, the original 100-metre spacing along the far mountains left long straight segments against the sky. The outermost 200 metres now use 25-metre spacing on low and 20 metres on higher tiers. Compared with a 10-metre reference mesh at the same viewpoint, mean vertical skyline error falls from 3.79 to 0.97 pixels on low and from 3.82 to 0.89 pixels on high. The terrain remains one draw. The extra geometry costs 4,060 triangles on low and 10,240 on high. Across nine alternating Node runs, median terrain construction on entry rose from 24.1 to 50.9 ms on low and from 14.0 to 17.9 ms on high. These timings were measured on the build host during QA.

On the playable route, a fixed dusk view from the shore used 41 draw calls across three frames on both versions. The triangle count rose from 43,943 to 48,003 on low. The station remained at 61 draws and 118,195 triangles. Chromium also rendered the crossing, squid and cave on low and the near gallery, Great Hall windows and castle doors on medium. No page errors, shader errors or failed HTTP responses were recorded. The upper image is the starting revision and the lower one is the revised landscape at the same camera position and hour.

![The Hogwarts castle and Highland ridges from the Black Lake shore](lake-route-comparison.webp)

## Geometry

The near castle uses 158,772 triangles, up from 145,144. Its 14 top-level groups are unchanged. The distant castle and the low-tier castle each use 12,260 triangles in a single draw.

The high-tier lake surface fell from 21,222 to 546 triangles. The half-rate mirror retains its target size. At the same point in the squid’s rise, the isolated scene fell from 11,505 to 5,677 rendered triangles across four draw calls. The composition and timing of the crossing are the same.

[Rendering research and sources](../../../research/2026-12-05-hogwarts-rendering.md)
