# Stations of every kind: twenty Meshy models, and the map drawing them

2026-12-09, `claude/docks-stations-1796845351`, lane 2 of [the hand-off](../../HANDOFF-docks.md), part B of [the design](../../specs/2026-12-09-docks-stations-and-far-space-design.md), [the decision](../../../decisions/2026-12-09-a-generated-station-is-a-whole-meshy-model.md). The owner: the space docks “need more models”, made with Meshy, “detailed models and stuff instead of polygon stuff”.

## The models

`models.jpg`: each of the twenty as `scripts/meshy-galaxy-buildings.mjs sheet` draws it (`scripts/glb-shot.mjs`, three-quarter view), in the order the definitions list them: the universe’s own eight (white and teal hulls, the haven a hollowed black rock, the graveyard welded wrecks), the six cartoon ones by the Curve Rift, the six weathered ones by the Maelstrom’s mouth. Each came from a concept picture Meshy drew from the description in `scripts/meshy-stations.mjs` (6 credits), then a textured model (30 credits): 726 credits in all, the own-frontier picture made a second time because the first had a starfield behind the station.

| | full cut | light cut |
| --- | --- | --- |
| triangles | 15,510 to 16,000 | 3,996 to 14,342 (4,000 asked: a seam-split mesh stops short) |
| file | 801 to 2,027 KB | 139 to 449 KB |
| all twenty | 28.4 MB | 5.7 MB (34.9 MB together) |

The concept pictures’ lit hangar mouths came out as pale texture, not light: a glow in the mouth is left to lane 3, with each model’s mouth.

The cartoon frontier post’s shop signs read “The Crater & Barrel”, “Spacebucks Coffee”, “Asteroid Al’s Discount Imports” and “The Daily Grind”: Meshy made them up from a description that asked for “neon signs with pun shop names”, two of them on real shops’ names; the owner may want that picture made again without words.

## The map drawing them

`node scripts/stations-look.mjs` (the default four sectors), Playwright against the dev server, Chromium from `scripts/lib/chromium.mjs` drawing in software, 1280 × 800 at device scale 1, `?quality=high#/universe`, the Falcon. In each sector the ship was put 3.5 of the nearest station’s sizes off it, nose on, and the shot taken once `__universeDebug.places.drawn()` named its model’s full cut: in every sector it did (`report.json`).

| sector | where | station | model drawn |
| --- | --- | --- | --- |
| 0, 0, 3 | a generated region | Dykry Dock | own-research (its shot was written over by the fourth’s, the same file name then; the script names shots by sector since) |
| −3, 0, 0 | the Curve Rift | Xerkvi Dock | rm-frontier: `-3_0_0-rm-frontier.jpg` |
| 3, 0, 0 | the Maelstrom’s mouth | Xogdestski Dock | sw-frontier: `3_0_0-sw-frontier.jpg` |
| −3, 0, 3 | a generated region | Brixu Yards | own-research: `-3_0_3-own-research.jpg` |

Two things in the shots are the places’, not the models’. In two of them a hard line crosses the screen with a pale haze above it: the ship is inside its star’s glow there, and the HUD says “Too close to the star: its heat is burning through the shields”. A generated station sits over its star’s pole four of its sizes past the star (`expanse/gen/stations.js`’s `poleHeight`), as it did before this change; whether a docked ship’s park is in the heat too wasn’t looked at. In the Rift the haze is the Rift’s own, its green ring at the left.

Not measured here: a real chip’s frame time and `renderer.info` beside a station before and after, which the hand-off leaves to a laptop and a supported tablet.
