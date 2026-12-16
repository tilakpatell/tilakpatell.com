# The pick wears one mark at its own size

On 2026-12-16, `claude/flight-sight-pick` redrew the lock’s mark on the flight HUD of both maps ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.3).

The mark was four red 9 px corners with a red glow, on a box 2.6 times the target’s size and never under 30 px nor over 140, so a far fighter wore a box many times its hull and a near capital ship one inside it; it turned white and thickened when a shot would land; its name and range were two lines of bare type under it, with a bar for what it had left.

Now `frame.js`’s `BRACKET` is the target’s own size on the screen (×1, capped at 0.84 of the view’s height), and `flight.css` stands the mark four of the sight’s units clear of it, never under eighteen across. Four corners in the sight’s line and ink, an arm a fifth of the side; a friend’s corners rounded and green, a neutral’s four flat ticks in grey: its side by shape. No glow, no fill, and nothing of it changes on “now”, which is the reticle’s alone. It settles on in 180 ms once, a cut with motion reduced. The name and range are one line on the HUD’s glass, joined to the mark’s upper corner, on the left where the right has no room. The bar is gone: the card has the hull’s number.

Tests changed to the new rule, by the design: `frame.test.js` (the size: 36 px where it was 93.6, the cap), `flightHud.test.js` (`data-left` written, `data-hot` no longer), `FlightHud.test.jsx` (the tag’s markup). `sight.test.js` gains the mark’s rules. Seen as a still page (a far fighter, a near one, a capital ship, a friend, a neutral, the tag on the left); not yet in flight on the owner’s desktop.

Left: the card’s shield share waits for the rules’ `shield` and `shieldMax` ([the line](../../left/universe-flight/the-sight-card-shows-shields.md)).
