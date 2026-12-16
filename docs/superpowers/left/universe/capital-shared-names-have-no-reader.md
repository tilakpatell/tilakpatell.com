# The capital ship’s shared damage names have no reader

2026-12-16. `src/lib/capital/sharedNames.js` reads a capital ship’s systems out as engines, wings, guns and shields, and nothing calls it.

- **The first reader** is the map’s panel for a flown capital hull: its four lamps take `frame.damage`, which a flown Star Destroyer’s one ship (`src/lib/capital/flown.js`) can fill through `sharedNames`. The map’s scene is the flight lane’s.
- **A hit on the player’s fighter** launched from the hangar goes the other way: the page lends the capital fight a callback, `onFighterHit({ damage, from })`, and the map wires it to its own struck state. Not built; today nothing shoots at the fighter.
