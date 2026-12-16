# Astra's cover: the far tree cards shimmer from 2 km

The judge's shimmer on vegetated sites (#2712: jungle, tundra, taiga, savanna, forest, 55 to 83% at 2 km) is the far canopy cards (`src/astra/canopy.js`), not the relief: over Pelara's jungle 53% of the fine detail changes with a 0.23 degree turn without `relief` and 54% with it, while the grassland, which has no cards, stands at 14% and 20% (512 x 288, software GL, `node scripts/astra-cover-proof.mjs relief` with `SIZE=512x288 ONLY=grassland-from-2km,jungle-from-2km`).

At 2 km the cards are a pixel or two across at that size and are also being shrunk by the altitude fade (`fade`, 1,550 to 2,800 m), so each is drawn or dropped by where the samples fall. Raising a card's opacity with its mip level (0.35 a level) did not help: 61% with `cover,plants,relief` on. It was not kept.

What is left: the same measure at 3,840 x 2,160 on the desktop (the `plants` and `together` subjects carry it), where a card is eight times the pixels; if it still fails there, hand the stand to the ground's own forest shading before a card is under about four pixels (by `fwidth`, not by altitude), so nothing a pixel wide is ever drawn.
