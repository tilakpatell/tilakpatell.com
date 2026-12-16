# Streams drawn: the first frames, and what they cost in the march

2026-12-16, branch `claude/terrain-streams-hillslopes` (#3157). `trHeight` now cuts `streams` after the network's valleys, at a footprint its caller sets. The march skips streams more than 60 m above the plain ground and cuts them at the step's footprint near it; the shading uses the pixel's footprint, and each ridge tap its spacing. `render.js` binds a window of 128 × 128 nodes a level round the eye. Proof: `SIZE=480x270 FRAMES=4 ONLY=forest-from-2km node scripts/astra-cover-proof.mjs streams`, software GL (SwiftShader), Pelara's forest site from 2 km. Old is `drainage` alone; new is `drainage` and `streams`.

| picture | median frame | worst | draw calls |
| --- | --- | --- | --- |
| Ultra, old | 2.3 ms (1.9 ms in a first run) | 2.5 ms | 36 |
| Ultra, new | 5.6 to 6.0 ms | 5.9 ms | 33 |
| Low, old | 1.3 to 1.4 ms | 1.9 ms | 36 |
| Low, new | 8.3 ms | — | 33 |

- [Old](2026-12-16-drawn-forest-from-2km-old.png) and [new](2026-12-16-drawn-forest-from-2km-new.png).

What it says:
- It compiles and draws. A first run failed to compile: the march read `uReliefPixel`, declared only with `relief` on; it now reads `uPx`, the same quantity.
- From 2 km over forest the picture hardly changes: a few small blue patches in the middle distance (channels drawn as water through the network's channel cover), no valleys you would point to. The forest's canopy covers the ground at this height and size; the 100 m and 8 m shots are the ones to judge.
- In software GL the frame costs about 2.5 times more on Ultra and about 6 times more on Low. A chip's numbers are owed (the PICTURE REQUEST in my #2900 comment). Low costing more than Ultra here is not explained yet.
- The CPU height (collision, the near patch, plant placement) also cuts streams, and asks thousands of heights a frame. A sample in an area not asked before builds its nodes, milliseconds each, so the first frames after arriving are slow until those nodes are remembered. The window shares that memory; the CPU does not yet read the window.
