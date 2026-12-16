# The lead pip closes as the lead is trusted

On 2026-12-16, `claude/flight-sight-lead` redrew the lead pip on the flight HUD of both maps ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.4).

It was a 9 px red diamond with a glow that filled white when a shot would land, as sure of a jinking fighter as of a freighter. `sight.quality()` (0 to 1, how far the rules trust the lead) was made to be drawn and was not.

Now each scene hands `quality` to the HUD’s record (one line of each `scene.js`), and the pip is two half rings of five of the sight’s units, each pushed out by (1 − q) × 6 units: one small ring on a steady target, two brackets with the lead between them on a jinking one. `flightHud.js` eases q at 6 a second (`lib/ease.js`’s `approach`, the site’s ease by the clock, tested; no new maths), sets it at once as the pip comes on, and cuts with motion reduced. The sight’s line and ink, no glow, and nothing of it changes on “now”.

One thing differs from the design, which asked for the pip’s place to be eased as well and held under 2 px of lag. That cannot be: a lag of any rate trails a pip crossing the screen by its speed over the rate, tens of pixels in a turn, and a pip that trails points where a shot will miss. So the place is the rules’ lead to a tenth of a pixel, as it was, and only the halves are eased. If the lead itself shakes in flight, the steadying belongs in the solver’s memory (`src/lib/combat/flight/sight.js`), where it stays true.

Tests: `flightHud.test.js` (the halves set, eased and cut on a clock of its own; the place written at once; nothing written on a still frame), `frame.test.js` (q held to 0…1, whole where a map says none), `sight.test.js` (the pip’s rules), `FlightHud.test.jsx` (its markup). Seen as a still page at three qualities; not yet in flight on the owner’s desktop.
