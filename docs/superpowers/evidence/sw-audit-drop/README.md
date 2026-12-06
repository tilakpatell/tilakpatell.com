# The drop worlds, audited (2026-12-06)

Felucia, Sullust, Pillio, Vardos, Fondor and Kessel (`src/components/galaxy/surface/sites/drop.js`), each landed on, looked at place by place and measured, then repaired in its own site data. The record’s entry is in [`landed/galaxy.md`](../../landed/galaxy.md); what is left is in [the galaxy’s hand-off](../../HANDOFF-galaxy.md).

Drawn in software GL (SwiftShader) in the cloud container, so the frame times mean nothing; the counts mean the same anywhere. The pictures are remade by the commands below, none is kept.

```
VITE_ASSET_BASE=https://assets.tilakpatell.com npx vite --port 5188 --host 127.0.0.1
CHROME=<chromium> QUALITY=mid VIEW=640x360 JSON=1 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface felucia,sullust,pillio,vardos,fondor
CHROME=<chromium> QUALITY=mid node scripts/surface-shot.mjs <world> <x,z,dist,deg,label> …
npx vitest run src/components/galaxy/surface/sites/drop.test.js
```

## What was wrong, and what was done

| world | found | done |
| --- | --- | --- |
| Felucia | The “fungus the size of houses” stood knee-high (a cluster’s tallest stalk half its scale: 1 to 2 m), all one brown. The sarlacc “pond” was a sarlacc on a dry hilltop, the world having no water. The farm was two water towers and a crate. One quest. | The fungi at 3 to 13 times (stalks to 6 m, caps to 7 m across) in three colours. A swamp’s water at 4.6 m, which stands only in the land’s one hollow, 300 m south of the landing; the pond moved there, the sarlacc’s maw under it and its arms out. Huts, a stall, beds of nicillin and farmers at the farm; an AT-TE and a BARC speeder at the outpost. A second quest, the harvest: the crop brought in, then Ohnaka’s pirates held off. |
| Sullust | Near black: at a sun of 1.4 under its fog the ground, the people and the foundry’s far side could not be made out. The “lava collectors” were one collector on dry rock 80 m from any lava. The “crater’s rim” was two boulders in a dip. Boulders a stride apart over the whole plain (701 of them). One quest. | Sun 2.1, ambient 1, thinner fog. Two collectors on a pad run out into the lava lake south of the landing. A cinder cone 9 m high with its bowl dug to the lava and a spout in it. Half the biome’s boulders. Two speeder bikes by the ship and a second quest, the heat: the works marked from the rim, the collectors’ guard cleared and their vents opened. |
| Pillio | No sea: the sea’s floor lay within a hand of the water’s level, so the islands stood in a sand flat with puddles. The “white beach” was on grass 110 m inland; the island “where the garrison keeps its boats” had a pad, a crate and no boat. One quest. | The sea floor 2.6 m down (`base`), so the three islands stand in water you wade. The beach on the south shore with its palms, its shrimp and three listening buoys out in the shallows; the garrison’s landing on the western lobe’s shore with a bunker, a turret and three boats afloat in the bay. A second quest: the buoys’ cores pulled, the landing cleared, the boats scuttled. |
| Vardos | “The falls” had nothing to see: the waterfall prop hangs from its lip, and on the open meadow all 40 m of it hung under the ground. The meadow’s grass stood out of it as dark spikes (its root colour a shade under the ground’s). Past 60 m the town houses drew dark and crumpled (see “The far copies”). One quest; nothing to do in the city or at the falls. | A bluff 40 m high behind the place, the falls off its lip. The grass’s root and middle in the ground’s own two greens, which softens it a little: the blades still read as dark cones at mid, which is the blade’s shading and not its colour (`surface/grass.js`, in the hand-off’s “Left”). An AT-ST and crates at the garrison. Iden Versio at the city’s west end with her airspeeder: the city’s four alarms sounded against the clock, a run round its streets; then the airspeeder flown out over the valley to the falls. |
| Fondor | The yard city’s second tower stood on a crossroads and through the first’s corner, its cantina on a street. The “crane field” had no crane. 776 mossy forest boulders over the yard’s grey gravel. One quest. | Each of the three in a block of its own, square to the streets. Two cranes (the slipway’s gantry at four tenths). A fifth of the boulders. A landspeeder and a second quest: cracked plates run to the slipway against the shift’s clock. |
| Kessel | The pack loads and draws (it does in the cloud now, with `VITE_ASSET_BASE` set), but the world had nobody on it and nothing to do: `life: []`, `quests: []`. | A Wookiee miner, two more, a power droid and three guards, and two quests (the pens opened; three canisters of coaxium carried to the ship against a clock), every one of them stood on one of the game’s own spawn points that lies under open sky: 89 of the map’s spawns were stood on in the browser and the floor’s height under each read back against the game’s. |

## The far copies

Past 60 m a landmark draws its light copy (`<kind>.lod1.glb`, `placerParts.js`’s `lodDistance`). Five of these worlds’ six had one that came out of `scripts/galaxy-surface-lod.mjs`’s sloppy cut (taken when the careful simplifier cannot get a generated model under 65 % of its triangles, every edge of its atlas being a seam): each vertex kept its own UV, but vertices of different islands of the atlas were joined into one triangle, which drew a smear of whatever lay between them in the picture. Kestro City’s white houses with slate roofs stood dark and crumpled from the plaza outward, Fondor’s towers and gantries the same.

The sloppy cut now reads each of the model’s own triangles’ colour before it cuts (from the map made 256 a side) and gives each corner of each triangle of the copy the colour of the nearest (`coloursOf`, `bakeColours`; `scripts/galaxy-surface-lod.test.mjs`); the copy carries no map. Remade with `node scripts/galaxy-surface-lod.mjs --over=10000 kestrohouse fondorblock fondorgantry sullustfactory pilliovault`, looked at with `node scripts/glb-shot.mjs <file> <out.png> three` beside the full model:

| kind | triangles (full → copy, as before) | copy before | copy after |
| --- | --- | --- | --- |
| kestrohouse | 16,970 → 6,852 | 298 KB | 305 KB |
| fondorblock | 37,929 → 15,104 | 772 KB | 612 KB |
| fondorgantry | 34,886 → 12,634 | 871 KB | 538 KB |
| sullustfactory | 37,660 → 9,046 | 638 KB | 390 KB |
| pilliovault | 29,999 → 7,334 | 639 KB | 312 KB |

`kestrotower`’s copy took the careful path and was right as it stood. The other worlds’ generated landmarks were not remade here (another lane’s files): the same command remakes any of them. Which kinds took the sloppy path: the script’s line for one ends “sloppy: colours baked” as it remakes it (`node scripts/galaxy-surface-lod.mjs` with no kind remakes every model over 20,000 triangles and says so for each; a careful copy comes out as it was), and a copy already remade carries no image and a `COLOR_0` on its primitives.

## Counts

One frame at the landing, `QUALITY=mid VIEW=640x360` (`scripts/galaxy-check.mjs`), against the mid row of `src/lib/budgets.js`: 500 calls, 1.5 M triangles, 70 MB from the bucket. The frame is the one the check counts on the way down, so what the camera faces moves a little between runs; the row is the rule. The “before” columns are main’s on the morning of 2026-12-06 with the check as it then was; the “after” columns were taken again with main’s engine fixes of that day merged in (pull request #1685, whose check lands in free roam).

| world | calls before | triangles before | MB before | calls after | triangles after | MB after | row |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Felucia | 156 | 580,864 | 22.6 | 191 | 795,246 | 26.6 | pass |
| Sullust | 172 | 772,680 | 26.5 | 184 | 641,483 | 29.7 | pass |
| Pillio | 126 | 381,386 | 23.2 | 162 | 424,597 | 26.8 | pass |
| Vardos | 167 | 896,870 | 25.9 | 206 | 988,669 | 27.2 | pass |
| Fondor | 145 | 538,473 | 29.1 | 168 | 658,217 | 30.5 | pass |

At `QUALITY=high VIEW=1280x720` after the changes, against 700 calls, 3 M triangles and 160 MB: Vardos 164 calls and 2,093,364 triangles (37.3 MB), Fondor 128 and 640,029 (56.9 MB), Sullust 158 and 972,059 (81.3 MB), Felucia 62 and 136,068 (61.5 MB), Pillio 41 and 61,818 (79.5 MB); the last two were counted with the camera still on the sky. No page error on any row; one run of Felucia’s lost its screenshot to a 120 s timeout with three browsers drawing at once, and came through alone.

Standing in the world at mid, 960 × 540 (`scripts/surface-shot.mjs`’s frame line), the heaviest views seen: Vardos from 200 m east of the capital 464 calls and 1,240,514 triangles (the city’s sixteen townsfolk, its lamps and thirty-five houses: main’s, to which this adds Iden and an airspeeder); Fondor in the yard city 246 calls and 1,341,473 triangles; Felucia at the grove 329 calls and 822,928 triangles (260 and 979,288 before: three more fungus rows, the water and the farm’s people); Sullust at the landing 183 and 555,453 (167 and 657,336 before: half the boulders).

## Played

Each quest started at its giver with E and stepped to its end through the dev hook (`__surfaceDo('missionDo', 'skip')`), on the page as a visitor has it: Felucia’s two, Sullust’s two, Pillio’s two, Vardos’ three and Fondor’s two all end, each ride is built where its quest wants it, and no page or console error was raised.
