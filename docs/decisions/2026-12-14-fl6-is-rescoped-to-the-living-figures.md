# FL6 is rescoped to the living figures, its gate set by a census

## Context

The engine floor’s design (§4.9, [the spec](../superpowers/specs/2026-10-15-engine-floor-design.md)) gave lane FL6 the Frostbite audit’s N8: the figures as instances, their bone palettes in one buffer, skinned on the GPU.

Its target and its gate were Battlefront’s three.js world. 101 soldiers made the graph 5,617 objects, 4,261 of them bones, and most of 6.7 ms of JavaScript a frame at High on the RTX 5090. The gate was that graph under 1,000 objects and the main thread under 3 ms. FL6 waited on the Hoth pull requests, #1000 to #1004, which have all merged.

That world was removed on 2026-10-29 ([Battlefront is bf2-web’s engine](2026-10-29-battlefront-is-bf2-webs-engine.md)). `components/battlefront/` is now only the engine’s way in. Since then:
- `lib/three/crowd.js` draws the crowds of Rick and Morty, Hogwarts and Dickansh as instances, skinned on the GPU from clips baked once, with no skeleton and no mixer each.
- What still costs a skeleton in the graph and a mixer each is the figures `lib/three/animator.js` drives live, one by one, in a dozen worlds: the galaxy surface, the universe’s places, Middle-earth, Hogwarts, the Death Star’s inside, Cybertron, Rick and Morty, and the small worlds.

## Decision

FL6 takes N8’s shape to the living figures: `animator.js`’s figures posed off the scene graph, their palettes in one texture (or an `instancedArray` on the node renderer), drawn one instanced mesh per body, LOD and material group. The animators stay on the CPU in this lane.

The design’s gate, which measured a world that is gone, is replaced by a census. The lane’s first task counts each world’s graph, bones, live animators and their share of the main thread. The world with the most to gain goes first, and its gate is set from its own row. The plan is `superpowers/plans/2026-12-14-engine-floor-laneFL6-figures.md`.

This was decided between the lane’s session and the orchestrator on 2026-12-14. The owner can change it: the old gate on the 5090, or another target.

## Consequences

- FL6 starts with a measurement, not a build. A world whose figures cost little keeps its skeletons.
- Its pull requests touch figure files the living cast’s sessions also work in, so each file list goes through the orchestrator.
- The light pool as a list, §4.9’s other half, went with Battlefront’s world. It comes back only if a census finds a pool like it.

## Revisit when

- The owner names another target or gate for FL6.
- A world arrives with figures in the hundreds, such as Battlefront’s soldiers if the site ever draws them again.
- The clip-sampling compute (the lane after) is started, and the animators leave the CPU.
