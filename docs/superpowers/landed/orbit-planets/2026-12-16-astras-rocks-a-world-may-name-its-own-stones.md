# Astra's rocks: a world may name its own stones

**Astra's rocks: a world may name its own stones** (2026-12-16, `claude/astra-gazorp-cover`). Stacked on the stone sets (`claude/astra-stone-sets`); asked by the Rick and Morty worlds lane for Gazorpazorp.

- **What.** A world's row may give Astra's world object `cover: { stones, keepTint }`. `src/astra/stones.js`'s `stonesOf` takes the named set where `STONE_SETS` has it; for any other name, or none, it falls back to the rock the ground breaks into (`stoneSet`). With `keepTint` the scans keep their scanned colours, varied only in brightness. `rocks.js` keeps a pool set for each set and tint. A named world's Astra rocks stand down for the owner's clutter (#3057), unless its row names Astra's stones: the hosted flight's `astraScatters` then keeps them.
- **Gazorpazorp's set,** `gazorp-red`, by three authors (CC BY 4.0), each credited by name: spogna's Rock Stone 14 RAWscan, klessgyzen's Red Rock photo-scan and 3DHDscan's Red Big Stone. The packer (`scripts/astra-rocks.mjs`) now takes a stone's own `skirt` trim (Red Big Stone's ground ring goes from its lowest 22%) and a stone's own author.
- **Held by** `src/astra/tests/stones.mjs` (a named set, kept or tinted; an unpacked name falls back) and `scripts/astra-rocks.test.mjs`.
- **Next.** The row's `herbs` (the beaked yucca's rosettes with their flowering stalks, already packed off the branch), then Gazorpazorp's row itself, which is the Rick and Morty lane's.
