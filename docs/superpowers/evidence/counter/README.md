# The counter: a station's stall and services, by the keys, a controller and a finger

2026-12-11, `claude/serene-clarke-f0027p`, lane 4d2 of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-4.md)). Lane 3f's runs, [`../station-hd-kit/`](../station-hd-kit/README.md), are the same walk with the old dialog.

## The runs

`node scripts/dock-check.mjs --ship cruiser --input keys|pad|touch` at Dykry Dock (sector 0, 0, 3, the universe's own research station), lane 4d's walk: the outfitter by the lift, then from the concourse the job board, a stall and its haggle, the bar and the workshop, each opened by the hands' own button, read and shut; then back to the ship and up. `--sector -3,0,0` is Xerkvi Dock (Rick and Morty's frontier station) and `--sector 3,0,0` Xogdestski Dock (Star Wars'), by the keys. Chromium draws in software.

| run | hands | quality | files |
| --- | --- | --- | --- |
| `--input keys` | the keys, 1280 × 800 | high (the full cut) | `report-keys.json`, `stall-before-after.jpg` (right), `job-board-before-after.jpg` (right) |
| `--input pad` | a controller, 1280 × 800 | high | `report-pad.json` |
| `--input touch` | a finger, a tablet on its side (1180 × 820) | low, as the device picks | `report-touch.json`, `tablet-before-after.jpg` (right) |
| `--sector -3,0,0 --input keys` | the keys, at Xerkvi Dock (Rick and Morty's) | high | `report-rm.json`, `rick-and-morty-stall.jpg`, `rick-and-morty-bar.jpg` |
| `--sector 3,0,0 --input keys` | the keys, at Xogdestski Dock (Star Wars') | high | `report-sw.json`, `star-wars-stall.jpg` |

Each before is lane 3f's run at the same step: the old dialog, a dark box over the middle of the map with the side panel's own Market beside it.

## What it is

The dialog of a stall or a service, walking a docked station, is the station's counter, made in code (`places/StallDialog.jsx`, `places/stall.css`), no picture in it:

- **Where.** A sheet down the right of the map, where the side panel stands; the panel is put away while it's up, so the market isn't said twice, and the world stays in view to its left, you at the stall in the middle of it.
- **Its head.** The service's mark (`icons.js`: a stall, the exchange, the workshop's bench, the job board, the bar) on a tile in the station's colour, its sign over the station's name, the way out.
- **The purse.** The ship's money in the ship's own money, and its hold as a gauge filling, warm when it's full (`words.js`'s `COUNTER`); the Market tab's own head, which said the same, put away.
- **Who keeps it.** The keeper's line a bubble from their badge; what they answer is said in it (`MarketAnswer.jsx`'s `vendor` place). The bar's lines are bubbles too.
- **The goods.** A row each, its icon on a tile of the good's colour, its name, then Sell, Buy (filled: the press that spends) and Haggle, with a pip for each counter made, lit as it's made. The job board's and the workshop's lists are cards, the press that takes one filled.
- **The hands.** The keys at its foot by the hands in use: Tab along, Enter press, Esc leave, or the D-pad, A and B; none by touch, where every press is 44 pixels high.
- **The look.** The frame in the station family's (`data-look`, from the scene's `stall` event): the universe's own cyan and a terminal's cut corners; Rick and Morty's portal green, its sign in the show's lettering, a cartoon's heavy line round it; Star Wars' amber, its sign condensed and in capitals.

## The families

What a family's counter said, by the keys, its post's passes as its run left them (`report-rm.json`, `report-sw.json`):

- **Xerkvi Dock**, Rick and Morty's frontier station: “Local goods”, portal fluid and plumbuses, the pawn clerk's “69 Sch, and I’m doing you a favour.” to the first Haggle (70 Sch to 69); its bar's bartender: “Nebula reef’s buying components like the universe ends Tuesday, a sector out.” The stall open 28 · 59,844 with the post's 14 passes, the bar 26 · 57,537.
- **Xogdestski Dock**, Star Wars' frontier station: “Local goods”, five rows (Imperial scrap, spice, kyber crystals, bacta, Tibanna gas), the kyber's Buy dimmed at 127 Sch against the purse's 75, the Toydarian's “Talk is cheap. Money isn’t.” to the first Haggle, the scrap's 25 Sch held and no more counters for it; its cantina: “Nebula reef pays well for components, a sector out. Ask no questions there.” The stall open 16 · 58,737 with the passes gone, the cantina 13 · 54,526.

The longest names in either (“Imperial scrap”, “Kyber crystals”) sit on one line beside their presses.

## What a frame costs

The whole frame, beside lane 3f's runs (the old dialog), draw calls · triangles:

| step | 3f, keys | keys | 3f, controller | controller | 3f, touch (low) | touch (low) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| the bay | 20 · 98,865 | 30 · 56,440 | 20 · 98,865 | 32 · 57,944 | 29 · 49,576 | 29 · 49,576 |
| the lift lobby | 17 · 87,314 | 30 · 87,327 | 17 · 87,314 | 30 · 87,327 | 28 · 84,175 | 28 · 84,175 |
| the outfitter open | 14 · 46,996 | 27 · 47,009 | 14 · 46,996 | 27 · 47,009 | 24 · 46,843 | 24 · 46,851 |
| the concourse | 16 · 67,708 | 29 · 67,623 | 16 · 67,708 | 29 · 67,700 | 24 · 57,869 | 26 · 60,388 |
| the job board open | 16 · 57,649 | 29 · 57,662 | 16 · 57,649 | 29 · 57,423 | 26 · 52,907 | 26 · 52,907 |
| a stall open | 16 · 57,987 | 29 · 58,000 | 16 · 58,279 | 29 · 58,000 | 26 · 52,998 | 25 · 53,239 |
| a counter made | 16 · 57,987 | 29 · 58,000 | 16 · 58,279 | 29 · 58,000 | 26 · 52,998 | 25 · 53,239 |
| the bar open | 13 · 53,043 | 26 · 53,218 | 13 · 53,151 | 26 · 53,234 | 24 · 52,032 | 24 · 52,016 |
| the workshop open | 15 · 47,254 | 28 · 47,267 | 15 · 47,154 | 28 · 47,267 | 25 · 46,741 | 25 · 46,725 |
| back by the ship | 17 · 93,327 | 30 · 93,340 | 17 · 93,327 | 30 · 93,240 | — | — |
| the menu (touch) | — | — | — | — | 24 · 55,686 | 24 · 55,686 |
| the lift going up | 14 · 197,353 | 27 · 197,366 | 14 · 197,353 | 27 · 197,366 | 25 · 197,364 | 25 · 197,364 |

By the keys and the controller every step inside is 13 calls and 13 triangles over lane 3f's, and none of it is the counter's. `report-keys.json`'s breakdown names it: one full-screen triangle drawn 14 times (`Mesh · ShaderMaterial`), the post's passes (`universe/post.js`: the bloom, the bring-up to the canvas, the grade). The runtime's watchdog takes them away when frames run long (`scene.js`'s `lowerQuality`: at the pace's floor, everything but the grade, drawn as one triangle), and in software GL when it gets there is how loaded the machine is. Lane 3f's keys and controller runs got there in the lift; these never did, nor did the tablet's in either lane, and its frames are lane 3f's. Of the two family runs, two at once, Star Wars' got there in the lift and Rick and Morty's never did.

With the post's passes counted out of both (lane 3f's grade, its one call and one triangle, with them), what the scene itself draws:

| step | 3f, keys | keys | 3f, controller | controller | 3f, touch | touch |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| the lift lobby | 16 · 87,313 | 16 · 87,313 | 16 · 87,313 | 16 · 87,313 | 16 · 84,163 | 16 · 84,163 |
| the outfitter open | 13 · 46,995 | 13 · 46,995 | 13 · 46,995 | 13 · 46,995 | 12 · 46,831 | 12 · 46,839 |
| the job board open | 15 · 57,648 | 15 · 57,648 | 15 · 57,648 | 15 · 57,409 | 14 · 52,895 | 14 · 52,895 |
| a stall open | 15 · 57,986 | 15 · 57,986 | 15 · 58,278 | 15 · 57,986 | 14 · 52,986 | 13 · 53,227 |
| the workshop open | 14 · 47,253 | 14 · 47,253 | 14 · 47,153 | 14 · 47,253 | 13 · 46,729 | 13 · 46,713 |
| back by the ship | 16 · 93,326 | 16 · 93,326 | 16 · 93,326 | 16 · 93,226 | — | — |
| the lift going up | 13 · 197,352 | 13 · 197,352 | 13 · 197,352 | 13 · 197,352 | 13 · 197,352 | 13 · 197,352 |

The same to the triangle wherever the camera stood in the same place; where it differs by a few hundred triangles, it's where the walk had you at the moment of the picture (the stall's crates and its prop, a step nearer or further). The bay, the concourse and the bar, a frame shot as you walk, differ more for the same reason. The counter is the page's, drawn by the browser over the canvas; it adds no draw and no triangle. A first run of the keys and the controller, three at once and stopped at the bar when the sheet was widened, had the post's passes gone in the lift as lane 3f did and read lane 3f's whole frame to the triangle at the bay, the lobby, the outfitter, the concourse, your own eyes and the stall (20 · 98,865, 17 · 87,314, 14 · 46,996, 16 · 67,708, 15 · 25,832, 16 · 57,987). Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000.

## What the runs found

- A chip's `::after` is its hit area (`index.css`'s `button.chip::after`, drawn at 28 pixels and pressed at 36 or 44), and Haggle's pips were drawn in it, so they stood on the button's top edge. They are its `::before` now, put after the word (`order: 1`).
- The tablet's presses were 36 pixels: the rule making them 44 under a coarse pointer was outweighed by the rule sizing the presses. It names them as that rule does now, and they're 44.
- At 31rem the name's column was about 75 pixels, narrower than "Electronics", which ran into Sell; "Kalaxian crystals" and a grade's badge would have gone under it. The sheet is 34rem, about 125 pixels for the name, a long name going to two lines.
- The walk at Xerkvi Dock went straight at its job board through a stall's crates and stood against them for three minutes. A hand would step round them: the shared walker steps aside when it's no nearer in 4 seconds, one side then the other, each step longer (`scripts/lib/dock-walk.mjs`'s `STUCK`), and walks on. Nothing in the station changed.
- A first run from a second checkout of the repository, its `node_modules` linked to this one's, drew the stations bare: Vite serves nothing from outside its root, so the KTX2 transcoder and the fonts never came. Its numbers (11 calls at the stall) are not these, and were thrown away.

Not measured here: a phone (phones have the Classic site), a real chip's frame times and a real tablet's hands, and the Rick and Morty lettering's fit on every service's sign (`StallDialog.test.jsx` reads each family's look).
