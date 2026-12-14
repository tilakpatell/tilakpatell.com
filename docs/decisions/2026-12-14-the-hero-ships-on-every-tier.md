# A hero ship is the same model on every tier, its cuts chosen by device and distance

## Context

On 2026-12-14 the owner handed over two ships at full resolution and asked for them in the scenes: “Use full-res ships”. They are charles.woods’s High Poly X-Wing Fighter (1,005,247 triangles, 47 parts with a whole cockpit) and Petri Liuhto’s Jedi Star Fighter (369,032 triangles, full PBR maps). They replace the game’s X-wing (`surface/xwing.glb`, its 7,000-triangle `.lod1` on a laptop) and the Meshy Eta-2 (0.9 MB). The [photoreal decision](2026-12-14-the-universe-is-photoreal.md) asks that Low and Mid draw a lower level of the same model, not a different one. The A-wing had already gone this way ([its page](../assets/awing.md)).

Two things stood in the way. The galaxy’s first arrival on a laptop was held under 4 MB (`models.test.js`, the Star Destroyer, the corvette, the X-wing, the interceptor). The X-wing’s smallest cut that keeps its shape (153,860 triangles, its nozzles whole) is 2.66 MB where the game’s light cut was 0.67. And a battle’s X-wings and Eta-2s, each at full resolution out to 45 lengths, would draw several million triangles.

## Decision

Each hero ship is one model in three files: its model, its light cut and its far copy. High and Ultra draw the model within 6 lengths (`MID_REACH`), then the light cut out to 45, then the far copy. Mid and Low fetch the light cut as the model (`lib/three/lighter.js`), then the far copy. The ship you fly is the same file (`universe/shipModelsCore.js`’s `SHIP_MODELS`). A laptop’s first arrival is held under 6 MB in place of 4. The fleet’s game files these replace (`xwing65.glb`) and the Meshy Eta-2 are retired with their credits.

## Consequences

- A laptop’s first visit to the galaxy fetches about 2 MB more than it did. Phones use Classic, so none is affected.
- A battle’s X-wing costs 620,145 triangles close, 153,860 to 45 lengths, then 3,999. Its 27 draws close are each a material’s, where the game’s file had fewer.
- The X-wing from the OBJ has no normal or roughness maps. Its surfaces take physical values by name (`scripts/hero-ships.mjs`’s `XWING`). The source has nothing finer.
- The pilot’s seat still shows the game’s cockpit, fitted to the game’s exterior. The model’s own cockpit is drawn from outside.
- Not measured on a graphics chip: frame times on the owner’s machines are owed.

## Revisit when

A laptop’s frame or first visit in a battle is measured too slow. The owner sends maps for the X-wing. The seat is rebuilt on the model’s own cockpit.
