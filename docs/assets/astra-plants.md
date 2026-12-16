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

The red oak is drawn wherever a stand plants Astra's `Red oak` form, since 2026-12-16. Each is used under its Creative Commons Attribution licence: the author is named here, and on the site's credits page from the change that first draws one (`node scripts/astra-plants.mjs credits --site`), and the changes made are those above (levels of detail, maps re-encoded, axes turned).
