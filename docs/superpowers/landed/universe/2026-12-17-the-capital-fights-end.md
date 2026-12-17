# The capital fight's end

**The capital fight's end** (2026-12-17, `claude/capital-fight-end`; [the engagement’s design](../../specs/2026-12-17-capital-engagement-design.md), §3 and §4). The capital fight now has a shape in time and an end. Before this, `fight.js` stepped for ever: every system out, or every foe beaten, and nothing happened.

- **`src/lib/capital/outcome.js`** (new, tested; 18 tests):
  - the phases: quiet, approach, exchange, decision, ended;
  - the three ends: won, lost, broken off;
  - `shipLost`: two hull sections broken, or every core system out;
  - `systemChanges`, `ENDS`, `refusal`.
- **`orders.js`**: `endShip` puts the end on the ship, once. From then on her orders are refused (`'lost'`; `'ended'` for the guns after a win or a break-off). A lost ship neither steers nor repairs, and launches only for `ENGAGE.abandon` (90 s). After a win the crews double to four.
- **`flown.js`**: `holder.end`.
- **`runtime/imperial/capital/fight.js`**: `fight.phase`, `fight.end`, and these events:
  - `phase`, `system-out`, `system-back`;
  - `ship-lost`: her mass in tonnes, her velocity, the sections that went first;
  - `fight-end`.
  Once ended, neither side fires again.
- **`words.js`**: `endWords`, and the two refusals in words.
- **`scripts/capital-check.mjs`**: a new `end` step. It wins the fight by clearing the line, then loses the ship with every core system out and checks that her orders are refused. Each is shot.

The tour does not yet show the end: see the left note `docs/superpowers/left/universe/capital-fight-end-shown-on-the-decks.md`.
