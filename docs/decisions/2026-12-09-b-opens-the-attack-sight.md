# B opens the attack sight, and the planet power fires from it

## Context

The planet powers ([their design](../superpowers/specs/2026-12-08-planet-powers-design.md)) fired on the first press of B, or a tap on the power’s tile, at whatever was under the nose and in range. The owner, 2026-12-09, asked that B or the powers’ tile bring up an attack screen instead, and that Rick’s vaporiser reach suns, which blow up and take their worlds with them. A use of a planet power is rare (one or two, each back in seven to ten minutes), and a sun blown is gone for good for this visitor: a press that fires at once on a sun the pilot did not mean is costly. The long version is [the design](../superpowers/specs/2026-12-09-attack-sight-and-dying-stars-design.md).

## Decision

The first press opens the sight, locked on to what the nose is on and saying what the power will do to it; the second (B again, or the card’s Fire) uses the power. While a power is on, B is the power’s own (throw, let go, stop the beam), as it was. Esc or Cancel shuts the sight.

## Consequences

- Every use is two presses where it was one, and the pilot sees the target, its distance and the outcome before a use is spent. A press with nothing in range opens the sight saying so, not a refusal.
- On a tablet the card’s Fire is a large button by the left thumb; the tile still opens the sight.
- `scripts/cataclysm-check.mjs` and `play.test.js` press twice.
- The sight’s distance is the map’s tags’ measure, so the two agree on a world both mark.

## Revisit when

- The owner asks for a single press back (a quick-fire setting would keep the sight for those who want it).
- The planet powers lose their scarcity (many uses, a short clock): then a second press costs more than a wasted use.
