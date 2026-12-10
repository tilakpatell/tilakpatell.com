# A station's services, walked up to, by the keys, a controller and a finger

2026-12-10, `claude/serene-clarke-f0027p`, lane 4d of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-4.md)). Lane 4c's runs, [`../haggling/`](../haggling/README.md), are the same walk without the services.

## The runs

`node scripts/dock-check.mjs --ship cruiser --input keys|pad|touch` at Dykry Dock (sector 0, 0, 3, the universe's own research station, held by the Galactic Federation), lane 4c's walk with the services on it: from the lift lobby the outfitter (its terminal by the lift: the flight menu's Shipyard page opened, then shut by the menu's own way back, the walk still inside), then, from the concourse, the job board, lane 4c's stall and its haggle, the bar and the workshop, each walked to across a door where it's off the concourse, its prompt read (“Find work · The job board”), opened by the hands' own button, its content waited for and read, and shut; then back to the ship and up. Chromium draws in software.

| run | hands | quality | files |
| --- | --- | --- | --- |
| `--input keys` | the keys, 1280 × 800 | high (the full cut) | `report-keys.json`, `outfitter-keys.jpg`, `job-board-keys.jpg`, `bar-keys.jpg`, `workshop-keys.jpg` |
| `--input pad` | a controller, 1280 × 800 | high | `report-pad.json` |
| `--input touch` | a finger, a tablet on its side (1180 × 820) | low, as the device picks | `report-touch.json`, `outfitter-touch.jpg`, `bar-touch.jpg` |

What each service said, by the keys (the controller's the same at its minute, the prices the board's then):

- **The outfitter** (the lobby's terminal, “Refit · The outfitter”): the flight menu on its Ship tab's Shipyard page, its foot “Back to the station” and “Leave the station”; Esc, Start or the tablet's Back shut it, the walk inside where it was.
- **The job board** (the concourse's terminal, “Find work · The job board”): three contracts, “4 fuel cells to The Core’s exchange, 3 sectors off”, “7 medicine to Smugglers’ post” and “7 electronics to Smugglers’ post”, each with its pay, its time and its deposit, no load offered twice.
- **The bar** (the bar room's counter, “Talk · The bar”): the barkeep, “The Rime can’t get enough food, right here in this sector.” No tip: a tip is a station you’ve docked at paying a tenth more (`tips.js`), and the check’s new pilot has docked only here.
- **The workshop** (the workshop's terminal, “Work · The workshop”): the refinery and workshop's recipes (“2 gas → 1 fuel cell, sells for 50 Sch here”), each with what it still needs.

`outfitter-keys.jpg`, `job-board-keys.jpg`, `bar-keys.jpg` and `workshop-keys.jpg` are each service open by the keys; `outfitter-touch.jpg` is the Shipyard on the tablet, the foot’s “Back to the station” its way back, and `bar-touch.jpg` the barkeep there.

## What a frame costs

The whole frame inside, the cruiser at Dykry Dock, beside lane 4c's runs:

| step | 4c, keys, high | keys, high | controller, high | 4c, touch (low) | touch, the tablet (low) |
| --- | ---: | ---: | ---: | ---: | ---: |
| the lift lobby | 20 · 314,169 | 20 · 314,169 | 20 · 314,169 | 30 · 195,755 | 30 · 195,755 |
| the outfitter open | — | 14 · 89,742 | 14 · 89,742 | — | 24 · 81,991 |
| the concourse | 17 · 253,633 | 17 · 253,633 | 17 · 253,633 | 27 · 192,011 | 27 · 192,011 |
| the job board open | — | 17 · 218,515 | 17 · 218,515 | — | 27 · 160,671 |
| a stall's dialog, a counter made | 17 · 218,515 | 17 · 218,515 | 17 · 218,515 | 27 · 160,671 | 27 · 160,671 |
| the bar open | — | 15 · 96,245 | 15 · 96,245 | — | 26 · 86,159 |
| the workshop open | — | 15 · 116,643 | 15 · 116,643 | — | 25 · 89,967 |
| back by the ship (keys, controller) | 21 · 278,911 | 21 · 278,911 | 21 · 278,911 | — | — |
| the lift going up | 14 · 197,353 | 14 · 197,353 | 14 · 197,353 | 25 · 197,364 | 25 · 197,364 |

Draw calls · triangles. Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000. A service costs a frame nothing of its own: its dialog is the page's, the walk under it held, and its spot is a prop the kit already draws (`spots.js` stands you at it; it adds no mesh). The frames at the bar and the workshop are their rooms', smaller than the concourse's; the outfitter's is the flight menu's, the scene behind it paused. Every step lane 4c had is lane 4c's to the triangle. The frames outside, parked, the launch and flying again, are the sky's traffic at that minute: no part of them is this lane's.

## What the runs found

- A workshop's crates can stand in front of its terminal, and a lobby hasn't always a terminal: a service is stood at from its front, a front corner or further along, whichever is in its room and clear of the kit and the crates by more than the walker's width (`spots.js`'s `standAt`), and the outfitter is the bay's terminal where the lobby has none. `spots.test.js` holds it for every size of station and 24 seeds.
- The job board's first run offered “7 medicine to Smugglers’ post” twice. An offer that would repeat a load to the same station now takes the station's next good (`contracts.js`'s `offersAt`); `contracts.test.js` counts 400 hours with no repeat.
- The bar's first line, “Nearest of it is in this sector”, read as a riddle; the distance is now said in the line's own voice (`words.js`'s `away`: “right here in this sector”, “a sector out”, “out past the rift”).
- By touch, the flight menu's cross is a phone's: on a tablet its way back is the foot's “Back to the station” (`pause.css`), and the check taps whichever is shown.
- The tablet's first run stood at the stall between its crates, the red and green stack on one side and the orange crate on the other, and walked straight at the stack for the bar, three minutes without moving. A hand steps back first; the check now steps two metres back out from each spot before it walks on (`dock-check.mjs`'s `stepBack`). Nothing in the station changed for it: you stand where the stall's front is clear and you leave the way you came.

Not measured here: taking a contract or making a batch at a service (`contracts.test.js` and `works.test.js` hold them; the dialogs are the side panel's own parts), a Star Wars or Rick and Morty station's barkeep (`StallDialog.test.jsx` reads each family's), a real chip's frame times and a real tablet's hands.
