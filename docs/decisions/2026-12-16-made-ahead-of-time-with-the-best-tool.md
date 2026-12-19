# Whatever need not run live is made ahead of time, at the best quality, with the best tool for it

## Context

On 16 December the owner turned the fleet to Tatooine and Houdini. Research on how AAA open worlds are made ([how open worlds make their land](../research/2026-12-16-how-open-worlds-make-their-land.md), [how modern games make worlds look real](../research/2026-12-16-how-modern-games-make-worlds-look-real.md)) found the same thing everywhere:
- the worlds that read as real shape their land by hand, by scan or from measured data;
- they bake the land and its light ahead of time;
- they live-compute only what moves.

Worlds made live from noise read as procedural up close.

The owner installed Houdini (an Education licence, headless) and Blender on his Mac, with his RTX 5090 PC to follow, and asked:

> Make sure all things we can do beforehand and best quality all the sessions know to do for whateber it is and this isa. repo rule and on github. so evetrything is photorealistic and like AAA games

The coordination issue holds the decisions this rule gathers: Houdini for Tatooine's land, the best tool for each asset, and baked light with path-traced reference renders.

## Decision

**Made ahead of time.** Whatever need not be worked out while a visitor plays is made ahead of time, at the best quality the tools give, and shipped as data:
- terrain and its erosion;
- placement;
- light that does not move;
- finished assets.

**The best tool for each asset,** or a mix of tools:
- Houdini for terrain, placement, procedural forms and simulations;
- Blender for finishing hero assets and for baking;
- Meshy for a base from reference images;
- credited real scans.

**Only what moves or changes runs live:** the suns, the sky, weather, and the shadows of moving things.

**The checks.** Every result is shown beside a real photograph. Where light is judged, it is also shown beside a path-traced render of the same view, made in Karma or Cycles. Every result is held to the site's own hangar.

## Consequences

**Good**
- The picture stops depending on what a browser can compute in a frame: erosion, occlusion and finished assets cost nothing at runtime.
- A path-traced twin of every view shows exactly how far the real-time light is from correct.

**Costs**
- Baked data takes space on the bucket and in downloads. It follows the WebP rule, streams by tile, and gives lower levels the same data at a smaller size.
- Bakes run on the owner's machines through dispatch-only jobs. They take time, and their outputs must stay the same for every player (one world per seed).
- Houdini Education is non-commercial, which is right for this site and is said in every sidecar.

**Who keeps it**
- Every lane, on every account.
- The coordination issue carries the working details.
- `docs/health/RULES.md` carries the rule.

## Revisit when

- A browser can compute live, at the same quality, something this rule bakes.
- Or the site stops being non-commercial, which would change the Houdini licence.
