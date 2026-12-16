# Ice and rock ground is made by its causes on the current lattices, not by a new noise from scratch

## Context

The owner, 2026-12-16, of a generated ice world flown at 8 m: “it looks like a painted texture for the ground”; to every terrain lane, to rip the current ground apart and see from scratch against adding to it, and compare. He listed the tools: FastNoiseLite, HighMap, Terrain3D, THREE.Terrain for code; Gaea, World Machine, World Creator, Houdini and Unreal's landscape for AAA offline work. This is that comparison for ice worlds and airless rock worlds.

Three ways were open:

1. **From scratch, at runtime:** the usual noise-library recipe (FastNoiseLite's or THREE.Terrain's kind): FBm, Musgrave's ridged multifractal, a domain warp, tuned to the same amplitudes as Astra's relief.
2. **From scratch, offline:** a heightfield simulated in a tool (Gaea, World Machine, Houdini, HighMap) and exported as 16-bit tiles.
3. **Adding causes to the current ground:** forms made by what makes real ice and airless rock (impact craters by their size law and shape; wind-cut sastrugi; crevasses where ice is stretched; lava plains with wrinkle ridges), as point-evaluable functions on the relief's own lattices, the same number on the CPU and in the shader (`landforms.js`, `coldforms.js`, `maria.js`).

Measured with the same probe (RMS height difference over a distance, slopes at 10 m, hillshades of 64 m, 512 m and 8 km under a sun 12 degrees up; `docs/superpowers/evidence/astra-ice-rock/`, `measure.mjs` and `from-scratch.mjs`):

| | ice, 1 m / 16 m / 1 km | ice slope p99 | rock, 1 m / 16 m / 1 km | rock slope p99 |
| --- | --- | --- | --- | --- |
| as flown | 0.047 / 0.75 / 40 | 11° | 0.11 / 1.8 / 97 | 23° |
| 1, a noise recipe from scratch | 0.037 / 0.57 / 17 | 7° | 0.13 / 1.5 / 52 | 18° |
| 3, causes added | 0.15 / 1.3 / 45 | 22° | 0.14 / 1.8 / 91 | 27° |

In the hillshades, the noise recipe's ice is a smooth sheet with broad warped swirls: the marbling and contour look of the owner's frame, now in height. Its rock is rough eroded ground with no crater at any size: an Earth hillside, not the Moon or Mercury, whose ground is craters on craters from kilometres down to metres. With causes, the ice has wind ridges in fields between glaze, ridges and crevasses where the ice is rough, and the rock has craters at every size that overprint one another, maria and wrinkle ridges.

## Decision

Way 3. Ice and rock ground keeps the current architecture (one height function, point-evaluable, hashed lattice corners, CPU and shader twins checked against each other) and gets its detail from causes. No noise library is adopted for them: a second noise would be a second ground, and on these kinds a noise gives the wrong forms, not too few. The offline tools are not used for them either: a generated universe has thousands of worlds, a 1,700 km moon at a metre is 3.6 × 10^13 samples, and the forms that matter here are not water's erosion, which is what those tools simulate best.

## Consequences

- Every new form on these kinds is a function of the lattice position with a stated cause and its measured proportions, behind `landforms`, tested for no step and its bound, and checked shader against CPU (`landforms-gpu.mjs`).
- The noise recipe stays in the evidence as the baseline any new form is measured against.
- What the offline tools do well (a simulated, connected drainage on wet and dry worlds) is the other terrain lanes' question; this decision is for ice and airless rock.

## Revisit when

A form these worlds need cannot be written as a point function (a flow field across a whole ice sheet, a basin's ejecta rays reaching hundreds of kilometres): then a small bake per world, built in a worker the way `drainage.js` builds its network, measured against this.
