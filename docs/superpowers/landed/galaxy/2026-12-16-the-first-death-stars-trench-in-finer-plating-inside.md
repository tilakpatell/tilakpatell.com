# The first Death Star's trench in finer plating inside

**The first Death Star's trench in finer plating inside** (2026-12-16, `claude/deathstar-trench-inside`). The owner, of desktop run 49770333420: "Before for dish but trench is good make sure trench is bit more high res inside". The trench's shape is kept.

What was there: the trench run's channel (`public/models/universe/trench.glb`, `Hullplates2`, 25,465 triangles a section) was dressed in one 128-pixel colour map tiled some 120 times, with no normal, roughness or metal map. Its other wall is his hull's own, dark, because the model builds one side alone.

What changed:
- **The channel** wears the space hull's plating set (`universe/trenchPlating.js`, tested): colour, normal, and occlusion, roughness and metalness. Its maps are at the level's size: 4K on Ultra and High (the set's native), 2K on Mid, 1K on Low. The relief is read again four times finer. Each tile is about 0.45 units, so a 4K texel is finer than a 3,840 × 2,160 pixel from the chase camera.
- **The model's baked occlusion** (`_AO`, which three never read) is laid on as a soft vertex colour, so its corners and the feet of its blocks are darker.
- **The tone** is raised so the channel is as bright as before: the floor's mean is 29 against 35 of 255 in the dive.
- **His walls** (`galaxy/deathStarTrench.js`) wear the same plates in the same tone, their relief on the normal, his lit windows kept, once the maps are in.

Cost:
- No triangle and no draw more.
- On the channel, the hull material's fragment work.
- On his walls, some 40 ALU and three texture reads.
- One download of the plating set at the level's size: the space hull's own files, which the stations share.

Pictures: `node scripts/deathstar-look-shots.mjs --views dive,trench`.
