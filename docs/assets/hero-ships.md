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
| `public/models/galaxy/hero/xwing.hq.glb` | 620,145 | 27 | colour 2,048 ×2; normal and occlusion-rough-metal 4,096 (the nose’s 2,048), baked | 17.1 MB | Ultra, within 6 lengths |
| `public/models/galaxy/hero/xwing.glb` | 620,145 | 27 | colour 2,048 ×2; normal and occlusion-rough-metal 2,048 (the nose’s 1,024), baked | 11.6 MB | High, within 6 lengths |
| `public/models/galaxy/hero/xwing.lo.glb` | 153,860 | 11 | colour 1,024 ×2 | 2.7 MB | Mid, Low; High, Ultra from 6 to 45 lengths |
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

The X-wing came from an OBJ. Only its two colour maps are bound; every other surface was a flat MTL colour at roughness 0.6 and no metal. Each is given its physical values by name and renamed (`XWING`), so the galaxy’s `tune` leaves the painted hull alone: it makes any material named “engine” glow. The source has no normal or roughness maps. Since 2026-12-16 `scripts/xwing-layers.mjs` bakes them onto the cut from the original’s own OBJ (its surface, occlusion, and metal-rough from the colour maps), and the hull, wings and nose take their metal and roughness from those maps on High and Ultra; the light cut keeps the values below ([what landed](../superpowers/landed/asset-fidelity/2026-12-16-the-xwing-given-its-original-s-surface.md)).

| Surfaces | Metal | Roughness | Else |
| --- | --- | --- | --- |
| hull: `xwing_fuselage`, `xwing_wings`, `xwing_nose`, `xwing_canopy_frame` | 0 | 0.5 (frame 0.45) | the paint a livery takes (`PAINTABLE`) |
| `xwing_glass` | 0 | 0.04 | dark, 35% opaque, blended: it takes the sky’s reflection |
| `xwing_fittings` | 0.7 | 0.35 | |
| cockpit aluminium, steel, stick | 1, 1, 0.8 | 0.35, 0.3, 0.4 | |
| cockpit plastics, panels, tub, seat | 0 (panels 0.2) | 0.45 (tub 0.6, seat 0.8) | |
| cockpit lamps and screens | 0 | 0.3, 0.15 | glow in their colour |
| `xwingEngineGlow`, `xwingEngineGlowTrans` | 0 | 0.5 | glow, by name (`shipModelsCore.js`’s `LIGHTS`) |

As the ship you fly, the X-wing is `AS_MADE` (`shipModelsCore.js`). Its paint takes the livery’s finish; the ship profile’s satin and metal leave its other surfaces alone.

The Eta-2’s maps are colour (sRGB), metal-roughness (green roughness, mean 0.48 and 0.50; blue metal, 0.51 and 0.40) and normal, with its own tangents. Its normal maps read green down the picture (`scripts/lib/normal-handed.mjs`), and so do its tangents’ bitangents, `cross(N, T) × w`, measured on 14,053 of 14,064 sampled triangles. Map and tangents agree, so it is drawn as it came. The cut keeps the tangents; dropped, three would derive its own, green up, and the relief would light inside out.

## Fit and engines

The X-wing comes 12.262 long on z, nose to −z, 10.98 across the foils. The galaxy’s row turns it π. The ship you fly takes it as it comes (`NOSE.xwing` 0). Its four engine mouths are measured from its glow discs: ±1.494 across, 0.749 over and 0.783 under its middle, 5.611 behind it (`universe/engines.js`’s `MOUNTED_ENGINES.xwing`, in the pivot, and `ENGINES.xwing`, on a hull 1 long). The Eta-2 comes nose to +z: its forked cannons lead, the engine behind the cockpit. Its units are centimetres (524 long); `fitScale` makes it one long, like every row.

## Left

- The pilot’s seat still shows the game’s cockpit, fitted to the game’s exterior (`galaxy/cabs.js`, `cockpit/vehicles/game.js`). Seating it in this model’s own cockpit is not done.
- The universe map’s X-wing traffic is still the game’s light cut (`universe/glbFleet.js`’s `GLB.xwing`; not done here).
- The X-wing’s fittings and 20,608 of its fuselage’s triangles have no UVs, so no baked map ([what is left](../superpowers/left/asset-fidelity/the-xwing-layers-proof-and-finish.md)).
- Frame times on a graphics chip.

## Measured

`scripts/ship-shot.mjs --kind xwing|eta2` (galaxy at Endor, software GL). The pictures, numbers and wireframes are in [the evidence](../superpowers/evidence/hero-ships/README.md).
