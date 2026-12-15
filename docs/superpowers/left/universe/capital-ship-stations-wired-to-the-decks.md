# Capital-ship stations wired to the decks

2026-12-15, `src/lib/capital/` (`stations.js`, `helm.js`, `hangar.js`; the map’s entry is in `docs/architecture/universe-fight.md`). The rules are in and tested; nothing reads them yet.

- The decks (`src/components/universe/aboard/`) say where each station stands: a `stations` table beside the deck’s rooms, in `stations.js`’s shape (`{ command: { room, x, z, yaw }, … }`). A deck with no bridge or bay yet starts that station at the lift, as `spawnAt` does.
- On boarding, a picker of the three stations (the HUD kit’s parts, `src/runtime/hud/`; keys written once in `src/components/guide/pages.js`), and the dock’s `put` to `spawnAt`’s spot. Walking between stations is the dock’s own walk; `routeBetween` is the way a prompt can point along.
- The flown hull’s yaw and pitch step on the capital helm already, wherever it is flown (`src/components/universe/ships/capitalHelm.js`, 2026-12-15); its speed is the map’s drive. Left: the engines’ health from the systems once they land (`stepTurns`’s `engines`), and the command station’s own view.
- From the hangar, `launch` hands the flight to the ship’s carried fighter (the kind the scene already flies, as it is), the hull flies on under its own command (`commandOf`), and `land` takes the fighter back when `landingOk` says so. The launch is to share #2665’s `launch.js` once that is on `main`.
- Touch: the picker and the helm on a supported tablet; phones stay on the Classic site.
