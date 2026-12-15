# The ships: served today against the max cut (2026-12-15)

`ships-today-and-max.jpg`: the CR90, the MC80, the Venator and the X-wing, each as Ultra drew it before this work (the files on `main` at 9bad14df, by their hashes in `src/data/galaxyAssets.json`) and as Ultra draws it now. Each is shot from the same five cameras (three-quarter, front, side, top, close) by `node scripts/glb-shot.mjs <file> <out> three,front,side,top,close`, in SwiftShader on the dev server, in the shot page’s own light (not the galaxy’s).

| ship | today | max cut |
| --- | --- | --- |
| CR90 | 6,838 triangles (the game’s LOD 4), 1,024 maps | 96,847 (LOD 0 and its six turrets), 2,048 UASTC |
| MC80 | 36,117, 1,024 maps, flown stern first | 591,358, 2,048 UASTC, nose first (#2634) |
| Venator | 32,978, 1,024 maps, hull and tower flat white | 784,969, 2,048 UASTC, hull, tower and deck in the game’s panel plates |
| X-wing | 33,998, 1,024 maps | 79,373, the wings’ colour at 4,096 |

The MC80 rows show it from opposite ends: the max cut carries #2634’s turn, so the same camera sees its other end.
