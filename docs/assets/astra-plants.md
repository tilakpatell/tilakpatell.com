# Astra plants

Sourced plants for Astra's cover: botanically named models by other authors, added beside Astra's own eighteen woodland forms ([Astra woodland](astra-woodland.md)), which stay as they are. A sourced species is drawn where a stand names its kind and one has been packed; elsewhere Astra's form stands. They are here for one reason: on the owner's 4K frames of 2026-12-16 Astra's forms, a low-polygon stem with a few leaf fans, did not read as trees, and these are modelled branch by branch with scanned bark and leaves.

Every model is fetched ahead by `node scripts/astra-plants.mjs pack` and packed into `public/astra/plants/<species>/`; the site never calls Sketchfab at run time. The raw downloads are in the owner's bucket under `astra-plants/raw/`, not in the repo.

## What is packed

A species is several grown forms. Each form is three files of geometry alone (meshopt-compressed, y up, metres, the root at the origin and the roots below it), and the species' maps are kept once for all of them:

| level | what it is | most triangles |
| --- | --- | --- |
| `near` | the author's model, thinned evenly only where it is over the most | 260,000 |
| `mid` | leaves kept before twigs, wood simplified | 48,000 |
| `far` | about three quarters leaves, each kept spray widened (at most 3.4 times) so the crown keeps its cover | 8,000 |

A crown is thousands of separate sprays and twigs that no edge collapse can thin, so a lower level keeps a share of them whole (`pieces`, `split` and `thin` in the script). Maps are WebP at the source's own size and at 2,048 px where the source is larger, never enlarged: colour (with the cutout in alpha for leaves) and normal. `index.json` beside them lists each form's height, spread and triangles, and each material's sizes.

## How a stand draws one

With the `plants` switch, `src/astra/sourced.js` loads every species `SOURCED` names on the ground's first frame: its index, each living grown form at its three levels and its maps (the largest packed at High and Ultra, 2,048 px below). Until they are in, or if a file fails, the kind keeps Astra's form. Once in, `grove.js` draws a tree of that kind as the grown form nearest its height by ratio (`sourcedForm`: a 9 m tree is the 5.5 m sapling at 1.65 times, the widest gap; in open ground a tall one is the open-grown form), at the level its distance asks (`sourcedLevel`: `near` to 36 m, `mid` to 80 m, `far` beyond, a level lower under Mid), each material a pool of its own (48, 150 and 320 trees a form) and one of Astra's forms when a pool is full. The maps are read the glTF way up (`flipY` off, as three's own glTF loader reads them); read flipped, a quarter of the oak's leaf triangles fell on the gaps between leaves. The pieces take the stand's sun shadow, frost, wet and leaf light; the tree sways as one, by each piece's reach from the trunk. Held by `src/astra/tests/sourced.mjs`.

## Northern red oak

Six living forms from a 5.5 m sapling to a 22.2 m forest tree and a 15.4 m open-grown one 20.7 m across, a 5.7 m snag and a stump; 42 MB in all (maps 8.1 MB, bark 512 x 4,096, leaves 2,048). The true mature range is 20 to 30 m (`src/astra/woodland.js`'s `TRUE_HEIGHT`).

## Black spruce

Astra's form 0, the same species. Six living forms from a 4.1 m juvenile to a 14.9 m old boreal tree and a 9.6 m open-grown one, a 9.2 m dead tree and a saw-cut stump; 44 MB in all (maps 14 MB at 4,096 and 2,048 px, from sources up to 8,192). The true mature range is 9 to 20 m. The cut face has no colour map in the source: its colour is its factor (`colour` in `index.json`) under its normal map.

## A world's own herbs

A world's row may name ground herbs on Astra's world object: `cover: { herbs: [{ species, per100m2, where: { dry, slope } }] }`. `src/astra/sourced.js`'s `HERBS` lists the species packed for it. `grove.js` loads a species' living forms (`herbForm`: all but snags and stumps) the first time a world names it. It plants one a cell of the side its density asks (`herbSpacing`: 0.15 a hundred square metres is one every 25.8 m), nearest first, out to 95 m (60 m under Mid), below 120 m of altitude. A herb stands only where the region's dryness and the ground's slope over a metre are inside its row's ranges (`herbAt`). Each takes a form at random, the level its distance asks, a random turn and size (0.8 to 1.2), sunk 4 cm. Held by `src/astra/tests/sourced.mjs`.

## Beaked yucca

Three forms of *Yucca rostrata* for Gazorpazorp (asked by the Rick and Morty worlds lane): two rosettes on the ground with their flowering stalks (1.22 and 1.75 m) and a young rosette without one (1.03 m), 84,000, 112,000 and 23,000 triangles near; solid leaves, not cutouts; 5.2 MB in all, maps 0.8 MB.

## Male fern

Four clumps of *Dryopteris filix-mas* (0.36, 0.70, 1.09 and 1.85 m) for the floor of Astra's generated forests, packed lighter than the trees (the species' own `levels`: at most 24,000, 6,000 and 1,200 triangles), since a forest floor plants them by the hundred; fronds at 4,096 and 2,048 px; 13 MB in all. `sourced.js`'s `BIOME_HERBS` plants them three a hundred square metres on a forest's floor and half one on moist temperate ground, out to 40 m (25 m under Mid), in the place of Astra's own fern (`replaces`). A herb's level goes by `herbLevel`: near to 12 m, mid to 28 m. A named world plants only the herbs its row names (`herbsFor`).

## Credits

| what | files | source | author | licence |
| --- | --- | --- | --- | --- |
| Northern red oak (*Quercus rubra*), sapling in a closed stand, summer | `public/astra/plants/red-oak/forest-1.*.glb` | [Realistic HD Northern red oak (76/138)](https://sketchfab.com/3d-models/4a22e3c26c0f4834b09683754878b5d9) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Northern red oak (*Quercus rubra*), young forest tree, summer | `public/astra/plants/red-oak/forest-2.*.glb` | [Realistic HD Northern red oak (77/138)](https://sketchfab.com/3d-models/579079bdb6dc427da80c9454ec431e12) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Northern red oak (*Quercus rubra*), forest tree, summer | `public/astra/plants/red-oak/forest-3.*.glb` | [Realistic HD Northern red oak (78/138)](https://sketchfab.com/3d-models/d0be1f3497f44a10a34113fadc302a6d) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Northern red oak (*Quercus rubra*), tall forest tree, summer | `public/astra/plants/red-oak/forest-4.*.glb` | [Realistic HD Northern red oak (79/138)](https://sketchfab.com/3d-models/c3b668cf4b5a40c083ec33501de11a01) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Northern red oak (*Quercus rubra*), mature forest tree, summer | `public/astra/plants/red-oak/forest-5.*.glb` | [Realistic HD Northern red oak (80/138)](https://sketchfab.com/3d-models/767ca7d88d504ed391f80e5110bd1439) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Northern red oak (*Quercus rubra*), mature open-grown tree, summer | `public/astra/plants/red-oak/open-5.*.glb` | [Realistic HD Northern red oak (20/138)](https://sketchfab.com/3d-models/28957f61f8cb4a93997fc11e52146d98) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Northern red oak (*Quercus rubra*), standing dead trunk | `public/astra/plants/red-oak/snag.*.glb` | [Realistic HD Northern red oak (133/138)](https://sketchfab.com/3d-models/50e11bc3b82d4662afe550ff7ac5bea8) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Northern red oak (*Quercus rubra*), stump and roots | `public/astra/plants/red-oak/stump.*.glb` | [Realistic HD Northern red oak (137/138)](https://sketchfab.com/3d-models/b71023d11f3844fe8b80bd2776dac052) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), juvenile tree in a closed stand | `public/astra/plants/black-spruce/forest-1.*.glb` | [Realistic HD Black spruce (17/38)](https://sketchfab.com/3d-models/61f8684460e84642828926daa0669e7f) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), adult tree in a closed stand | `public/astra/plants/black-spruce/forest-2.*.glb` | [Realistic HD Black spruce (18/38)](https://sketchfab.com/3d-models/97d859df746444629e0a404de2948981) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), mature tree in a closed stand | `public/astra/plants/black-spruce/forest-3.*.glb` | [Realistic HD Black spruce (19/38)](https://sketchfab.com/3d-models/3232c3022f2947b7999de0941ede5653) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), old tree in a closed stand | `public/astra/plants/black-spruce/forest-4.*.glb` | [Realistic HD Black spruce (20/38)](https://sketchfab.com/3d-models/6d5a1c8af0c14b329e9ed22b8f3bcbb1) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), old boreal tree | `public/astra/plants/black-spruce/forest-5.*.glb` | [Realistic HD Black spruce (15/38)](https://sketchfab.com/3d-models/427c20903d2244a08579a5c35d2fc96b) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), old open-grown tree | `public/astra/plants/black-spruce/open-5.*.glb` | [Realistic HD Black spruce (5/38)](https://sketchfab.com/3d-models/8ebbff34d0be40498308eeca5b6ddb2f) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), standing dead mature tree | `public/astra/plants/black-spruce/snag.*.glb` | [Realistic HD Black spruce (34/38)](https://sketchfab.com/3d-models/005a861735254a8fb416c7deb58a3198) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black spruce (*Picea mariana*), broken trunk base | `public/astra/plants/black-spruce/stump.*.glb` | [Realistic HD Black spruce (37/38)](https://sketchfab.com/3d-models/8422cbfa49cd4e258ab93f072cd1b9d5) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Beaked yucca (*Yucca rostrata*), rosette on the ground with its flowering stalk | `public/astra/plants/yucca-rostrata/rosette-flower-1.*.glb` | [Realistic HD Beaked yucca (1/30)](https://sketchfab.com/3d-models/4007b8fe229d4cc3aeabbf73e564422d) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Beaked yucca (*Yucca rostrata*), rosette on the ground with its flowering stalk | `public/astra/plants/yucca-rostrata/rosette-flower-2.*.glb` | [Realistic HD Beaked yucca (2/30)](https://sketchfab.com/3d-models/cb44128002a145898036dc48c1feba3a) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Beaked yucca (*Yucca rostrata*), young rosette, no flower | `public/astra/plants/yucca-rostrata/rosette.*.glb` | [Realistic HD Beaked yucca (22/30)](https://sketchfab.com/3d-models/1a0da8faf2c54e65a1d8eb39151b914e) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Male fern (*Dryopteris filix-mas*), clump on the forest floor | `public/astra/plants/male-fern/clump-1.*.glb` | [Realistic HD Male fern (6/50)](https://sketchfab.com/3d-models/41ebb0b4e60d4df9894826dde7914ba5) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Male fern (*Dryopteris filix-mas*), clump on the forest floor | `public/astra/plants/male-fern/clump-2.*.glb` | [Realistic HD Male fern (8/50)](https://sketchfab.com/3d-models/f3c8cac4f45b48c88fdb20d1a80133ba) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Male fern (*Dryopteris filix-mas*), clump on the forest floor | `public/astra/plants/male-fern/clump-3.*.glb` | [Realistic HD Male fern (10/50)](https://sketchfab.com/3d-models/5b2ca5a034be4a0cac63fa4e213e9589) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Male fern (*Dryopteris filix-mas*), clump on the forest floor | `public/astra/plants/male-fern/clump-4.*.glb` | [Realistic HD Male fern (33/50)](https://sketchfab.com/3d-models/0a156f4459bf47eba0b8e3520ccf0732) | [PlantCatalog](https://sketchfab.com/PlantCatalog) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

## Their use

The red oak is drawn wherever a stand plants Astra's `Red oak` form, and the black spruce its `Black spruce` form, since 2026-12-16. Each is used under its Creative Commons Attribution licence: the author is named here, and on the site's credits page from the change that first draws one (`node scripts/astra-plants.mjs credits --site`), and the changes made are those above (levels of detail, maps re-encoded, axes turned).
