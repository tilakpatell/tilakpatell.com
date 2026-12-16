# Astra's plants: a world may name its own herbs

**Astra's plants: a world may name its own herbs** (2026-12-16, `claude/astra-herbs`). Stacked on `claude/astra-gazorp-cover`; asked by the Rick and Morty worlds lane for Gazorpazorp's rosettes.

- **What.** A world's row may name ground herbs on Astra's world object (`cover.herbs`, each `{ species, per100m2, where: { dry, slope } }`), and `src/astra/grove.js` plants them with the `plants` switch. Each species is loaded the first time a world names it. A herb is planted one a cell of the side its density asks, nearest first, out to 95 m (60 m under Mid), where the region's dryness and the ground's slope are inside its row's ranges. Each takes the level its distance asks ([the assets page](../../../assets/astra-plants.md)).
- **The first species:** PlantCatalog's beaked yucca (*Yucca rostrata*, CC BY 4.0): two rosettes with their flowering stalks and a young one, packed by `scripts/astra-plants.mjs` and credited.
- **Held by** `src/astra/tests/sourced.mjs` (every herb species' living forms at every level and its maps; the row's dryness and slope; the spacing).
- **Not seen** until a world's row names it: Gazorpazorp's row is the Rick and Morty lane's next step. Then a PICTURE REQUEST.
