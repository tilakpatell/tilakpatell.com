# The missile ring, the incoming mark and the hit arc are line

On 2026-12-16, `claude/flight-sight-missile-arc` redrew the last three of the flight HUD’s fight marks on both maps in the sight’s language ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.6 and §3.7).

They were bands and glows: a 3 px ring round the bracket that went white with a white glow once locked, a 5 px quarter-ring of flat red for a hit, a 2 px red diamond with a red glow for a missile.

Now the missile’s ring is the sight’s line, five units out from the pick’s mark: an arc of ink from the top, as far round as the lock has come, on a faint whole ring; once locked the ring is whole and it and the mark take the accent, with the one glow the sight keeps. A hit’s arc is seventy degrees of line, full at its middle and fading to nothing at both ends, twice the line’s weight because with the threats’ arrows gone it is the word on a second attacker. A missile on you is a diamond of line, still the one mark that pulses, and still with motion reduced.

Two things are not as the design drew them. What is on you (the arc, the missile) is a red of its own, `--sight-warn`, not the map’s accent: the accent is your aim’s, and a pilot should not read a hit on them as their own “now”. And the arc keeps its 66 px radius on every screen instead of scaling with the sight’s unit: the warning’s place, the touch controls’ clearance and `scripts/hud-overlap-check.mjs`’s ring are set by it, and none of those was run here. The locked ring does not turn the mark’s corners into points; it passes through them.

Tests: `sight.test.js` (the ring’s line and arc, the one glow and where it is, the arc’s shape and red, the diamond, the one pulse and its reduced form). `scripts/flight-probe.mjs arc` reads the arc’s red in a ring 58 to 68 px out and its angle, and `missile` the ring’s attributes: both rules still hold and the scripts are unchanged; neither was run here (software GL). Seen as a still page.

Left: [the arc with two attackers, in flight](../../left/universe-flight/the-sight-arc-with-two-attackers.md); the missile’s range is still bare type over the picture.
