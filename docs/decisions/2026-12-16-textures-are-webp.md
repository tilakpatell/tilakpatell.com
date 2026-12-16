# Textures are WebP, drawn at full size on Ultra, with KTX2 only as a lighter copy for Low and Mid

## Context

The owner asked which texture format the worlds use, after the Tatooine lanes compared the two. Their comparison is on the coordination issue (#3001, comment 7776591817):
- KTX2’s smaller mode (ETC1S) lost the fine grain of sand and made smooth colour gradients blocky;
- its higher-quality mode (UASTC) came closer but did not beat WebP at high quality.

On `main` that day, about 2,280 textures under `public/` were WebP and 118 were KTX2. Most of the KTX2 files were the space hull’s plating set (`public/textures/space/hull/`). Astra’s ground used no KTX2.

WebP is decoded by the browser and handed to the graphics card as plain pixels. It draws with no block compression, but costs four bytes a texel: about 64 MiB for a 4K map and 256 MiB for an 8K one, a third more with mipmaps. KTX2 stays compressed on the card, at about a quarter of that memory. Ultra keeps native detail up to the device’s maximum ([the decision](2026-12-14-native-texture-detail.md)).

## Decision

WebP is the standard for every world, in the owner’s words: “Okay yes use webp as standard like you said”.
- **Native size:** every map ships as WebP at its native size, and Ultra draws it at that size.
- **Compression by map:** colour maps are lossy at high quality. Normal, roughness, metalness, occlusion and height maps are lossless.
- **Decoding:** happens off the main thread.
- **KTX2:** only a lighter extra copy for Low and Mid where memory is tight. It never replaces the full WebP on Ultra.

## Consequences

**Good**
- Ultra shows every grain and gradient a source holds, with no block artefacts.
- One format to make, check and credit.
- Lossless data maps keep normals and roughness free of compression ripples, which lossy encoding would put into the light.

**Bad**
- Memory on the graphics card is about four times KTX2’s. A world must load maps where they are needed and release them on exit.
- Decoding takes time. It runs in a worker (`createImageBitmap`) so the frame does not hitch, and a world shows its lighter level until the full map is ready.
- Apple M-chips share memory with the system. Auto keeps choosing by the device’s memory (`src/lib/device.js`), and a weaker machine gets the same maps at a smaller size, never a different picture.

**Work left by this decision**

Sets shipped only as KTX2 (the space hull’s plating, Hoth’s horizon, a few planet maps) get a WebP original for Ultra. Their KTX2 is kept for Low and Mid, or dropped. That work is for a lane once the terrain-only order lifts.

## Revisit when

- A measured comparison at 2 m on Ultra shows KTX2 UASTC, transcoded to BC7 or ASTC, indistinguishable from WebP.
- Or graphics memory, not picture quality, becomes the limit on the devices the site supports.
