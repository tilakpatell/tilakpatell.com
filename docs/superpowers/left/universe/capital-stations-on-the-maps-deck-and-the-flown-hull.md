# Capital-ship stations on the map’s deck, and the flown hull

2026-12-15, after the tour’s stations landed (`src/runtime/imperial/capital/`). The tour holds the one ship of the hull (`src/lib/capital/flown.js`’s `flown('destroyer')`); two more places are to hold the same one.

- The map’s decks (`src/components/universe/aboard/`) supply their own `stations` table to `spawnAt`, in `src/runtime/imperial/capital/deck.js`’s shape, and their own watch (`createWatch({ deck })`): the deck lane’s rooms, this lane’s table.
- The Star Destroyer flown from outside on the map already turns on the capital helm (`src/components/universe/ships/capitalHelm.js`) and keeps the map’s drive for its speed ([the decision](../../../decisions/2026-12-15-the-bridge-and-the-map-are-one-helm.md)). Left: it reads and writes the one ship (`flown('destroyer')`), its wheel and throttle given as a `course` order, its `stepTurns` taking the ship’s `motion`, so a course set on the bridge is the hull’s course outside, and `stepTurns`’s `engines` from the systems’ health once that is wired.
- The bridge’s flight settings through to the shared flight rig (`src/components/universe/shared/rig.js`), asked for by the flight camera’s session on #2690.
