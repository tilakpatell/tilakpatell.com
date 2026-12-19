# The first runs: sheets 1 to 5, 17 December 2026

The game UI lane’s first pictures of every screen outside a fight, made by `scripts/game-ui-shots.mjs` in the cloud container in **software GL** (SwiftShader): layout and behaviour, never looks or a frame’s time. Every time below is wall clock in software GL. The pictures, their plates and the contact sheets are on the branch `claude/game-ui-pictures`, under `pictures/game-ui-2026-12-17/`; the reports, with what was seen, are on the coordination issue (#3001: sheet 1, 7801235962 and 7801854082; sheet 2, 7801701593; sheet 3, 7802042161; sheets 4 and 5, 7802393027). The columns are the README’s.

## The commands

```
node scripts/game-ui-shots.mjs --serve --surfaces esc-menu --sizes 1920x1080 --out lab/game-ui-shots/run2
node scripts/game-ui-shots.mjs --serve --surfaces esc-menu --sizes 1920x1080 --only tab-settings,settings-,tab-help,help-,motion- --out lab/game-ui-shots/run9
node scripts/game-ui-shots.mjs --serve --surfaces esc-menu --sizes 1920x1080 --only map-,dress-,skin,galaxy- --out lab/game-ui-shots/run4
node scripts/game-ui-shots.mjs --serve --surfaces esc-menu --sizes 1920x1080 --only map- --out lab/game-ui-shots/run10
node scripts/game-ui-shots.mjs --serve --surfaces esc-menu --sizes 1180x820t,820x1180t --out lab/game-ui-shots/run13
node scripts/game-ui-shots.mjs --serve --surfaces notices --sizes 1920x1080 --out lab/game-ui-shots/run6
node scripts/game-ui-shots.mjs --serve --surfaces ways-in --sizes 1920x1080 --out lab/game-ui-shots/run12
node scripts/game-ui-shots.mjs --serve --surfaces flying --sizes 1920x1080 --out lab/game-ui-shots/run14
node scripts/game-ui-shots.mjs --serve --surfaces on-foot --sizes 1920x1080 --out lab/game-ui-shots/run15
node scripts/game-ui-shots.mjs --recount --out <each run>
```

Each run was counted again from its kept rows (`--recount`) once the count’s faults below were mended. Run 2’s Settings, Help, strips and Map tab are left out: its driver scrolled the menu’s own frame and picked a view button for a place; runs 9 and 10 shot them again.

## What the count got wrong, and what was mended

- A control was known by any class holding its word, so a tab’s inner word counted as a control: now by the class that ends in it.
- Contrast laid see-through boxes over black, and took a box only overlapping a run for its ground. It now lays the boxes before the run in the page’s order over the page’s own ground (black where a scene’s canvas covers the screen). Sheet 1’s 1.12 on the Esc cap and 1.97 on “Hold W” were the count’s. A value under 2 is still to be checked by eye: the Map tab’s drive names read 1.02 in the count and clearly in the picture, and an svg’s stroke (the loading chart’s grid) is counted as ink at 1.01.
- The census’s rows carry no `role`, hit area, parent, corner radius or border style, so `radii` and `borders` are dashes, nesting is by the boxes’ geometry and `small` may name a control whose padded press is wide enough (asked of the combat UI lane on #3001).

## Measured beside the pictures

- The Esc menu’s tabs, the first time each is opened in a page: Map said “Unrolling the chart…” for 4.5 to 7.1 s; Settings said “One moment…” for 0.8 to 2.4 s; the others had their body by the first look.
- Over the map in quiet flight, the guide showed 28.8 s after `?` and the palette 17.4 s after `Ctrl+K`, each press taken at once by its handler.
- The Settings tab as a whole: 148 controls, 41 under the 36 px floor at the desk; 150 and 13 under 44 px on a tablet.
- A controller’s Start opened the menu on its second press, in every run once a press was held long enough to be read (700 ms).
- Turning reduced motion on while the map was open sent the map back to its loading page, in every run that did it (four).

## The counts

#### sheet 1, run 2: esc-menu, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chip | 2.1% | 18 | 17 | 2 | 6 | 7 | 11 | 4 | 0 | 5 | 2 | 2 | – | – | 5.54 | 0 | 0.5% | 98.7% |
| open | 100.0% | 78 | 121 | 6 | 15 | 6 | 11 | 2 | 0 | 26 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-ship | 100.0% | 78 | 121 | 6 | 15 | 6 | 11 | 2 | 0 | 26 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-overview | 100.0% | 78 | 121 | 6 | 15 | 6 | 11 | 2 | 0 | 26 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-crew | 100.0% | 29 | 102 | 1 | 14 | 6 | 11 | 2 | 0 | 20 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-arms | 100.0% | 85 | 358 | 9 | 17 | 9 | 10.2 | 2 | 9 | 12 | 3 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-systems | 100.0% | 74 | 305 | 1 | 18 | 7 | 9.9 | 2 | 6 | 18 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-powers | 100.0% | 37 | 220 | 5 | 18 | 6 | 10.6 | 2 | 0 | 19 | 2 | 6 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-skills | 100.0% | 69 | 328 | 1 | 18 | 7 | 10.2 | 2 | 0 | 16 | 2 | 5 | – | – | 3.54 | 34 | 100.0% | 0.0% |
| ship-shipyard | 29.7% | 42 | 124 | 4 | 17 | 7 | 11 | 31 | 0 | 14 | 2 | 3 | – | – | 5.54 | 0 | 0.5% | 98.6% |
| tab-cargo | 100.0% | 21 | 188 | 1 | 15 | 6 | 11 | 2 | 0 | 8 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| cargo-empty | 100.0% | 21 | 188 | 1 | 15 | 6 | 11 | 2 | 0 | 8 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-map-loading | 100.0% | 12 | 58 | 1 | 11 | 6 | 11 | 2 | 0 | 4 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-map | 61.4% | 57 | 186 | 1 | 16 | 6 | 11 | 25 | 0 | 19 | 12 | 3 | – | – | 5.54 | 0 | 1.0% | 98.1% |
| tab-online | 100.0% | 17 | 218 | 1 | 16 | 6 | 11 | 2 | 0 | 6 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-settings | 100.0% | 49 | 407 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3.56 | 18 | 100.0% | 0.0% |
| tab-site | 100.0% | 24 | 114 | 2 | 14 | 6 | 11 | 2 | 0 | 16 | 3 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| key-i | 100.0% | 21 | 187 | 1 | 15 | 6 | 11 | 1 | 0 | 7 | 1 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| key-o | 100.0% | 49 | 407 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3.56 | 18 | 100.0% | 0.0% |
| key-m | 61.4% | 57 | 186 | 1 | 16 | 6 | 11 | 25 | 0 | 19 | 12 | 3 | – | – | 5.54 | 0 | 1.0% | 98.1% |
| key-h | 29.7% | 42 | 124 | 4 | 17 | 7 | 11 | 31 | 0 | 14 | 2 | 3 | – | – | 5.54 | 0 | 0.5% | 98.6% |
| key-c | 100.0% | 29 | 102 | 1 | 14 | 6 | 11 | 2 | 0 | 20 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| key-1 | 100.0% | 29 | 102 | 1 | 14 | 6 | 11 | 2 | 0 | 20 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| key-2 | 100.0% | 21 | 188 | 1 | 15 | 6 | 11 | 2 | 0 | 8 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| key-3 | 61.4% | 57 | 186 | 1 | 16 | 6 | 11 | 25 | 0 | 19 | 12 | 3 | – | – | 5.54 | 0 | 1.0% | 98.1% |
| key-4 | 100.0% | 17 | 218 | 1 | 16 | 6 | 11 | 2 | 0 | 6 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| key-5 | 100.0% | 49 | 407 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3.56 | 18 | 100.0% | 0.0% |
| key-6 | 100.0% | 79 | 1006 | 26 | 15 | 7 | 11 | 2 | 0 | 18 | 16 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| key-7 | 100.0% | 24 | 114 | 2 | 14 | 6 | 11 | 2 | 0 | 16 | 3 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |

Absent (sheet 1, run 2):

- tab-ship-loading (1920x1080, keys): its body was there by the first look after the press (11 ms, wall clock): nothing said it was coming
- tab-cargo-loading (1920x1080, keys): its body was there by the first look after the press (1628 ms, wall clock): nothing said it was coming
- cargo-full (1920x1080, keys): no dev hook puts cargo in the hold without flying to a rock and working it (scripts/cargo-check.mjs does, over minutes); left to the next run, which mines one
- cargo-order (1920x1080, keys): an order is taken at a station’s Market, which is the space stations lane’s (#3322); left to the next run
- tab-online-loading (1920x1080, keys): its body was there by the first look after the press (2155 ms, wall clock): nothing said it was coming
- tab-settings-loading (1920x1080, keys): it was gone by the time its picture was taken (the page no longer said it held)
- tab-site-loading (1920x1080, keys): its body was there by the first look after the press (1755 ms, wall clock): nothing said it was coming

Notes (sheet 1, run 2):

- tab map: its body said it was coming for 7059 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- tab settings: its body said it was coming for 2353 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- taken out of this run: map-picked (its click hit the Earth stations view, not a place), map-drive, map-course and the dresses (a driver since mended): shot again in run4

#### sheet 1, run 9: esc-menu, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| tab-settings | 100.0% | 49 | 407 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3 | 19 | 100.0% | 0.0% |
| settings-flying | 100.0% | 49 | 409 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3 | 19 | 100.0% | 0.0% |
| settings-difficulty | 100.0% | 50 | 418 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3 | 19 | 100.0% | 0.0% |
| settings-long-jumps | 100.0% | 50 | 418 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3 | 19 | 100.0% | 0.0% |
| settings-a-and-d | 100.0% | 69 | 393 | 1 | 13 | 6 | 11 | 2 | 0 | 52 | 14 | 5 | – | – | 1.02 | 23 | 100.0% | 0.0% |
| settings-throttle | 100.0% | 68 | 374 | 1 | 13 | 6 | 11 | 2 | 0 | 50 | 14 | 5 | – | – | 3 | 20 | 100.0% | 0.0% |
| settings-markers | 100.0% | 68 | 374 | 1 | 13 | 6 | 11 | 2 | 0 | 50 | 14 | 5 | – | – | 3 | 20 | 100.0% | 0.0% |
| settings-drag-up-and-down | 100.0% | 77 | 336 | 1 | 13 | 7 | 11 | 2 | 0 | 58 | 22 | 5 | – | – | 3 | 20 | 100.0% | 0.0% |
| settings-on-foot | 100.0% | 75 | 319 | 1 | 13 | 7 | 11 | 2 | 0 | 58 | 18 | 5 | – | – | 3 | 20 | 100.0% | 0.0% |
| settings-general | 100.0% | 69 | 321 | 1 | 13 | 8 | 11 | 2 | 0 | 53 | 10 | 5 | – | – | 1.02 | 19 | 100.0% | 0.0% |
| settings-graphics | 100.0% | 46 | 329 | 1 | 13 | 7 | 11 | 2 | 0 | 44 | 2 | 5 | – | – | 1.02 | 28 | 100.0% | 0.0% |
| settings-universe-graphics | 100.0% | 41 | 331 | 2 | 13 | 6 | 11 | 2 | 0 | 36 | 4 | 5 | – | – | 3 | 15 | 100.0% | 0.0% |
| settings-anti-aliasing | 100.0% | 34 | 255 | 2 | 13 | 6 | 11 | 2 | 0 | 24 | 4 | 5 | – | – | 3 | 13 | 100.0% | 0.0% |
| settings-shadows | 100.0% | 49 | 409 | 1 | 13 | 6 | 11 | 2 | 0 | 41 | 20 | 5 | – | – | 3 | 19 | 100.0% | 0.0% |
| settings-lighting | 100.0% | 70 | 393 | 1 | 13 | 6 | 11 | 2 | 0 | 52 | 14 | 5 | – | – | 1.02 | 23 | 100.0% | 0.0% |
| settings-post | 100.0% | 71 | 315 | 1 | 13 | 8 | 11 | 2 | 0 | 56 | 10 | 5 | – | – | 1.01 | 23 | 100.0% | 0.0% |
| settings-textures | 100.0% | 46 | 310 | 1 | 13 | 7 | 11 | 2 | 0 | 45 | 2 | 6 | – | – | 1.02 | 27 | 100.0% | 0.0% |
| settings-sound | 100.0% | 45 | 327 | 2 | 13 | 6 | 11 | 2 | 0 | 42 | 3 | 6 | – | – | 1.02 | 21 | 100.0% | 0.0% |
| settings-controls | 100.0% | 34 | 255 | 2 | 13 | 6 | 11 | 2 | 0 | 24 | 4 | 5 | – | – | 3 | 13 | 100.0% | 0.0% |
| settings-data | 100.0% | 34 | 255 | 2 | 13 | 6 | 11 | 2 | 0 | 24 | 4 | 5 | – | – | 3 | 13 | 100.0% | 0.0% |
| settings-about-this-device | 100.0% | 34 | 255 | 2 | 13 | 6 | 11 | 2 | 0 | 24 | 4 | 5 | – | – | 3 | 13 | 100.0% | 0.0% |
| tab-help | 100.0% | 79 | 1006 | 26 | 15 | 7 | 11 | 2 | 0 | 18 | 16 | 5 | – | – | 1.02 | 8 | 100.0% | 0.0% |
| help-open | 100.0% | 77 | 901 | 26 | 15 | 7 | 11 | 2 | 0 | 15 | 13 | 5 | – | – | 3.24 | 7 | 100.0% | 0.0% |

Absent (sheet 1, run 9):

- tab-settings-loading (1920x1080, keys): it was gone by the time its picture was taken (the page no longer said it held)
- tab-help-loading (1920x1080, keys): its body was there by the first look after the press (1371 ms, wall clock): nothing said it was coming

Notes (sheet 1, run 9):

- tab map: its body said it was coming for 4596 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- tab online: its body said it was coming for 1726 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- tab settings: its body said it was coming for 1770 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- the Settings tab as a whole: 148 controls in its body, 41 drawn under the 36 px floor (counted on the page, not by the census, which reads only what is on screen)
- motion reduced while the map was open: the map went back to its loading page (frames drawn before: 41)

#### sheet 1, run 4: esc-menu, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dress-xwing | 100.0% | 79 | 116 | 6 | 15 | 7 | 11 | 1 | 0 | 25 | 1 | 5 | – | – | 4.21 | 5 | 100.0% | 0.0% |
| dress-falcon | 100.0% | 85 | 118 | 6 | 15 | 6 | 11 | 1 | 0 | 32 | 1 | 5 | – | – | 2.73 | 21 | 100.0% | 0.0% |
| dress-cruiser | 100.0% | 85 | 116 | 6 | 15 | 7 | 11 | 1 | 0 | 32 | 1 | 5 | – | – | 3.19 | 7 | 100.0% | 0.0% |
| dress-rv | 100.0% | 85 | 119 | 6 | 16 | 7 | 11 | 1 | 0 | 32 | 1 | 5 | – | – | 5.01 | 0 | 100.0% | 0.0% |
| dress-destroyer | 100.0% | 78 | 116 | 6 | 15 | 5 | 11 | 1 | 0 | 25 | 1 | 5 | – | – | 4.68 | 0 | 100.0% | 0.0% |
| dress-house | 100.0% | 30 | 117 | 1 | 11 | 7 | 11 | 8 | 0 | 22 | 8 | 5 | – | – | 5.22 | 0 | 100.0% | 0.0% |
| skin | 100.0% | 78 | 115 | 6 | 14 | 5 | 11.2 | 0 | 0 | 24 | 0 | 5 | – | – | 3.7 | 6 | 100.0% | 0.0% |
| galaxy-open | 100.0% | 77 | 111 | 6 | 13 | 8 | 11.2 | 0 | 0 | 27 | 3 | 5 | – | – | 4.21 | 5 | 100.0% | 0.0% |

Notes (sheet 1, run 4):

- tab map: its body said it was coming for 5137 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- tab settings: its body said it was coming for 1412 ms after the press (wall clock, software GL; the first time the tab is opened in this page)

#### sheet 1, run 10: esc-menu, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| map-picked | 60.5% | 43 | 167 | 1 | 17 | 7 | 11 | 24 | 0 | 16 | 8 | 3 | – | – | 1.02 | 11 | 1.1% | 98.5% |
| map-drive | 60.5% | 42 | 170 | 1 | 17 | 7 | 11 | 24 | 0 | 15 | 8 | 3 | – | – | 1.02 | 11 | 1.1% | 98.5% |
| map-course | 2.3% | 18 | 20 | 2 | 6 | 7 | 11.2 | 5 | 1 | 3 | 1 | 2 | – | – | 2.87 | 2 | 0.6% | 98.0% |

Notes (sheet 1, run 10):

- tab map: its body said it was coming for 4774 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- the Map tab’s way to set a course for a pick is its button “Race to Sun”

#### sheet 1, run 13: esc-menu, 1180x820t, touch

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chip | 6.2% | 21 | 15 | 0 | 6 | 9 | 11.2 | 0 | 0 | 8 | 1 | 2 | – | – | 5.54 | 0 | 1.0% | 96.3% |
| open | 100.0% | 81 | 103 | 5 | 13 | 7 | 11.2 | 0 | 0 | 28 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-ship | 100.0% | 81 | 103 | 5 | 13 | 7 | 11.2 | 0 | 0 | 28 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-overview | 100.0% | 81 | 103 | 5 | 13 | 7 | 11.2 | 0 | 0 | 28 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-crew | 100.0% | 32 | 84 | 0 | 11 | 7 | 11.5 | 0 | 0 | 22 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-arms | 100.0% | 74 | 212 | 8 | 14 | 10 | 10.6 | 0 | 9 | 14 | 1 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-systems | 100.0% | 51 | 201 | 0 | 16 | 8 | 9.9 | 0 | 3 | 16 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-powers | 100.0% | 40 | 202 | 4 | 16 | 7 | 10.6 | 0 | 0 | 21 | 0 | 6 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ship-skills | 100.0% | 66 | 246 | 0 | 15 | 8 | 10.2 | 0 | 0 | 17 | 0 | 4 | – | – | 3.54 | 31 | 100.0% | 0.0% |
| ship-shipyard | 52.9% | 45 | 106 | 3 | 15 | 8 | 11.2 | 28 | 0 | 16 | 0 | 2 | – | – | 5.54 | 0 | 0.8% | 97.4% |
| tab-cargo | 100.0% | 24 | 170 | 0 | 13 | 7 | 11.5 | 0 | 0 | 10 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| cargo-empty | 100.0% | 24 | 170 | 0 | 13 | 7 | 11.5 | 0 | 0 | 10 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-map | 87.2% | 50 | 129 | 0 | 13 | 6 | 11.2 | 15 | 0 | 21 | 10 | 3 | – | – | 5.54 | 0 | 2.1% | 97.4% |
| map-picked | 87.0% | 41 | 126 | 0 | 14 | 7 | 11.2 | 15 | 0 | 19 | 5 | 3 | – | – | 5.54 | 0 | 2.2% | 97.0% |
| map-drive | 87.0% | 40 | 129 | 0 | 14 | 7 | 11.2 | 15 | 0 | 18 | 5 | 3 | – | – | 5.54 | 0 | 2.2% | 97.0% |
| map-course | 6.7% | 21 | 16 | 0 | 6 | 8 | 11.2 | 0 | 1 | 7 | 1 | 2 | – | – | 5.54 | 0 | 1.3% | 95.2% |
| tab-online | 100.0% | 20 | 200 | 0 | 13 | 7 | 11.5 | 0 | 0 | 8 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-settings | 100.0% | 32 | 277 | 0 | 11 | 7 | 11.5 | 0 | 0 | 22 | 0 | 4 | – | – | 3.56 | 12 | 100.0% | 0.0% |
| settings-flying | 100.0% | 32 | 280 | 0 | 11 | 7 | 11.5 | 0 | 0 | 22 | 0 | 4 | – | – | 3.56 | 12 | 100.0% | 0.0% |
| settings-difficulty | 100.0% | 32 | 303 | 0 | 11 | 7 | 11.5 | 0 | 0 | 22 | 0 | 4 | – | – | 3.56 | 12 | 100.0% | 0.0% |
| settings-long-jumps | 100.0% | 32 | 303 | 0 | 11 | 7 | 11.5 | 0 | 0 | 22 | 0 | 4 | – | – | 3.56 | 12 | 100.0% | 0.0% |
| settings-side-to-side | 100.0% | 51 | 257 | 0 | 11 | 7 | 11.5 | 0 | 0 | 38 | 1 | 4 | – | – | 3.56 | 17 | 100.0% | 0.0% |
| settings-throttle | 100.0% | 51 | 257 | 0 | 11 | 7 | 11.5 | 0 | 0 | 38 | 1 | 4 | – | – | 3.56 | 17 | 100.0% | 0.0% |
| settings-markers | 100.0% | 51 | 257 | 0 | 11 | 7 | 11.5 | 0 | 0 | 38 | 1 | 4 | – | – | 3.56 | 17 | 100.0% | 0.0% |
| settings-drag-up-and-down | 100.0% | 54 | 239 | 0 | 11 | 7 | 11.5 | 0 | 0 | 41 | 0 | 5 | – | – | 3.56 | 18 | 100.0% | 0.0% |
| settings-on-foot | 100.0% | 43 | 200 | 0 | 11 | 7 | 11.5 | 0 | 0 | 30 | 0 | 4 | – | – | 3.56 | 13 | 100.0% | 0.0% |
| settings-in-flight | 100.0% | 53 | 217 | 0 | 10 | 7 | 11.5 | 0 | 0 | 32 | 0 | 5 | – | – | 3.56 | 11 | 100.0% | 0.0% |
| settings-general | 100.0% | 65 | 209 | 0 | 10 | 8 | 11.5 | 0 | 0 | 46 | 8 | 4 | – | – | 3.56 | 14 | 100.0% | 0.0% |
| settings-graphics | 100.0% | 37 | 258 | 0 | 10 | 8 | 11.5 | 0 | 0 | 30 | 0 | 5 | – | – | 3.56 | 16 | 100.0% | 0.0% |
| settings-universe-graphics | 100.0% | 35 | 236 | 1 | 11 | 7 | 11.2 | 0 | 0 | 25 | 2 | 4 | – | – | 3.56 | 7 | 100.0% | 0.0% |
| settings-anti-aliasing | 100.0% | 37 | 226 | 1 | 11 | 7 | 11.2 | 0 | 0 | 27 | 2 | 4 | – | – | 3.56 | 10 | 100.0% | 0.0% |
| settings-shadows | 100.0% | 32 | 280 | 0 | 11 | 7 | 11.5 | 0 | 0 | 22 | 0 | 4 | – | – | 3.56 | 12 | 100.0% | 0.0% |
| settings-lighting | 100.0% | 49 | 269 | 0 | 11 | 7 | 11.5 | 0 | 0 | 37 | 1 | 4 | – | – | 3.56 | 17 | 100.0% | 0.0% |
| settings-post | 100.0% | 61 | 219 | 0 | 10 | 8 | 11.5 | 0 | 0 | 41 | 8 | 5 | – | – | 3.56 | 12 | 100.0% | 0.0% |
| settings-textures | 100.0% | 39 | 237 | 0 | 10 | 8 | 11.5 | 0 | 0 | 32 | 0 | 4 | – | – | 3.56 | 17 | 100.0% | 0.0% |
| settings-sound | 100.0% | 35 | 222 | 0 | 10 | 7 | 11.5 | 0 | 0 | 28 | 0 | 4 | – | – | 3.56 | 14 | 100.0% | 0.0% |
| settings-controls | 100.0% | 39 | 245 | 1 | 11 | 7 | 11.2 | 0 | 0 | 29 | 2 | 5 | – | – | 3.56 | 11 | 100.0% | 0.0% |
| settings-data | 100.0% | 37 | 226 | 1 | 11 | 7 | 11.2 | 0 | 0 | 27 | 2 | 4 | – | – | 3.56 | 10 | 100.0% | 0.0% |
| settings-about-this-device | 100.0% | 37 | 226 | 1 | 11 | 7 | 11.2 | 0 | 0 | 27 | 2 | 4 | – | – | 3.56 | 10 | 100.0% | 0.0% |
| tab-help | 100.0% | 62 | 616 | 19 | 12 | 8 | 11.5 | 0 | 0 | 16 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| help-open | 100.0% | 59 | 515 | 19 | 12 | 8 | 11.5 | 0 | 0 | 13 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| tab-site | 100.0% | 27 | 96 | 1 | 12 | 7 | 11.2 | 0 | 0 | 18 | 0 | 4 | – | – | 3.84 | 6 | 100.0% | 0.0% |

#### sheet 1, run 13: esc-menu, 820x1180t, touch

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chip | 6.2% | 21 | 17 | 0 | 6 | 9 | 11.2 | 0 | 0 | 8 | 1 | 2 | – | – | 5.54 | 0 | 1.0% | 96.3% |
| open | 100.0% | 79 | 82 | 5 | 12 | 7 | 11.2 | 0 | 0 | 27 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| tab-ship | 100.0% | 79 | 82 | 5 | 12 | 7 | 11.2 | 0 | 0 | 27 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| ship-overview | 100.0% | 79 | 82 | 5 | 12 | 7 | 11.2 | 0 | 0 | 27 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| ship-crew | 100.0% | 32 | 77 | 0 | 11 | 7 | 11.5 | 0 | 0 | 22 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| ship-arms | 100.0% | 72 | 202 | 8 | 12 | 10 | 10.6 | 0 | 9 | 14 | 1 | 5 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| ship-systems | 100.0% | 73 | 256 | 0 | 15 | 8 | 9.9 | 0 | 6 | 18 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| ship-powers | 100.0% | 40 | 195 | 4 | 16 | 7 | 10.6 | 0 | 0 | 21 | 0 | 6 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| ship-skills | 100.0% | 59 | 197 | 0 | 16 | 8 | 10.2 | 0 | 0 | 17 | 0 | 4 | – | – | 3.54 | 15 | 100.0% | 0.0% |
| ship-shipyard | 100.0% | 44 | 78 | 0 | 14 | 8 | 11.2 | 0 | 0 | 16 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| tab-cargo | 100.0% | 24 | 163 | 0 | 12 | 7 | 11.8 | 0 | 0 | 10 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| cargo-empty | 100.0% | 24 | 163 | 0 | 12 | 7 | 11.8 | 0 | 0 | 10 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| tab-map | 100.0% | 45 | 100 | 0 | 10 | 7 | 12 | 0 | 0 | 18 | 5 | 5 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| map-picked | 100.0% | 47 | 121 | 0 | 14 | 8 | 11.2 | 0 | 0 | 21 | 5 | 5 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| map-drive | 100.0% | 46 | 124 | 0 | 14 | 8 | 11.2 | 0 | 0 | 20 | 5 | 5 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| map-course | 6.7% | 21 | 16 | 0 | 6 | 8 | 11.2 | 0 | 1 | 7 | 1 | 2 | – | – | 5.54 | 0 | 1.3% | 95.3% |
| tab-online | 100.0% | 20 | 193 | 0 | 13 | 7 | 11.8 | 0 | 0 | 8 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| tab-settings | 100.0% | 23 | 157 | 0 | 8 | 7 | 12 | 0 | 0 | 12 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-flying | 100.0% | 23 | 164 | 0 | 8 | 7 | 12 | 0 | 0 | 12 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-difficulty | 100.0% | 23 | 167 | 0 | 8 | 7 | 12 | 0 | 0 | 12 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-long-jumps | 100.0% | 23 | 177 | 0 | 8 | 7 | 12 | 0 | 0 | 12 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-side-to-side | 100.0% | 39 | 160 | 0 | 9 | 7 | 12 | 0 | 0 | 23 | 1 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-throttle | 100.0% | 41 | 162 | 0 | 9 | 7 | 12 | 0 | 0 | 26 | 1 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-markers | 100.0% | 47 | 186 | 0 | 9 | 7 | 12 | 0 | 0 | 32 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-drag-up-and-down | 100.0% | 50 | 180 | 0 | 9 | 7 | 12 | 0 | 0 | 29 | 0 | 5 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-on-foot | 100.0% | 54 | 163 | 0 | 9 | 8 | 12 | 0 | 0 | 34 | 8 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-in-flight | 100.0% | 52 | 189 | 0 | 9 | 8 | 12 | 0 | 0 | 32 | 8 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-general | 100.0% | 55 | 191 | 0 | 9 | 9 | 12 | 0 | 0 | 35 | 8 | 5 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| settings-graphics | 100.0% | 34 | 220 | 0 | 9 | 8 | 12 | 0 | 0 | 30 | 0 | 4 | – | – | 3.56 | 4 | 100.0% | 0.0% |
| settings-universe-graphics | 100.0% | 32 | 191 | 0 | 9 | 7 | 12 | 0 | 0 | 26 | 0 | 4 | – | – | 3.56 | 4 | 100.0% | 0.0% |
| settings-anti-aliasing | 100.0% | 32 | 195 | 0 | 9 | 7 | 12 | 0 | 0 | 27 | 0 | 4 | – | – | 3.56 | 10 | 100.0% | 0.0% |
| settings-shadows | 100.0% | 33 | 202 | 0 | 9 | 7 | 12 | 0 | 0 | 31 | 0 | 4 | – | – | 3.56 | 16 | 100.0% | 0.0% |
| settings-lighting | 100.0% | 34 | 157 | 0 | 9 | 7 | 12 | 0 | 0 | 27 | 0 | 4 | – | – | 3.56 | 13 | 100.0% | 0.0% |
| settings-post | 100.0% | 36 | 145 | 0 | 9 | 7 | 12 | 0 | 0 | 28 | 0 | 4 | – | – | 3.56 | 12 | 100.0% | 0.0% |
| settings-textures | 100.0% | 30 | 129 | 1 | 10 | 7 | 11.2 | 0 | 0 | 21 | 1 | 4 | – | – | 3.56 | 8 | 100.0% | 0.0% |
| settings-sound | 100.0% | 29 | 145 | 1 | 10 | 7 | 11.2 | 0 | 0 | 18 | 2 | 4 | – | – | 3.56 | 4 | 100.0% | 0.0% |
| settings-controls | 100.0% | 27 | 166 | 1 | 10 | 7 | 11.2 | 0 | 0 | 12 | 2 | 4 | – | – | 3.56 | 1 | 100.0% | 0.0% |
| settings-data | 100.0% | 27 | 166 | 1 | 10 | 7 | 11.2 | 0 | 0 | 12 | 2 | 4 | – | – | 3.56 | 1 | 100.0% | 0.0% |
| settings-about-this-device | 100.0% | 27 | 166 | 1 | 10 | 7 | 11.2 | 0 | 0 | 12 | 2 | 4 | – | – | 3.56 | 1 | 100.0% | 0.0% |
| tab-help | 100.0% | 30 | 829 | 0 | 10 | 7 | 11.8 | 0 | 0 | 21 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| help-open | 100.0% | 28 | 752 | 0 | 10 | 7 | 11.8 | 0 | 0 | 19 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |
| tab-site | 100.0% | 27 | 89 | 1 | 11 | 7 | 11.2 | 0 | 0 | 18 | 0 | 4 | – | – | 5.54 | 0 | 100.0% | 0.0% |

Absent (sheet 1, run 13):

- tab-ship-loading (1180x820t, touch): its body was there by the first look after the press (10 ms, wall clock): nothing said it was coming
- tab-cargo-loading (1180x820t, touch): its body was there by the first look after the press (791 ms, wall clock): nothing said it was coming
- cargo-full (1180x820t, touch): no dev hook puts cargo in the hold without flying to a rock and working it (scripts/cargo-check.mjs does, over minutes); left to the next run, which mines one
- cargo-order (1180x820t, touch): an order is taken at a station’s Market, which is the space stations lane’s (#3322); left to the next run
- tab-map-loading (1180x820t, touch): it was gone by the time its picture was taken (the page no longer said it held)
- tab-online-loading (1180x820t, touch): it was gone by the time its picture was taken (the page no longer said it held)
- tab-settings-loading (1180x820t, touch): it was gone by the time its picture was taken (the page no longer said it held)
- tab-help-loading (1180x820t, touch): its body was there by the first look after the press (859 ms, wall clock): nothing said it was coming
- tab-site-loading (1180x820t, touch): its body was there by the first look after the press (531 ms, wall clock): nothing said it was coming
- tab-ship-loading (820x1180t, touch): its body was there by the first look after the press (6 ms, wall clock): nothing said it was coming
- tab-cargo-loading (820x1180t, touch): its body was there by the first look after the press (856 ms, wall clock): nothing said it was coming
- cargo-full (820x1180t, touch): no dev hook puts cargo in the hold without flying to a rock and working it (scripts/cargo-check.mjs does, over minutes); left to the next run, which mines one
- cargo-order (820x1180t, touch): an order is taken at a station’s Market, which is the space stations lane’s (#3322); left to the next run
- tab-map-loading (820x1180t, touch): it was gone by the time its picture was taken (the page no longer said it held)
- tab-online-loading (820x1180t, touch): its body was there by the first look after the press (731 ms, wall clock): nothing said it was coming
- tab-settings-loading (820x1180t, touch): it was gone by the time its picture was taken (the page no longer said it held)
- tab-help-loading (820x1180t, touch): its body was there by the first look after the press (629 ms, wall clock): nothing said it was coming
- tab-site-loading (820x1180t, touch): its body was there by the first look after the press (663 ms, wall clock): nothing said it was coming

Notes (sheet 1, run 13):

- tab map: its body said it was coming for 3995 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- the Map tab’s way to set a course for a pick is its button “Race to Sun”
- tab online: its body said it was coming for 767 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- tab settings: its body said it was coming for 735 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- the Settings tab as a whole: 150 controls in its body, 13 drawn under the 44 px floor (counted on the page, not by the census, which reads only what is on screen)
- tab map: its body said it was coming for 5063 ms after the press (wall clock, software GL; the first time the tab is opened in this page)
- tab settings: its body said it was coming for 764 ms after the press (wall clock, software GL; the first time the tab is opened in this page)

#### sheet 2, run 6: notices, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| guide-map-on-this-page | 24.3% | 71 | 241 | 26 | 9 | 11 | 11.2 | 3 | 0 | 11 | 7 | 4 | – | – | 5.54 | 0 | 0.6% | 96.7% |
| guide-map-the-site | 24.3% | 52 | 327 | 19 | 11 | 11 | 11.2 | 3 | 0 | 38 | 30 | 4 | – | – | 5.54 | 0 | 0.6% | 96.0% |
| guide-map-the-checklist | 24.3% | 52 | 276 | 4 | 10 | 11 | 11.2 | 3 | 0 | 20 | 7 | 4 | – | – | 5.54 | 0 | 0.6% | 95.7% |
| palette-map-empty | 100.0% | 27 | 151 | 6 | 7 | 10 | 11.2 | 3 | 0 | 5 | 2 | 3 | – | – | 5.54 | 0 | 1.3% | 97.2% |
| palette-map-query | 100.0% | 27 | 142 | 6 | 7 | 10 | 11.2 | 3 | 0 | 5 | 2 | 3 | – | – | 5.54 | 0 | 1.3% | 97.2% |
| settings-home-general | 100.0% | 79 | 242 | 0 | 9 | 7 | 13.8 | 7 | 2 | 48 | 10 | 3 | – | – | 6.18 | 0 | 45.1% | 43.8% |
| settings-home-graphics | 100.0% | 65 | 326 | 0 | 9 | 6 | 13.8 | 7 | 2 | 46 | 2 | 4 | – | – | 2.38 | 9 | 45.1% | 43.3% |
| settings-home-picture | 100.0% | 70 | 386 | 2 | 10 | 6 | 11.9 | 7 | 2 | 50 | 4 | 4 | – | – | 2.38 | 9 | 45.1% | 43.2% |
| settings-home-sound | 100.0% | 73 | 393 | 2 | 10 | 6 | 11.9 | 7 | 2 | 56 | 5 | 4 | – | – | 2.38 | 12 | 45.1% | 43.8% |
| settings-home-controls | 100.0% | 74 | 436 | 2 | 10 | 6 | 11.9 | 7 | 2 | 55 | 5 | 4 | – | – | 2.38 | 17 | 45.1% | 43.7% |
| settings-home-data | 100.0% | 72 | 430 | 2 | 10 | 6 | 11.9 | 7 | 2 | 52 | 5 | 4 | – | – | 2.38 | 17 | 45.1% | 43.6% |
| settings-home-device | 100.0% | 72 | 430 | 2 | 10 | 6 | 11.9 | 7 | 2 | 52 | 5 | 4 | – | – | 2.38 | 17 | 45.1% | 43.6% |
| guide-classic-on-this-page | 68.2% | 66 | 224 | 11 | 12 | 6 | 12.2 | 7 | 2 | 21 | 8 | 4 | – | – | 6.18 | 0 | 45.1% | 40.3% |
| guide-classic-the-site | 69.5% | 74 | 402 | 17 | 11 | 6 | 12.2 | 7 | 2 | 48 | 31 | 4 | – | – | 5.05 | 0 | 45.1% | 40.3% |
| guide-classic-the-checklist | 69.5% | 72 | 350 | 2 | 11 | 7 | 12.2 | 7 | 2 | 29 | 8 | 4 | – | – | 6.18 | 0 | 45.1% | 40.2% |
| palette-classic-empty | 100.0% | 48 | 218 | 4 | 11 | 6 | 12.2 | 7 | 2 | 15 | 3 | 3 | – | – | 3.71 | 6 | 45.1% | 50.2% |
| palette-classic-query | 100.0% | 48 | 211 | 4 | 11 | 6 | 12.2 | 7 | 2 | 15 | 3 | 3 | – | – | 3.71 | 5 | 45.1% | 50.2% |
| settings-palette | 100.0% | 79 | 242 | 0 | 9 | 7 | 13.8 | 7 | 2 | 48 | 10 | 3 | – | – | 6.18 | 0 | 45.1% | 43.7% |
| toast-achievement | 58.9% | 43 | 99 | 0 | 9 | 6 | 13.8 | 7 | 3 | 14 | 2 | 3 | – | – | 6.18 | 0 | 45.1% | 49.8% |
| guide-world-on-this-page | 23.9% | 64 | 183 | 33 | 6 | 8 | 11.5 | 0 | 0 | 10 | 7 | 4 | – | – | 6.18 | 0 | 22.1% | 77.4% |
| guide-world-the-site | 23.9% | 38 | 315 | 17 | 8 | 9 | 11.5 | 0 | 0 | 37 | 30 | 4 | – | – | 5.05 | 0 | 22.1% | 77.4% |
| guide-world-the-checklist | 25.8% | 29 | 219 | 2 | 9 | 9 | 11.5 | 0 | 0 | 16 | 7 | 4 | – | – | 4.84 | 0 | 22.1% | 75.2% |
| palette-world-empty | 100.0% | 14 | 164 | 4 | 5 | 8 | 11.5 | 0 | 0 | 4 | 2 | 3 | – | – | 4.84 | 0 | 17.8% | 79.7% |
| palette-world-query | 100.0% | 13 | 130 | 4 | 3 | 7 | 11.5 | 0 | 0 | 4 | 2 | 3 | – | – | 6.18 | 0 | 17.8% | 81.5% |

Absent (sheet 2, run 6):

- flight-settings (1920x1080, keys): no .flight-settings drawn on the map in quiet flight (the menu’s Settings tab has taken its place: UniverseMap.jsx and GalaxyView.jsx still import it)
- guide-foot-site (1920x1080, keys): on foot was not reached by __universeDebug.startFoot() (false)
- guide-foot-page (1920x1080, keys): on foot was not reached by __universeDebug.startFoot() (false)
- guide-foot-checklist (1920x1080, keys): on foot was not reached by __universeDebug.startFoot() (false)
- toast-action (1920x1080, keys): a toast with an action is the graphics note (WorldGate.jsx), told on a device the world gate judges slow; software GL here is judged so only behind tp-gl-anyway, which the run sets: left to sheet 3’s gate run

Notes (sheet 2, run 6):

- on the map in quiet flight, ? opened the guide after 28765 ms: the window saw [{"phase":"first","key":"Shift","ctrl":false,"prevented":false,"target":"body"},{"phase":"last","key":"Shift","ctrl":false,"prevented":true,"target":"body"},{"phase":"first","key":"?
- on the map in quiet flight, Ctrl+K opened the palette after 17398 ms (wall clock, software GL): the window saw [{"phase":"first","key":"Control","ctrl":true,"prevented":false,"target":"body"},{"phase":"last","key":"Control","ctrl":true,"prevented":false,"targe

#### sheet 3, run 12: ways-in, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| launch-welcome | 100.0% | 11 | 123 | 0 | 8 | 7 | 12 | 0 | 1 | 18 | 8 | 4 | – | – | 4.49 | 3 | 100.0% | 0.0% |
| launch-tour-1 | 100.0% | 41 | 110 | 9 | 18 | 9 | 10.6 | 0 | 6 | 6 | 3 | 5 | – | – | 1.01 | 4 | 100.0% | 0.0% |
| loading-early | 100.0% | 32 | 65 | 9 | 13 | 6 | 10.6 | 0 | 7 | 3 | 1 | 5 | – | – | 1.01 | 2 | 100.0% | 0.0% |
| loading-middle | 100.0% | 47 | 95 | 9 | 13 | 9 | 10.6 | 0 | 8 | 3 | 1 | 6 | – | – | 1.01 | 3 | 100.0% | 0.0% |
| loading-late | 100.0% | 57 | 110 | 9 | 13 | 12 | 10.6 | 0 | 4 | 3 | 1 | 5 | – | – | 1.01 | 8 | 100.0% | 0.0% |
| start-choice | 100.0% | 32 | 105 | 8 | 13 | 12 | 10.6 | 0 | 5 | 2 | 0 | 5 | – | – | 1.01 | 2 | 100.0% | 0.0% |
| gate-card | 100.0% | 8 | 43 | 0 | 4 | 6 | 12 | 0 | 0 | 3 | 0 | 3 | – | – | 6.23 | 0 | 100.0% | 0.0% |
| world-veil | 100.0% | 8 | 43 | 0 | 4 | 6 | 12 | 0 | 0 | 3 | 0 | 3 | – | – | 6.23 | 0 | 100.0% | 0.0% |
| view-way-universe | 100.0% | 40 | 91 | 0 | 9 | 6 | 13.8 | 7 | 3 | 14 | 2 | 4 | – | – | 6.18 | 0 | 100.0% | 0.0% |
| phone-390x844-universe | 20.1% | 26 | 128 | 0 | 7 | 7 | 13 | 5 | 2 | 13 | 4 | 4 | – | – | 6.18 | 0 | 14.2% | 82.5% |
| phone-390x844-hogwarts | 20.1% | 26 | 127 | 0 | 7 | 7 | 13 | 5 | 2 | 13 | 4 | 4 | – | – | 6.18 | 0 | 14.2% | 82.5% |
| phone-844x390-universe | 36.4% | 21 | 103 | 0 | 7 | 7 | 13 | 3 | 2 | 12 | 4 | 3 | – | – | 6.18 | 0 | 30.8% | 67.8% |
| phone-844x390-hogwarts | 36.4% | 21 | 102 | 0 | 7 | 7 | 13 | 3 | 2 | 12 | 4 | 3 | – | – | 6.18 | 0 | 30.8% | 67.8% |

Absent (sheet 3, run 12):

- launch-… (1920x1080, keys): this part stopped: page.screenshot: Timeout 180000ms exceeded.
- gate-pill (1920x1080, keys): no world gate pill ({"card":true,"pill":false,"veil":true,"unfit":false})
- gate-unfit (1920x1080, keys): the unfit card is for a device that cannot draw the world; software GL with tp-gl-anyway set is let through, so it is not shown here
- view-way-classic (1920x1080, keys): the view switch to classic showed no veil within 30 s (the switch’s buttons: ["UniverseUniverse · the Home station\\","Classic site"])
- jump-cover (1920x1080, keys): a crew’s jump (src/components/jumps/) is shot by the ships, animations and effects lane’s checks; reached here only from the launch’s cockpit, which software GL draws as the launch’s still (next run, with its dev hook wi
- portal-cover (1920x1080, keys): as the jump’s cover: next run
- cutscene (1920x1080, keys): a world’s entry film (scripts/cutscene-check.mjs’s way in) is not yet driven by this runner: next run

#### sheet 4, run 14: flying, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| rest | 2.1% | 18 | 17 | 2 | 6 | 7 | 11 | 4 | 0 | 5 | 2 | 2 | – | – | 5.54 | 0 | 0.5% | 98.7% |
| prompt-jump-align | 2.5% | 17 | 23 | 2 | 7 | 7 | 11 | 6 | 0 | 4 | 2 | 2 | – | – | 7.19 | 0 | 0.6% | 98.2% |
| prompt-jump-launch | 2.0% | 16 | 15 | 2 | 6 | 7 | 11 | 6 | 0 | 4 | 2 | 2 | – | – | 7.19 | 0 | 0.6% | 98.6% |
| prompt-jump-spool | 2.2% | 17 | 17 | 2 | 5 | 7 | 11.2 | 3 | 0 | 4 | 1 | 2 | – | – | 7.19 | 0 | 0.6% | 98.5% |
| prompt-jump-arrived | 2.0% | 13 | 15 | 2 | 5 | 6 | 11.2 | 3 | 0 | 4 | 1 | 2 | – | – | 5.54 | 0 | 0.5% | 98.7% |

Absent (sheet 4, run 14):

- prompt-land (1920x1080, keys): no Earth in __universeDebug.planets
- prompt-first-visit (1920x1080, keys): with tp-tour unset, nothing of a tour, a brief or a first flight was drawn within 3 s of the map

Notes (sheet 4, run 14):

- the jump’s phases seen, in order (each shot as it was first seen; a phase shorter than a picture is missed): align, launch, spool

#### sheet 5, run 15: on-foot, 1920x1080, keys

| state | cover | panels | words | caps | sizes | colours | min px | bare | anim | controls | small | nest | radii | borders | contrast | <4.5 | sheet | shows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| foot-hint | 5.1% | 25 | 47 | 9 | 9 | 8 | 11.2 | 0 | 0 | 4 | 2 | 3 | – | – | 6.45 | 0 | 1.2% | 96.5% |
| foot-gestures | 2.9% | 19 | 37 | 9 | 7 | 6 | 11.2 | 0 | 0 | 4 | 2 | 3 | – | – | 6.45 | 0 | 1.2% | 97.2% |
| ground-menu-ship | 100.0% | 91 | 145 | 14 | 15 | 8 | 11.2 | 0 | 0 | 26 | 1 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ground-menu-cargo | 100.0% | 19 | 115 | 1 | 14 | 6 | 11.2 | 0 | 0 | 4 | 1 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ground-menu-map | 61.9% | 60 | 191 | 1 | 16 | 7 | 11.2 | 23 | 0 | 18 | 11 | 3 | – | – | 8.15 | 0 | 1.0% | 97.3% |
| ground-menu-online | 100.0% | 21 | 222 | 1 | 16 | 6 | 11.2 | 0 | 0 | 6 | 1 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ground-menu-settings | 100.0% | 53 | 411 | 1 | 12 | 6 | 11.2 | 0 | 0 | 41 | 19 | 5 | – | – | 3.56 | 18 | 100.0% | 0.0% |
| ground-menu-help | 100.0% | 83 | 1010 | 26 | 14 | 7 | 11.2 | 0 | 0 | 18 | 15 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |
| ground-menu-site | 100.0% | 28 | 118 | 2 | 14 | 6 | 11.2 | 0 | 0 | 16 | 2 | 5 | – | – | 3.84 | 6 | 100.0% | 0.0% |

Notes (sheet 5, run 15):

- shot a state the plan does not name: foot-gestures
- Esc on foot below decks opened a menu with the tabs Ship, Cargo, Map, Online, Settings, Help, Site, , , , , , , 
- taken out: seven ground-menu-null pictures, the Ship tab’s own inner tabs walked by mistake (no aria-label); each repeated the Site tab

