# The galaxy’s black holes pull, swallow and let go by the universe map’s own rules

## Context

The Star Wars galaxy’s atlas has marked two black holes since it was drawn (`galaxy/landmarks.js`): the Maw by Kessel, “a cluster of black holes inside the Maelstrom”, and the Endor Gate by Endor. Neither was anything in flight: Artoo’s line at Kessel said the Maw was pulling on the sensors, and nothing pulled. The universe map’s black holes are places you are pulled into and get out of ([since 2026-12-03](2026-12-03-every-black-hole-pulls.md), [traced since 2026-12-08](2026-12-08-the-maw-is-traced.md)): `maw.js`’s well, pull, point of no return and fall, `escape.js`’s breaking free, `wellFall.js`’s hunters pulled, `holeLens.js`’s trace, every number in the hole’s own shadows.

The owner, 2026-12-09: “make sure that the physics of blakc holes etc are the same in star wars universe they should share the underlying things star wars should just be more star wars and same with rick and morty.”

## Decision

- The galaxy’s two black holes are wells by the map’s rules at their own sizes, through the map’s face for them, `universe/shared/holes.js` (`maw.js`’s `wellOf`, `pullAt`, `captured`, `startFall`, `fallAt`; `escape.js`; `blackHole.js`; `holeTrace.js`; `deep.js`’s `HOLE_DRIVE`; `sounds.js`’s `wellSound`). Nothing about how one pulls is the galaxy’s own.
- Each hangs in the system beside it on the atlas, the way the atlas has it from there, swung round to the nearest way clear of the system’s places, its space level, its Death Star and every arrival (`galaxy/holes.js`): the Maw at Kessel, a shadow of 40, 1,100 out; the Endor Gate at Endor, 26, 1,650 out.
- Its solid is the map’s Maw’s: it swallows, the autopilot parks in the edge of its pull (nine shadows, where it barely has you), and the drive is down from `HOLE_DRIVE` shadows (`galaxy/space.js`’s `drive`).
- Its hold is played as the map plays the Maw’s (`galaxy/holeFlight.js`): the pull, the hum, the shake, the fall past the point of no return, breaking free with its fling, lens and glare; the hunters after you are pulled and taken (`hunterRules.js`’s `wells`). The fall is watched as the map’s is (`maw.js`’s `fallWatch`, moved out of `universe/scene.js` so both read it, and proved in `proofs/Proofs/Fall.lean`), with the system’s names off as the map’s are.
- It is drawn as the map draws one, and traced close in: `post.js`’s `hole` gives a post the trace without the map’s bloom chain, and the galaxy asks for it (`galaxy/holeDraw.js`).
- What is Star Wars about them is what is the galaxy’s: their names, their places, the crews’ words for each (`lines.js`’s `maw`, `endorgate` and `holeout`), and where a fall comes out: through the jump’s tunnel and out of the other one, past its pull and facing its planet, as a fall into one of the generated universe’s black holes comes out of the nearest other (`universe/farSide.js`).
- The Rick and Morty sector is on the universe map, so it already has the map’s black holes and sky: nothing of its own is needed.

## Consequences

Flying near either hole is the map’s experience: the same pull speed (8 a second at the point of no return), the same fall in 4.9 seconds, the same ways to break free. The galaxy’s post compiles the trace’s shader with the rest at its start; the pass is off until a hole is within `TRACE.far` shadows. A system with a hole carries four more meshes and one more solid. The jump fired in a hole’s grip is pulled while it comes round, and the hole can win; the map’s strain before the jump (`escape.js`’s `strainFor`) is not played in the galaxy.

## Revisit when

The galaxy gets a black hole of its own that the atlas doesn’t mark, the map’s Maw starts to roam (its hand-off’s next work), or the owner wants the Maw drawn as the cluster the atlas calls it.
