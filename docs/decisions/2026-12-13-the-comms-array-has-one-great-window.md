# The comms array has one great window, and a wing behind every other wall

## Context

Contact’s hall became the control room of an embassy and a post office (lane H5 of [the home stations’ insides](../superpowers/HANDOFF-home-insides.md), part E of [the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md)): a hall at least twice the old floor, two to four wings, the walk from the ship to the screen no longer than it was. Three things were known when its plan was drawn.

- The hall’s kind, `comms`, is one whose walls are windows wherever no room stands behind them (`places/insideKit.js`, `SPACE_KINDS`). A run of wall is one or the other whole, judged at its middle: a hall wider than the lobby and the screen room would have had glass along its north and south walls with the back of the next room’s wall slab showing through part of it.
- A round room’s wall is twenty-four short segments, too short for the kit’s units: a round blister would have had no glass at all.
- The walk is the spine’s (`places/homePlan.js`): the bay, the lobby, the hall’s depth, the screen room. Only the hall’s depth is the station’s own.

## Decision

The hall grows sideways, not forward: 40 by 16 m (it was 16 by 16), as deep as before, its aisle kept clear of everything. A wing stands behind every wall but the east one: embassy row along the west, the envoys’ lounge and the post room either side of the lobby, the listening post and the observation deck either side of the screen room. The east wall is then the hall’s one window, sixteen metres of glass on the great dish, and the deck (a square room of the `observation` kind, not a round one) has glass to the north and the east. What the station has no model for yet (the tube heads, the telescope, the dish itself, a crest for three worlds) its scene builds in code, round and grained, and `scripts/meshy-home-contact.mjs` holds the words each is to be made from.

## Consequences

- The way to the screen is the same 16 m of hall, straight ahead, with nothing in it: `home/contact.test.js` holds the depth and the aisle.
- Five wings rather than the four the design’s table names: the lounge and the listening post are there because a wall needed a room behind it, and each gives part two somewhere (the envoys a place to sit, the dish’s signals a place to be tuned).
- A wall of the hall’s that loses its wing becomes glass again without a line changed; `contact.test.js` fails if any side but the east is left to space.
- The dish is drawn outside every room, tied to the hall, and shown by the scene while the hall, the deck or the post room is.

## Revisit when

- The kit judges a run of wall a unit at a time, or takes a round room’s glass: the deck can be the blister the design names.
- The station’s Meshy pieces are made: the stand-ins built in code give way to them.
