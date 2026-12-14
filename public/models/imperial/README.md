# Imperial fleet

The Star Destroyer and the six TIEs every part of the site outside Battlefront draws. `src/lib/three/imperial.js` is the only place that names these files: it picks the cut for the device’s detail level and the range, and no other Imperial model is left in `public/`.

## Where they came from

Tilak Patel made the ship meshes, the hull plating, the cockpit graphics and the orbital backdrop (`orbit.png`) for the site’s Star Destroyer viewer. They are original models after the film designs. No Battlefront file and no other author’s mesh went into them. Star Wars and its ship designs belong to Lucasfilm. Each of those models’ credit is its `imperial/<name>` row in `public/games/credits.json`, which the AI check holds every file here to.

The TIE fighter is the exception: Cristianolop’s [Tie Fighter](https://sketchfab.com/3d-models/tie-fighter-722a39247ee84ed892bdc01e22bfbc36) from Sketchfab, CC BY 4.0, put in this fleet’s frame by the asset lane (`docs/superpowers/evidence/tie-remake/README.md`) and credited as `imperial-tie-fighter` in `src/data/modelCredits.json`. It replaced the first fighter on 2026-12-14 because that one, at 29,564 triangles with 512 px colour maps, missed the owner’s model bar. The other five fighters miss it too and are to be replaced the same way.

`interior/` holds the bridge and hangar metal from Rob Tuytel’s [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) and the passage wear from [ambientCG Metal 038](https://ambientcg.com/a/Metal038), both CC0, credited in `public/cc0/README.md`. Full scans use lossless WebP. The `-sm` files serve smaller devices and data saving.

## The files

A cut keeps the site’s suffixes: `<name>.glb` is the master, `<name>.lo.glb` the same mesh with every map at 1,024 px or less (`scripts/lighter-cuts.mjs`, listed in `src/lib/three/lighterCuts.js`), `<name>.far.glb` one vertex-coloured mesh with no maps. All use quantised geometry and Meshopt compression. Sizes are bytes on disk; triangles and map sizes are `inspect`’s in `scripts/ai-e2e/assets/glb.mjs`, which counts an instanced part once.

| File | Bytes | Triangles | Maps | Drawn |
| --- | ---: | ---: | --- | --- |
| `star-destroyer.glb` | 7,224,472 | 57,271 | 8,192 colour; 2,048 normal and roughness; 1,024 machinery; two 256 | close, on High and Ultra |
| `star-destroyer.lo.glb` | 4,138,636 | 57,271 | four 1,024; two 256 | close, on Mid |
| `star-destroyer.far.glb` | 148,676 | 8,742 | none | far off; close on Low |
| `tie-fighter.glb` | 4,681,040 | 174,821 | colour, normal and metal-roughness at 2,048 for the wings, the hull and the lit ball; one more 2,048 normal and emissive | close, on High and Ultra |
| `tie-fighter.lo.glb` | 1,808,384 | 39,918 | the same maps at 1,024 | close, on Low and Mid |
| `tie-fighter.far.glb` | 213,696 | 13,061 | none | far off |
| `tie-interceptor.glb` | 561,224 | 29,500 | two 512 | the same |
| `tie-advanced.glb` | 577,444 | 31,612 | two 512 | the same |
| `tie-bomber.glb` | 634,028 | 35,936 | two 512 | the same |
| `tie-defender.glb` | 710,036 | 36,244 | two 512 | the same |
| `tie-striker.glb` | 405,128 | 23,476 | two 512 | the same |
| the other five `tie-*.far.glb` | 30,100 to 74,028 | 2,304 to 5,456 | none | far off; close on Low and Mid |

- The Star Destroyer is the 1,600 m Imperial II, bow along −Z. Its service galleries, ports and machinery are glTF mesh instances (46,967 of them), so the triangles drawn are many times the count above.
- The TIE fighter’s lower levels are made from its master by `node scripts/imperial-cuts.mjs tie-fighter`, so Low and Mid draw the same ship. Its `.lo.glb` carries `scripts/lighter-cuts.mjs`’s stamp so that script lists it; do not run that script with `--force` over this folder, which would write the master’s mesh back.
- The fighters point along +Z. The glass, seat, controls, solar panels and rear engine lights are part of each master.
- The flight code fits each mesh to its own bounds. Moving exhaust is drawn by the renderer at the engine centres in `src/lib/three/imperial.js`, which are checked again whenever a hull is re-exported.
