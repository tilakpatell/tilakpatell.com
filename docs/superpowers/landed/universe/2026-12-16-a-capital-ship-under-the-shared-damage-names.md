# A capital ship under the shared damage names

On 2026-12-16, `claude/capital-shared-names` gave a capital ship’s systems the names every other ship’s damage goes by (the shared rules are `src/lib/combat/flight/shipDamage.js`, #2818).

A fighter’s damage is four healths from 1 to 0: engines, wings, guns, shields. A capital ship’s was her own table (`src/lib/capital/systems.js`: health and a maximum a system, a battery a system of its own), so a reader written for one could not read the other.

Now `src/lib/capital/sharedNames.js`’s `sharedNames(systems)` gives the four: engines and shields as their share left, the batteries together as guns (whole on a hull with none), and the engines again as wings, for she turns on her engines. One difference is kept on purpose: a system knocked out reads 0 until the crews have it back past a quarter, where the shared rules’ effects never reach nothing. The bridge, the hangar, sensors and the tractor have no shared name and stay her own.

Nothing reads it yet ([what is left](../../left/universe/capital-shared-names-have-no-reader.md)).

Tests: `sharedNames.test.js` (name for name the shared `PARTS`; a share each; the batteries together; out reads 0 until back; a ship the shared `effectsOf` can read). Rules only: nothing drawn.
