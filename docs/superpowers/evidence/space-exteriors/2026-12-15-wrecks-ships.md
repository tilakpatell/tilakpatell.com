# The wreck field’s ships, and the plating on the built things

2026-12-15, `claude/stations-wrecks-ships`, made by `node scripts/space-exteriors-shots.mjs --views graveyard` (High and Low) and `scripts/preview/station-kit.html?wreck=<i>` and `?thing=outpost`; pictures beside this file.

Before is `claude/stations-own` at 83abd9c4, the same fixed camera; the close pictures are `scripts/preview/station-kit.html?wreck=<i>`.

| pair | what changed, and what did not |
| --- | --- |
| `wrecks-ships-before.jpg`, `wrecks-ships-after.jpg` (High) | a ribbed tube a wreck becomes a ship: from here a frigate snapped in two, its prow, bridge and stern adrift. The field is still small from this camera |
| `wrecks-ships-low-before.jpg`, `wrecks-ships-low-after.jpg` (Low) | the tube with its engine bells becomes the freighter (its bridge block, broken spine and engines) and the frigate behind it, plated |
| `wreck-frigate-close-after.jpg`, `wreck-freighter-after.jpg`, `wreck-gunship-after.jpg` | the three from close by: a lofted prow, a bridge with its windows, guns, decks and bulkheads where the hull broke, frames standing out of torn plating, engines; the plating’s panels a deck high |
| `wreck-frigate-low-after.jpg` | the frigate on Low: the same ship without its small parts and chamfers |
| `thing-outpost-plating-before.jpg`, `thing-outpost-plating-after.jpg` | the lattice’s outpost: its plating was laid at one repeat in twenty-two of its own sizes, so it wore none; it wears its panels now. Every built thing had the same fault, and the wrecks too |

Triangles, the three ships together: High 22,810 (the tubes 19,108), Mid 4,982 (6,680), Low 4,854 (6,016); the field of sixty about 456,000 on High where it was 382,000. The whole frame: High 64 draw calls and 1,605,494 triangles before, 70 and 1,679,506 after; Low 59 and 315,554 before, 69 and 296,212 after (the traffic passing differs). Software GL only.
