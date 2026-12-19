# The full-resolution X-wing and Jedi starfighter

Two Sketchfab models the owner chose and handed over on 2026-12-14 (“Use full-res ships”). The galaxy draws them wherever its X-wings and Eta-2s fly, at every tier. The X-wing is also the ship you fly (`universe/shipModelsCore.js`’s `SHIP_MODELS`), and Starfighter Assault’s T-65 (`xwing65`). The [decision](../decisions/2026-12-14-the-hero-ships-on-every-tier.md) says why one model serves every tier, and what it costs a laptop.

| Ship | Source | Licence | Replaces |
| --- | --- | --- | --- |
| X-wing | [High Poly X-Wing Fighter](https://sketchfab.com/3d-models/high-poly-x-wing-fighter-f2170d4a3ee04e8588c0ad29d4f91767) by [charles.woods](https://sketchfab.com/charles.woods) | CC BY 4.0 | the game’s X-wing (`surface/xwing.glb`, 3.1 MB; its `.lod1`, 7,000 triangles, on a laptop) and the fleet’s `xwing65.glb` |
| Eta-2 | [Jedi Star Fighter](https://sketchfab.com/3d-models/jedi-star-fighter-0b641c2f2b854f1f9ae7f2a731e44dbd) by [Petri Liuhto](https://sketchfab.com/petri.liuhto) | CC BY-NC 4.0 | the Meshy Eta-2 (`eta2.glb`, 0.9 MB) |

Both are credited in `src/data/modelCredits.json` (`galaxy-xwinghd`, `galaxy-eta2hd`), and `galaxy-xwing65hd` credits Starfighter Assault’s far copy (`lod/xwing65.glb`). The credits check (`scripts/ai-e2e/assets/credits.mjs`) takes a file in `hero/` as the original of the far copy of the same name in `lod/`; that is why `lod/xwing.glb` came off its allow-list. The retired files and their credits are gone.

## The files

| File | Triangles | Draws | Maps | Bytes | Drawn |
| --- | --- | --- | --- | --- | --- |
| `public/models/galaxy/hero/xwing.glb` | 620,145 | 63 | colour 2,048, normal 4,096, occlusion-metal-rough 2,048 ×2 | 12.3 MB | High, Ultra, within 6 lengths |
| `public/models/galaxy/hero/xwing.lo.glb` | 165,979 | 48 | colour, occlusion-metal-rough 1,024 ×2 | 3.2 MB | Mid, Low; High, Ultra from 6 to 45 lengths |
| `public/models/galaxy/lod/xwing.glb`, `xwing65.glb` | 3,999 | 1 | none (vertex colour) | 26 KB | past 45 lengths |
| `public/models/galaxy/hero/eta2.glb` | 369,032 | 2 | colour, metal-roughness, normal: 2,048 and 1,024 | 6.0 MB | High, Ultra, within 6 lengths |
| `public/models/galaxy/hero/eta2.lo.glb` | 73,798 | 2 | all at 1,024 | 1.9 MB | Mid, Low; High, Ultra from 6 to 45 lengths |
| `public/models/galaxy/lod/eta2.glb` | 1,499 | 1 | none | 12 KB | past 45 lengths |

The rows are `galaxy/models.js`’s `xwing`, `xwing65` and `eta2`: `asMade`, with the light cut as `mid`. The loader fetches the light cut in place of the model wherever a device keeps no map over 1,024 (`lib/three/lighter.js`; the folder is in `lighterCuts.js`, each light cut carrying `scripts/lighter-cuts.mjs`’s stamp). The far copies are `scripts/galaxy-lod.mjs`’s. The X-wing’s is baked from its light cut (`FROM_LIGHT`): baked from the model it lost its engines.

## The sources and the script

The sources are kept off `main`: `public/models/galaxy/kits/xwing-source.glb` (11.5 MB, turned from the OBJ) and `jedi-starfighter-source.glb` (6.3 MB), on the branch `claude/wizardly-heisenberg-pmemhp` (commit `ce176418`). To cut the files again:

```
git fetch origin claude/wizardly-heisenberg-pmemhp
git show FETCH_HEAD:public/models/galaxy/kits/xwing-source.glb > /tmp/xwing-source.glb
git show FETCH_HEAD:public/models/galaxy/kits/jedi-starfighter-source.glb > /tmp/jedi-starfighter-source.glb
node scripts/hero-ships.mjs /tmp/xwing-source.glb /tmp/jedi-starfighter-source.glb
node scripts/galaxy-lod.mjs xwing xwing65 eta2
node scripts/hero-ships.mjs --eta2-lo
node scripts/lighter-cuts.mjs --only models/galaxy/hero
```

`scripts/hero-ships.mjs` joins each model into one mesh per material, with its parts’ places baked in; the X-wing’s 47 objects would otherwise be about 70 draws. Its full cut holds the simplifier at 0.2% error with its borders locked. Its light cut leaves the cockpit’s insides out (keeping the tub and seat, so the canopy is not hollow). It simplifies each big mesh with meshoptimizer’s Prune, which also removes the many small separate pieces the plain simplifier must keep, at 4% error. The fuselage and nose are held at 3%; at 5% the nose cone’s tip went. The wings are held at 1.5%, because the engine nozzles are part of that mesh and broke up at 3%. Clustering (the sloppy simplifier) lost the cannons and the engines.

The Eta-2’s light cut is made apart, from the committed `eta2.glb` alone (`--eta2-lo`, `eta2Lo`): Prune tore it, holes in the hull, wings and canopy, because its thin panels are pieces of their own, and the plain simplifier smeared its shading. It is welded, then each primitive simplified with its normals as attributes (weights 0.5) on the master’s own quantized numbers, with no error ceiling, to a fifth of the master (`ETA2_LO_SHARE`): 73,798 triangles, 1.9 MB. Seen at Low beside Ultra it matches ([the evidence](../superpowers/evidence/hero-ships/README.md)).

## The materials

The X-wing came from an OBJ. Only its two colour maps are bound; every other surface was a flat MTL colour at roughness 0.6 and no metal. Each is given its physical values by name and renamed (`XWING`), so the galaxy’s `tune` leaves the painted hull alone: it makes any material named “engine” glow. The source has no normal or roughness maps; its hull’s are baked from the original and read from its own colour ([below](#the-baked-maps)).

| Surfaces | Metal | Roughness | Else |
| --- | --- | --- | --- |
| hull: `xwing_fuselage`, `xwing_wings` | its map (paint 0, worn specks to 0.8) | its map (paint 0.6) | normal (full cut) and occlusion baked; the paint a livery takes (`PAINTABLE`) |
| hull: `xwing_nose`, `xwing_canopy_frame` | the fuselage’s map, at most 0.12 | the fuselage’s map, 0.5 on the whole (frame 0.45) | the fuselage’s maps on a plain patch, tinted to their paint ([below](#the-texture-coordinates)); the nose is the paint a livery takes (`PAINTABLE`) |
| `xwing_glass` | 0 | 0.04 | dark, 35% opaque, blended: it takes the sky’s reflection; a clearcoat (0.35, roughness 0.06) and an index of 1.376 on both cuts |
| `xwing_fittings` | 0.7 | 0.35 | |
| cockpit aluminium, steel, stick | 1, 1, 0.8 | 0.35, 0.3, 0.4 | |
| cockpit plastics, panels, tub, seat | 0 (panels 0.2) | 0.45 (tub 0.6, seat 0.8) | |
| cockpit lamps and screens | 0 | 0.3, 0.15 | glow in their colour |
| `xwingEngineGlow`, `xwingEngineGlowTrans` | 0 | 0.5 | glow, by name (`shipModelsCore.js`’s `LIGHTS`) |

As the ship you fly, the X-wing is `AS_MADE` (`shipModelsCore.js`). Its hull takes `FINISH`’s flat paint (metal 0, roughness 0.6) only where its file carries no metal-rough map: one it carries is kept, no longer thrown away. Under a chosen paint, its markings are the texels saturated past 0.5 or with red leading green and blue by 0.18 of the brightest (its fit’s `red`, `livery.js`): its own colour maps put 56% of the fuselage’s red texels and 40% of the wings’ under the 0.62 the saturation alone asked, and the paint turned them hull. With the band at 0.5 and red’s lead, 82% and 97% are marks, and 0.06% and 0.3% of the plain hull’s texels.

The Eta-2’s maps are colour (sRGB), metal-roughness (green roughness, mean 0.48 and 0.50; blue metal, 0.51 and 0.40) and normal, with its own tangents. Its normal maps read green down the picture (`scripts/lib/normal-handed.mjs`), and so do its tangents’ bitangents, `cross(N, T) × w`, measured on 14,053 of 14,064 sampled triangles. Map and tangents agree, so it is drawn as it came. The cut keeps the tangents; dropped, three would derive its own, green up, and the relief would light inside out.

## The baked maps

The owner: “x wing is missing color and layers”. Its two painted surfaces, `xwing_fuselage` and `xwing_wings`, carry three maps more, all on the colour’s own UV. The full cut went from 8.47 MB to 12.04, and the galaxy’s first arrival at High and Ultra from 28.1 MB to 31.7: the owner raised its cap from 28 to 32 (2026-12-16, “Raise the arrival cap”; `galaxy/models.test.js`).

| Map | Made from | Full cut | Light cut |
| --- | --- | --- | --- |
| normal | the original, 1,003,732 faces: rays from the cut’s hull to its surface (`scripts/xwing-maps/bake.py`, Blender’s Cycles) | 4,096 | 1,024 |
| occlusion (red) | the cut’s own geometry, rays to 0.8; never darker than the share of 64 rays that leave the ship from 2 mm off each face (`bake.py --expo`: a face with a coplanar twin a hair above it was black to Cycles’ rays, which start at the surface) | 2,048 | 1,024 |
| roughness (green), metal (blue) | its own colour map (`scripts/xwing-maps.mjs`’s `orm`): paint at the ship profile’s 0.6, grime darker than the panel round it to 0.85, brown dirt likewise, a small grey speck brighter than what is round it worn through to metal (0.8, roughness 0.35) | 2,048 | 1,024 |

Occlusion, roughness and metal are one map in glTF’s order. Nothing is bigger than it was made: the colour maps are 2,048, so the maps read from them are too; the normal map is the bake’s own 4,096. The light cut’s stay at 1,024, the size its devices keep. Mid counts the light cut twice (as the lighter cut and as its row’s `mid`, one URL), so under its 9.2 MB the light cut carries its occlusion-metal-rough at WebP quality 75 and no normal map (Mid 9.05 MB with the other ships as `main` has them, the texture coordinates, the bells and the parts below included).

The cut’s colour UV gives one texel to more than one face: a plate’s outer and inner faces share theirs (the closed foils’ inner faces sit in the gap between them), and the mirrored wings share theirs. A bake writes the last face to reach a texel, so the faces bake least exposed first (how many of 64 rays from each leave the ship): the face that is seen is the one a shared texel keeps. Faces no ray leaves are taken out of the occlusion’s rays once baked, since a coplanar twin would black out the face it lies on. Faces wound against their own normals (13% of the fuselage’s) are rewound for the bake; the files keep theirs.

The light cut’s nose: its simplifier had taken the `xwing_nose` surface (the power coupling behind the cockpit and the cap on the nose’s tip) from 2,456 faces to 41. It now carries the full cut’s own (153,860 triangles became 156,277).

The light cut’s engine bells: the same simplifier had closed each of the four mouths with a few flat pieces (89% of the rays into a mouth met them). `scripts/xwing-bells.mjs` (tested) takes each bell from the full cut, the shell (`xwing_wings`) and the grill in its throat (`xwing_fuselage`): every triangle whose middle lies within 0.30 of an engine’s axis (±1.495, ±0.7665) and behind z 4.85, a ring where both cuts’ cans have an edge loop. It thins them with their open edges locked, as far as they stay round, hollow and open against the full cut’s own, judged by rays: 72 spokes out from the axis at six slices must meet the shell within 0.012 of where the full cut’s do (98% of them), and rays straight into the mouth must meet no more than the full cut’s do before the grill’s depth. It held to 1 cm (0.01), and puts the bells on the light cut’s own quantization grid, every other triangle, texture coordinate and map left as it was. 8,616 crushed triangles became 18,318 (156,277 to 165,979; 2.99 MB to 3.12, after the texture coordinates below); the pictures before and after differ only at the four bells. It reads the file as it finds it, so it runs again after a change to the file’s maps (`node scripts/xwing-bells.mjs`), and a second run gives the same triangles.

To make them: decode `hero/xwing.glb`, `hero/xwing.lo.glb` and the source (above) to plain glTF, run `bake.py` as its header says (and again with `--expo`), then `node scripts/xwing-maps.mjs <folder of bakes>`. The bakes themselves are kept on the branch `claude/xwing-bakes` (never merged). The tangents are three’s own, from the screen; none are stored.

## The texture coordinates

Three of the X-wing’s surfaces had no texture coordinates. On the foils’ mesh (`S_045FoilStarboardTop`) the full cut carried an `xwing_fuselage` primitive of 20,608 faces without them (12,422 on the light cut): each engine’s intake, the duct, the spinner, the stator vanes and 36 blades, z 2.16 to 3.68 inside the can. The skin audit (`scripts/skin-audit.mjs`) called both files `unbound`, and they were on its list. The nose (2,458 faces) and the canopy frame (7,353) had none either, so they were flat paint beside a weathered hull.

`scripts/xwing-uvs.mjs` (tested) gives them coordinates on the fuselage’s own maps. It welds each group’s faces (the intakes by engine, the nose, the frame) and hands them to Blender 5.2 headless, on the processor alone (`scripts/blender/xwing_uv_mend.py`): a smart projection at 66° and a pack into a small square of the fuselage’s atlas where colour, occlusion, roughness and relief are all plain (`PATCH`). The intakes take a dark grey square (linear 0.14, occlusion 0.93 to 1 on both cuts, roughness 0.61), so a deep duct is not lit like the open hull; the nose and the frame take a square of worn paint. Their old flat colour and roughness are kept as factors over that square’s mean (`PAINT`): the nose grey 0.61 at roughness 0.5, the frame blue-grey (0.40, 0.44, 0.46) at 0.45, and metal at most 0.12, so they wear the hull’s grime and specks in their own paint. On the full cut the nose is 473 islands at 160 texels a unit, the frame 1,375 at 127, each intake about 500 at 31.

A vertex is split where an island’s edge runs through it (the full cut’s intakes 29,922 to 33,333, nose 2,891 to 4,149, frame 11,990 to 13,281); every face, position and normal stays as it was, and the glows are left alone. The full cut went from 12.04 MB to 12.22 (12.28 with its parts) and the light cut from 2.87 to 2.99. The light cut’s glass now has the full cut’s clearcoat and index. Its stamp is `scripts/lighter-cuts.mjs`’s again: the bells and the parts had written it without one, since the library drops a file’s generator as it reads it, and all three scripts now set it.

The files were made in this order: `node scripts/xwing-uvs.mjs`, then `node scripts/xwing-bells.mjs`, then `node scripts/xwing-parts.mjs` (the bells refuse a cut file, so the parts come last). The first finds its faces in a cut file as well, and a second run of it finds none.

## The parts

Both X-wing files are cut into their parts, so the wings can turn (`foils.js`, #3386) and the ship can break into the same pieces (`src/lib/combat/shipParts.js`), by `scripts/xwing-parts.mjs` (tested). One node a part, named by its id there: `body`, `cockpit`, `droid`, and for each wing (`upper-port`, `lower-port`, `upper-starboard`, `lower-starboard`) `foil-<wing>` with its `engine-<wing>`, `gun-<wing>` and `foil-<wing>-inner` (its half inside the hull, which turns with it only where the hinge is inboard) as its children. A part's node has no transform: every part keeps the file's origin and frame, and the hinge is set at run time (`HINGE`). Under it, each of the file's meshes it takes faces from is a child `<part>--<that mesh's node>`, with that mesh's own transform (its quantization), its share of the faces and the vertices they use, each value as the file had it.

Faces go a piece at a time, by `src/lib/flight/foilSplit.js` (faces sharing a corner's place are one piece; a piece past |x| 0.96 is a wing's): among a wing's pieces, those out past x 4.85 and under 0.7 wide are its gun, those within 0.5 of its engine's axis (±1.495, ±0.7665) on x and y its engine (can, bell, grill and glow), the rest the wing. Of the hull's, the canopy's and the seat's nodes and the cockpit's materials (`xwing_glass`, `xwing_cockpit_*`) are the cockpit; the small pieces on the hull's top behind the canopy (the droid's socket and its fittings: the file has no dome above the hull) the droid; the rest the body. Measured: the full cut's 620,145 triangles and the light cut's 165,979 all kept, no corner's place in two parts of one mesh; drawn shut from six sides, 4 of 2.9 million pixels differ on the full cut and 10 on the light cut (coplanar faces drawn in another order). Each file gains a 54 KB header for its parts' shares (63 and 48 draws). The bells are mended on the uncut file (`xwing-bells.mjs` refuses a cut one); after a change to the maps, `node scripts/xwing-parts.mjs` cuts again, and cutting a cut file gives the same file.

## Fit and engines

The X-wing comes 12.262 long on z, nose to −z, 10.98 across the foils. The galaxy’s row turns it π. The ship you fly takes it as it comes (`NOSE.xwing` 0). Its four engine mouths are measured from its glow discs: ±1.494 across, 0.749 over and 0.783 under its middle, 5.611 behind it (`universe/engines.js`’s `MOUNTED_ENGINES.xwing`, in the pivot, and `ENGINES.xwing`, on a hull 1 long). The Eta-2 comes nose to +z: its forked cannons lead, the engine behind the cockpit. Its units are centimetres (524 long); `fitScale` makes it one long, like every row.

## Left

- The pilot’s seat still shows the game’s cockpit, fitted to the game’s exterior (`galaxy/cabs.js`, `cockpit/vehicles/game.js`). Seating it in this model’s own cockpit is not done.
- The universe map’s X-wing traffic is still the game’s light cut (`universe/glbFleet.js`’s `GLB.xwing`; not done here).
- A thin dark sliver by the canopy’s base in the occlusion (software drawing; not yet seen on a graphics chip).
- Frame times on a graphics chip.

## Measured

`scripts/ship-shot.mjs --kind xwing|eta2` (galaxy at Endor, software GL). The pictures, numbers and wireframes are in [the evidence](../superpowers/evidence/hero-ships/README.md).
