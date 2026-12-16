# Capital-ship gunnery: the rest

2026-12-15, after the gunnery landed on the tour (`src/runtime/imperial/capital/`: `gunnery.js`, `battle.js`, `fightDraw.js`, `batteryView.js`).

- The guns: the eight heavy turrets are the hull lane’s gun houses, aimed, recoiled and fired from (`turretsAim.js`). The ion guns and the point-defence have no house and no place on the model: they still fire from a point stood on the plating by a ray, where `layoutFor` puts them.
- A turret’s gunner sits 13 m over and 10 m behind its house, set by the numbers alone: to be looked at on the desktop’s picture and moved if the barrels do not lie along the bottom of the sight.
- The space-combat lane’s needs (#2754): the `target` order takes a `part` now (`ship.targetPart`), and nothing aims by it yet: the ship’s fire and the enemy’s parts are that lane’s grid of shot kinds against shields, hull and parts. Point-defence takes the nearest fighter, not yet the sight’s threat order.
- The enemy shoots back with the systems and damage (landed since: `docs/superpowers/left/universe/capital-damage-the-rest.md` has what is left of it).
- The enemy is lit by the key alone outside the hull’s shadow map: its own shadow on itself, and the hull’s on a ship that passes under it, are to come with the fight’s light.
- The enemy’s own guns: the Venator and the Lucrehulk fire from the turrets their models have (`src/components/galaxy/capitalHardpoints.js`); the other ten capital kinds name no gun part and fire from their middles until their guns are placed from the reference pictures (`scripts/capital-refs.mjs`). Their turrets turn toward the Destroyer and are parts the helm can lay the batteries on and knock out. Left: a turret turns but its barrels do not lift (a piece is the whole turret); the gunner’s own hand-laid bolts strike the ship’s sphere, not a gun; the parts are this fight’s own (`gunHealth`), to join the space-combat lane’s table when it is on `main`; a Venator’s or a Lucrehulk’s other parts (bridge, hangar, engines, shield generators) are not parts yet.
- Which battle: the tour fights Tatooine’s line unless the address names a system (`&system=`); the galaxy’s boarding link is to pass the system boarded in.
- The fight seen from the bridge’s windows: `fightDraw.js` needs the deck lane’s outside scene to add to (#2731’s real bow); until then the helm chooses targets it cannot see.
- Multiplayer: what a remote pilot sees of this ship’s bolts through the existing shot messages. The tour is one visitor’s; nothing of the fight is sent today.
- Touch on a supported tablet (Fire, Next, the stick to lay the gun): at a tablet’s size in a desktop browser only.
