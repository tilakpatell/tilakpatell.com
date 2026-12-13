# A generated world struck by a planet power leaves the shared clock, for you alone

## Context

Every generated world is where the shared clock puts it (`expanse/gen/orbits.js`): every pilot sees it in the same place, and nothing could move it. The owner, 2026-12-08, asked for the crews’ powers to reach the generated planets (“a planet vaporizor or planet magent or something”), for a proper animated effect when things crash into planets or planets hit planets and suns, for the orbits to change (“making everythign feel connected”), for craters; then for the powers to be “limited use” with “a long time to recharge”, and for damage to come naturally too, “if they are losing orbit or get flung out or something etc. basicallt space physics”.

The law’s orbits take hours (16,384 seconds at an orbit of 1,000): a world knocked off one under the law’s own pull would take an hour to fall into its star, which nobody watches.

## Decision

A world nobody touched stays on the shared clock. One that a planet power hits, holds, tows or heats gets a record in `universe/cataclysm/cosmos.js` and, once loose, goes its own way under its star’s pull on a clock `WARP` (24) times the law’s, its velocity the law’s times 24 as it goes loose, so a blow plays out in a minute or two while you watch. The star’s pull is worked out from the system’s own orbits (v² r), so it follows the law wherever the law goes. A star takes a world, the tides tear one inside `ROCHE` star radii, worlds that meet break or are cratered and knocked, a world broken throws shards that crater what they hit, and a moon knocked loose falls round its planet.

The expanse reads it through one optional hook (`disturb.place`): a world moved is drawn and solid where the physics has it, a world gone is neither drawn nor solid. The worlds disturbed are kept on this device (`tp:cosmos:<universe>`, the newest 48), and the powers’ uses and clocks (`tp:planet-powers`): one or two uses a crew, each back after seven to ten minutes of the wall’s time.

## Consequences

A world moved or broken is moved or broken for this visitor alone: another pilot online still sees the shared clock, and a landing on a world you moved lands on the world where you see it. The physics is not the law’s: a loose world does not go back onto a law orbit, and its faster clock is a choice for play, not for truth. The hand-made worlds and the Death Stars are never touched. The expanse is unchanged when no hook is given (the galaxy, the tests).

## Revisit when

The online layer can share a disturbed world, the law of the orbits changes its clock, or the owner wants the physics at the law’s own speed.
