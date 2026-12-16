# Astra's plants: the male fern on forest floors

**Astra's plants: the male fern on forest floors** (2026-12-16, `claude/astra-forest-ferns`). Stacked on #3130 (a world's own herbs). It is the world generation checklist's line 5: no procedural plant on a world that is on.

- **What.** PlantCatalog's male fern (*Dryopteris filix-mas*, CC BY 4.0), four clumps 0.36 to 1.85 m tall, packed lighter than the trees through a species' own `levels` in `scripts/astra-plants.mjs` (at most 24,000, 6,000 and 1,200 triangles). A generated world plants its habitat's herbs (`sourced.js`'s `BIOME_HERBS`, `herbsFor`; a forest is grove.js's empty habitat): three ferns a hundred square metres on a forest's floor and half one on moist temperate ground, out to 40 m. It plants them in the place of Astra's procedural fern, whose pool is emptied where the scanned one stands (`replaces`). A named world plants only the herbs its row names. Every herb's level goes by `herbLevel`: near to 12 m, mid to 28 m, far beyond.
- **Held by** `src/astra/tests/sourced.mjs` (every listed herb is packed; a forest floor's fern; a named world's own; the levels; a clump's near level within 24,000 triangles).
- **Not seen** in a frame yet: `scripts/astra-cover-proof.mjs plants` `forest-on-foot` (PICTURE REQUEST in the lane's #2900 comment).
