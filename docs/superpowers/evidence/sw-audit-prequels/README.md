# The prequels' worlds, audited: Utapau, Mygeeto, Saleucami, Cato Neimoidia, Polis Massa, Malastare

2026-12-06, one of nine lanes auditing the galaxy's landable worlds (`/galaxy/:id/surface`). Everything here was drawn in software GL (SwiftShader) in headless Chromium through the dev server with `VITE_ASSET_BASE=https://assets.tilakpatell.com`; frame times mean nothing, so none is given. The before is `main` at `41c1479b`, the after is this branch. The site file is `src/components/galaxy/surface/sites/prequels.js`; its rules are held by `sites/prequels.test.js`.

## How it was looked at

- **Run**: `QUALITY=<low|mid|high> VIEW=640x360 JSON=1 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface <world>` for each world at each level, before and after. No page error and no console error on any of the six, before or after.
- **Look**: `scripts/surface-shot.mjs`'s views with the scene's held view (`__surfaceScene.view`) for a camera off the ground: every place from the air and from two sides near, each city's streets, each landmark; 75 pictures before, 34 after, at `QUALITY=mid` 640 × 360. The pictures are not kept (the scripts remake them).
- **Walk**: pure checks on `siteOf()` (the ground's height under every thing, person, quest spot and spawn; every building's footprint against its flat; every `use` spot against the walls round it), then the dev hooks in the browser (`teleport`, `duel`, `zone`) for what the pure checks cannot see.
- **Measure**: the same galaxy-check rows against `src/lib/budgets.js`, and each model's triangles read off its file.

## What was wrong, and what was done

| world | found | done |
| --- | --- | --- |
| Utapau | the bridge across Pau City's sinkhole lay on its floor, 46 m down (a thing stands on the ground under its middle); the sinkhole's wall was too steep to climb, so walking in was a trap (its steepest slope 76°, the walker climbs to 53°) | the bridge at the rim (`y`: the pit's depth) and long enough to reach both sides; the sinkhole 84 m in radius and 20 m deep, its wall 50° at its steepest, the pads, towers, people and quest spots moved out to the new rim |
| | the command post's "droid platform" is Mustafar's, a deck that bobs on lava: it hung tilted over dry rock | an AAT in its place |
| | the windward rim's rock fins were Geonosis red on tan ground | the ground's own tan |
| | two quests, both "go there and shoot" | the tenth level: down into the sinkhole and a duel with General Grievous (the game's body, `hostiles.js`'s melee) on its floor; a third quest at the varactyl pens (the clutch on the rim), which gives the windward rim a reason |
| | the command post's droids, standing and spawned, were put out at the bunker's own middle (the orchestrator's static pass found it) | put out in front of it; Cato Neimoidia's palace droids, found by the same rule once it was a test, on the forecourt |
| Mygeeto | the banking clan's vault was the Citadel's data hall (`datavault`, an interior) stood outside: a sealed black box, and the quest's "blow the doors" spot was its middle, 8 m inside walls 10 m out: the quest could not be finished | one of the city's crystal blocks as the vault, its door on its front; the charges set at the door, then the hall as a zone you go into, its guards, and the ledgers wiped at its terminal |
| | "the broken bridge" lay flat on level snow | a chasm under it (three pits in a row, 20 m deep), the bridge at its rim; the Marines, their commander and the droids moved off the chasm, the droids to the far end; an AT-TE and two speeder bikes at the Marines' end (rides: speeder runs on the job board) |
| | the tundra biome's rocks are the game's forest boulders, moss and all, on snow | this world lays none of them (`flora.density: 0`); the biome is the engine's (sent to the orchestrator) |
| Saleucami | "the giant fungus" was toadstools half a metre tall, and six grey limestone pinnacles (Kashyyyk's karst) stood in for the grove | the toadstool clusters grown to a house's height in three cap colours, thick in the grove and thin over the plain |
| | five farmhouses placed one by one inside a city that lays the same house as an instanced row; 37 houses of 16,000 to 25,000 triangles each put the world over the low row (821k of 800k on main) | the five folded into the city's row (28 houses, one instanced draw a part) |
| | one quest and a bike | a second quest (the harvest: caps cut in the grove for a grower in the crater city) |
| Cato Neimoidia | the viceroy's palace (90 × 43 m) stood on a flat 44 m in radius, 30 m off its middle: its back corners hung over the valley | a flat that holds it whole |
| | "Plo Koon's crash" was Hoth's probe-droid wreck: snow drifts on grass | a downed Delta-7 (`downed`), nose in the turf, with the smoke |
| | the palace's "control platform" was the same lava platform | an MTT on the forecourt; the quest's switch beside it |
| | the bridge city's arch was not solid at all: you walked through its legs | each leg solid (the span is still walked under) |
| | 57 residences of 8,000 triangles each far off: over the low row (865k of 800k on main) | the residences laid a tenth larger, 41 of them |
| | two quests, no ride | an airspeeder and a courier run by air from the bridge city to the palace |
| Polis Massa | the excavation's rig was Mustafar's mining facility at 0.4 scale, red, with its legs in the air | the dig as a dig: three shallow trenches, lamps, cases, a welder's rack |
| | nothing to fight, two quests | a third (the dark beacon on the north crater's rim: pirates driven off, the beacon relit), which also gives the job board its bounties |
| Malastare | the course's "start" was the Geonosis arena's execution posts, chains and all | two stone arches for the start, four pods on the grid |

## The numbers

One counted frame at the landing, 640 × 360 (the counts do not depend on the size).

| world | low before | low after | mid before | mid after | high before | high after |
| --- | --- | --- | --- | --- | --- | --- |
| Utapau | 116 / 315 | 127 / 369 | 99 to 150 / 302 to 430 | 138 to 151 / 416 to 423 | 108 / 526 | 147 to 181 / 1,147 to 1,311 |
| Mygeeto | 75 / 351 | 69 to 72 / 355 | 128 to 140 / 623 to 696 | 63 to 73 / 353 to 355 | 140 / 918 | 56 to 74 / 308 to 355 |
| Saleucami | 218 / **821** | 244 / 715 | 221 to 245 / 897 to 950 | 245 to 250 / 786 to 801 | 243 / 1,207 | 293 / 1,542 to 1,545 |
| Cato Neimoidia | 113 / **865** | 109 to 112 / 774 to 775 | 148 / 1,192 | 172 to 173 / 1,158 to 1,159 | 192 / 1,887 | 213 to 214 / 2,014 to 2,016 |
| Polis Massa | 34 / 52 | 123 / 260 | 105 to 124 / 167 to 256 | 141 to 142 / 273 | 113 / 179 | 139 / 519 |
| Malastare | 109 / 346 | 104 to 108 / 375 | 112 to 122 / 437 to 484 | 109 to 130 / 430 to 538 | 144 / 1,290 | 128 / 1,217 |

Draw calls / thousands of triangles. Bold is over its row. Each "after" cell is from three runs and each mid "before" from two (a range where they differ); the low and high "before" are one run each. Eleven of the 54 "after" runs counted a frame that drew under half of what the other runs of the same cell drew (most of them 20 calls and next to no triangles) and are left out, and Polis Massa's low "before" is such a frame too (its low pair is not a rise of five times: a settled frame there on `main` draws about 300k); the count is one frame's, taken while the ship is still coming down, and a frame there is sometimes not the scene's. What the table says: both worlds over the low row on `main` are under it (Saleucami 821k to 715k, Cato Neimoidia 865k to 774k of 800k), in all three runs; every world is under half its mid row but Cato Neimoidia (77 %) and under 70 % of its high row; Mygeeto lost the 47 forest boulders (268k triangles at mid); Utapau at high draws more than it did (a wider city: 26 houses and 4 towers where 20 and 3 stood, and the AAT), at 44 % of the row. No megabytes are given: the "before" was served from a second checkout of `main` that lacked this checkout's generated files and fetched more from the bucket, so the two are not comparable; every run of either passed its megabyte row but one, Utapau at low on `main` (54.2 of 45), which is that checkout's doing (below).

Budget rows (`src/lib/budgets.js`): low 350 calls, 800k triangles, 45 MB; mid 500, 1.5M, 70 MB; high 700, 3M, 160 MB.

## Models, triangles off the files

| model | full | far copy |
| --- | --- | --- |
| `lawquanefarm` | 24,876 | 16,041 |
| `catohab` | 19,999 | 7,990 |
| `pauhouse` | 19,999 | 4,999 |
| `mygeetoblock` | 19,926 | 10,968 |
| `pautower` | 38,897 | 12,255 |
| `mygeetotower` | 36,977 | 23,943 |
| `catobridge` | 39,999 | 12,968 |
| `catopalace` | 37,154 | 21,011 |
| `massabase` | 39,692 | 19,991 |
| `dugpalace` | 39,999 | 19,656 |
| `malastareworks` | 35,119 | 11,225 |

The far copies of the two city houses that stand by the dozen are heavy: `scripts/galaxy-surface-lod.mjs`'s careful simplifier stops at 16,041 for the farmhouse and 14,212 for the residence whatever error it is allowed (tried at 0.05, 0.15 and 0.4: every triangle of a generated model sits on a UV seam), and the residence's 7,990 is its sloppy pass. Lighter far copies want the models made again with fewer seams; that is in the hand-off.

## What was not done here

- Nothing was held on a real graphics chip. The walk was pure checks and dev hooks, not keys: the Grievous duel was seen to stand, light his blade and land a blow (health 100 to 98), not fought through.
- Utapau at low on `main` fetched the game's full Obi-Wan (15.4 MB and a 4.3 MB far copy) and the player's Luke (13.2 and 3.6), 54.2 MB of the low row's 45. That run was served from a second checkout whose `node_modules` was a symbolic link, and such a dev server refuses the model decoder's files, so the figures fall back to their full cuts: an artefact of the measuring, not of `main` (the same world from this checkout, a real install, fetched 25.2 MB). Not a finding.
- A figure with no `level` stands on the highest floor over it (`actors.js`), so anyone walking under a bridge pops onto its deck. The spawns and leashes here keep clear of the decks; the rule is the engine's, sent to the orchestrator.
