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
| Vardos | One quest; nothing to do in the city or at the falls. | Iden Versio at the city’s west end with her airspeeder: the city’s four alarms sounded against the clock, a run round its streets; then the airspeeder flown out over the valley to the falls. |
| Fondor | The yard city’s second tower stood on a crossroads and through the first’s corner, its cantina on a street. The “crane field” had no crane. One quest. | Each of the three in a block of its own, square to the streets. Two cranes (the slipway’s gantry at four tenths). A landspeeder and a second quest: cracked plates run to the slipway against the shift’s clock. |
| Kessel | (see below) | |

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

`kestrotower`’s copy took the careful path and was right as it stood. The other worlds’ generated landmarks were not remade here (another lane’s files): the same command remakes any of them.

## Counts

Draw calls and triangles of one frame at the landing, `QUALITY=mid VIEW=640x360`, against the mid row of `src/lib/budgets.js` (500 calls, 1.5 M triangles, 70 MB from the bucket).

| world | calls before | triangles before | MB | calls after | triangles after |
| --- | --- | --- | --- | --- | --- |
| Felucia | 156 | 580,864 | 22.6 | | |
| Sullust | 172 | 772,680 | 26.5 | | |
| Pillio | 126 | 381,386 | 23.2 | | |
| Vardos | 167 | 896,870 | 25.9 | | |
| Fondor | 145 | 538,473 | 29.1 | | |
