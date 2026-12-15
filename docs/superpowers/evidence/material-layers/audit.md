# What each primitive can draw

On 15 December 2026 at `ec7cfe598`, the [local audit](audit.json) read 699 files and 2,042 primitives with materials. All were checked for the coordinates their bound maps read. Only 24 had embedded source metadata. The other 2,018 still need a source comparison.

| File under `public/models/galaxy/` | Mesh | Primitive | Finding |
| --- | ---: | ---: | --- |
| `bf2017/fx/debris.wood.glb` | 0 | 0 | The material names colour and normal layers (CS and NW). Neither has a glTF binding. |
| `hero/xwing.glb` | 4 | 0 | The fuselage colour map reads TEXCOORD_0, absent on this primitive. |
| `hero/xwing.lo.glb` | 3 | 0 | The same missing coordinates on the smaller cut. |

The independent check through `node scripts/model-faults.mjs public/models/galaxy/hero/xwing.glb public/models/galaxy/hero/xwing.lo.glb` identifies the same two primitives by mesh name. The audit changes no models.
