# A star’s glare is seen in the dust, spilling past what stands in front of it

## Context

The owner, 2026-12-13: “research games and engines and make the best possible lighting we can in the universe”. [The research](../research/2026-12-13-how-space-games-light-space.md) set the map against what shipped space games do. The ship’s own light was there (the probe, the reflections, its shadow, the eclipse on the key, the bloom). What every one of those games has and the map had none of was light in the space itself: a star’s glare in the dust, spilling past a station’s spokes, a belt’s rocks or the ship.

Four ways were weighed, three of them built and looked at:

- a ray-marched volume with a shadow map of the star. Right, and far past a tablet; the map has one shadow map, round the ship. Not built.
- the dust’s glow round the star as a rule of the distance from it, times how much of the way to the star is clear. Built first. The home sun is some 45° across from the home stations, so the glow was the whole frame: at a strength that could be seen it was fog, over the sun’s own face and every hull, and at a strength that was not fog it could not be seen.
- the same with the glow drawn in and nothing added on the star’s own disc. Still fog on the sky.
- GPU Gems 3’s pass, with the star’s seen disc read off the scene’s depth: only the disc is smeared outward, over two fifths of the frame’s height at most, and what is added is weighed by how much dust the pixel is seen through.

And where: everywhere at one strength (cinematic, and false in a vacuum), or by how much dust there is.

## Decision

The fourth, by the dust. `lib/three/light/shafts.js` marches a quarter-size picture of `seen · through`: the share of a pixel’s reads toward the star that land on its disc with nothing in front (12, 20 or 28 reads by the level of detail, none on low, the nearest the pixel weighing most), times the dust looked through, which is little in front of a hull at arm’s length and all of it out to the sky. On the star’s own disc nothing is added but toward its limb. `universe/dustLight.js` says how strong: whole in the home belt and a nebula’s gas, three tenths in open space, by how much of the star is on the frame and how strong its light is there, eased. The last pass adds it in the star’s colour, under the exposure.

## Consequences

Beside the star’s limb the dust glows, a far rock in front of the star fades into the glare while the ship in front of it keeps its edge, and what hides the disc throws a lane of shade outward. Nothing is added to the star’s face, to the sky further than the smear’s reach from it, or over a seat’s walls. A hull takes no more than the dust it is seen through (`proofs/Proofs/Shafts.lean`). With no star on the frame, over the chart, on foot, on low or from the pace’s second step the pass is not drawn at all; its reads are a uniform count under a fixed loop, so a pace step compiles nothing. It is a screen’s-eye view: a thing between the eye and the star throws its lane whatever its distance, and a star off the frame throws none. It is a quiet change by design: at the strength where it could not be missed it was fog. Seen in software GL only; its cost on a real chip is to be measured ([the hand-off](../superpowers/HANDOFF-space-light.md)).

## Revisit when

The glare reads as too much or too little on the owner’s machine (`DUST.strength` and `DUST.clear` are the two numbers); the map moves to the node renderer, whose own god-rays node could carry this; or a generated star gets its flare and exposure share, when it should get its shafts too.
