# The capital ship’s shared damage names have no reader

2026-12-16. `src/lib/capital/sharedNames.js` reads a capital ship’s systems out as engines, wings, guns and shields, and its first reader is the map’s panel for the flown Star Destroyer (`src/components/universe/ships/flownHits.js`’s `panelOf`, 2026-12-17).

- **A hit on the player’s fighter** launched from the hangar goes the other way: the page lends the capital fight a callback, `onFighterHit({ damage, from })`, and the map wires it to its own struck state. Not built; today nothing shoots at the fighter.
