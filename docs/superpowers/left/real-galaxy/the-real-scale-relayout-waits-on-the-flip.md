# The real-scale relayout waits on the flip

Step B2.3 of [the plan](https://github.com/tilakpatell/tilakpatell.com/blob/claude/real-galaxy-expanse-astra/docs/superpowers/plans/2026-12-15-the-expanse-is-astras.md) (on `claude/real-galaxy-expanse-astra`, not on `main`): a sector becomes a 40-parsec cell whose systems stand where Astra's stars do, about 5 parsecs apart, each an island the size of its heliopause, the jump between them timed and not flown. It is not started, and it cannot be built on `main` as it is, for one reason: it lays out Astra's systems, and on `main` the map's systems are still the site's own. The map's generator becomes Astra's in pull request #2698 (its new `astraSystems` module in the generator's folder), which is held for the judge. The relayout is cut from `main` after #2698 merges, or from its branch if the orchestrator says so.

The terms it was approved on, which still stand:

- Behind a switch of its own, the generator byte-equal while it is off (`shared/links.test.js`'s digests are the proof).
- Old ids resolve: `lib/space/oldIds.js` maps every old sector id to a numbered system, and a saved link opens the same system at its new place.
- Multiplayer: two pilots at one address see the same contents, wherever the address is now drawn.
- Density measured from the arrival: how many systems a new pilot can see and reach in the first minute, before and after, so the map does not read empty.
- Hooks agreed first with the deep-space and sky lanes (the sky's stars are in sector units today: `sky/stars.js`, `starField.js`).

What exists to start from: a `starsNear` module for `src/lib/space/` and a system on the map's law (`astraSystem`) on `claude/real-galaxy-expanse-astra` (00d5fcb73), the galaxy lattice on `claude/real-galaxy-lattice` (b055d27fb), and the plan's list of about 25 places that assume systems lie within a sector of each other (the streaming grid, `expanse/scene/expanse.js`'s `FAR` and `MOST_REACH`, nearest-system searches, the roster's `NEAR`, the protocol's `SEC_FAR`), each to be restated to what it asks, never widened. #2698's own `astraSystems.js` lays a system inside the old sector's room (orbits to 1,500 + 180 a planet); the relayout replaces that law with `lib/space/milkyway.js`'s.

What was learned on `claude/astra-switch` (pushed, never to be merged: the flip lives in #2698) and bears on it: a room measured round every system from the sector's eight thousand things costs 300 ms in ten sectors unless its grid is keyed by numbers, against a budget of 600 ms (`gen/space.test.js`); Astra's system holds fewer planets than the old one did in places (4 for 7 at `e:1,0:0`), so saved slots wrap and two old ids can be one world.
