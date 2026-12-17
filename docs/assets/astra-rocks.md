# Astra rocks

Scanned stones for Astra's ground: photogrammetry scans of real rocks by other authors, drawn by `src/astra/rocks.js` with the `plants` switch in the place of its code-built fragments. They are here because of the owner's word of 2026-12-16 ("everything has to be proper meshy and sketchfab highest quality textures and models for AAA") and his 8 m frame of an ice world, where the fragments read as smooth round pebbles laid on the ground. The fragments stay as they were: without the switch, on a molten world (its basalt and cooling joints are the lava's), and until the scans are in.

Every scan is fetched ahead by `node scripts/astra-rocks.mjs pack` and packed into `public/astra/rocks/<set>/`; the site never calls Sketchfab at run time. The raw downloads are in the owner's bucket under `astra-rocks/raw/`, not in the repo.

## What is packed

A set is a few stones of one rock. Each stone is three files of geometry alone (meshopt-compressed, y up, its foot at 0, centred, its widest half-width 1, so a placement scales it to metres):

| level | what rocks.js draws with it | most triangles |
| --- | --- | --- |
| `near` | boulders, within 49 m | 16,000 |
| `mid` | stones | 3,000 |
| `far` | pebbles | 480 |

A loose stone lies on its long side, so one scanned taller than it is wide is turned a quarter onto it. A boulder scanned where it lay brings a ring of its ground: the packer drops the upward-facing triangles of its lowest tenth (`SKIRT`, `isSkirt`), and the open edge left is under the world's ground. A scan whose ground ring is not flat enough for that (3DHDscan's Big Boulder) is not taken. Each stone's maps are its own scan's: colour, normal and roughness (glTF's green channel), WebP at 2,048 and 1,024 px, never enlarged. `index.json` lists each stone's height at that half-width, its triangles a level, its map sizes and its colour's mean in linear light.

## How the ground draws one

A world's stones are the rock its ground would break into (`stoneSet`): basalt on an airless rock world, sandstone on a dry world and wherever the ground under the camera is desert, mineral or savanna, granite everywhere else (wet worlds, ice worlds, mountains, grassland). `src/astra/stones.js` loads a set from `STONE_SETS` the first time a world asks for it, the larger maps from High up and the smaller below (`stoneMapSize`). rocks.js keeps its own placement: where a stone lies, its size by tier (pebbles, stones, boulders), the support plane under its footprint, the slight burial, the contact shadow and the shore. A scan stands on its own foot, sunk 5 to 12% of its width, scaled 0.75 to 1.25 in height and never squashed flat. Its map is divided by the scan's mean and multiplied by the colour rocks.js gives each placement (the world's stone, by kind and biome), so one set wears every world's rock. The scan's spread about that colour is pressed in (a power of 0.62 of its ratio to it), so a dark scan's gain does not blow its pale lichen and quartz out to white. Its own surface takes the weather: snow on its upper faces in the cold, darker and glossier when wet, a desert's dust on its top. `globalThis.__ASTRA_STONES__` says whether it is still loading; `scripts/astra-cover-proof.mjs` waits on it (subjects `stones` and `stones-dry`). Held by `src/astra/tests/stones.mjs` and `scripts/astra-rocks.test.mjs`.

With the scans, a stone is drawn by its distance from the eye and its size on screen, never by the eye's height, so none appears or goes as the eye climbs or comes down (the world generation checklist's dive). Each tier fades out over the last fifth of its reach, measured from the eye in three dimensions. A fourth tier of boulders 1 to 3 m across, one cell in 32 m, reaching 1,100 m on High and up (650 m below) at the far level beyond 300 m, is built and off (`FAR_TIER`) until the stones read Astra's air (#3097): unhazed, they are black specks from the air. A far boulder stands on the full ground height at its own place (the base ground and relief, as the shader draws it), not the tangent plane under the eye; that height is asked once a cell at about 7 µs, at most 250 new cells a rebuild, the rest on the next frames (`FAR_REACH`, `FAR_ASKS`). `scripts/astra-cover-proof.mjs stones-descent` shoots the same ground from 300, 150, 80 and 30 m and standing.

What it costs: a set is 8 to 15 MB on disk (granite 15, basalt 8, sandstone 13), and only the sets of worlds visited are fetched. On the GPU, a set of four stones' colour, normal and roughness is about 64 MB with mips at 2,048 px and 16 MB at 1,024. A frame draws at most one call a stone a bank (twelve), against fifteen for the fragments.

## Grey granite

Four stones by 3DHDscan: a dark grey boulder scanned where it lay (0.85 of its half-width high), and three scanned whole in the hand, a brown-grey block (1.02), a tall pink granite stone (1.72) and a weathered stone (0.79).

## Black stone

Three dark, fine-grained stones by 3DHDscan, each scanned whole and laid on its long side: two blocky ones (1.86 and 1.81 of their half-width high) and a lower one (1.36). The set an airless rock world's ground breaks into.

## Yellow sandstone

Four stones by 3DHDscan, each scanned whole: a yellow granite stone (0.94), two rounded yellow rocks (1.14 and 1.34) and a brown granite block (1.03). A dry world's and a desert's.

## A world's own

A world's row may name its own set (`cover: { stones, keepTint }` on Astra's world object, from a named world's or a style's row): `stonesOf` takes it where `STONE_SETS` has it, and the ground's rock otherwise. With `keepTint` the scans keep the colours they were scanned in, varied only in brightness; without it they wear the world's stone colour like the rest. A set's stone may carry its own `skirt` where the set's trim leaves its ground ring.

**Orange desert boulders** (`gazorp-red`, for Gazorpazorp, asked by the Rick and Morty worlds lane): spogna's Rock Stone 14 RAWscan (0.90 of its half-width high), klessgyzen's Red Rock photo-scan (1.27; 4,000 triangles at every level, as scanned) and 3DHDscan's Red Big Stone (0.83), scanned where it lay, its ground ring cut from its lowest 22%. Ramon Crater's PhotoCatch scan was tried and left out: it has no normal map.

## Credits

| what | files | source | author | licence |
| --- | --- | --- | --- | --- |
| Grey granite, granite, weathered boulders and blocks | `public/astra/rocks/granite/big-grey.*.glb` | [Gray Big Rock](https://sketchfab.com/3d-models/70b586d54a1e46ab9398f25369a39df3) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Grey granite, granite, weathered boulders and blocks | `public/astra/rocks/granite/grey-block.*.glb` | [Granite stone grey 02](https://sketchfab.com/3d-models/5fc842920aca4d3e86627674ef14e702) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Grey granite, granite, weathered boulders and blocks | `public/astra/rocks/granite/pink-granite.*.glb` | [Granite stone pink 01](https://sketchfab.com/3d-models/d5d3a5a60ddf459783614b9b73c2895a) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Grey granite, granite, weathered boulders and blocks | `public/astra/rocks/granite/weathered.*.glb` | [Weathered stone](https://sketchfab.com/3d-models/506f25b6a2724f8ba67ab26cff66bdf3) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black stone, dark fine-grained stone, angular blocks | `public/astra/rocks/basalt/black-1.*.glb` | [Stone black 1](https://sketchfab.com/3d-models/738c91671bf2440e9b4e15477874cbc1) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black stone, dark fine-grained stone, angular blocks | `public/astra/rocks/basalt/black-2.*.glb` | [Stone black 2](https://sketchfab.com/3d-models/357eec738391460dac2567eb27461b26) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Black stone, dark fine-grained stone, angular blocks | `public/astra/rocks/basalt/black-3.*.glb` | [Stone black 3](https://sketchfab.com/3d-models/8a08e2306d4341998760a80bde04a099) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Yellow sandstone, yellow and brown sandstone, layered and rounded | `public/astra/rocks/sandstone/yellow-granite.*.glb` | [Granite stone yello 01](https://sketchfab.com/3d-models/feba4a4b232e4e848df6a5a775eb26cb) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Yellow sandstone, yellow and brown sandstone, layered and rounded | `public/astra/rocks/sandstone/yellow-2.*.glb` | [Yello rock 2](https://sketchfab.com/3d-models/b50074c7ae6f4b30931c5d3f45f34f4a) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Yellow sandstone, yellow and brown sandstone, layered and rounded | `public/astra/rocks/sandstone/yellow-3.*.glb` | [Yello rock 3](https://sketchfab.com/3d-models/ef0e5c67c9934c34988036161bac620b) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Yellow sandstone, yellow and brown sandstone, layered and rounded | `public/astra/rocks/sandstone/brown-granite.*.glb` | [Granite stone brown 02](https://sketchfab.com/3d-models/585b09b796e745be960f80fdb6bcd4a0) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Orange desert boulders, weathered desert sandstone and granite | `public/astra/rocks/gazorp-red/rawscan-14.*.glb` | [Rock Stone 14 .::RAWscan::.](https://sketchfab.com/3d-models/3b8de09bc6344f46a493d86e4e4d9678) | [spogna](https://sketchfab.com/spogna) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Orange desert boulders, weathered desert sandstone and granite | `public/astra/rocks/gazorp-red/red-rock.*.glb` | [Red Rock Photo-scan Gameready](https://sketchfab.com/3d-models/66b9ecc1a1a14a2e8e7234e9363b7360) | [klessgyzen](https://sketchfab.com/klessgyzen) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Orange desert boulders, weathered desert sandstone and granite | `public/astra/rocks/gazorp-red/red-big.*.glb` | [Red Big Stone](https://sketchfab.com/3d-models/82ed6e8d09b140b9816c39dc17946932) | [3DHDscan](https://sketchfab.com/3dhdscan) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

## Their use

Each stone is drawn on generated planets, credited on the site's credits page (`src/data/modelCredits.json`, `CREDITS.md`). CC BY 4.0 asks that the author be credited with a link to the licence, which the table above and the credits page do.
