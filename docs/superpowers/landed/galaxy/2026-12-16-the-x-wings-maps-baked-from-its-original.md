# The X-wing's maps baked from its original

**The X-wing's maps baked from its original** (2026-12-16, `claude/xwing-baked-maps`; [the asset](../../../assets/hero-ships.md#the-baked-maps)). The owner: “x wing is missing color and layers”. charles.woods's High Poly X-Wing Fighter ([Sketchfab](https://sketchfab.com/3d-models/high-poly-x-wing-fighter-f2170d4a3ee04e8588c0ad29d4f91767), CC BY 4.0) came as an OBJ with two colour maps. Its painted hull (`xwing_fuselage`, `xwing_wings`) now carries, on both cuts and on the colour's own UV:

- a normal map baked from the 1,003,732-face original (`scripts/xwing-maps/bake.py`, Blender's Cycles): 4,096 on the full cut, 1,024 on the light cut;
- occlusion baked on the cut's own geometry, and metal and roughness read from its own colour map (`scripts/xwing-maps.mjs`'s `orm`), as one map at the colour's 2,048 (light cut 1,024);
- the light cut's nose back: its simplifier had taken the `xwing_nose` surface from 2,456 faces to 41, and it carries the full cut's own.

No ship was regenerated or re-textured: every map is the model's own, from its original or its colour. `FINISH.xwing` (`universe/shipModelsCore.js`), which threw away its metal and roughness maps for a flat satin, is gone; the map keeps clean paint at that satin's 0.6. Under a chosen paint, the livery took 56% of the fuselage's red stripe texels and 40% of the wings' for hull (too pale for the saturation band). The X-wing's fit marks them by red's lead as well (`fit.red`, `livery.js`, `liveryNodes.js`): 82% and 97% are marks, and 0.06% and 0.3% of the plain hull's texels. Checked by `scripts/xwing-maps.test.mjs` and `universe/livery.test.js`.
