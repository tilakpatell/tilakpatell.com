# Capital-ship stations on the map’s deck, and the flown hull

2026-12-15, after the tour’s stations landed (`src/runtime/imperial/capital/`). The tour holds the one ship of the hull (`src/lib/capital/flown.js`’s `flown('destroyer')`); two more places are to hold the same one.

- The map’s decks (`src/components/universe/aboard/`) supply their own `stations` table to `spawnAt`, in `src/runtime/imperial/capital/deck.js`’s shape, and their own watch (`createWatch({ deck })`): the deck lane’s rooms, this lane’s table.
- The Star Destroyer flown from outside on the map steps `flown('destroyer')` (`holder.step`) and takes its turn and speed from the ship’s `motion` in place of the fighter’s flight, so a course set on the bridge is the hull’s course outside. Its drive must agree with the map’s direct-flight profile for the Destroyer (#2703: 16.4 s to 109.25 map units a second): read that when it is on `main`, and where the two disagree change `helmFor`’s reference with its test first, never the scene.
- The bridge’s flight settings through to the shared flight rig (`src/components/universe/shared/rig.js`), asked for by the flight camera’s session on #2690.
