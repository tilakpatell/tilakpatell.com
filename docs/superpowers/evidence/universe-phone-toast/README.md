# The universe map's line along the bottom on a small tablet: clear of the compass

2026-12-06, lane C2 (the coordinator's ask, from `evidence/materials/order-phone.jpg`). First measured on phones (360 × 800 and 390 × 844, 4,083 px² over), then, once #1696 kept phones on the Classic site ([the decision](../../../decisions/2026-12-05-phones-stay-on-the-classic-site.md)), retaken where the map still goes: a small tablet upright, 600 × 960 and 744 × 1133 (an iPad mini), at 2×, touch. Taken by `node scripts/universe-phone-toast-check.mjs` in software GL (SwiftShader), flying the RV home to the Core's exchange with its panel shown from its chip. The arrival's line and the docking fee are one note (`scene.js`'s `.universe-prompt[data-note]`), kept a minute by the check so the panel's opening doesn't race it. The before pictures are `main` at `cf54b667`; the after are this branch with it merged.

| picture | what it shows |
| --- | --- |
| `universe-600-before.jpg` | the note across the bottom row, from the thumbs to the screen's edge, under the compass (`.fc-radar`) |
| `universe-600-after.jpg` | the note short of the compass's column, wrapped upward beside it |
| `universe-744-before.jpg`, `universe-744-after.jpg` | the iPad mini, the same before and after: there the compass is clear of the note's row already |

## The numbers

Each pair's overlap in px² (“over”), or the gap between them (“apart”):

| pair | 600 before | 600 after | 744 before | 744 after |
| --- | --- | --- | --- | --- |
| the note and the compass | 2527 px² over | 8 px apart | 473 px apart | 473 px apart |
| the note and the jump’s button | 8 px apart | 8 px apart | 8 px apart | 8 px apart |
| the note and the deflectors | 301 px apart | 281 px apart | 531 px apart | 531 px apart |
| the jump’s button and the compass | 330 px apart | 316 px apart | 474 px apart | 460 px apart |

No page errors, before or after. The change is one rule in `src/components/universe/thumbs.css`: on a touch screen 767 px wide or under and 780 px tall or more (where `runtime/hud/flight/flight.css` keeps the compass at the foot, 54 px in from the edge and 76 px wide), the bottom row's line, jump and way in, right-anchored over the grid, stop 8 px short of the compass's column. A shorter screen puts the compass at the top and is unchanged; at 744 the rule holds and changes nothing seen. A narrow desktop window (a fine pointer, 767 px wide or under) lays the line out by `universe.css` instead and wasn't measured.
