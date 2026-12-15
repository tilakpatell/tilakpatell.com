# Capital-ship gunnery: the rest

2026-12-15, after the gunnery landed on the tour (`src/runtime/imperial/capital/`: `gunnery.js`, `battle.js`, `fightDraw.js`, `batteryView.js`).

- The guns themselves: the hull’s model has no turret of its own to turn (its parts are the plating, the drives, the ports and the service galleries), so a battery fires from a point over the plating and nothing tracks or recoils but the gunner’s eye. Turrets, their tracking and recoil are the hull lane’s look and this lane’s events: the hook proposed on #2684 (`turretAt(id)`), unanswered.
- A hull’s own battery table in place of `layoutFor`: the hull lane’s `turretAt(root, id)` (`src/lib/three/destroyer.js`, owed by #2761) gives the Destroyer’s eight heavy mounts, `port-1` to `port-4` and `starboard-1` to `starboard-4`, at the tops of the turret stacks its model already has. `layoutFor` gives six heavy guns; when #2761 is on `main`, `createShip({ batteries })` takes eight at those mounts (the ion guns and point-defence stay where `layoutFor` puts them: ion in two pairs on the beams between 30% and 60% of the length, point-defence along the spine), and `mountsOn` reads `turretAt` before its ray. The mounts draw nothing, so recoil is still not seen.
- The space-combat lane’s needs (#2754): the `target` order takes a `part` now (`ship.targetPart`), and nothing aims by it yet: the ship’s fire and the enemy’s parts are that lane’s grid of shot kinds against shields, hull and parts. Point-defence takes the nearest fighter, not yet the sight’s threat order.
- The enemy shoots back: their bolts at the ship and its systems come with the systems and damage (`docs/superpowers/left/universe/capital-ship-systems-and-damage-wired-to-a-scene.md`).
- The enemy is lit by the key alone outside the hull’s shadow map: its own shadow on itself, and the hull’s on a ship that passes under it, are to come with the fight’s light.
- Which battle: the tour fights Tatooine’s line unless the address names a system (`&system=`); the galaxy’s boarding link is to pass the system boarded in.
- The fight seen from the bridge’s windows: `fightDraw.js` needs the deck lane’s outside scene to add to (#2731’s real bow); until then the helm chooses targets it cannot see.
- Multiplayer: what a remote pilot sees of this ship’s bolts through the existing shot messages. The tour is one visitor’s; nothing of the fight is sent today.
- Touch on a supported tablet (Fire, Next, the stick to lay the gun): at a tablet’s size in a desktop browser only.
