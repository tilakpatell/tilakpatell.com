# Loaders and the kit's crate: what you trade carried to your ship

2026-12-11, `claude/serene-clarke-f0027p`, lane 4e of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-4.md), [the research](../../../research/2026-12-11-each-familys-goods-ships-and-hands.md)). Lane 4d2's runs, [`../counter/`](../counter/README.md), are the same walk before it.

## The pictures

| file | what it is | made by |
| --- | --- | --- |
| `loader-own.jpg`, `loader-rm.jpg`, `loader-sw.jpg` | a stall's three crates and a loader carrying five, in each station family's kit: the universe's own (coaxium), Rick and Morty's (Isotope 322), Star Wars' (death sticks) | `node scripts/loaders-shot.mjs <out.png> "family=<own,rm,sw>&good=<id>"`, the dev server up on 5188 |
| `crates-before-after.jpg` | the same stall's crates as the coded box with its 32-pixel face (left, `old=1`) and as the kit's braced crate (right) | the same, cropped |
| `stall-tablet.jpg` | at the stall on the tablet, the kit's crates before it in their goods' colours | `dock-check.mjs --input touch`, its `7d2-bought` |
| `loader-tablet.jpg` | the loader at the stall, the medicine bought on it, the side panel's Market back | its `7d3-loader` |
| `counter-row.jpg` | a row with a good aboard, four presses, under the name; a row of three beside it | the counter's own sheets (`universe.css`, `stall.css`, `market.css`) on its markup in Chromium at the tablet's width, after the fix below |
| `report-touch.json` | the run's frames, legs and errors | `dock-check.mjs --input touch` |

## The run

`node scripts/dock-check.mjs --ship cruiser --input touch --scale 0.5 --patience 3` at Dykry Dock (sector 0, 0, 3, the universe's own research station): a finger on a tablet held on its side (1180 × 820, drawn at half the pixels: a frame's draws and triangles don't change with it), at low, as the device picks. The walk is lane 4d2's, with the stall's leg now buying its first row (Haggle, then Buy, tapped), checking the hold one more, and, the counter shut and the stall faced again, waiting for a loader to set out from beside the ship and take the crate on at the stall. This container has two cores: a walk across the bay alone took four minutes, so every wait on the wall's clock was tripled (`--patience 3`, new here).

A keys run at high was started twice and didn't finish: once its browser was killed for memory while the build ran beside it, once its screenshot timed out at the bay, the page too busy drawing at high to answer within the 30 seconds Playwright allowed then (the screenshot's wait is under `--patience` since). The keys, the controller and Rick and Morty's and Star Wars' stations are left for a machine that draws faster.

## What a frame costs

The whole frame, beside lane 4d2's touch run, draw calls · triangles:

| step | 4d2, touch (low) | 4e, touch (low) |
| --- | ---: | ---: |
| the bay | 29 · 49,576 | 18 · 61,085 |
| the lift lobby | 28 · 84,175 | 17 · 96,031 |
| the outfitter open | 24 · 46,851 | 14 · 58,500 |
| the concourse | 26 · 60,388 | 15 · 72,220 |
| the job board open | 26 · 52,907 | 15 · 64,416 |
| a stall open | 25 · 53,239 | 13 · 64,714 |
| the good bought | — | 13 · 64,714 |
| the loader at the stall | — | 21 · 67,181 |
| the bar open | 24 · 52,016 | 13 · 63,509 |
| the workshop open | 25 · 46,725 | 14 · 46,730 |
| the menu | 24 · 55,686 | 13 · 55,675 |
| the lift going up | 25 · 197,364 | 14 · 197,353 |

`dock-check: ok`, no page error: the stall's Buy put one medicine in the hold (0 to 1 of 10, at 47 Sch less a counter's credit), and a loader set out for it and took it on at the stall.

The post's passes were in 4d2's tablet frames and not in these (the runtime's watchdog takes them when frames run long: 4d2's README, “What a frame costs”), so the calls fell; 4d2's scene alone was the lobby at 16 · 84,163, the outfitter 12 · 46,839 and the stall 13 · 53,227. What 4e adds:

- **The kit's crate**: about 11,500 triangles where the stalls' goods are drawn, and no call (the kit's crate is one part, as the box was one mesh): about twelve crates, each about 970 triangles where the box was 12. Since this run, the goods are drawn only while a room they stand in is in sight, so from the bay, rooms away, they cost nothing (`dockScene.js`; tested).
- **A loader in sight**: 8 calls and 2,467 triangles (its deck, bar, slab, strip, glow and crate), none while none is out or in a room you can't see.

Against half of low's row of `src/lib/budgets.js`, 175 calls and 400,000 triangles, the heaviest frame inside is the lobby, a tenth of the calls and a quarter of the triangles.

## What the runs found

- **The counter's presses over a good's name.** With a good aboard, a stall's row has four presses (Sell, Buy, Haggle, Dump one). On the tablet held on its side they ran over the good's name (`stall-tablet.jpg`'s first row): the counter set them to span the row, and `universe.css` keeps them on its first row. A row of more than three presses now puts them on a row of their own under the name (`stall.css`'s `:has`), and so does every row under 1,100 pixels wide, which had the same fault (`counter-row.jpg`).
- **The kit's small crate.** The stack's small crate is a corner-blocked sci-fi box that reads, tinted, as a cluster of cubes; the big braced one reads as a crate. It's each crate a part to itself in the kit's file, so the biggest part on the floor (`kitCrate.js`). The kit's sheet is dark painted metal, so a crate's own colour is lifted before its good tints it (`LIFT`).
- **Short of money said in credits.** The counter's prices are in the ship's money, its “Not enough credits.” wasn't: it's “Not enough Schmeckles.” in the cruiser now, and the deposit's and the fee's too.
- No page error in the run.
