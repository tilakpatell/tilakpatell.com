# The rest of the bucket’s best

2026-12-15, [the page](../../../assets/bucket-best.md), the table in `docs/superpowers/evidence/bucket-best/after.md`. Landed are the war’s three capitals and the galaxy’s fighters on Ultra. Next, by how much a visitor sees:

- The CR90’s High cut is the game’s LOD 4 (6,838 triangles), because the length cap picks it. High should take LOD 1 (45,473).
- The surface catalog’s ultra cuts whose game maps are 4,096 (the Falcon, the LAAT, the snowspeeder, the MTT, the X-wing and Y-wing on the surfaces): `scripts/bf2017-native-up.mjs`.
- The Arquitens and the Lucrehulk kits with `--max`. The Nebulon-B’s and the Providence’s Ultra cuts carry 1,024 maps where the game has 2,048.
- The Venator’s red markings come from a mask in its shader graph that the export does not carry. Find it in the EBX records (`data/`) before painting them: a flat red over its decal mesh is one solid slab.
- The game pipeline’s untextured outputs the models lane found (`models/galaxy/bf2017/fx/debris.*.glb`, `fx/force.push.glb`, Hoth’s `levels/hoth/horizon/*.glb`): re-run their scripts with the maps, from `library/`.
- Each model is checked with `node scripts/model-faults.mjs` and a shot before it is served.
