# The X-wing's baked layers: what is left

2026-12-16, `claude/xwing-baked-layers` ([what landed](../../landed/asset-fidelity/2026-12-16-the-xwing-given-its-original-s-surface.md)).

- **The pictures.** Only a software-GL shot of the new file at Ultra was taken (`scripts/ship-shot.mjs --kind xwing --quality ultra`), not yet set beside `main`'s. Owed: the owner's desktop run (`scripts/desktop/proof.mjs`), the X-wing from three angles at Ultra and at High, old beside new, and the ship you fly from its chase camera.
- **The colour in flight.** The Ultra fight frames (run 49655644295) showed the hull pale with no red markings. The livery leaves the colour map alone under the factory paint (`livery.js`, `paintOn` 0); under a chosen paint, every panel takes the paint's hull colour and only stripe texels from saturation 0.62 to 0.76 take its trim. The lighting lane is tracing the rest; check the new files' frames once it lands.
- **What has no UVs.** `xwing_fittings` (25,692 triangles, the greebles) and 20,608 of the fuselage material's triangles (under `S_045FoilStarboardTop`) have no UVs, so no map. Giving them UVs (and a bake) is a change to `scripts/hero-ships.mjs`'s cut.
- **The OBJ's ngons** are split as fans (`scripts/lib/obj.mjs`); a concave one adds a sliver outside itself to the original the rays meet. Seen nowhere yet.
- **Cost.** The bake takes 31 minutes on four cores at 4,096 (`node scripts/xwing-layers.mjs`). `xwing.glb` is 11.6 MB (from 8.5), `xwing.hq.glb` 17.1 MB; the arrival test's desktop caps rose to 33 and 39 MB (`galaxy/models.test.js`), the owner's rule being no ceiling on High and Ultra.
