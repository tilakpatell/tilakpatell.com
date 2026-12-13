# A dock’s Market is in the flight menu too, where a controller walks it

## Context

Parked at a station with a market, its Market is in the side panel beside the map (`UniversePanel.jsx`, `places/MarketTab.jsx`), and on a tablet the panel is tucked behind its chip. A controller walks the flight menu ([the decision](2026-12-13-a-controller-moves-about-the-flight-menu.md)), but the side panel is no dialog, and while parked every one of the pad’s buttons already means something: the D-pad the jump, the scan, the seat and the map; X what E does, View the jettison, the stick clicks a fight’s aids, Y the next weapon. A mode for the panel would have needed a button to enter it, and there was none to spare.

## Decision

While the ship is parked at a station with a market, the flight menu’s Cargo tab opens on Trade here: the same Market the side panel draws, for the same station (the page’s `dockMarket`: a hand-made place’s `placeMarket`, or the generated station’s card), first, above the purse, the hold and the orders. A controller walks it as it walks the menu: Start, RB to Cargo, the D-pad to a row’s Sell or Buy, A, and B to shut it; its Fly there shuts the menu before it flies, as a delivery’s does. Keys and touch keep the side panel as it was, and I opens the Cargo tab on the same Trade here. On foot (the ground menu’s Cargo) there is no dock, so none. Both Markets read the one economy, so a trade in one is in the other; the Market has no fixed ids, so two at once don’t clash. A Buy it can’t make (no money, or no room) is disabled, its own way of saying no, so the walk never lands on one.

## Consequences

`scripts/menu-pad-check.mjs` docks at home with iron aboard, at a desktop’s size and a tablet’s held either way: Trade here is first, the D-pad reaches the iron’s Sell and A sells one, with no money every Buy is disabled and never in focus, on touch its presses are 44 px or taller and nothing of it is clipped, and by the keys I opens it and the side panel’s Market is there as it was. The side panel itself still wants a pointer or the keys.

## Revisit when

A press is free to give the side panel a controller of its own, or the Market grows parts that read badly across the menu’s width.
