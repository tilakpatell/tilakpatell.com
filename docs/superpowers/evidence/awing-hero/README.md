# The owner’s A-wing in the galaxy: before and after

2026-12-14, for [the asset](../../../assets/awing.md). One A-wing at a battle’s size (0.3) is put in front of the camera at Endor through the galaxy’s own slots. The ship you fly is held still off the moon on its sun side, turned 0.45 rad off the sun, with the random seed and the clock held as `galaxy-check.mjs` holds them. Two poses (`stern`, `flank`), at Ultra and at Mid. Before is main at `f4ff98ce`, with the game’s surface cut fetched from the bucket for Ultra. After is this change. Made with `scripts/awing-shot.mjs` in software GL (SwiftShader), so only draws, triangles and bytes are reported, never frame times.

![Before and after, Ultra and Mid, two poses](awing-2026-12-14.webp)

## The ship’s own cost, close up

| | draws | triangles | maps (pixels) | map memory |
| --- | --- | --- | --- | --- |
| Ultra, before (the game’s surface cut) | 2 | 45,929 | colour 1,024; normal and metal-roughness 512 (KTX2) | 8.4 MB at most (counted at four bytes a texel; its KTX2 maps upload compressed, so less) |
| Ultra, after (`hero/awing.glb`) | 1 | 299,998 | colour 8,192; normal and metal-roughness 4,096 (WebP) | 536.9 MB |
| Mid, before (the fleet file) | 2 | 5,820 | colour 512; normal and metal-roughness 256 | 2.0 MB at most |
| Mid, after (`hero/awing.lo.glb`) | 1 | 39,998 | all three 1,024 | 16.8 MB |

Map memory is width × height × 4 bytes × 4/3 for the mips, per map, as three uploads a WebP (uncompressed RGBA8). Every A-wing in a scene shares one geometry and one set of maps per cut (the page’s one parse, `gltfCache.js`), so a second A-wing adds one draw and its triangles, not its maps. High keeps the same 8,192 colour map as Ultra (`lib/detail.js`’s `modelTex`).

In a battle on High or Ultra, an A-wing more than 6 lengths from the camera is the 40,000-triangle light cut, past 45 the 1,500-triangle far copy, and past 900 nothing. So the 299,998 triangles are paid only for A-wings within about 58 m of the camera. Against `src/lib/budgets.js`, High’s 3M triangles and 700 draws take one close A-wing at 10% of the triangles. Ten A-wings between 6 and 45 lengths are 400,000. The light cut adds 16.8 MB of maps on a desktop. The hunters and wingmen are not stepped down (`glbFleet.js` has no levels), so two of them close are 600,000 triangles.

## The material as it reaches the renderer

Both cuts, both tiers: a `MeshStandardMaterial`, colour map `srgb`, normal and metal-roughness maps with no colour space (linear), anisotropy 16 on Ultra and 4 on Mid (the loader’s `sharpenTree`). Roughness and metalness factors are 1, as made (`asMade`). `normalScale` is `[1, −1]`, three’s glTF convention, which is why the map had to be written green up. The galaxy’s `scene.environment` is set, so the canopy (roughness 0, metal 0 in the map) reflects the system’s sky.

## What the pictures show

The new hull reads darker and more weathered than the game’s. That comes from the export’s colour: its painted hull is about half as bright as the game’s (the colour map’s 90th percentile in linear light is 0.26 against 0.47). Taking out the metal map, the normal map or the double siding moved the picture’s mean by about 3% each. The unlit colour is the cream the owner modelled. Frame times on the owner’s machine are still to be measured.
