# Imperial fleet

The Star Destroyer and the six TIEs every part of the site outside Battlefront draws. `src/lib/three/imperial.js` is the only place that names these files: it picks the cut for the device’s detail level and the range. The tour’s holocomm chamber, its Emperor and Vader’s kneel are the three others here, named by `src/runtime/imperial/holocommPlan.js` alone (“The holocomm chamber”, below).

## Where they came from

Tilak Patel made the ship meshes, the hull plating, the cockpit graphics and the orbital backdrop (`orbit.png`) for the site’s Star Destroyer viewer. They are original models after the film designs. No Battlefront file and no other author’s mesh went into them. Star Wars and its ship designs belong to Lucasfilm. Each of those models’ credit is its `imperial/<name>` row in `public/games/credits.json`, which the AI check holds every file here to.

Five fighters are other people’s, each credited in `src/data/modelCredits.json` and put in this fleet’s frame by the asset lane (`docs/superpowers/evidence/tie-remake/README.md`): the TIE fighter is Cristianolop’s [Tie Fighter](https://sketchfab.com/3d-models/tie-fighter-722a39247ee84ed892bdc01e22bfbc36) and the Advanced is Mimmus’s [Darth Vader’s TIE Advanced x1](https://sketchfab.com/3d-models/darth-vaders-tie-advanced-x1-83654f360e1e4c72b716a2a60ed09031), both from Sketchfab under CC BY 4.0; the interceptor, the bomber and the defender are DanielAndersson’s meshes (CC BY 4.0), painted with Meshy’s retexture. They replaced the first five on 2026-12-14, which at 23,476 to 36,244 triangles on 512 px colour maps missed the owner’s model bar. The striker keeps its original mesh. The fighter and Advanced retain their original artists’ markings beneath a new 4,096 px layer of scored enamel, wear along the mesh edges and collector tracks. The [bake](../../../docs/assets/imperial-fleet.md) also gives the striker new armour and solar sheets and the Destroyer relief on its plating, drive casings and machinery.

`interior/` holds the bridge and hangar metal from Rob Tuytel’s [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) and the passage wear from [ambientCG Metal 038](https://ambientcg.com/a/Metal038), both CC0, credited in `public/cc0/README.md`. Full scans use lossless WebP. The `-sm` files serve smaller devices and data saving.

`turrets/` holds one thing that is not the owner’s: a gun house with eight barrels in two rows of four, an Imperial II’s octuple barbette, made with Meshy from the site’s own words on 2026-12-15 at the owner’s word (task `01a27b85-9a68-71f6-845a-6230575d3cab`, 2,014,990 triangles and 8,192 px maps as made; a twin-barrel one was made first, task `01a27b63-65e8-7024-81b7-c59c19e359ae`, and is not served; `scripts/meshy-imperial.mjs turret`, cut by `scripts/imperial-turret.mjs`). His Star Destroyer has its eight heavy turrets as stacks of drums with no gun; the gun house sits on each as an addition (`src/lib/three/destroyerTurrets.js`), and his hull’s file is not changed. Nothing on Sketchfab matched: the turbolaser turrets there are untextured meshes of 2,400 to 7,500 faces. Credited as `imperial/turrets/turbolaser` in `public/games/credits.json`.

## The files

A cut keeps the site’s suffixes: `<name>.glb` is the master, `<name>.lo.glb` a lighter version with every map at 1,024 px or less (`scripts/lighter-cuts.mjs`, listed in `src/lib/three/lighterCuts.js`), `<name>.far.glb` one vertex-coloured mesh with no maps. All use quantised geometry and Meshopt compression. Sizes are bytes on disk; triangles and map sizes are `inspect`’s in `scripts/ai-e2e/assets/glb.mjs`, which counts an instanced part once.

| File | Bytes | Triangles | Maps | Drawn |
| --- | ---: | ---: | --- | --- |
| `star-destroyer.glb` | 8,464,820 | 57,271 | 8,192 colour, 4,096 normal and packed occlusion, roughness and metalness, three 1,024 machinery maps and two 256 drive lights | close on High and Ultra |
| `star-destroyer.lo.glb` | 4,423,168 | 57,271 | six 1,024 and two 256 | close on Mid, and for the player on Low |
| `star-destroyer.far.glb` | 148,676 | 8,742 | none | far off, the Low fleet, and the close fallback |
| `turrets/turbolaser.glb` | 2,053,080 | 23,992 | 4,096 colour, 2,048 normal and packed roughness and metalness | on each of the Star Destroyer’s eight turret drums, close on High and Ultra |
| `turrets/turbolaser.lo.glb` | 296,408 | 6,170 | the same maps at 1,024 and 512 | the same on Low and Mid |
| `tie-fighter.glb` | 7,370,544 | 117,033 | 4,096 colour on wings, pylons and cockpit, 2,048 normal, packed material maps and emission | close on High and Ultra |
| `tie-fighter.lo.glb` | 2,053,312 | 26,697 | the same maps at 1,024 | close on Low and Mid |
| `tie-fighter.far.glb` | 246,260 | 13,879 | none | far off |
| `tie-interceptor.glb` | 5,984,432 | 108,834 | colour at 4,096, normal and metal-roughness at 2,048 | close, on High and Ultra |
| `tie-interceptor.lo.glb` | 1,016,000 | 23,928 | the same maps at 1,024 | close, on Low and Mid |
| `tie-interceptor.far.glb` | 183,312 | 12,000 | none | far off |
| `tie-advanced.glb` | 5,001,288 | 82,792 | 4,096 colour on wing frames and hull, 2,048 normal, packed material maps and emission | close on High and Ultra |
| `tie-advanced.lo.glb` | 2,252,004 | 43,523 | the same maps at 1,024 | close on Low and Mid |
| `tie-advanced.far.glb` | 226,672 | 15,645 | none | far off |
| `tie-bomber.glb` | 4,895,200 | 87,309 | colour at 4,096, normal and metal-roughness at 2,048 | close, on High and Ultra |
| `tie-bomber.lo.glb` | 873,724 | 19,268 | the same maps at 1,024 | close, on Low and Mid |
| `tie-bomber.far.glb` | 185,148 | 11,987 | none | far off |
| `tie-defender.glb` | 6,510,176 | 88,398 | colour at 4,096, normal and metal-roughness at 2,048 | close, on High and Ultra |
| `tie-defender.lo.glb` | 1,125,988 | 19,453 | the same maps at 1,024 | close, on Low and Mid |
| `tie-defender.far.glb` | 298,792 | 14,754 | none | far off |
| `tie-striker.glb` | 878,156 | 23,476 | 4,096 colour, 2,048 normal and packed occlusion, roughness and metalness for hull and cells | close on High and Ultra |
| `tie-striker.lo.glb` | 514,528 | 23,476 | the same maps at 1,024 | close on Low and Mid |
| `tie-striker.far.glb` | 30,100 | 2,304 | none | far off |

- The Star Destroyer is the 1,600 m Imperial II, bow along −Z. Its service galleries, ports and machinery are glTF mesh instances (46,967 of them), so the triangles drawn are many times the count above.
- Those five fighters’ paint was lifted once in their own colour maps (`scripts/imperial-cuts.mjs <name> --lift 1.3`, 0.2 for the Advanced, whose hull came lighter than the others’ and read near white at 0.6 beside the fighter): as they came they were a mid grey that read as dark iron under a flight scene’s one key light, where a TIE is a pale blue-grey. The lift is in the committed masters; running it again lifts again. The fighter’s far mesh has a dark ball inside its hull (`--core 0.92`), which shows as the window and hatch the simplifier pruned.
- Those five fighters’ lower levels are made from their masters by `node scripts/imperial-cuts.mjs <name>`, so Low and Mid draw the same ship. Each `.lo.glb` carries `scripts/lighter-cuts.mjs`’s stamp so that script lists it; do not run that script with `--force` over this folder, which would write the master’s mesh back.
- The fighters point along +Z. The viewport detail, solar panels and rear engine lights are part of each master.
- The flight code fits each mesh to its own bounds. Moving exhaust is drawn by the renderer at the engine centres in `src/lib/three/imperial.js`, which are checked again whenever a hull is re-exported.

## The holocomm chamber

The Star Destroyer tour’s holocomm chamber off the command passage (`src/runtime/imperial/holocomm.js`, `palpatineHolo.js`), exported from Blender 5.2 by the site’s owner on 2026-12-19. Each is credited by its `imperial/<name>` row in `public/games/credits.json`.

| File | Bytes | Triangles | Maps | Drawn |
| --- | ---: | ---: | --- | --- |
| `interior/holocomm-chamber.glb` | 810,492 | 37,024 | twelve WebP, 78 KB in all (reused across the five brushed-metal/obsidian materials with metric box-projected UVs) | the chamber, on every level |
| `interior/palpatine-holocomm.glb` | 1,081,180 | 17,378 | ten WebP | the Emperor in the beam, 3.4 m tall, on every level |
| `interior/vader-holocomm-anims.glb` | 403,640 | none | none | four clips on the tour’s own Vader’s 66 mixamo bones (`seven-forms/vader.glb`) |

- The chamber came from Blender at 2,103,812 bytes in 360 meshes. The site’s pipeline (`@gltf-transform`: dedup, join, prune, Meshopt with quantised normals and coordinates) cut it to 19 draws, keeping every triangle, its bounds, its maps and its named nodes: the five anchors (`door_in`, `emitter_mount`, `kneel_mark`, `cam_wide`, `cam_kneel`), the vestibule’s two leaves (`VestibulePanel_*`) and the dais’s two lit parts.
- The Emperor’s file is Draco-compressed as Blender wrote it; the site’s loader decodes it (`src/lib/three/gltf.js`’s `dracoLoader`, loaded only for a file that needs it). Its three clips are `palpatine_holo_idle`, `palpatine_holo_speak` and `palpatine_holo_command`.
- Vader’s clips (`vader_stand_idle`, `vader_kneel_enter` 1.63 s, `vader_kneel_hold`, `vader_kneel_rise` 1.53 s) name the seven-forms Vader’s own bones, so they bind to his figure as they are. The hold’s and the rise’s first key is the rig’s rest, a standing frame; the tour drops it (`palpatineHolo.js`’s `settleClip`).

## The bridge’s hero kit and the crest

The Star Destroyer bridge’s hero parts and the Empire’s crest (`src/runtime/imperial/bridgeHero.js`), exported from Blender 5.2 by the site’s owner on 2026-12-19, served as exported. Each is credited by its `imperial/<name>` row in `public/games/credits.json`; a file that will not load leaves the bridge its own drawn parts (`bridgeArch.js`) and its painted insignia.

| File | Bytes | Triangles | Maps | Drawn |
| --- | ---: | ---: | --- | --- |
| `interior/bridge-hero-kit.glb` | 1,294,036 | 19,084 | twelve 512 px WebP (gunmetal, brushed steel, anodised black, tread plate: colour, normal, roughness) | its four parts, `PitStair`, `WallLampJamb`, `WallLampAft` and `ViewportMullion`, instanced where `bridgeArch.js`’s plan stands them, on every level |
| `interior/imperial-crest.glb` | 95,392 | 7,504 | six WebP, the steel’s at 1,024 px and the backing’s at 512 | four crests on the side stations’ bulkheads, 1.25 m across, on every level |

- The kit’s parts keep their Blender frames: a lamp faces +z with its back on z 0, the stair’s lip is at its origin and it runs 1.12 m down to −z, the strut stands upright from y 0.86 to 3.68 (the bridge fits and shears it along the bays’ frames). `bridgeHero.test.js` holds the files to those sizes, and `bridgePhasing.test.js` the parts to their places.
- The crest is Draco-compressed as Blender wrote it; the site’s loader decodes it. Its eleven parts are merged into one draw a material.
