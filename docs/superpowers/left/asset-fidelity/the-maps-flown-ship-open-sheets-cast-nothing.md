# The map’s flown ship: its open sheets cast nothing

2026-12-15, [the galaxy’s fix](../../landed/asset-fidelity/2026-12-15-a-ships-open-sheets-cast-in-the-galaxy.md). The universe map’s hero shadow (`src/components/universe/spaceLight.js`, C, on `src/lib/three/light/heroShadow.js`) draws a one-sided material’s back faces into its map. So a part modelled as one open sheet (a fin, a wing’s skin, a panel) casts nothing, as it did in the galaxy until #2696. The fix is the galaxy’s, measured there (`scripts/hull-acne.mjs`):

1. Move `openShare`, `SHEET_DEPTH`, `sheetDepthMaterial` and `castBothSides` from `src/components/galaxy/hullShadow.js` into `src/lib/three/light/`, with their tests, and have the galaxy import them.
2. Call `castBothSides(group)` in `spaceLight.js`’s `shipBounds`, after `shadowRoles` sets each mesh’s cast and receive.

The ships are static and the map draws on the classic renderer, so the custom depth material’s offset holds. A sheet that shares a closed part’s material still casts nothing, as in the galaxy. `spaceLight.js` was #2699’s open work (`codex/destroyer-hull-light`) when this was written. Merge `main` after it lands, and keep its deck shadow and `teach` as it has them.
