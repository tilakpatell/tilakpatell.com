# A station’s inside is dressed in Quaternius’s Sci-Fi MegaKit, its trim sheets KTX2 at 2,048

## Context

The owner, 2026-12-10, walking a docked station: “textures need to be better we have a lot of asset packs too”, then “Not gui with assets but the textures and models with hd assets and not blurry stuff”. Lane 3d had dressed the inside in Meshy models made for it ([the decision](2026-12-09-a-generated-station-is-a-whole-meshy-model.md) is the stations’ own; the kit’s is `scripts/meshy-interiors.mjs`), each piece’s colour map 1,024 over the whole piece, so a 4 m wall had about 250 texels a metre, its detail painted by the generator, and smeared from a few metres off.

The owner’s packs hold Quaternius’s Modular Sci-Fi MegaKit (CC0, `scripts/r2-packs.json`), whose pieces are on the same 4 m grid as the rooms library’s stations (walls 4 × 3 m, tops 2 m, floor plates 4 × 4 m, a door frame and its door) and share a few 2,048 trim sheets, each with a normal and an occlusion, roughness and metal map: a strip of a sheet covers many surfaces at several hundred texels a metre.

Sixteen 2,048 maps as WebP are about 320 MB on the graphics chip once the browser has decoded them (`scripts/ktx2.mjs report`: 22 MB each with their mipmaps). As KTX2 (UASTC) they stay compressed there, a quarter of that, at 44 to 57 dB against the sheets, but they are about 1 MB each to download, not the WebP’s 100 KB.

## Decision

A station’s walls, the rows over them, its floor’s and ceiling’s tiles, its pillars, doorways and their leaves, windows, rails, terminals and crates are the MegaKit’s (`scripts/inside-megakit.mjs`), one file a station family with its own wall, row and floor, its colours (the kit’s grey, blue or red sheets) and its strips’ light in its colour; the pad, the stalls and the bar stay the family’s Meshy models. The sheets are KTX2: colour and normal maps at 2,048 on the high and ultra levels and 1,024 below, the roughness maps, the strips’ light and the window’s padding at half that.

## Consequences

- Every wall, floor and prop is sharp at a glance and at a slant (the tier’s anisotropy as before), and the three families look apart by their walls, floors and light.
- On the chip the full kit is 46 to 52 MB and the light one 12 to 13 MB, about half what one family’s Meshy kit took (96 MB and 24 MB); the download is 6.5 to 7.6 MB a family on high and about 2.5 MB below, against 1.5 to 2.4 MB and about 0.9 MB for the nine Meshy models it replaces.
- A piece is several of the kit’s materials (a wall five, a window four), so drawn as the Meshy pieces were, one instanced mesh a part, a frame inside took more than twice the draws (the lobby 47 where it had 20). The kit is drawn one `BatchedMesh` a material instead (`places/insideDress.js`), about ten draws for every piece of it, each instance culled on its own, and the shell’s floors and ceilings, under the kit’s tiles, are hidden (`places/insideScene.js`): the draws are no more than the Meshy kit’s, as the universe’s standing rule asks. A batch is one draw only where the browser has `WEBGL_multi_draw` (Chrome and Edge, Safari since 15; not Firefox): without it three draws each instance, so there the kit is drawn as the Meshy pieces were, one instanced mesh a part (`scene.js` asks the renderer).
- The kit’s walls are 1.2 m deep where the rooms leave 0.4 m: they stand 0.6 m out, their back pressed to half, so the props stand 0.2 m further from the walls.
- The Meshy wall, row, doorway, leaf, pillar, rail, window, terminal and crates are gone, their prompts and tasks kept.

## Revisit when

- A device on the high level can’t hold the full kit’s 52 MB beside a dock’s other models, or the download is felt.
- The rooms library’s grid stops being 4 m, or a family wants walls the MegaKit doesn’t have.
