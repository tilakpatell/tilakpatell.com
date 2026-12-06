# Tatooine and Hoth on the ground: the audit’s evidence

One of nine lanes that audited the Star Wars worlds you can land on (2026-12-06): `/galaxy/tatooine/surface` and `/galaxy/hoth/surface`, their districts and zones. Both are drawn from the 2017 game’s levels (`level: 'tatooine'`, `level: 'hoth'`), so most of what was wrong was the site’s own rows laid over ground the game had since replaced. The pictures are not committed; the commands below take them again.

## How it was looked at

Headless Chromium on a software GL (SwiftShader), the dev server with `VITE_ASSET_BASE=https://assets.tilakpatell.com`, so both worlds’ level packs came from the public bucket (they do load from the cloud now). Frame times there mean nothing; the counts and the positions do.

- **The level off the page.** Each pack’s instance records (`cells/*.bin`, `src/lib/level/instances.js`) and its 16-bit height map (`terrain/near.png`) were read in Node, and every row of the site (things, people, paths, rides, doors, quest spots and spawns) was tested against them: the ground’s height and slope under it, and each of the game’s pieces whose box it stands in. Tatooine’s main map is 16,631 pieces, Hoth’s 5,814. This is where most of the findings came from: a page under a software GL takes 15 to 30 minutes to bring a level up.
- **In the page.** `scripts/surface-shot.mjs` for the views; and through the dev hooks (`__surfaceScene`, `__surfaceDo`), every placed thing’s box against the drawn ground under it, and every quest played a step at a time: stood where each step wants you, E pressed where it wants a press, the prompt read back, a shoot step’s enemies read where they stand.

## What was found, and what was done

### Tatooine

| | Found | Done |
|---|---|---|
| Beggar’s Canyon | The game’s height map is level sand from the town’s edge to the arena’s (0 m ± 1). The canyon’s pits cut down to a floor of 6 m, through a mesa the level no longer has, so they cut nothing: the canyon run, the womp rats and the Stone Needle were on open ground. | The mesa is the site’s (four flats lifted 19 to 25 m, run together), the canyon cut through it to the sand, a mouth clear of its foot. `desert.test.js` holds the floor, the rims and the run. |
| The krayt’s call | “Get up on the ridge over the Tusken camp”: no ridge. | A rise of the site’s, 6.5 m, 60 m east of the tents. |
| Docking Bay 94 | The quest’s bay was a market stall beside a house in the street by the cantina; its five stormtroopers spawned inside the cantina’s wall. The game’s own bay (62 m across, sunk 8.6 m, a ship on its pad) is 250 m west. | The quest goes to the game’s bay: down its south stairs to the floor inside the gate, the troopers in at the north gate. |
| The krayt dragon’s bones | The model is a skeleton hung diving: skull on the sand, tail 13 m in the air. | Tipped 0.38 rad till the spine lies along the sand, and sunk. |
| The escape pod | Stood on its end, on its feet. | On its side, its nose under the sand. |
| Tosche Station | Its middle was the docking bay prop at 0.55 scale: a bare drum on a slab. | A block and a hut of the town’s own kind (`mosblock`, `moshut`), models the site already had. |
| Jabba’s gate | A flat pink slab, 20 by 22 m, stood against the palace model. | The keep’s stone colour, 17 m. |
| The game’s clutter | The cantina’s way out stood you in the game’s rubbish heap; two spots at a stall were inside its grills; a ronto stood in a gas flask. | Moved clear, each checked against the pieces. |
| Districts | `jabba-inside` kept the main map’s ships flying over and the Star Destroyer in its sky, under a floor. | It names neither. |

Looked at and left as they are: the Lars homestead (its courtyard is 6 m deep to the feet but draws as a dimple at mid, where the ground’s cells are 6.7 m: the engine’s), the sandcrawler (it reads as hovering only because of the line across the ground, below), Ben’s hut, the Sarlacc and the skiff over it, the Tusken camp, the palace, the game’s Mos Eisley.

### Hoth

| | Found | Done |
|---|---|---|
| The districts | `base` and `outpost` named no rows of their own, so `withDistrict` gave each every place, thing, person, ride, quest, flat and pit of the main map, in its own frame: the transport, seven walkers and Vader in the halls; the shelter inside the outpost’s ion cannon. | Each names its own (a rule in `ice.test.js` and `desert.test.js`), the outpost its own ground, and each has a few people of its own. |
| The landing | The pad (26 m and a 22 m skirt, levelled to 0) laid up to 10 m of snow over the trench that leaves the hangar’s mouth, and 2 to 3 m over the mouth’s floor. | A pad as wide as the knoll (9 m, a 6 m skirt; `land.edge`, three lines in `sites/index.js`). What stood on the old pad stands on the game’s ground round the knoll. |
| A second ion cannon | The site’s 40 m sphere stood in the middle of the game’s trenches, 475 m from the game’s own cannon on the glacier. | The place is the game’s cannon; the site keeps its shot (from 22 m up the game’s sphere) and its control, at the foot of the hill. |
| A second generator | The site’s stood beside the game’s trenches; the game’s own (a ruin) is 380 m east. | The place is the ruin, and its words say so. |
| A second trench line | Four built trenches, three turrets and crates at the edge of the game’s 400 trench pieces, two of them in rock. | The place is where the game’s trenches knot together; the five troopers of the line each stand on one of its floorboards. |
| Echo Base | The place marked a spot in the trenches with nothing at it (its things are all the flight’s). | The place is the hangar’s west mouth. |
| The way into the halls | Its door was 4.5 m inside the rock beside the mouth: no prompt could be had. | At the game’s side door, where its ramp goes down. |
| The transport | Its pad levelled a 160 m circle of the game’s snow walls (some sixty pieces) by up to 20 m. | A place of its own, The first transport, on the plain 290 m east of the base, the flattest 90 m on the map (2 to 3 m of rise across it). |
| The fallen walker, Vader | On a rock slope, the walker’s box 9 m into it. | On the plain further east, levelled. |
| People at the mouth | Spread 8 to 9 m round a 20 by 16 m floor under a 14 m cliff, so some stood on the cliff. | Spread inside the floor. |
| The patrol’s markers | Three of five on cliffs or the hangar’s roof; the quest’s first one in a rock wall. | Ten markers along ground a tauntaun can take (no rise over 35°), out to the cave and up over the glacier to the shelter. |
| The walkers | Their beat climbed the rock ridges either side of the valley. | On the valley’s floor. |

The flight’s planet (`/fly/hoth`) and a withheld mission read the same rows, and their tests said what the first re-siting cost: the flight’s Echo Base lost its generator, the transport and its cargo (each now past the level ground the flight gives the base), its cannon lost the console, and its share of dropped things went from under 3 % to 14.6 % against a rule of 10 %. So what the flight builds is kept where it stood from the base’s middle, as rows marked `game` (which the surface leaves to the level) on ground levelled for the flight alone, and the surface’s own pad is a ninth place, The first transport, so nothing on it is taken for the base’s. After: the flight’s Echo Base 27 things kept and 1 dropped (a turret it dropped before), its trench line 10, its cannon 3; 2.4 % dropped. `ice.test.js` holds each. The mission’s row (`missions/index.js`, `MISSIONS.hoth.transport`) starts at the new pad and ends at ion control.

Not touched: the site’s own battle on Hoth (`missions/assaults.js`), whose posts are laid on the old layout; it is withheld while `bf2-web`’s engine plays Hoth.

## The quests, played

`lab/` scripts of the session (not committed) drove the page’s own hooks; a step is passed only when the quest moved on.

Played on the merged code (main with the shared engine’s fixes), at mid. “ok” is the quest moving on at that step; a `shoot` step’s enemies were read where they spawned, then the step skipped through the dev hook; a race’s gates were fed by the skip, not driven.

| World | Quest | Result |
|---|---|---|
| Hoth | Find Commander Skywalker | done: mount the tauntaun, the first marker, the ice cave, the lightsaber, the shelter |
| Hoth | Something out there | done: the probe droid, talked to where it roams |
| Hoth | The first transport | done: the crates at the new pad, the run to ion control (190 m in 150 s), the cannon fired |
| Tatooine | Shoot first | done: Greedo stood in his booth |
| Tatooine | A fast ship | done: down into the game’s Docking Bay 94; the five troopers in at its north gate |
| Tatooine | Womp rats | done twice: eight rats on the new canyon’s floor |
| Tatooine | The canyon run | done: the landspeeder mounts and rides to the canyon’s mouth (the race skipped) |
| Tatooine | Power converters | done: three converters at Tosche Station, fitted at the homestead’s vaporator |
| Tatooine | The krayt dragon’s call | done: up on the new ridge (6.5 m), the howl, the droid, back to the farmhand |
| Tatooine | An audience with Jabba | taken from Bib Fortuna and the first step done (before Jabba); the talk to Jabba did not register in three runs, and in the last run no prompt showed beside Bib or Boba at all |
| Tatooine | Jabba pays | taken from Boba Fett, the Tuskens’ camp found and its five raiders spawned in it; the talk back to Boba in the palace did not register |

The two that did not finish both end on a talk inside the palace zone, entered through the dev hook. Whether that is the harness (the palace’s people placed after a hook’s jump) or the game is not settled: a visitor walking in was not tried. It is written in the hand-off.

The play-through also showed: the prompt read “Talk to the A farmhand” (people named by role now, without an article) and the rescued droid lay inside a tent’s solid (moved clear). Inside, the cantina and the palace draw whole: the palace’s corridor, guards and the throne at its end at 145 calls and 256k triangles.

## The counts

Draw calls and triangles at mid (the budget row is 500 calls and 1.5M triangles), software GL, the level pack loaded from the bucket:

| World, view | Calls | Triangles | How |
|---|---:|---:|---|
| Tatooine, the landing | 715 | 1.70M | `galaxy-check.mjs` before main’s merge; the orchestrator measured 734 and 1.71M on today’s main |
| Tatooine, round its places | 187 to 514 | 0.88M to 1.27M | `surface-shot.mjs`’s frame at each of nineteen views |
| Hoth, round the landing | 963 to 1,297 | 1.10M to 1.72M | `surface-shot.mjs`’s frame at four views |
| Tatooine, the palace inside | 145 | 0.26M | the zone, through the dev hook |

Both are over the mid row with their packs, Hoth on calls at every view near the landing; the game’s level is most of it (`DIAG=1` on Tatooine gave the things, the placed lights’ group and the people as the biggest shares, but the run’s level never came in, so its split is not the pack world’s). The site’s own placed things after the audit: Tatooine 65 (432k triangles), Hoth 67 (526k, from 85 and 642k before: the second cannon, generator, trenches and turrets the game already draws are gone from the surface). A `galaxy-check.mjs` row on the merged code was taken twice and failed both times under four browsers’ load (Tatooine’s level never streamed in; Hoth’s warm-up frames did not come in 40 minutes): the session measuring the pack worlds’ draws (`claude/sw-engine-budgets`) holds the rows.

## What the engine does that a site cannot mend

Sent to the session that holds the shared engine, and written in the hand-off’s “Left”:

- A hard line across the ground about 30 m from the camera on Tatooine at mid (the sun’s cascades end there on mid; the ground is darker past it, not lit). `QUALITY=mid node scripts/surface-shot.mjs tatooine 140,250,50,60`.
- Hoth’s snow is flat white under the software GL at mid: nothing of the game’s ground shows in it.
- `lab/baseline/surface-*.json` were made with no level packs, so `BUDGET=1` fails every pack world against them.
- `scripts/galaxy-check.mjs`’s shot of a world with a mode menu is of the menu.
