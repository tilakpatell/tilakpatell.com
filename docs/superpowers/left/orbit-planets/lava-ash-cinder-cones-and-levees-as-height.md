# Lava: ash, cinder cones and levees as height

The `lava` switch (`src/astra/lavaflow.js`, `src/astra/lavashade.js`) draws flows, older flows by age, pools and tube roofs as colour, roughness and light on Astra's ground; it moves no ground. Still to come, each as height in `terrainHeight` and in the shader together, with `lava` added to `TERRAIN_ELEVATIONS` in `src/astra/elevate.js` (agree it first with the ground-shape lane, which owns plates and relief):

- levees either side of a channel, a third of its width wide, and the channel's own lava surface (`node.surface`, which never rises downstream);
- a tube roof a metre or two proud of its levees (`node.tube`), with skylights as holes;
- older flows as lobes metres thick over the ground they buried (episodes 1 to 3 of `traceFlow`), so a field layers;
- a cinder cone at a scoria vent and a tephra blanket thinning with distance (Pyle 1989: thickness falls as exp(-k sqrt(area))), as colour first and then as height.

Then the flow must be traced again on the moved ground, or the lava stands on the old one: trace on the baseline height, add the lava's own height after.
