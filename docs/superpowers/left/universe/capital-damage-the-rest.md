# Capital-ship damage: the rest

2026-12-15, after systems and damage landed on the tour (`src/runtime/imperial/capital/damageRules.js`, `fightDraw.js`).

- Standing damage: each new scorch, hole and fire of `scarsOf` is burnt into the plating by the hull lane’s `scar`, at the system’s `MOUNTS` point, once. The hull keeps sixteen, the oldest overwritten, and a repair does not take one off: a system mended still shows where it burned.
- Fire and smoke that take the key’s shadow: the fire is `lib/three/explosions.js`’s fireball burst again every 0.7 s, its smoke unshadowed.
- The ship’s own shield as a shell that shows where it is struck (the enemy’s has one; the ship’s hits ripple as flat marks).
- Who is shooting, by the living cast’s rules (`docs/superpowers/HANDOFF-living-cast.md`): the enemy’s aim is a fixed turn down a list for ships and the nearest battery for fighters, with no persona, pressure or memory.
- The decks’ alarm light and consoles reading the ship (`setShip`, with #2731), and the hits felt aboard: a shake of the bridge and its sound, scaled by distance.
- The ship lost: nothing happens when every system is out. The end of a fight, either way, is to be designed with the galaxy’s battles.
- The battle’s frame-time chart on the desktop (`docs/superpowers/evidence/capital-ship/README.md` has the command): not yet taken.
