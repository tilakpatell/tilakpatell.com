# Show the pick’s shields on the card

The target’s card (`.fc-target` in `src/runtime/hud/flight/FlightHud.jsx`, filled by `frame.js`) shows the pick’s hull as a bar. The combat session is adding `shield` and `shieldMax` to the lock’s target (0 where a kind has none). When they are on main, carry a shield share on `frame.target` and draw it beside the hull, only when `shieldMax` is over 0, with its test in `frame.test.js` and `flightHud.test.js`. The mark over the picture stays bare: the ship itself shows its state.
