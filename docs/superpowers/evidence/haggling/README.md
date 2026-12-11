# Haggling at a stall, by the keys, a controller and a finger

2026-12-10, `claude/serene-clarke-f0027p`, lane 4c of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-4.md), [the decision](../../../decisions/2026-12-10-a-stall-asks-over-the-board-and-haggles-inside-its-spread.md)). Lane 4b's runs, [`../stalls/`](../stalls/README.md), are the same walk without the haggle.

## The runs

`node scripts/dock-check.mjs --ship cruiser --input keys|pad|touch` at Dykry Dock (sector 0, 0, 3, the universe's own research station), lane 4b's walk to the concourse's nearest stall with a haggle in it: the stall opened, its vendor read off their line over the rows (“The stall-keeper”), the first row's Haggle reached by the hands (Tab and Enter on the keys, the D-pad and A on a controller, a tap on the tablet) and pressed, the counter checked (the row's Haggle at its first counter, its Buy no dearer), the vendor's words checked to lie whole on their line, and the stall shut. Chromium draws in software.

| run | hands | quality | the first row's Buy, asked then countered | files |
| --- | --- | --- | --- | --- |
| `--input keys` | the keys, 1280 × 800 | high (the full cut) | 46 → 45 Sch | `report-keys.json`, `haggled-keys.jpg` |
| `--input pad` | a controller, 1280 × 800 | high | 48 → 47 Sch | `report-pad.json` |
| `--input touch` | a finger, a tablet on its side (1180 × 820) | low, as the device picks | 49 → 48 Sch | `report-touch.json`, `haggled-touch.jpg` |

Each run's prices are the station's at that minute (the board drifts), the vendor's ask over them; the side panel beside the dialog is the board. `haggled-keys.jpg`: the stall's dialog after one counter, “The stall-keeper: “Call it 45 Sch, then.”” on the vendor's line, Medicine's Buy 45 Sch (the board's 44), its Haggle in focus. `haggled-touch.jpg`: the same on the tablet, its buttons 44 px.

## What a frame costs

The whole frame inside, the cruiser at Dykry Dock, beside lane 4b's runs:

| step | 4b, keys, high | keys, high | controller, high | 4b, touch (low) | touch, the tablet (low) |
| --- | ---: | ---: | ---: | ---: | ---: |
| the lift lobby | 20 · 314,169 | 20 · 314,169 | 20 · 314,169 | 30 · 195,755 | 30 · 195,755 |
| the concourse | 17 · 253,633 | 17 · 253,633 | 17 · 253,633 | 27 · 192,011 | 27 · 192,011 |
| at a stall, facing it | 17 · 218,515 | 17 · 218,515 | 17 · 218,515 | 27 · 160,671 | 27 · 160,671 |
| its dialog open | 17 · 218,515 | 17 · 218,515 | 17 · 218,515 | 27 · 160,671 | 27 · 160,671 |
| a counter made | — | 17 · 218,515 | 17 · 218,515 | — | 27 · 160,671 |
| back by the ship (keys, controller) | 21 · 278,911 | 21 · 278,911 | 21 · 278,911 | — | — |
| the lift going up | 14 · 197,353 | 14 · 197,353 | 14 · 197,353 | 25 · 197,364 | 25 · 197,364 |

Draw calls · triangles. Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000. A counter costs a frame nothing: it is the page's (`market/haggle.js`'s sums and a line of words), and the walk under the dialog is held. Every frame inside is lane 4b's to the triangle. The frames outside, parked, the launch and flying again, are the sky's traffic at that minute (the launch by the keys 64 · 459,871 here, 42 · 446,605 in 4b's): no part of them is this lane's.

## What the runs found

- The first run by the keys, at a neutral standing, said “That’s the price, friend.” and the price stayed 38: a cheap good's cut, a few credits, was under a credit at the first counter. A counter now takes at least a credit while there's room (`haggle.js`'s `takenOf`, Lean's `taken`; `takenOf(2, ·)` is 0, 1, 2, 2), and the runs above moved each Buy a credit.
- That run's picture had the vendor's words laid over the good's name in its row, two lines in a box one line tall, cut off. The vendor's line is now in the Market tab over the rows, and every answer at a stall (a counter, bought, sold) is said on it, with room for two lines (`MarketAnswer.jsx`'s `vendor` place); the check fails if the answer isn't whole on the vendor's line.
- A controller goes along the dialog's buttons with the D-pad and presses with A (`places/padFocus.js`): from its Buy, one along is the row's Haggle.

Not measured here: the third counter's walking away (once an hour a good and a station, `haggle.test.js` counts how often by kind), buying at a counter's price by a controller (Buy is the press beside Haggle; `trade.test.js` buys at the deal), a real chip's frame times and a real tablet's hands.
