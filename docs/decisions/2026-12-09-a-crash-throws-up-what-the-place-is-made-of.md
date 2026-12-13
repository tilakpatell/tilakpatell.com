# A crash throws up what the place is made of, and a ring is met as much as it is drawn

## Context

The owner asked (2026-12-08) for a crash into a planet and a pass through its rings that are “accurate”, “not with simple polygons” but “detailed textures”, and smooth, with “whatever is unique about the planet”. A crash was the same fireball, plates and dust everywhere (`crash.js`); a ring was drawn and nothing else: the ship flew through the sitar’s strings or Invincible’s dust as through empty space.

## Decision

A crash throws up, over its fireball, the place’s own two kinds of thing (`crashFlavour.js`’s `FLAVOURS`): its flat things as painted cards from one 4 × 4 sheet (`flakeAtlas.js`), its solid things as Meshy models (five new: note, doubloon, energon, blueshard, concrete; with `icelo`, `asteroidlo` and the Infinity Stones’ `gem`, already made) from mid tier up. They fly by the exact solution of drag and gravity (`drift`), not by Euler steps.

A ring is a sheet of grains with the opacity it is painted with (`ringPass.js`’s `BANDS`, one function for the paint and the hit). A step through it is found exactly, in the ring’s moving frame, and what it meets is f = 1 − (1 − α)^(1/μ), the share of a slant path that meets a grain. The spray, the rattle, the shake and the drag go by f, so a gap or a thin edge is felt as little as it is seen. The spray is knocked off the hull as a grain struck by a far heavier body is, at (1 + e)(V·m)m, m a normal drawn about the ship’s way V by the cosine law: it flies on ahead of the ship, where the chase camera sees it, not left behind it.

The maths is proved in Lean (`proofs/Proofs/Rings.lean`, “Maths is proved in Lean” in `docs/health/RULES.md`): f lies in [0, 1], grows with α and as the slant flattens, and is α straight through; the crossing lies in the step and in the plane; `drift` solves its equation, and steps of any lengths that add up land a flake in one place; the sway over a step is its speed’s integral; the knock never sends a grain back, nor faster than twice the hull. The property tests beside the JS (`ringPass.test.js`, `crashFlavour.test.js`) still check its floats.

## Consequences

- What a ship meets is what is drawn: a pass through the sitar’s gap meets under a tenth of what the strings beside it do (f 0.054 to 0.72 in the browser), and its hole nothing.
- A crash at any frame rate lands its pieces in the same place (`drift`); a ring crossed in a long frame is still found.
- 420 KB more of props, fetched once after the map has come, from mid up; the low tier draws the cards alone. Nothing is drawn at rest; a crash or a pass adds two or three draws while it lasts.
- A generated ring’s grain is its shader’s, hashed on the GPU, so it is met at its mean opacity, not grain by grain.

## Revisit when

- A generated ring’s look is baked to a texture the CPU can read: then it can be met as drawn too.
- A pass through a ring should do damage, or a ring should be solid enough to stop a ship.
