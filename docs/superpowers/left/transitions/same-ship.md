# The same ship in a tunnel, what's left

2026-12-16, the transitions lane. Done (#2956): a banked ship (the X-wing, the Falcon, the Star Destroyer) carries its own copy of the engines' bank into hyperspace and the crossings.

- The cruiser and the RV are not on the bank yet, so the ride still draws their glow (sprites) and plume (`rideFlames.js`) of its own. Once the engines lane puts them on the bank, nothing changes here: `rideShip.js` drops the ride's own for any banked ship, and keeps a plume only for a kind that has one (`engineKinds.js`'s `plume`). Then `rideFlames.js` should draw the engines lane's plume rather than its own cone.
- In the tunnel (not a crossing) the ship's materials are classic twins (`ownMaterial`), lit by the tunnel's key. A crossing's copy uses the page's own shaders. Whether the tunnel's copy should also use the page's shaders, and the page's light, is the ship-light lead's call.
