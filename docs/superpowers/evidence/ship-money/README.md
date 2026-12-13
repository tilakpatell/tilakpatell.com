# The money of the ship you fly

2026-12-10, `claude/serene-clarke-f0027p`, lane 4a of [the docks hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-4.md), [the decision](../../../decisions/2026-12-10-a-ships-money-is-a-word-over-the-one-credit.md)).

## The run

A page per ship, Chromium drawing in software at 1280 × 800: the universe map with the ship chosen (`tp-universe-ship`), parked at Dykry Dock (sector 0, 0, 3, `scripts/lib/dock-walk.mjs`'s `parkAtStation`), the market's first two rows read, then Escape and the menu's head read.

| ship | the market's first rows | the menu's head | page errors |
| --- | --- | --- | --- |
| the space cruiser | Sell · 29 Sch, Buy · 33 Sch; Sell · 53 Sch, Buy · 60 Sch | 95 Schmeckles | none |
| the X-wing | Sell · 29 cr, Buy · 33 cr; Sell · 53 cr, Buy · 60 cr | 95 Imperial credits | none |
| the RV | Sell · $28, Buy · $33; Sell · $53, Buy · $60 | 95 dollars | none |

`markets.jpg`: the three markets side by side. The same credits under each name: the 95 is the one balance, and a price a credit apart is the market's drift with the hour between the runs.

## What it holds

- No file of the universe map, the hangar or the HUD writes a mark of its own (`src/lib/money.test.js`'s sweep).
- The universe, hangar and HUD tests (548 files, 5,889 tests) pass with the sums written through `priced`, in credits where no ship is set.

Not measured here: the shipyard's and the hangar's pages with each ship (the same `priced`, read through `useMoney` in `HangarPanel.jsx`).
