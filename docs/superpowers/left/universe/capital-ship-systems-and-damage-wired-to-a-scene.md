# Capital-ship systems and damage wired to a scene

2026-12-15, `src/lib/capital/systems.js` (the map’s entry is in `docs/architecture/universe-fight.md`). The rules are in and tested; nothing reads them yet.

- Hits on the hull go to the nearest system’s mount through `orders.js`’s `damage`; the ship’s own `effectsOf` already feeds its helm, hangar, batteries and attacks, so a scene reads the sensors’ range from it and draws the rest.
- `scarsOf` is drawn as lit volumes on the hull: scorch as a decal, holes, and fire and smoke that take the key’s shadow, each from the effects the flight already pools.
- Enemy capital ships duel at range and fighter swarms go for the systems: the galaxy’s battles (`src/components/galaxy/battles.js`, `fleetRebels.js`, `battleCrews/`) choose which system a hit is aimed at, through the living cast’s rules for who is shooting.
