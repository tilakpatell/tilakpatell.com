# The hull’s plating (CC0)

The tiled PBR sets every built thing in space wears (`src/lib/three/hull/materials.js`), from [ambientCG](https://ambientcg.com), every one CC0 1.0 ([its licence](https://docs.ambientcg.com/license/)): free to use, no credit required, credited anyway. Fetched on 2026-12-14 as each material’s 4K JPG set by `scripts/space-hull-textures.mjs`, which keeps the masters under `lab/space-hull-src/` (git-ignored) and writes `public/textures/space/hull/`; the site never asks ambientCG for anything.

| set | ambientCG’s | what it is on |
| --- | --- | --- |
| `plating` | [MetalPlates008](https://ambientcg.com/a/MetalPlates008) | a hull’s skin: panels of many sizes |
| `worn` | [MetalPlates014](https://ambientcg.com/a/MetalPlates014) | scratched plate: decks, trim, struts, a bay’s inside |
| `dark` | [Metal046A](https://ambientcg.com/a/Metal046A) | dark steel: trusses, machinery, housings |
| `rust` | [MetalPlates013](https://ambientcg.com/a/MetalPlates013) | plates run with rust: the weathered stations’ patches (ETC1S, as `dark` and `rock`: all grain; 9 MB of files at 4K) |
| `rock` | [Rock030](https://ambientcg.com/a/Rock030) | the rock a station is built on |

- **The files**: `<set>-color`, `<set>-normal` (OpenGL) and `<set>-arm` (occlusion, roughness and metalness packed red, green, blue; the rock has none), each at `-4k` (4,096, the master’s own size, High and Ultra), `-2k` (Mid) and `-1k` (Low), KTX2 with UASTC and their mipmaps, stored bottom row first.
- **What was done to them**: a colour map is made a detail map (its mean raised, most of its hue taken out), so a part’s own paint shows through it; `plating`’s tones are drawn toward their mean, where panels a tone each read as a chequer from far off. Normals, roughness and metalness are as they came. Nothing is enlarged: 4,096 is the set’s native size as fetched (8K masters exist upstream).
- **To bake again, or add a set**: its row in the script’s `SETS`, then `NODE_USE_ENV_PROXY=1 node scripts/space-hull-textures.mjs <set> --again`. A 4K map takes minutes to encode.
