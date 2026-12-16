# One chevron at the edge, and no arrows for threats

On 2026-12-16, `claude/flight-sight-edge` redrew what the flight HUD of both maps shows for a thing off the screen ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.5).

Up to three red wedges pulsed at the edge for everything after you, beside the pick’s own. And the pick’s own was not drawn: since the missile lock’s ring came, the rule that put the ring away off the screen (`.universe-lock[data-off]::after { content: none }`) outweighed the arrow’s, which is the same `::after`, so a pick behind you showed its name at the edge with nothing pointing.

Now the edge has one drawing: an open chevron of two nine-unit strokes in the sight’s line, pointing the way, for the pick, a mate, the pod and the way to go. The pick’s is drawn again (the ring’s rules apply on the screen only), with its tag kept on the screen: set in from a side edge and over the chevron by the foot. A picked friend’s chevron has a small ring behind it and a neutral’s a flat tick. As the target comes in the mark settles on from the chevron’s place. The three threat arrows are gone, as the combat design’s §3.7 says: the sight takes what is on you when nothing is ahead, so the one arrow points at it, and a hit’s arc and the radar say the rest. `frame.js` still counts them, for the quiet HUD’s presence.

Tests: `flightHud.test.js` (nothing written for a threat; the tag’s three edge flags), `FlightHud.test.jsx` (the markup without the three spans), `sight.test.js` (the chevron is line; no threat rule; the ring never takes the arrow away). `scripts/flight-probe.mjs threats` already asks for no threat arrow and the pick’s at the edge, and is unchanged; `scripts/flight-hud-style-check.mjs` drops its threat state for a friend’s. Seen as a still page; not yet in flight on the owner’s desktop.

Left: with the threat arrows gone a second attacker is told only by the hit arc and the radar; the arc is redrawn next, and tried with two hunters.
