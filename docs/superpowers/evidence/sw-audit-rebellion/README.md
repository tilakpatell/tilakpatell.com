# The Rebellion’s worlds, audited (2026-12-06)

Jedha, Eadu, Lah’mu, Wobani, the Ring of Kafrene, Dantooine and Ord Mantell (`src/components/galaxy/surface/sites/rebellion.js`), looked at from every place and measured, then repaired in their own site data. Text and numbers only: the pictures are remade by the commands at the foot.

## How it was looked at

A dev server pointed at the public bucket (`VITE_ASSET_BASE=https://assets.tilakpatell.com`), headless Chromium in software GL (SwiftShader), so the frame times mean nothing and the counts mean what they mean anywhere. The game’s vehicle cuts (`models/galaxy/surface/<kind>.lod1.glb`, named by `src/data/galaxyAssets.json`) do load from the bucket in the cloud: 200 for the gunship, the AT-TE, the tank, the turret and the speeder bike. They arrive after the code-built stand-in, so a picture taken in a place’s first seconds shows the stand-in.

- `scripts/galaxy-check.mjs surface <world>` at mid (640 × 360) and high (1280 × 720): the counts at the landing, the errors, the megabytes, the budget row.
- `scripts/surface-shot.mjs <world> <x,z,dist,deg> …` at mid: every place from two sides near and one far, the landing, the streets of the three cities; again after the repairs.
- The ground itself, in a test (`sites/rebellion.test.js`): the height under every thing, person and quest spot, and a flood over a 4 m grid from the ship and back to it with the walker’s own steepness.
- A walk with the dev hooks (`__surfaceDo('teleport' | 'advance' | 'zone' | 'missionDo')` and the E key): each quest taken from its giver, each step’s spot gone to, each ride mounted, each door gone through. A fight or a race that the walking alone does not finish is skipped with `missionDo('skip')` and said so.

## What was found, and what was done

| world | found | done |
| --- | --- | --- |
| Jedha | the landing pad tilted 2 m: the Holy City’s flat, widened to the city’s 156 m, eased out over 94 m more and reached the pad 247 m away | the city’s flat has an `edge` of 60 m; the pad is level (the test’s first rule) |
| Jedha | no tower in the Holy City: `jedhatower` is 17 m square and a lot is 12, so the kit’s tower never fitted; the plaza was 36 m of bare paving ringed by Tatooine’s white domes, with a 26 m statue | the kit’s tower at 0.62 to 0.7 fits a lot; three full towers and three houses round a 30 m plaza, six stalls and a tent in it, the statue 14 m |
| Jedha | 34 stalls scattered as the city’s clutter, 10,445 triangles each with no light copy, three pairs standing through each other (`city.js`’s clutter, sent on) | stalls out of the clutter, into the plaza’s market |
| Jedha | “the fallen guardians” stood upright on their necks | toppled and sunk (`roll`, `pitch`, `sink`) |
| Jedha | Saw’s camp two tents and a fire, the partisans’ middle inside a tent, nothing to do there | three tents, an X-wing, a heavy blaster behind a barricade; a third quest from the lookout |
| Eadu | the U-wing’s crash had no U-wing (`kind: 'uwing'` draws nothing placed so; Yavin’s is a `parked` one) | a `parked` U-wing on its side, sunk |
| Eadu | the sniper’s ridge stood in Tatooine’s orange sandstone needles on black rock; the death troopers’ middle was the shuttle, the engineers’ the refinery; the ground a black void (ambient 0.75, sun 0.9) | needles in the world’s stone; both crowds in the open; ambient 1.0, sun 1.1 |
| Lah’mu | no sea: the island layer stood on swell and hills that never go under the water at −1, so “green grass to the sea” was grass to the mountains, and the black sand beach a meadow 8 m up | a `level` layer of −7 under the island: a coast 440 to 520 m out, black sand below 2 m; the beach moved to the shore (450, 0) |
| Lah’mu | the hideout’s rocks orange; Krennic’s landing a shuttle with nobody at it; two quests | black needles; Krennic and three death troopers at the shuttle; treadwell droids in the field, vaporators at the farm, the farm’s landspeeder to ride, a third quest |
| Wobani | the prisoners’ and the troopers’ middle was the bunker; the bunker was Endor’s, under its moss, in a mud camp; one quest | three barracks of the moss-free bunker, a troop transport, a fence north and south, the crowds in the yard; two more quests |
| Wobani | the quarry’s rocks orange, and no pit | the world’s stone; a pit 6 m deep beside the works |
| Kafrene | Tivik’s alley was a lamp and two crates on an open plain, Cassian 14 m from it | three habitation blocks: a lane 6 m wide, shut at its end; Cassian and Tivik in it |
| Kafrene | the hangar a black block: Theed’s hangar (a 34 m doorway) at 30 m wide | a second docking bay |
| Kafrene | everything out of the sun black (ambient 0.6); the landing pad tilted 0.16 m by the trading post’s flat; one quest | ambient 0.95 and a lighter sky and bounce; the flat’s `edge` 50 m; two more quests |
| Dantooine | the base’s wreck was Hoth’s probe droid: a scorch ringed with snow drifts on grass; the scouts’ middle and their quest’s spot inside the bunker | a Y-wing nobody came back for, a transport speeder, Rebel crates, an anti-air gun; scouts and spot in the open |
| Dantooine | the enclave’s pillars orange with chains (Geonosis’s arena’s) beside grey mossy ruins; no building of its own; one quest | three stands of the ruins; a homestead by the landing (the domed farmhouse); a bantha and a scout’s bike to ride; two more quests |
| Ord Mantell | the scrapyards were three of the probe droid’s scorches at up to 1.6 times: white mounds on brown ground | a turbo tank’s shell, a gunship, a tank, a Y-wing and two TIE fighters tipped over and sunk, crates and barrels |
| Ord Mantell | the landing field two empty pads; Bossk on a street; two quests | a freighter and a Y-wing on the pads; a cantina to go into (Bossk in a booth); two bikes; two more quests |

Sent to the engine’s lane, which fixed all three in #1685 while this lane was open: a city’s clutter standing through itself (`sites/city.js`), the compass’s labels over each other (`compassBar.js`), the grass’s wide dark blades at mid (`grass.js`). The first two rounds of pictures and the low and high counts were taken before that merge, the last round and the mid counts after it.

## The counts

At the landing, as `galaxy-check.mjs` reads them. No page error and no console error on any world, before or after.

Draw calls / triangles in one frame. “Before” is `origin/main`’s site file (41c1479b) and “after” this branch’s, each through its own dev server on the same machine; low and mid at 640 × 360, high at 1280 × 720. The rows they are held to (`src/lib/budgets.js`): 350 calls and 800,000 triangles at low, 500 and 1,500,000 at mid, 700 and 3,000,000 at high.

| world | low, before | low, after | mid, before | mid, after | high, before | high, after |
| --- | --- | --- | --- | --- | --- | --- |
| Jedha | 61 / 834 527 | 66 / 705 254 | 141 / 998 291 | 126 / 789 009 | 100 / 1 291 948 | 112 / 1 172 710 |
| Eadu | 137 / 361 587 | 142 / 362 923 | 177 / 415 997 | 154 / 318 531 | 124 / 513 070 | 112 / 412 573 |
| Lah’mu | 37 / 57 541 | 57 / 196 986 | 85 / 396 505 | 111 / 376 667 | 76 / 1 042 270 | 94 / 1 051 091 |
| Wobani | 186 / 267 358 | 193 / 299 004 | 191 / 280 989 | 192 / 232 598 | 180 / 393 131 | 170 / 411 108 |
| Kafrene | 79 / 717 330 | 90 / 779 912 | 106 / 754 769 | 109 / 765 325 | 72 / 819 611 | 85 / 887 537 |
| Dantooine | 180 / 481 850 | 221 / 568 887 | 221 / 803 507 | 215 / 773 469 | 196 / 1 928 191 | 209 / 1 927 625 |
| Ord Mantell | 117 / 280 316 | 140 / 305 818 | 134 / 383 223 | 125 / 317 561 | 113 / 779 338 | 147 / 848 879 |

- **Every row passes but one that failed before.** Jedha was over the low row on main (834,527 triangles) and is under it: the 34 clutter stalls. Kafrene went over it with the lane’s first additions (823,094) and was trimmed back under: the alley three blocks, not five, and a stall, a block, a freighter and two crate clusters taken out again.
- **Ord Mantell’s models at low are over the row’s 45 MB as main stood**: 51.7 MB before, 55.0 after. Over 90 seconds at mid, file by file, 53.4 MB before and 56.7 after; of the 53.4, Luke’s full cut is 13.2 MB and Bossk’s 11.8, fetched at every level. The megabytes `galaxy-check.mjs` prints are what has arrived when it reads them, so a run on a busy machine reads low (the first mid run read 28.8 MB for this world); the triangles and calls do not move so.
- **A frame’s count is what the landing’s camera sees in it**, so worlds whose landing sees none of the change still move a little between runs (Eadu’s and Wobani’s mid rows). Lah’mu’s rise at low is its sea, which was not there.
- Standing in the Holy City’s streets at mid the frame is 413 to 419 calls and 2.86 to 2.92 million triangles, before and after: 81 houses at 20,000 triangles, their light copies only far off. That is the cities’ lane’s design and over no row the check holds (it counts at the landing); it is the number to bring down if Jedha is slow on a real chip.

## The walk

At low, 640 × 360, each world loaded fresh. “Walked” is a step the going-there finished; “skipped” is `missionDo('skip')`. No page error on any world.

| world | quests | what the walk did |
| --- | --- | --- |
| Jedha | 3 | `tank`: reach walked, the fight skipped. `kyber`: three crystals picked up, laid in the temple (E). `pilot`: reach walked, the patrol skipped, Bodhi talked to, the camp reached. |
| Eadu | 3 | `sniper`: reach walked, the fight skipped. `father`: reach walked, “Go to him” used. `shuttle`: reach walked, three cylinders picked up, loaded into the shuttle (E). |
| Lah’mu | 3 | the landspeeder mounted. `harvest`: four crops picked up, Galen talked to. `hide`: reach walked, the fight skipped. `cache`: three cases picked up at the shore, stowed at the hideout (E). |
| Wobani | 3 | `transport`: reach walked, the fight skipped, the cells opened (E). `lights`: three cables cut (E at each tower’s foot), the guards skipped. `face`: three charges picked up in the pit, set (E). |
| Kafrene | 3 | `informant`: the fight skipped, the docks reached. `cargo`: three cases picked up, the trading post reached, the fence talked to. `thief`: the foot race through its seven gates. (The first walk’s `cargo` stopped at the fence: a trader walking by answered the E. The traders and troopers keep to the plaza’s west side now and the fence stands east of it by his stall; the walk above is the second.) |
| Dantooine | 3 | the bantha and the scouts’ bike mounted. `search`: three charts picked up, the fight skipped. `riders`: the bike mounted, the race and the fight skipped. `drive`: the bantha mounted, the race skipped. |
| Ord Mantell | 4 | both bikes mounted; the cantina’s door goes in. `parts`: three motivators picked up. `hunters`: the fight skipped. `run`: the bike mounted, the race skipped. `trackers`: three trackers picked up, the cantina gone into, the keeper talked to inside. |

Every race is held to its pace by the test (its gates’ length at three quarters of the ride’s top speed inside three quarters of its time); only Kafrene’s, on foot, was gone through gate by gate, and none against the clock under software GL.

## To see it again

```
VITE_ASSET_BASE=https://assets.tilakpatell.com npx vite --port 5188 --host 127.0.0.1
export CHROME=<Chromium>
QUALITY=mid VIEW=640x360 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface jedha,eadu,lahmu,wobani,kafrene,dantooine,ordmantell
QUALITY=mid node scripts/surface-shot.mjs jedha 0,0,24,200 240,-60,44,0 240,-60,230,100 258.5,-120,40,0 -200,-226,110,0 -60,270,40,0 320,250,36,0
QUALITY=mid node scripts/surface-shot.mjs eadu 244,-126,120,0 180,120,45,0 -170,160,18,60 80,240,40,0
QUALITY=mid node scripts/surface-shot.mjs lahmu 154,36,45,0 450,0,30,270 -140,-170,25,0 -40,210,34,60
QUALITY=mid node scripts/surface-shot.mjs wobani -230,60,70,0 -230,60,60,90 188,-152,26,200 120,160,25,0
QUALITY=mid node scripts/surface-shot.mjs kafrene 196,12,90,60 -150,160,36,0 -190,-170,60,0
QUALITY=mid node scripts/surface-shot.mjs dantooine 240,120,50,0 -60,60,30,0 -210,-160,40,0 -104,244,10,0
QUALITY=mid node scripts/surface-shot.mjs ordmantell 220,140,60,0 -167.4,-116.6,14,10 -120,220,50,0
npx vitest run src/components/galaxy/surface/sites/rebellion.test.js
```
