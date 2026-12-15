# The flight’s mark is where the guns meet, and the seat’s cabin is turned onto it

## Context

The owner, of the Falcon flown from its seat: “the pointer is not correct”. Measured in software GL at 1280 × 720 before any change:

- The mark was the nose’s point six map units out from the ship’s middle (`runtime/hud/flight/frame.js`). From behind the ship, whose camera is above the hull, it was drawn 50 px under where a bolt ends its reach and 45 px under a target 25 units off that the nose was dead on.
- From the Falcon’s seat the mark was true to 5 px, but the pilot sits 0.42 m left of the canopy’s axis, so straight down the nose from the eye is the canopy’s front ring: the mark sat on the frame, 133 px left of the front port.
- A bolt left its muzzle along the nose, so two muzzles apart never met.

## Decision

One point, `AIM.converge` (40 map units) out along the nose (`lib/combat/flight/targeting.js`’s `aimPoint`), inside a bolt’s reach (51) and the lock’s range (60). The universe’s HUD draws the mark there (`fillFlight`’s `reach`), the flight-path marker and the star the nose names with it, and every muzzle fires through it (`convergeFrom`) before the lead’s help bends the shot.

The mark stays where the ship is going. In the seat it is the cabin that turns: a cockpit may say its `sight`, the place in its glass the pilot flies through (the Falcon’s: the middle of the front port), and the flight draws the cabin turned about the eye so the sight is on the nose (`lib/flight/seatControls.js`’s `seatToe`: 11° of yaw and 2° of pitch for the Falcon). Moving the mark into the port instead would have put it 11° off where the bolts go.

## Consequences

- From behind, the mark is 2 px from a bolt’s end at 51 units; it sits higher over the hull than it did.
- From the Falcon’s seat the mark is in the middle of the front port, on its cross; the yoke and the console sit 11° further left in the frame. The intro’s cockpit is not turned.
- The galaxy’s flight passes no `reach` and keeps its mark six units out: left in the universe flight’s hand-off.
- A cockpit with no `sight` is drawn as it was.
- Flying, in the seat or behind the ship, the pointer at rest is a fine cross over the canvas, not the map’s grabbing hand (`scene.js`’s `restCursor`): the hand drew a second, larger mark beside the gun line’s. A name or a target under it still shows the pointing hand; the map’s whole view, on foot and the docks keep theirs.

## Revisit when

A hull is given real muzzles far apart, or the Falcon’s seat takes the explorer’s modelled cabin, whose port may sit elsewhere.
