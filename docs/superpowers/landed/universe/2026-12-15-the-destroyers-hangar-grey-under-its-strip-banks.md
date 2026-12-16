# The Destroyer’s hangar, lit by its strip banks

**The Destroyer’s hangar** (2026-12-15, `claude/destroyer-decks-hangar`, on the bridge’s branch). `src/runtime/imperial/hangar.js` on `deckLamps.js` and `shipState.js` (`HANGAR_FIXTURES`, held by `deckLamps.test.js` with the bridge’s).

The room is the owner’s own (`1e5df38f`) and stays as he made it: its shapes, its paints, its lamp and sun colours, its fog, its halos, its deck. What changed is its light’s sources:

- Four point lights hung in mid-air at 9 m with no fitting, a hemisphere light and a fill light from nowhere are replaced by lights at the room’s own fittings: the two banks of strip lamps 20 m up as area lights the bank’s size in the room’s lamp colour, with their beams in the air, and the marker lamps let into the flight lines.
- The banks drop on the ship’s alarm (`shipState.js`).
- The haze the tour’s chain lays in the room (a session’s, #2706) is thinner and near grey: the room’s own fog is the blue in its air.
- **Not looked at since the owner’s colours were put back:** the one software pass was taken with greyed paints and no fog. The desktop’s angles are its picture.
