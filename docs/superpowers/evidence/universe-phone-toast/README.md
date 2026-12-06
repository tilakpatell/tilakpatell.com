# The universe map's line along the bottom on a phone: clear of the compass

2026-12-06, lane C2 (the coordinator's ask, from `evidence/materials/order-phone.jpg`). Taken by `node scripts/universe-phone-toast-check.mjs` in software GL (SwiftShader), flying the RV home to the Core's exchange with its panel shown from its chip, on a phone upright: 360 × 800 and 390 × 844 at 2×, touch. The arrival's line and the docking fee are one note (`scene.js`'s `.universe-prompt[data-note]`), kept a minute by the check so the panel's opening doesn't race it. The before pictures are `main` at `972a05fd`; the after are this branch.

| picture | what it shows |
| --- | --- |
| `universe-360-before.jpg`, `universe-390-before.jpg` | the note across the bottom row, from the thumbs to the screen's edge, under the compass (`.fc-radar`) |
| `universe-360-after.jpg`, `universe-390-after.jpg` | the note short of the compass's column, wrapped upward beside it |

## The numbers

Each pair's overlap in px² (“over”), or the gap between them (“apart”):

| pair | 360 before | 360 after | 390 before | 390 after |
| --- | --- | --- | --- | --- |
| the note and the compass | 4083 px² over | 8 px apart | 4083 px² over | 8 px apart |
| the note and the jump’s button | 8 px apart | 8 px apart | 8 px apart | 8 px apart |
| the note and the deflectors | 194 px apart | 153 px apart | 218 px apart | 198 px apart |
| the jump’s button and the compass | 90 px apart | 90 px apart | 120 px apart | 120 px apart |

No page errors, before or after. The change is one rule in `src/components/universe/thumbs.css`: on a touch phone 767 px wide or under and 780 px tall or more (where `runtime/hud/flight/flight.css` keeps the compass at the foot, 54 px in from the edge and 76 px wide), the bottom row's line, jump and way in, right-anchored over the grid, stop 8 px short of the compass's column. Shorter phones put the compass at the top and are unchanged. A narrow desktop window (a fine pointer, 767 px wide or under) lays the line out by `universe.css` instead and wasn't measured.
