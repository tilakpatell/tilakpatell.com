# Docking at a station, and walking its inside

2026-12-10, `claude/serene-clarke-f0027p`, lane 3c of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-3.md), [the decision](../../../decisions/2026-12-10-a-station-interior-runs-in-the-universe-page.md)).

## The run

`node scripts/dock-check.mjs --ship cruiser` (its own dev server; Chromium from `scripts/lib/chromium.mjs`, drawing in software at 1280 × 800, the high quality level): the ship put in front of the nearest station's mouth in sector 0, 0, 3 (Dykry Dock, the universe's own research station) and parked; E; the run in, the lift, out on foot in the bay, through the lobby into the concourse, a look along it from behind and in first person (P), back to the ship, E, the lift up and the launch, flying again. At each step a shot, and the whole frame's draw calls and triangles (every pass, `renderer.info` with its reset held) with the draws by object, the most first (`report.json`). It passes when every step comes and no page error is thrown, and fails if the bay or the concourse costs more than half the quality level's row of `src/lib/budgets.js` (350 calls, 1,500,000 triangles on high).

`sheet.jpg`: the shots, each with its counts. The cruiser flies here because the Falcon's people are the game's files, which a checkout does not hold (`.gitignore`): with the Falcon its crew walks as the built stand-in (a run with it, before the last fixes, docked, walked, boarded and launched the same way).

## What a frame costs

The whole frame at each step (`report.json`, the cruiser):

| step | draw calls | triangles | inside: within half the high row |
| --- | ---: | ---: | --- |
| parked at the mouth | 46 | 442,980 | (flight) |
| running in | 46 | 442,972 | (flight) |
| the lift going down | 27 | 197,366 | yes |
| out in the bay | 31 | 198,362 | yes |
| the lift lobby | 27 | 238,961 | yes |
| the concourse | 27 | 238,961 | yes |
| the concourse, first person | 26 | 197,886 | yes |
| back by the ship | 31 | 239,221 | yes |
| the lift going up | 27 | 197,366 | yes |
| the launch | 48 | 442,992 | (flight) |
| flying again | 47 | 442,980 | (flight) |

Inside, a frame is under a tenth of the high row's half in draw calls (27 to 31 of 350) and about a sixth in triangles (198,000 to 239,000 of 1,500,000), and lighter than flight beside the station (46 calls, 443,000 triangles).

Of that, the station's own pieces are about 2,000 triangles in nine draws whatever its size (`insideScene.js`: floors, walls and ceilings each one merged geometry, the skirting's and the lamps' light, the door leaves instanced, the bay's field and the pad; the lift is five). The rest is the ship lent to the lift and the pad, and who walks: in the bay's frame the cruiser's hull is 15,844 triangles drawn twice (its toon colour and its outline), Rick and Morty seated in it 82,222 drawn twice, and Rick on foot 41,075 once he has come (a capsule till then). The map is hidden and draws nothing; the 14 one-triangle draws are the post's passes. In Node, a whole inside is built in about 3 ms (a small, middle and big station, twenty seeds each) and a walking step, doors and walls, costs under 0.01 ms.

## What the run found, and fixed

- The lift and the bay were black. The universe draws round the camera (`relative.js`: the map moved by the camera's place, the camera put at nought), and the inside, in the scene's own space and not the map, was drawn as if the camera stood at its origin. A hidden map is not moved now, so the inside is drawn where it is (tested).
- With the camera in the station's space, what goes by where you are on the map read a camera far from the ship: the places round you, the sky, the sectors, and the station's model, which was let go after 30 s unseen and came back as the plain built station at the launch. Those are handed a camera where the ship is parked while you are in (`scene.js`'s `eyeOnMap`); the model is kept, and the launch shows it.
- The lift came down empty: the run in arrives inside the scene's `fly()`, which posed the ship in the map's units after the dock had lent it to the lift. The dock lends it in its own frame (tested).
- The page showed a landing's hint and the ship's gun line inside: it tells a station now (`foot` `out` with `where: 'station'`), with its own hint and no abilities or gun.
- The walls wore the metal grain, whose lines read as ripples on water at a wall's size: painted panels on the walls and ceilings now, a fine brushed metal on the deck.

Not read here: a real chip's frame times inside, which this container cannot give (every frame drawn in software is late); the pad and touch at a tablet's size, and a dock in the perf probe, are lane 3e's.
