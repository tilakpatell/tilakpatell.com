# Astra woodland

A generated forest is a stand of Astra’s eighteen woodland forms ([the decision](../decisions/2026-12-14-a-forest-is-a-stand-of-astras-eighteen.md)). The source is `grove.js` (`buildTree`) and `woodland.js` in the editable Astra archive. The close mesh has tapered forks, roots and folded shoots. The middle mesh keeps the same branching pattern with fewer faces. Each tree’s species is chosen where it stands by Astra’s own rule, and it is drawn at its form’s height and spread on every tier. `src/components/expanse/flight/woodlandRules.js` holds the rule and each form’s measured size.

Generated worlds with planted cover select from sixteen undergrowth forms in Astra’s `jungle.js` and `flowers.js`. Ferns retain their arching fronds. Seed and climate guide the other plants, including trillium in temperate forests, irises on wet ground and succulents on desert worlds. One GLB supplies vertex colours and both detail levels. Decorative tufts use the source plant’s height in metres. Scattered plants fit the flight’s established collision solids.

- Rebuild with `node scripts/astra-woodland.mjs <Astra source directory>` after installing the standalone archive’s dependencies. Check the committed meshes, maps, notices and normalised bounds with `node scripts/astra-assets.mjs`.
- The two 4096 × 4096 bark maps are Astra’s original copies of Rob Tuytel’s Bark Brown 01 colour and OpenGL normal scans, released by Poly Haven under CC0. [Bark Brown 01](https://polyhaven.com/a/bark_brown_01) · [Poly Haven licence](https://polyhaven.com/license).
- The ash, oak and pine cutouts are Astra’s original 1024 × 1024 textures from Daniel Greenheck’s EZ Tree. Flight gives each crown a subtle planetary tint. The original MIT notice ships in `public/astra/woodland/EZ-Tree-LICENSE.txt`. [EZ Tree source](https://github.com/dgreenheck/ez-tree/tree/dcf309bd86bd521083d9c70f01f2de45fdc7c457/src/app/public/textures/leaves) · [MIT notice](https://github.com/dgreenheck/ez-tree/blob/dcf309bd86bd521083d9c70f01f2de45fdc7c457/LICENSE).

## Trunk detail by climate

The near and middle tree models share a single colour and OpenGL normal pair per world. The bark is chosen from the generated climate at load time. Cold stands use [Pine Bark](https://polyhaven.com/a/pine_bark), wet temperate stands use [Bark Willow](https://polyhaven.com/a/bark_willow), and warm wet cypress stands use [Metasequoia Bark](https://polyhaven.com/a/metasequoia_bark). Other stands keep Astra’s Bark Brown 01. A storm cannot switch a tree’s species or replace a texture in flight.

These additional [CC0 scans from Poly Haven](https://polyhaven.com/license) live in `public/astra/bark/`. The [files API](https://api.polyhaven.com/files/pine_bark) lists each set by its page slug. The source is the 4K JPG of `Diffuse` and `nor_gl` for each slug. Check the API’s file length and MD5 before encoding with Sharp’s WebP writer, quality 88 for colour or 94 for normals, effort 5 and smart subsampling. No resize. Each file retains its original 4096 × 4096 grid. The normal map is linear, the colour map sRGB. Keep Astra’s leaf cutouts on its existing mesh UVs. A leaf atlas with a different layout needs matching geometry.

## Lighter cuts, and bark by form behind a switch

Every tree wears Astra’s Bark Brown 01 pair, as Astra does: the 4096 files on High and Ultra, the 2048 and 1024 cuts below on Mid and Low. The rest of this section is committed and wired but off (`astraTrees.js`’s `OWN_BARK`), kept for when the planets are allowed to differ from Astra. With it on, each form wears the scan that suits it: the spruces, firs and pines Pine Bark, the cypresses and cedar Metasequoia Bark, the birch, aspen and willow Bark Willow, the oaks, ash, maple and tupelo Bark Brown 01. Every scan also ships its packed occlusion, roughness and metalness map, Poly Haven’s `arm` (occlusion in red, roughness in green, as three reads them), from the same four pages under the same CC0 licence: `public/astra/bark/<slug>_arm.webp`, 4096 × 4096.

Mid and Low wear lighter cuts of the colour, normal and `arm` maps, `<slug>_<map>.2k.webp` (2048) and `<slug>_<map>.1k.webp` (1024), resized from the 4096 files with Lanczos and never enlarged. `node scripts/astra-bark.mjs` fetches the `arm` maps, checks each file’s length and MD5 against the files API, and writes the cuts. `woodlandRules.test.js` holds every form to its model, its cutout and its bark in every cut.

| scan | `arm` 4096 | colour, normal, `arm` at 2048 | at 1024 |
| --- | --- | --- | --- |
| Bark Brown 01 | 2.9 MB | 1.4, 2.4, 1.0 MB | 0.40, 0.61, 0.26 MB |
| Pine Bark | 2.5 MB | 0.9, 2.3, 0.7 MB | 0.25, 0.60, 0.20 MB |
| Bark Willow | 3.0 MB | 1.0, 2.9, 1.0 MB | 0.25, 0.76, 0.30 MB |
| Metasequoia Bark | 2.0 MB | 1.1, 2.1, 0.7 MB | 0.30, 0.54, 0.19 MB |

