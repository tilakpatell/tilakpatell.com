# The Roll Out far copies carry their maps (games/models/*-far)

`public/games/models/{brush,quiver-tree,shrub,street-lamp,trash-can,utility-box}-far.glb` are drawn only by Cybertron's Roll Out runner, with the near model's full PBR material (`cybertron/rollout/world.js`), so the picture has its maps; the files themselves carry none, so `scripts/skin-audit.mjs` lists them. Bake the near model's maps into each far copy at a quarter of their size (or have the audit read the runner's pairing), then take the rows off `scripts/skin-audit.known.json`.
