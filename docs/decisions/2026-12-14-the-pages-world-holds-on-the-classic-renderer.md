# The pages’ world holds on the classic renderer till a WebGPU measurement

## Context

Lane FL3 ports each world FL2 landed to the node renderer, by the session that landed it ([the engine floor’s design](../superpowers/specs/2026-10-15-engine-floor-design.md), §4.4). For the page scenes that world is `runtime/pageWorld.js` ([the page scenes are views of one pages’ world](2026-12-13-the-page-scenes-are-views-of-one-pages-world.md)).

It is one renderer for every page scene, so it flips whole. Its scenes’ GLSL (the lamplight, the mist, Akshardham, the plane’s trail, the globe’s seven) would be twinned beside the originals, never switched on, and the module flipped last. Before any twin was written, the flip was measured on the one group with no GLSL at all: the experience page’s six motifs, standard materials and shadows, which the node renderer maps itself.

The setup:
- `pageWorld.js` at `shading: 'nodes'` on a scratch build, which is the node renderer over WebGL 2, as the container has no WebGPU;
- `probe.mjs --scene motifs --built`, 8 s of scroll;
- against `main` at `a4e49cc0`, five runs each, interleaved;
- **software GL** (SwiftShader).

| | frames a second, Low | frames a second, High | worst gap (ms) | first frame, Low / High (ms) | script a frame, High (ms) |
| --- | --- | --- | --- | --- | --- |
| classic | 54.2 | 48.9 | 100–250 | 1086 / 1524 | 1.7, 3.0 |
| node renderer | 52.5 | 42.1 (−14%) | 200–367 | 1344 / 1852 | 3.2, 3.7 |

The script time is Chrome’s own counter over the scroll (`--main`). It shows the cost is the node renderer’s own work a draw on the main thread, as the design’s §1.7 found for /fly, not any twin’s. Twinning the other scenes would only add to it. The galaxy’s flip (#1018) was closed for a third slower on High; this is a sixth on the simplest group. The numbers and commands are in [lane FL2’s evidence](../superpowers/evidence/engine-floor/FL2-pages/README.md), “FL3: the pages’ world on the node renderer, held”.

## Decision

The pages’ world stays `shading: 'glsl'`, and no page scene’s twin is written. FL3 for the pages’ world is held until the same probe has been run on WebGPU on the owner’s machine. It pairs with [the ambience keeps its own renderer](2026-12-14-the-ambience-keeps-its-own-renderer.md), which was held on the same kind of measurement.

## Consequences

- The page scenes’ eleven shader materials stay GLSL: FL3’s table is not full, so FL4, the classic renderer retired, cannot start.
- No twins are written ahead of a flip that may not come.
- The next engine-floor work goes to FL6.

## Revisit when

- `probe.mjs --scene motifs --built --main`, with the module flipped, is run on WebGPU on the owner’s machine, and the node renderer is no slower there.
- three.js’s node renderer costs less main thread a draw (a release, or the GPU scene for the page scenes).
- FL4 must start, and the page scenes are the last of FL3’s table.
