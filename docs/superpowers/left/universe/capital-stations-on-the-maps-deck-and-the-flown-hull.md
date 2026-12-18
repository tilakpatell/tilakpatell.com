# Capital-ship stations on the map’s deck, and the flown hull

2026-12-15, after the tour’s stations landed (`src/runtime/imperial/capital/`). The tour holds the one ship of the hull (`src/lib/capital/flown.js`’s `flown('destroyer')`); the map’s flown Destroyer holds it too (`src/components/universe/ships/flownHelm.js`, 2026-12-17); the map’s decks are left.

- The map’s decks (`src/components/universe/aboard/`) supply their own `stations` table to `spawnAt`, in `src/runtime/imperial/capital/deck.js`’s shape, and their own watch (`createWatch({ deck })`): the deck lane’s rooms, this lane’s table.
- The bridge’s flight settings through to the shared flight rig (`src/components/universe/shared/rig.js`), asked for by the flight camera’s session on #2690.
