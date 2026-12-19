# Far cuts for the ten Star Wars crowd bodies

**Far cuts for the ten Star Wars crowd bodies** (2026-12-17, `claude/models-mends`). `public/models/galaxy/crew/<name>.lo.glb` beside each of the ten crowd bodies (ackbar, twilek, rodian, bith, aqualish, ugnaught, tusken, mustafarian, neimoidian, lobot), made with no credits by `scripts/meshy-people.mjs lo --dir public/models/galaxy/crew <name …>` (the step gained `--dir` for bodies kept outside `public/models/people/`, and `--error <e>`). Each keeps its one skin of 24 joints with `Hips`, the same skeleton as its body, on a 512 map (the bodies carry 1,024). `src/lib/three/crowd.js` already fetches `<name>.lo.glb` past `near`; `homeCast.js` now names them as the ten's Low cut too.

| body | triangles | far cut | share | bytes |
| --- | --- | --- | --- | --- |
| ackbar | 16,518 | 7,003 | 42% | 217,716 |
| twilek | 16,568 | 6,730 | 41% | 192,420 |
| rodian | 12,082 | 3,148 | 26% | 252,088 |
| bith | 16,698 | 4,173 | 25% | 118,220 |
| aqualish | 16,105 | 11,994 | 74% | 364,904 |
| ugnaught | 16,592 | 9,097 | 55% | 284,056 |
| tusken | 16,546 | 9,551 | 58% | 287,280 |
| mustafarian | 16,674 | 9,477 | 57% | 270,904 |
| neimoidian | 16,225 | 6,861 | 42% | 214,956 |
| lobot | 16,567 | 5,272 | 32% | 158,064 |

Four stop well short of a quarter (aqualish, ugnaught, tusken, mustafarian): their maps are cut into many islands, and the simplifier keeps every seam. A looser ceiling hardly helped (aqualish 11,994 at 0.004, 10,866 at 0.02), so all ten are at the step's own 0.004.
