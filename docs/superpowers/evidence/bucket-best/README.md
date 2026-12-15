# The bucket’s best: the audit and what changed (2026-12-15)

The 2017 game’s models a visitor sees in the Universe: what each quality level draws, against what the owner’s bucket `bf2017-assets` holds of the same model at full quality (the game’s LOD 0 from `extract/models.jsonl`, the largest native map from `library/texlib.jsonl`). [The page](../../../assets/bucket-best.md) says how the cuts are made and served.

- `before.md` and `before.tsv`: the site as it was on `main` at 9bad14df, Ultra and High drawing the same files.
- `after.md` and `after.tsv`: this change. Ultra is measured at the cut it ends on (`max`).
- `rows.json`: what each level draws, read from the site’s tables by `node scripts/bucket-best-rows.mjs`.
- Made by `node scripts/bucket-best.mjs docs/superpowers/evidence/bucket-best/rows.json --out <dir>`, which reads each file’s head and the first bytes of each picture, by range.

A kit’s bucket triangles are the sum of its parts at LOD 0, each part once, as its space pack lists them. That makes the figure a floor, since the kit places some parts more than once. A person’s figure is the body mesh alone; the site’s cut adds the head and hair. Models that are not the game’s (Meshy, Sketchfab, the owner’s own Imperial fleet and A-wing) have no bucket row and are left out.

## What changed on Ultra

| model | Ultra before | Ultra after | bytes after | checks |
| --- | --- | --- | ---: | --- |
| Venator | 32,978 triangles, 1,024 maps, hull and tower flat white | 784,969 triangles (the kit at LOD 0), 2,048 UASTC maps, hull, tower and dorsal deck in the game’s panel plates | 93.5 MB | faults: none; shot (first build white; a flat red on the dorsal decal mesh made a slab and was taken out) |
| MC80 | 36,117 triangles, 1,024 maps | 591,358 triangles, 2,048 UASTC maps, its hull’s panel colour | 65.5 MB | faults: none; shot (first build white: the hull’s graph map was not staged; fixed and rebuilt) |
| CR90 | 6,838 triangles (the game’s LOD 4), 1,024 maps | 96,847 triangles (LOD 0 and its six turrets from the prefab), 2,048 UASTC maps with their ORM maps | 20.7 MB | faults: none; shot (first build lacked its turrets: LOD 0 does not carry them) |
| X-wing (and the T-65) | 33,998 triangles, 1,024 maps | 79,373 triangles, wings’ colour at 4,096 | 44.4 MB | faults: none; shot |
| Y-wing | 58,416 triangles, 1,024 maps | 58,416 triangles, body and wings’ colour at 4,096 | 49.7 MB | faults: none; shot |
| ARC-170, V-wing | 1,024 maps | LOD 0, fuselage colour at 4,096 | 33.0, 25.2 MB | faults: none |
| U-wing, N-1, vulture, tri-fighter, cloud car, Hyena, Slave I, Scimitar | the plain surface cut, 1,024 maps | the surface `.ultra.glb`: LOD 0 at the game’s 2,048 | as published | faults: none |

High, Mid and Low draw what they drew before. The galaxy’s people (38 `crew/*.ultra.glb`) already drew LOD 0 at the game’s own 2,048 maps (the heroes’ maps are 2,048 in the library), so nothing about them changed. The one exception is Iden Versio, whose Ultra cut the site asked for and nobody had made. It is made from the bucket at LOD 0 with her outfit’s parts (55,429 triangles, 258 joints, 2,048 maps). Before it was published, it was shot in idle, walk, run and jump on the humanoid pack: textured, helmeted, no tearing.

## What a visit downloads

The arrival a system waits on (the Star Destroyer, the CR90, the X-wing and the interceptor with their far copies), by `models.test.js`’s count. These are the same before and after: Low 1.23 MB, Mid 5.36 MB, High 13.18 MB, Ultra 13.18 MB. Ultra then fetches the CR90’s and the X-wing’s max cuts behind the arrival, 65.4 MB, from the bucket’s CDN with a year’s cache. Low fetches no max cut.

## The shots

`node scripts/glb-shot.mjs <file> <out.png> three,close` with `npx vite --port 5188` running. The shots are made again from the files (the before files from `assets.tilakpatell.com` by their hashes in `src/data/galaxyAssets.json`) rather than committed. Each was looked at:

- CR90: the max cut showed the hull without its dorsal and ventral twin turrets or its four side guns, which the game’s lower LODs bake in. They are now added from `PF_CorvetteCR90_01`’s transforms, and the rebuild shows all six.
- MC80: the first max cut drew 67% of its triangles white. `scripts/model-faults.mjs` now fails that, and the rebuild wears the hull’s panel colour.
- Venator: the cut served before drew its hull flat white (36% of its triangles had no colour map), and so did the first max cut. Its hull, control tower and dorsal decal mesh now take the tiling panel map the game’s graph binds. Its red markings are not drawn: the game paints them through a mask the export does not carry, and a flat red over the decal mesh made one solid slab, so it was taken out after the shot.
- X-wing and Y-wing: the same silhouette with more triangles (the X-wing 34k to 79k) and the 4,096 colour maps. At 640 pixels the gain is in the engines and the edges; the maps tell up close.
