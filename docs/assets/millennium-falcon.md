# The Millennium Falcon

The Falcon you fly, the fleet’s and other pilots’ Falcons, the one in the Death Star’s Docking Bay 327 and the ship in the Shipyard’s explorer are one third-party hull, cut to three sizes. The cockpit and the main hold in the explorer were modelled for it and are the site’s own.

## The hull

- **Model** “Millennium Falcon” by Johnson Martin: [the model on Sketchfab](https://sketchfab.com/3d-models/millennium-falcon-bd3e54ac20ff4ade8ddd8043db75c1d1) · [the author](https://sketchfab.com/Johnson-Martin).
- **Licence** [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Checked at the source on 2026-12-14: Sketchfab’s record for the model (`https://api.sketchfab.com/v3/models/bd3e54ac20ff4ade8ddd8043db75c1d1`) gives “CC Attribution”, 615,897 faces, published 2014-08-09, downloadable. The licence allows changes and asks that they are said, which the credit’s `as` line does.
- **Retrieved** from the [Objaverse archive](https://huggingface.co/datasets/allenai/objaverse), which mirrors Sketchfab’s downloadable models under their own licences.
- **Changed** a separate effects mesh removed; the geometry packed with meshoptimizer; a 64-ray occlusion bake; new paint for the upper and lower decks with new normal and roughness maps; a 192-triangle lit strip for the sublight drive; new lights.

## The files

| file | what it is | triangles | bytes | who fetches it |
| --- | --- | --- | --- | --- |
| `public/falcon/art/ship.bin` | the explorer’s hull, with its two 4096² deck maps and wear map beside it | 590,911 | 5,891,873 | the explorer, when opened |
| `public/models/universe/arrivals/falcon.glb` | the whole hull as a GLB, 4096² maps | 591,103 | 14,988,096 | High and Ultra |
| `public/models/universe/arrivals/falcon-sm.glb` | the small cut, 1024² maps | 102,865 | 2,495,352 | Mid and Low |
| `public/models/galaxy/lod/falcon.glb` | the far copy: one mesh, its paint in vertex colours | 3,784 | 38,072 | every tier, far off; the last file tried when the others fail |

`scripts/falcon-hull.mjs` builds the two GLBs from the explorer’s art folder; `scripts/galaxy-lod.mjs` baked the far copy from the small cut as it was first made (commit 356b3d39); baked from today’s small cut it prunes the dish and the mandibles’ tips, so the far copy was kept (the universe’s hand-off, “The Falcon’s seats”). `src/lib/heroFile.js` (tested) chooses the size by detail level, and `src/lib/packLevels.js` (tested) tags the two sizes so an installed world holds only its level’s. The triangle counts are the GLBs’ index counts; the bytes are the files’ sizes on 2026-12-14.

## Where the credit is shown

`src/data/modelCredits.json` holds three entries, `arrivals-falcon`, `arrivals-falcon-sm` and `galaxy-far-falcon`, each with the title, the author, the licence, the source and what was changed. `src/components/ModelCredits.jsx` shows them in the universe map’s panel and its menu’s Site tab, the galaxy’s panel, a galaxy world’s corner when you land in the Falcon, and under Hogwarts. `node scripts/credits.mjs` writes them into `CREDITS.md` when that file is next made (it was not remade here: it is many changes behind `main`, none of them this hull’s). The explorer says the same in its Ship info panel (`src/components/falcon/details.js`) and on `public/falcon/credits.html`.

## The explorer’s scans

Every scan is from [Poly Haven](https://polyhaven.com/license) under CC0, listed in `public/cc0/README.md`: [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate), [Fabric Leather 01](https://polyhaven.com/a/fabric_leather_01) and [Scuffed Cement](https://polyhaven.com/a/scuffed_cement) in the cockpit (`public/falcon/cockpit/`); [Metal Plate 02](https://polyhaven.com/a/metal_plate_02), [Leather White](https://polyhaven.com/a/leather_white) and [Rusty Metal 05](https://polyhaven.com/a/rusty_metal_05) in the hold (`public/falcon/hold/`). The star field (`public/falcon/art/galaxy.jpg`, 8192 × 4096) and the cockpit’s lighting capture (`public/falcon/cockpit/probe-8k.jpg`, 8192 × 4096) were made for the viewer.

## What is not this hull

The 2017 game’s own Falcon still stands where the game’s levels place it (the landmark mesh in the Hoth, Echo Base and Yavin packs under `public/models/galaxy/bf2017/levels/`), and its cockpit is the galaxy’s seat for the Falcon (`src/components/cockpit/vehicles/game.js`). Both are Battlefront’s data ([its page](battlefront-2017.md)), outside this page.
