# The A-wing

The galaxy’s A-wings are the owner’s own model, generated with Meshy on 2026-12-14. It replaces the 5,820-triangle fleet file with its 512 colour map, which phones and laptops drew, and the game’s surface cut, which desktops drew. The battles, the traffic, the hunters and the wingmen who fly beside you all use it, as does Starfighter Assault’s kit, which flies the galaxy’s `awing` (`galaxy/models.js`, `HUNTER_GLB`; `surface/missions/starfighterKits.js`’s `SIM`). The universe map’s fleet flies its far copy (`universe/glbFleet.js`, through `farCut`). The fleet’s game file, `public/models/galaxy/awing.glb`, and its credit are retired (`scripts/bf2017-fleet.mjs` no longer writes it). The surfaces’ parked A-wing and the A-wing’s cockpit are still the game’s (`surface/catalog/bf2017-vehicles.js`).

| File | Triangles | Maps | Bytes | Loaded at |
| --- | --- | --- | --- | --- |
| `public/models/galaxy/hero/awing.glb` | 300,000 | normal and metal-roughness 4,096 inside; colour beside it | 5.1 MB | High, Ultra |
| `public/models/galaxy/hero/awing-hq.webp` | — | colour 8,192 | 7.8 MB | High, Ultra |
| `public/models/galaxy/hero/awing.lo.glb` | 40,000 | all three at 1,024 inside | 0.9 MB | Mid, Low; High and Ultra from 6 to 45 lengths |
| `public/models/galaxy/lod/awing.glb` | 1,500 | none: its colour baked into the vertices | 11 KB | every tier, past 45 lengths |

On High and Ultra a battle’s A-wing is the full model within 6 lengths of the camera (`MID_REACH`), the light cut to 45 (`LOD_NEAR`), the far copy to 900, then only its engine glow. Every A-wing in a scene shares one geometry and one set of maps for each cut (the page’s one parse, `gltfCache.js`). The hunters and wingmen fly the full model at every range, because their fleet (`universe/glbFleet.js`) has no levels.

Keep `awing.glb` and `awing-hq.webp` together. The model names its colour map by a relative URI, as [the cruiser](cruiser.md) does, so an install can leave the `-hq` picture out where it is not wanted. The shared loader fetches `awing.lo.glb` in place of `awing.glb` wherever the device keeps no map over 1,024 (`src/lib/three/lighter.js`; the folder is listed in `lighterCuts.js` because the light cut carries `scripts/lighter-cuts.mjs`’s stamp). Which maps a device keeps is the [shared texture policy](../decisions/2026-12-14-native-texture-detail.md).

## The source and the script

The owner keeps the Meshy export: 1,892,334 triangles, an 8,192 colour map, 4,096 normal and metal-roughness maps, 104.5 MB. That is more than the repository takes in one file. To cut the files again from it:

```
node scripts/awing-hero.mjs <the export.glb>
node scripts/galaxy-lod.mjs awing
node scripts/lighter-cuts.mjs --only models/galaxy/hero
```

The first writes the three files under `public/models/galaxy/hero/`, the second the far copy, the third the loader’s list. `node scripts/awing-hero.mjs --refit` works on the files already cut, without the export.

## The material

One mesh and one material, `awing_hull`, a glTF metal-roughness material that three loads as a `MeshStandardMaterial`. The colour map is sRGB and the data maps linear, as three’s loader reads them; every map gets the loader’s anisotropic filtering (`lib/three/textures.js`’s `sharpenTree`). Meshy writes metallic 1 and roughness 1 and lets the map say each texel: green is roughness (mean 0.75), blue is metalness (mean 0.26), red an occlusion three does not read. The canopy’s islands are roughness 0 and metal 0, so the glass takes the system’s environment as a clear coat would, by its Fresnel. The galaxy’s `tune` would have scaled the whole roughness map by its clamp to 0.75; the A-wing’s row is `asMade`, so it keeps the export’s factor.

The export’s normal map was written green down (DirectX’s way). glTF and three read green as up, so its panels lit inside out. Read round every small square of the map, a height’s slopes should sum to nothing; read green up they summed to 2.0 times what green down did (`scripts/lib/normal-handed.mjs`, at 4,096 on squares of 4 texels). Both cuts’ maps were turned green up on 2026-12-14 (`--refit`), and a fresh cut turns them as it goes. The mesh has no tangents: three works them out in the shader.

## Fit and engines

The hull comes 1.90 long on x, nose to −x, 1.28 across and 0.68 high. That is an A-wing’s 9.6 m by 6.48 m in proportion. The row turns it a quarter (`nose: π/2`), and `fitScale` makes it one long, so every slot keeps the size it flew at (0.3 in the battles). The engine pods’ mouths, measured on the hull, sit 0.324 either side of its middle and 0.05 under it, 0.12 across, on a hull 2 long: `universe/engines.js`’s `awing` row, `[±0.162, −0.025, −0.5]` with a radius of 0.06 (it was `[±0.3, 0, −0.5]`, 0.16, the built ship’s). The sparks follow those engines (`exhaustSparkRules.js`’s `sublight`). No seat is drawn in an A-wing anywhere: its crew lines are comms only.

## Measured

`scripts/awing-shot.mjs` puts one A-wing in front of the camera at Endor, through the galaxy’s own slots, and writes its numbers beside its pictures. Those pictures and numbers are in [the evidence](../superpowers/evidence/awing-hero/README.md). Frame times on the owner’s machine are still to be measured.
