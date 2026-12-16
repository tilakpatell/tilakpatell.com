# The ship's plan opens on M

**The ship's plan opens on M** (2026-12-16, `claude/destroyer-schematic`, stacked on the flight deck's passage). The tour had no way to see where the walker stood in the ship, or where the other of the two people had been left, once the room buttons were gone.

- `src/runtime/imperial/shipSchematic.js` (tested): the decks the lift serves as rows, top down (command, battery, flight control, flight), each with its rooms in walking order (the bridge, the command passage and the training room; the gunnery room; flight control; the hangar and the flight deck's passage), the doorways walked between them, and the lift's stop on each. `schematicOf` marks where you stand, where the other person was left and the car's deck.
- `Schematic.jsx`: an SVG on the HUD kit's glass, hung under the top row as the kit hangs what goes there: the rooms as plates, the walked doorways as joins, the lift's shaft down the right with its car, "You" under your plate and the other's name under his. M opens and shuts it (`tour.js`'s `openPlan`), a Plan button does by touch, and the hint line says so.
- Not to scale, and not the hull's outline: a plan to find the way by.

Seen in a software frame on the bridge (Low): the plan under the top row, the bridge lit with "You", the car at the command deck. Not seen on a real GPU or by touch.
