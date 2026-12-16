# Astra's cover: native 4K layers need compressed tiers

The cover's layers are one RGBA8 texture array, 2,048 px on Mid and up and 1,024 on Low (`src/astra/cover.js`'s `coverLevel`, 256 MB and 64 MB with mips). The owner's bar is native 4K materials; at 4,096 px the same array is about 1 GB, which no level may hold.

Left: read a layer from a KTX2 tier into a compressed array (BC7 on desktop, ASTC on tablets, through the transcoder the site already ships for its models), so 4,096 px costs about what 2,048 does now; `scripts/astra-cover-pack.mjs` then writes the tiers. The height in alpha and the gloss beside the normal must survive the codec: measure the join by height (`proofs/Proofs/CoverJoin.lean`'s inputs) on a compressed layer before it replaces the plain one.
