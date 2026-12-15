# A ship’s open sheets cast their shadow in the galaxy

**A ship’s open sheets cast their shadow in the galaxy** (2026-12-15, `claude/dazzling-fermat-u8ug1z`; [the map’s entry](../../../architecture/galaxy.md), [the numbers](../../evidence/ship-pbr/hull-acne.tsv)). The galaxy’s hull shadow (`src/components/galaxy/hullShadow.js`, from 9efcf275) draws a one-sided material’s back faces into its map, three’s default. So a part modelled as one open sheet (a fin, a wing’s skin, a panel) cast nothing, its front being toward the sun. Now a material that only open parts wear casts from both sides. An open part is one where 2% or more of its edges, its vertices welded by place, are owned by one triangle (`openShare`, tested). Each such part gets a depth material of its own, pushed back by its slope (`SHEET_DEPTH`, `polygonOffset` 4/4). `scripts/hull-acne.mjs` measured the hero framing in Chromium on plain shapes, at maps of 512, 2,048 and 4,096 and suns at 60°, 25° and 8°.
- **A sheet over a slab:**
  - By default it darkened no pixel.
  - Cast from both sides on the texel’s normal offset alone, it acned on its own sunlit face, up to 88% of it (34,589 of 39,167 pixels at 25° and 4,096).
  - With its slope’s offset as well, it acned on none, and its shadow held 6.0% to 11.7% of the frame.
- **Closed hulls:** a smooth capsule and a box with normals smoothed across its edges acned nowhere on the back faces. An offset of their own would only lift contact: 3.9% of a block’s shadow at 512. So closed parts keep three’s own depth pass, and `dressShip` is unchanged.
- **The limit:** a sheet that shares a closed part’s material still casts nothing. Three takes the shadow’s side from the material drawn, even over a custom depth material.
