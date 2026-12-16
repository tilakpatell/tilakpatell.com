# The bay round the hangar

2026-12-16, `src/runtime/imperial/shipPlan.js`'s `ROOMS.hangar` and `hangar.js`. The hangar room (37 by 60 m, the owner's) is placed over the hull's own ventral bay (its aperture about 175 m long, z −200 to −25 in the hull, its lip at y −60), and nothing is built round it: what lies past its side walls, and between its launch aperture and the hull's mouth, is not drawn. The flight deck's passage now joins its aft airlock to the lift (`flightway`); the rest of the bay is this entry's.

What a session starting on it needs:

- **Its look is the site's own.** The bay is new architecture of this site's own design, built from the decks' kit (`deckKit.js`), dressed by `deckSurface.js` and lit only from drawn fittings (`deckLamps.js`), as the owner's rooms are. It copies no film set or game level. His hangar is placed whole inside it as its furnished landing section, never stretched or rebuilt.
- **The owner's walls.** Opening the hangar's side walls onto a larger bay changes his room. Until he says so, the bay is reached through doors in them (as his aft airlock now is) or seen through windows, not by taking walls away. Which of these is his choice: ask through the orchestrator, and do not decide it.
- **Size and cost.** A 175 m room is beyond one scene's budget at Low. Build it as sections a doorway apart (`lib/rooms/stream.js` builds two doors ahead and frees past four), each with its own `*_FIXTURES` and `*_AIR`, and check each with `scripts/imperial-tour-check.mjs` (calls and triangles a view).
- **The mouth.** How the launch aperture meets the hull's mouth decides what is seen looking down out of the hangar. The exterior hull (`lib/three/destroyer`) is the Destroyer hull lane's, so agree the mouth's shape with it before drawing it.
