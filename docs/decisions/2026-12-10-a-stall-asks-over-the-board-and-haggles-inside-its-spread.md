# A stall asks over the board and haggles inside its spread

## Context

The owner asked for haggling (2026-12-09, the docks hand-off’s lane 4: “Also haggling and stuff too”). The docks design put it as “a few percent, bounded by your standing, never under what the goods cost at base, proved in Lean”, and lane 4’s plan as a vendor’s ask over the price, a floor under it, and three counters, the third risking a walk-away ([the plan](../superpowers/plans/2026-12-10-docks-lane-4.md), 4c). The research gives the scenes: Pawn Shop Planet’s clerk coming down a counter at a time and the walk-away (S1E7), Watto who wants only money ([Rick and Morty](../research/2026-12-09-rick-and-morty-money-games-and-places.md), 3.1; [Star Wars](../research/2026-12-09-star-wars-sabacc-money-and-stations.md), 3.1).

A station’s board (`market/prices.js`) asks about 12 per cent over what it bids (`PRICE.spread`), and each unit you trade moves its prices 1.5 per cent (`PRICE.step`). A haggle bounded only by base would let a unit bought low and sold back high at the one stall pay, over and over: base is often far under the board’s bid.

## Decision

A stall’s vendor (`market/haggle.js`) asks over the board’s price by their mark and bids under it, and each counter takes both prices a step toward you: buying, to a floor two thirds of the way across the board’s spread from its bid (and never under base, unless the board’s own price is); selling, to a top a third of the way across. How far a counter goes is the vendor’s kind (a stall-keeper; a clerk at the law’s posts, who asks the board’s price and moves for no one; a Toydarian dealer and Pawn Shop Planet’s clerk at the edge’s markets) times your standing with the ordinary ships (`standing.js`’s civil: the feared pay the ask, a hero gets to the floor). The deal holds while you are at the stall; the third counter may see them walk away, back to the ask for the hour. The exchange’s terminal is the board, with no vendor and no haggle. Its arithmetic is proved in `proofs/Proofs/Haggle.lean`.

## Consequences

- Nothing a stall pays for a unit is over what any stall or the board sells it for (`Haggle.round_trip`): a round trip at one station never pays, the gap a third of the spread, wider than the move one unit’s trade puts on the price.
- At a neutral standing a stall comes to about the board’s price after three counters; the feared pay more at a stall than at the terminal, a hero less. Selling at a stall can pay a little over the board’s bid.
- Haggling is a few per cent, as the design asked, not the show’s 70 down to 60: the board’s spread is the room there is.

## Revisit when

- The board’s spread or step changes (`PRICE.spread`, `PRICE.step`): the gap must stay wider than one unit’s move.
- A vendor lane wants haggling in goods or wagers (Watto’s chance cube, the research’s trades in kind), or a vendor who cheats.
