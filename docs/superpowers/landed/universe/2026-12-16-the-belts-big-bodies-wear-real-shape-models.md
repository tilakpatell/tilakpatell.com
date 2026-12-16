# The belt's big bodies wear real shape models

**The belt's big bodies wear real shape models** (2026-12-16, `claude/belt-bodies`; the asteroids lane, at the owner's "no polygons and low models and handmade … proper … highest quality"). Ceres, Vesta and Pallas were plain coloured spheres; each now wears its measured shape, baked by `scripts/asteroid-bake.mjs` to a ladder of levels with normal, occlusion and height maps, as the hero rocks are.

- **Vesta** and **Ceres**: Dawn's global shape models via NASA NAIF (ICQ q = 512, 3,145,728 plates each, CC0), read by the baker's kernel path. Vesta's bake has a mean radius of 261.5 km, against the published 262.7.
- **Pallas**: the VLT/SPHERE shape model (Marsset et al. 2020) via the MPCD, a mesh on Sketchfab under CC BY 4.0 (45,056 triangles), through the baker's new `kind: 'mesh'` source.
- Two Sketchfab models of Vesta and Ceres were tried first and dropped. Each was several overlapping shells with holes rather than one closed surface, and baked into black slits where the space behind showed through.
- A big body takes its own rungs (`heroRocks.js`'s `BODY_LEVEL`): 30,000 triangles on Low and Mid, the most there is from High up. At the far rocks' 1,200, its facets showed with it filling the frame.
- Hygiea stays a sphere: the one model found was neither measured nor fine enough. Ceres' and Vesta's albedo (Occator's bright spots) is left: the baker carries shape, not colour (`docs/superpowers/left/universe/main-belt-follow-ups.md`).

Seen with `node scripts/belt-bodies-shot.mjs` in software GL on Low: Vesta whole, with no holes and a smooth outline. Its surface still carries the painted cracks that #3046's regolith removes. Not seen on a graphics chip yet.
