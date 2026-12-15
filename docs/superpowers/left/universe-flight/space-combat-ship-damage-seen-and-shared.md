# Battle damage: the rules fly the ship; seeing it, and every other shot, is left

`src/lib/combat/flight/shipDamage.js` and `universe/struck.js` make a hunter’s shot that gets past the shields reach the system facing it (engines, a wing, the guns, the shield generator), and the ship flies, turns, fires and mends by what is left ([the entry](../../landed/universe/2026-12-15-being-shot-changes-how-your-ship-flies.md)). Left, most wanted first:

1. **Seen on the ship.** A hurt engine’s nozzle dimmed and guttering (the engines lane’s drawing, read from `struck.damage().engines`); smoke, then fire, from a hurt system as lit volumes that take the sun; sparks from a hurt wing. Every level draws it, Low with fewer. A picture set on real hardware.
2. **Read in the cockpit.** The four systems on the flight panel: the lock-on and flight sight lane’s (a second session, 2026-12-15).
3. (Landed: every shot reaches it, and a dock’s repair makes it whole.)
4. **Where on the model, not only which way.** `partFacing` reads the way the shot came from. Once every ship has its parts by name (the design’s §4.5), the system is the part the bolt met on the hull (`ownHull.js`’s `landed` already gives the point).
5. **Repairs.** A worn hull (`ships/repairs.js`) should mend its systems slower.
6. **The enemy too, by system.** Hunters have the zones’ limp and kick and now `limpOf` by their hull; a hunter’s own four systems (a TIE with a wing shot through turns worse) want the same rule.
7. **The bot** flies the pilot with whole systems: give it `struck`’s rule so a fight’s cost is measured.
