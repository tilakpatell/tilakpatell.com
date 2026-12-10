# A station’s inside in Quaternius’s MegaKit, by the keys, a controller and a finger

2026-12-10, `claude/serene-clarke-f0027p`, lane 3f of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-3.md), [the decision](../../../decisions/2026-12-10-a-station-inside-is-dressed-in-the-megakit.md)). Lane 4d's runs, [`../services/`](../services/README.md), are the same walk in the Meshy kit.

## The runs

`node scripts/dock-check.mjs --ship cruiser --input keys|pad|touch` at Dykry Dock (sector 0, 0, 3, the universe's own research station): lane 4d's walk, the walls, rows, floors, ceilings, pillars, doorways, leaves, windows, rails, terminals and crates now the MegaKit's. Chromium draws in software.

## What a frame costs

| step | 4d, Meshy, keys, high | MegaKit, keys, high | 4d, Meshy, touch (low) | MegaKit, touch, the tablet (low) |
| --- | ---: | ---: | ---: | ---: |
| out in the bay | 22 · 279,055 | 22 · 58,174 | 31 · 123,558 | 31 · 49,744 |

Draw calls · triangles. Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000. The rest of the walk is being measured.
