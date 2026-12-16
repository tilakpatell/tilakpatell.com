# The Imperial II under way

15 December 2026. The [lighting decision](../../../decisions/2026-12-15-light-the-imperial-hull.md) and [design](../../specs/2026-12-15-destroyer-command-design.md) cover the player’s 1,600 m hull. Each sheet follows the same six cameras in order. View 1 is the sunlit bow, 2 the drives, 3 the tower’s shadow, 4 the bridge at idle, 5 the trench and 6 the bay seen from below.

## Old · e5853c9ae

- [Ultra sheet](old-ultra.webp) · [11 mounted meshes and six draw counts](old-ultra.json)
- [Low sheet](old-low.webp) · [one mounted mesh and six draw counts](old-low.json)

## New · codex/destroyer-hull-light

- [Ultra sheet](new-ultra.webp) · [11 mounted meshes and six draw counts](new-ultra.json)
- [Low sheet](new-low.webp) · [11 mounted meshes and six draw counts](new-low.json)

## Where the white came from

The earlier [file audit](../ship-pbr/audit.tsv) describes the exported textures. The JSON here records what the renderer got **after mounting**, with the throttle fully open in view 1. In each row `slots` gives width, height, colour space, UV set and requested anisotropy. `environment` in a row is the material’s multiplier. At the top level it is the scene’s. `sky` is the measured three-channel irradiance. `aoAttribute` means the mesh carries baked occlusion and the finish shader reads it.

- The fleet fill used base colour as an emission texture. The player’s throttle then treated the hull, drive casings and four machinery groups as engine lights, setting their emissions to white at 0.45 at idle and 2.97 at full thrust. The plate lit itself through its own shadow. The real drive core and liner also lost their individual strengths and tints.
- The ship profile flattened the casings’ and galleries’ metalness to zero and roughness to 0.6. The mounted result now keeps their glTF factors and the core’s and liner’s strengths of 3.6 and 1.2. The plate keeps its linear colour factor [0.89, 0.90, 0.95], multiplied by its colour map and vertex colours. Its roughness and metalness factors of one let the green and blue texture channels control each texel.
- Low had only the distant silhouette and its vertex colours. The player now loads the lower textured cut, keeps every plate and port and takes one in four instances in each machinery group. Its maps arrive at up to 1,024 px and reach the renderer at up to 512 px.
- The original player already had sky light, a shadow pass and correctly tagged colours. The new deck cascade covers the tower’s neighbourhood within the whole-hull shadow. The two shadow map widths are 4,096 and 2,048 on Ultra, 512 and 512 on Low. The bay and port clusters light their surroundings locally.

The [owner’s source record](../../../../public/models/imperial/README.md) identifies this hull as the viewer asset. Its six embedded WebPs all reach the renderer. The plate and casing share the panel map, the galleries use the machinery map, the hull uses relief and packed roughness and metalness, and the drives use two emission maps. Only the hull has per-vertex colour in these textured cuts. Four machinery meshes also have per-instance colours. The bridge windows and two port groups have constant emission and no UVs by design. There is no Battlefront shader graph, second decal UV set or occlusion texture in this source. The separate occlusion file is traced from this geometry, including its repeated parts.

## Cost and exposure

Each view is 960 × 480. These are the counts for view 2 after turning the key light. They include shadow draws, the sky, the engines and the map’s post passes. View 1 also builds the background cube. The deck depth is reused between turns. The GLB and bake sizes below are response body bytes. Texture memory is an estimate for unique RGBA8 maps including mipmaps, before driver overhead, with each shared image counted once.

| Sheet | GLB bytes | Bake bytes | Texture MiB | Draws | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Old Ultra | 7,224,472 | 0 | 390 | 38 | 1,542,128 |
| Old Low | 148,676 | 0 | 0 | 16 | 17,662 |
| New Ultra | 7,224,472 | 147,981 | 390 | 38 | 1,592,001 |
| New Low | 4,138,636 | 147,981 | 6 | 36 | 661,951 |

At the same exposure of 1.123, mean sRGB luma in the sunlit deck patch in view 1 fell from 239 to 94 out of 255 on Ultra. The share above 220 fell from 97.84% to 0.20%. The same patch on Low averaged 95 on the old silhouette and 93 on the textured hull. The script measures the final WebP at x 438–609 and y 245–296 within that view.

## Reproduce

Run from the repository root with dependencies installed. Use a separate checkout of e5853c9ae with its matching public files and dependencies for the first command. The bake is committed. Run `node scripts/destroyer-ao.mjs` to rebuild it after a geometry change.

```sh
CHROME=/usr/bin/chromium node scripts/destroyer-shot.mjs old /path/to/earlier/tree
CHROME=/usr/bin/chromium node scripts/destroyer-shot.mjs new
```

Chromium 156 with SwiftShader ran the player’s loader, livery, mount, nozzle batch, space lighting and film passes in a controlled scene. The rig uses the map’s Milky Way glow for its probe and initial reflections, with the site’s star panorama behind the ship. There are no nearby worlds to bounce light into the shade, so the underside beyond the bay lights and the back of the tower are very dark. The sheets isolate the material. They measure neither a full battle nor frame time on a physical tablet.
