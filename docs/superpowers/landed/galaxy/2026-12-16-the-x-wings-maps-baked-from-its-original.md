# The X-wing's maps baked from its original

**The X-wing's maps baked from its original** (2026-12-16, `claude/xwing-baked-maps`; [the asset](../../../assets/hero-ships.md#the-baked-maps)). The owner: “x wing is missing color and layers”. charles.woods's High Poly X-Wing Fighter ([Sketchfab](https://sketchfab.com/3d-models/high-poly-x-wing-fighter-f2170d4a3ee04e8588c0ad29d4f91767), CC BY 4.0) came as an OBJ with two colour maps. What landed:

- The bake and its pack: `scripts/xwing-maps/bake.py` (Blender's Cycles) bakes a normal map from the 1,003,732-face original and occlusion on the cut's own geometry, onto the colour's own UV; `scripts/xwing-maps.mjs` reads metal and roughness from the hull's own colour (`orm`) and packs them. The maps themselves wait on the galaxy's arrival budget ([what is left](../../left/galaxy/xwing-maps-wait-on-the-arrival-budget.md)).
- The light cut's nose: its simplifier had taken the `xwing_nose` surface from 2,456 faces to 41; it carries the full cut's own (`--nose-only`; 153,860 triangles became 156,277).
- `FINISH` (`universe/shipModelsCore.js`) no longer throws away a hull's own metal and roughness maps: its flat paint takes only a hull without one.
- Its stripes under a chosen paint. The livery took 56% of the fuselage's red stripe texels and 40% of the wings' for hull (too pale for the saturation band). The X-wing's fit marks them by red's lead as well (`fit.red`, `livery.js`, `liveryNodes.js`): 82% and 97% are marks, and 0.06% and 0.3% of the plain hull's texels.

No ship was regenerated or re-textured. Checked by `scripts/xwing-maps.test.mjs` and `universe/livery.test.js`; the arrival's bytes by `galaxy/models.test.js`, unchanged.
