# Astra snow: what the snow material leaves

From `claude/astra-snow-material` (2026-12-16), in the order to take them:

1. The node twin (`src/lib/three/groundLookNodes.js`, the galaxy's WebGPU surfaces) does not draw the SNOW program yet: glints in the light need a hook on the node material's direct light.
2. Drift tails behind rocks and snow on the boulders' tops: the boulders are the clutter's (`kitClutter.js`, `rockKit.js`, Astra ground and cover's lane); the ground needs the rocks' places to lay a tail downwind.
3. Footprints and a ship's landing mark: `groundLook.js`'s `uMarks` is painted by the galaxy's surfaces only; the flight paints nothing yet.
4. Astra's own planets (`spec.astra`) draw near snow through `astraStone.js`'s soil scan: the same glints and relief there.
5. The rock's slope from a normal smoothed to the leaf's scale: a far leaf's interpolated vertex normals still zigzag along its triangles, leaving faint streaks in the steep rock from 2.6 km after `claude/astra-snow-rock-edge`. The terrain worker (`terrain.worker.js`, `leafMesh.js`, Astra ground and cover's) could hand the ground a slope attribute averaged over the leaf's own spacing.
