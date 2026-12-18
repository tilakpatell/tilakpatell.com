# Tatooine's surface sets go to the GPU as KTX2, colour and normals in UASTC

## Context

The real-time Tatooine moves to three's node renderer (notes/site-contract.md in the Houdini master, 17 Dec) and draws the Houdini world's ground with the same nineteen bucket sets the Houdini binding uses. The ground's earlier WebGL2 drawing decoded the sets' WebP files into RGBA8 texture arrays, the owner's call for the finer picture (#3001, 7776591817): a 4K layer took 89 MB of video memory with its mips, and the ground holds fifteen. The site-materials brief (17 Dec) orders KTX2: UASTC for normals, ETC1S or UASTC for colour, mips, BC7 or ASTC on the chip, 4K on Ultra and High, 2K on Mid, 1K on Low.

## Decision

`scripts/tatooine/port/surfaces/convert.mjs` makes each set three KTX2 files a size: colour with the height in alpha (UASTC, light RDO, Zstandard), the normal (UASTC, lighter RDO, normalised mips) and ARM (ETC1S). UASTC keeps the scan's detail where ETC1S would block it, so the finer picture the WebP decision protected holds; ETC1S is kept for occlusion and roughness, which show no blocks. The ground puts the land's sets together as compressed texture arrays (`src/tatooine/materials/textures.js`).

## Consequences

A 4K layer is about 22 MB of video memory for colour and as much for the normal, a quarter of RGBA8, and the transcoder picks BC7 or ASTC itself. A 4K set is about 37 MB to download, so Ultra and High fetch about 560 MB for the land's fifteen sets; Mid and Low a quarter and a sixteenth of that. The height rides in the colour's alpha, so the ground reads three samplers a layer, not four.

## Revisit when

The download at 4K is too slow for the bucket (then raise the RDO), or a chip transcodes UASTC to something coarser than BC7 or ASTC.
