# Imperial fleet

The Star Destroyer and the six TIEs every part of the site outside Battlefront draws. `src/lib/three/imperial.js` is the only place that names these files: it picks the cut for the device’s detail level and the range, and no other Imperial model is left in `public/`.

## Where they came from

Tilak Patel made the ship meshes, the hull plating, the cockpit graphics and the orbital backdrop (`orbit.png`) for the site’s Star Destroyer viewer. They are original models after the film designs. No Battlefront file and no other author’s mesh went into them. Star Wars and its ship designs belong to Lucasfilm. Each of those models’ credit is its `imperial/<name>` row in `public/games/credits.json`, which the AI check holds every file here to.

Five fighters are other people’s, each credited in `src/data/modelCredits.json` and put in this fleet’s frame by the asset lane (`docs/superpowers/evidence/tie-remake/README.md`): the TIE fighter is Cristianolop’s [Tie Fighter](https://sketchfab.com/3d-models/tie-fighter-722a39247ee84ed892bdc01e22bfbc36) and the Advanced is Mimmus’s [Darth Vader’s TIE Advanced x1](https://sketchfab.com/3d-models/darth-vaders-tie-advanced-x1-83654f360e1e4c72b716a2a60ed09031), both from Sketchfab under CC BY 4.0; the interceptor, the bomber and the defender are DanielAndersson’s meshes (CC BY 4.0), painted with Meshy’s retexture. They replaced the first five on 2026-12-14, which at 23,476 to 36,244 triangles on 512 px colour maps missed the owner’s model bar. The striker is still the first one.

`interior/` holds the bridge and hangar metal from Rob Tuytel’s [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) and the passage wear from [ambientCG Metal 038](https://ambientcg.com/a/Metal038), both CC0, credited in `public/cc0/README.md`. Full scans use lossless WebP. The `-sm` files serve smaller devices and data saving.

## The files

A cut keeps the site’s suffixes: `<name>.glb` is the master, `<name>.lo.glb` the same mesh with every map at 1,024 px or less (`scripts/lighter-cuts.mjs`, listed in `src/lib/three/lighterCuts.js`), `<name>.far.glb` one vertex-coloured mesh with no maps. All use quantised geometry and Meshopt compression. Sizes are bytes on disk; triangles and map sizes are `inspect`’s in `scripts/ai-e2e/assets/glb.mjs`, which counts an instanced part once.

| File | Bytes | Triangles | Maps | Drawn |
| --- | ---: | ---: | --- | --- |
| `star-destroyer.glb` | 7,224,472 | 57,271 | 8,192 colour; 2,048 normal and roughness; 1,024 machinery; two 256 | close, on High and Ultra |
| `star-destroyer.lo.glb` | 4,138,636 | 57,271 | four 1,024; two 256 | close on Mid and for the player on Low |
| `star-destroyer.far.glb` | 148,676 | 8,742 | none | far off, Low fleet and close fallback |
| `tie-fighter.glb` | 5,378,572 | 174,821 | colour, normal and metal-roughness at 2,048 for the wings, the hull and the lit ball; one more 2,048 normal and emissive | close, on High and Ultra |
| `tie-fighter.lo.glb` | 1,970,276 | 39,918 | the same maps at 1,024 | close, on Low and Mid |
| `tie-fighter.far.glb` | 240,180 | 13,829 | none | far off |
| `tie-interceptor.glb` | 5,984,432 | 108,834 | colour at 4,096, normal and metal-roughness at 2,048 | close, on High and Ultra |
| `tie-interceptor.lo.glb` | 1,016,000 | 23,928 | the same maps at 1,024 | close, on Low and Mid |
| `tie-interceptor.far.glb` | 183,312 | 12,000 | none | far off |
| `tie-advanced.glb` | 3,093,860 | 82,792 | colour, normal and metal-roughness at 2,048, an emissive for its cannon | close, on High and Ultra |
| `tie-advanced.lo.glb` | 2,018,144 | 43,523 | the same maps at 1,024 | close, on Low and Mid |
| `tie-advanced.far.glb` | 213,204 | 15,589 | none | far off |
| `tie-bomber.glb` | 4,895,200 | 87,309 | colour at 4,096, normal and metal-roughness at 2,048 | close, on High and Ultra |
| `tie-bomber.lo.glb` | 873,724 | 19,268 | the same maps at 1,024 | close, on Low and Mid |
| `tie-bomber.far.glb` | 185,148 | 11,987 | none | far off |
| `tie-defender.glb` | 6,510,176 | 88,398 | colour at 4,096, normal and metal-roughness at 2,048 | close, on High and Ultra |
| `tie-defender.lo.glb` | 1,125,988 | 19,453 | the same maps at 1,024 | close, on Low and Mid |
| `tie-defender.far.glb` | 298,792 | 14,754 | none | far off |
| `tie-striker.glb` | 405,128 | 23,476 | two 512 | close, on High and Ultra |
| `tie-striker.far.glb` | 30,100 | 2,304 | none | far off; close on Low and Mid |

- The Star Destroyer is the 1,600 m Imperial II, bow along −Z. Its service galleries, ports and machinery are glTF mesh instances (46,967 of them), so the triangles drawn are many times the count above.
- Those five fighters’ paint was lifted once in their own colour maps (`scripts/imperial-cuts.mjs <name> --lift 1.3`, 0.2 for the Advanced, whose hull came lighter than the others’ and read near white at 0.6 beside the fighter): as they came they were a mid grey that read as dark iron under a flight scene’s one key light, where a TIE is a pale blue-grey. The lift is in the committed masters; running it again lifts again. The fighter’s far mesh has a dark ball inside its hull (`--core 0.92`), which shows as the window and hatch the simplifier pruned.
- Those five fighters’ lower levels are made from their masters by `node scripts/imperial-cuts.mjs <name>`, so Low and Mid draw the same ship. Each `.lo.glb` carries `scripts/lighter-cuts.mjs`’s stamp so that script lists it; do not run that script with `--force` over this folder, which would write the master’s mesh back.
- The fighters point along +Z. The glass, seat, controls, solar panels and rear engine lights are part of each master.
- The flight code fits each mesh to its own bounds. Moving exhaust is drawn by the renderer at the engine centres in `src/lib/three/imperial.js`, which are checked again whenever a hull is re-exported.
