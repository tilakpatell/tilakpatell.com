# V takes you inside your ship: walked where it is big enough, its cockpit where it is not

## Context

The owner, 16 December: “I can't see the inside and stuff as pressing v doesn't change view into inside with where we can move around the ships on the interior … Also depends on if the ship is big enough.” On `main` V swapped the chase camera for the pilot’s seat and nothing else. The Falcon could be walked, but only by sitting in its seat first and then pressing E. The Star Destroyer’s decks could be walked only by L, and V did nothing in it.

## Decision

V is inside and out. From behind the ship, V takes you into the inside the ship has (`src/components/universe/insideOf.js`):

- the Falcon (34.75 m, two decks): on your feet in her rooms;
- the Star Destroyer: down to its decks by turbolift, as L;
- the X-wing, Rick’s cruiser (6 m) and the RV: the cockpit.

From the seat, from her rooms or from the decks, V takes you back out behind the ship. A ship is walked when you can stand up and move about in it. The RV’s coach is tall enough, but it keeps its cockpit until a walk plan is built for it.

## Consequences

- The Falcon’s cockpit is still reached through her: walk to the pilot’s seat and press E. Walking in takes the seat first, so you are flying from it once you sit down.
- V answers in the Star Destroyer now; before, it was ignored there.
- A ship is added to the walk by a row in `INSIDE` and a plan and builder for its rooms. The rooms lane builds them under `aboard/rooms/`.
- The ship stops while you walk the Falcon, as it did. Walking while she flies on is the next change.

## Revisit when

The RV, or another ship, has rooms to walk, or the owner asks for V to reach the cockpit directly in a walkable ship.
