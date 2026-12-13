# Hogwarts’ far shadow is a fixed box drawn from the sun, and its sky is baked on the node renderer

## Context

The high-definition audit ([the audit](../research/2026-12-13-high-definition-audit.md), its second wave) found Hogwarts’ grounds flat at High: the castle unshadowed at any distance, nothing under what stands, the sky lighting nothing. The grounds’ sun casts through two cascades out to 60 m (`world/hooks.js`’s `TIERS`, `lib/three/light/sun.js`); the castle is first seen from about 200 m, across the lawn, and from the shore at about 480 m, so it was lit everywhere. The cascades already take a distant term past their last (`castCascades`’ `farShadow`, a lit 1 until now).

Three ways for the castle’s shadows:

- more or longer cascades: every cascade more is a pass of the near scene every frame or fourth, and four out to 500 m put a texel of more than a metre on the lawn at your feet;
- a map that follows the view, fitted and snapped as Albuquerque’s is (`albuquerque/world/sunlight.js`): right for a street seen from inside it, but the castle is the same few hundred metres of stone wherever the walker stands, and a map following the walker draws it again every few frames;
- a map of a fixed box round the castle and the grounds about it, drawn from the sun into the cascades’ distant term, of what stands still there (the far castle, the far ground, the forest’s roof), drawn again only as the sun turns.

And for the sky as a light: `lib/three/skyEnv.js` (the first wave’s helper) bakes through the classic renderer’s cube target and PMREM generator; the grounds draw on the node renderer, where neither works.

## Decision

The fixed box (`world/farShadow.js`): 1,024 m across and 244 m high, fitted in the light’s frame to its eight corners so it covers all of it and no more (`proofs/Proofs/FarShadow.lean`), 2,048 texels a side on High (a texel under a metre at any sun) and 4,096 on Ultra, none on Mid and Low. It never follows the camera, so it needs no snap and its edges never crawl; it is drawn when the sun has turned a quarter of a degree, at once for a jump, and every four seconds besides. The pace lets it go first.

The sky is baked by the grounds themselves on the node renderer (`world/skyLight.js`): the dome’s own function without its discs into a 64-texel cube target the renderer filters itself, throttled by skyEnv.js’s own rule (`skyEnvDue`), the helper’s throttle kept and its classic bake left for the classic worlds.

## Consequences

The castle’s towers shadow its roofs and the slope under it at any distance, and the forest’s roof and the hills shade what lies behind them; the map is three draws, a few times a minute. Nothing outside the box takes a far shadow (the far hills, Hogsmeade, the station), and nothing that moves is in the map (the trees round the walker, the figures, the train: those are the cascades’ within 60 m, the occlusion’s beyond). Only the models that answer an environment (three’s standard material: the placed buildings, the cast, the train) take the sky’s light; the house’s Lambert and Phong take none, so the castle and the ground are lit as they were.

## Revisit when

The grounds’ playable space grows past the box (the station’s arm, Hogsmeade’s field); the house look takes an environment for its own materials; or `skyEnv.js` learns the node renderer, when `skyLight.js` should call it.
