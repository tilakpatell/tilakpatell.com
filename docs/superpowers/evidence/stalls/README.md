# A station's stalls, walked up to by the keys, a controller and a finger

2026-12-10, `claude/serene-clarke-f0027p`, lane 4b of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-4.md)). Lane 3e's runs, [`../docking-hands/`](../docking-hands/README.md), are the same walk before the stalls.

## The runs

`node scripts/dock-check.mjs --ship cruiser --input keys|pad|touch` at Dykry Dock (sector 0, 0, 3, the universe's own research station), lane 3e's walk with a stall in it: through the lobby into the concourse, to the nearest stall there, turned to face it, its prompt read (“Trade · <its sign>”, with the hands' own button), opened by the hands' press (E, a controller's X, the prompt tapped), its rows checked to be its family's alone, and shut (Esc, a controller's B, its close button). Then back to the ship, or the menu's Leave the station on the tablet, and away. Chromium draws in software.

| run | hands | quality | files |
| --- | --- | --- | --- |
| `--input keys` | the keys, 1280 × 800 | high (the full cut) | `report-keys.json` |
| `--input pad` | a controller, 1280 × 800 | high | `report-pad.json` |
| `--input touch` | a finger, a tablet on its side (1180 × 820) | low, as the device picks | `report-touch.json` |
| `--ship falcon --input keys` | the keys, the Falcon (Imperial credits) | high | `report-falcon-keys.json` |

`stall-keys.jpg`: at the stall, its prompt; and its dialog open, the stall's trade goods at the station's prices in the Falcon's Imperial credits. `stall-touch.jpg`: the same on the tablet.

Each run also says where each leg stopped and how long it took (`legs` in its report): the stall's leg, from the concourse's door to the stall, is under a minute drawn in software on high and a minute on the tablet.

## What a frame costs

The whole frame at each step, the cruiser at Dykry Dock, with lane 3e's run by the keys before the stalls:

| step | 3e, keys, high | keys, high | controller, high | touch, the tablet (low) |
| --- | ---: | ---: | ---: | ---: |
| parked at the mouth | 46 · 442,972 | 45 · 442,966 | 45 · 443,110 | 43 · 223,126 |
| running in | 46 · 442,972 | 45 · 442,964 | 45 · 443,104 | 43 · 223,122 |
| the lift going down | 27 · 197,366 | 27 · 197,366 | 27 · 197,366 | 25 · 197,364 |
| out in the bay | 34 · 238,065 | 22 · 279,055 | 22 · 279,055 | 31 · 123,558 |
| the lift lobby | 32 · 314,038 | 20 · 314,169 | 20 · 314,169 | 30 · 195,755 |
| the concourse | 29 · 253,502 | 17 · 253,633 | 17 · 253,633 | 27 · 192,011 |
| the concourse, your own eyes | 28 · 212,427 | 16 · 212,558 | 16 · 212,558 | 25 · 150,792 |
| at a stall, facing it | — | 17 · 218,515 | 17 · 218,515 | 27 · 160,671 |
| its dialog open | — | 17 · 218,515 | 17 · 218,515 | 27 · 160,671 |
| back by the ship (keys, controller) | 34 · 278,924 | 21 · 278,911 | 21 · 278,911 | — |
| the menu (touch) | — | — | — | 27 · 160,671 |
| the lift going up | 27 · 197,366 | 14 · 197,353 | 14 · 197,353 | 25 · 197,364 |
| the launch | 48 · 442,994 | 42 · 446,605 | 34 · 443,097 | 58 · 232,700 |
| flying again | 47 · 443,064 | 38 · 444,721 | 43 · 449,143 | 55 · 233,000 |

Draw calls · triangles. Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000. At the stall on high the frame is 17 calls (a twentieth of the half) and 218,515 triangles (a seventh); on the tablet at low, 27 calls (a sixth) and 160,671 triangles (two fifths). Its dialog open costs nothing more: the dialog is the page's, and the walk under it is held. The heaviest frame inside is still the lobby: 20 calls and 314,169 triangles on high, a fifth of the half; 30 and 195,755 on the tablet, a half.

Every station's stall goods are one instanced mesh (`places/stallGoods.js`): on the tablet each frame inside is one call and 144 triangles over lane 3e's (`../docking-hands/report-touch.json`: the bay 30 · 123,414, the lobby 29 · 195,611, the concourse 26 · 191,867), its twelve crates at twelve triangles each. On high each frame inside is twelve calls under lane 3e's: fourteen one-triangle draws of 3e's frames are gone, by main's work since, not this lane's. The bay is 41,075 triangles over lane 3e's: the walker's own figure, in view at these runs' shot and not at 3e's.

## What the runs found

- Each pair of hands walked to the concourse's nearest stall (its trade goods), was told “Trade · Trade goods” with E on the keys and X on the controller (on the tablet the prompt is tapped), opened it by that press, saw its three trade goods alone at the station's prices in the cruiser's Schmeckles, and shut it: by Esc, by B, and by its close button.
- The Falcon's run by the keys (`report-falcon-keys.json`, `stall-keys.jpg`) has the same stall's prices in Imperial credits, lane 4a's money of the ship you fly.
- A crate stood in a neighbouring prop at one exchange (seed 8): the crates leave out any spot a solid stands in, with the one stacked on it (`places/spots.test.js`).
- The dialog asked the browser for frames to hear a controller, a loop outside the runtime (`docs/health/RULES.md`'s `loops`); it looks every 50 ms on a timer instead, and the controller's run was made again with it (`report-pad.json`: the same frames, B shutting the dialog).

Not measured here: a real chip's frame times at a stall, a real tablet's hands, and buying at a stall with a controller (it opens and shuts the dialog; going along its buttons is lane 4c's).
