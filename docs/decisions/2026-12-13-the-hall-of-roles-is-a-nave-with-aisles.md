# The hall of roles is a nave with aisles, its wings off the crossing, and its models are found before they are made

## Context

The Experience station’s hall was to become a museum ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part E): a long nave with an alcove a role, a rotunda at the end where the timeline winds up, a docent; a hall at least twice the old floor (14 by 32 m) and two to four wings; the walk from the ship to the screen straight ahead and no longer than it was; every thing a visitor stops at a model, from the repository first, then Meshy, then CC0 from the web. Three of these pull against each other. A nave made longer makes the walk to the screen longer. The end of the nave is the screen room, which is the spine’s and cannot be a rotunda. And an alcove behind a door of its own is a room the stream hides until you open it, so six rooms would show nothing of the museum from the nave.

The rooms library walls a round room with twenty-four segments, but the inside’s builder (`places/insideBuild.js`) makes a slab of each segment’s bounding box, so a round room is drawn as a ring of overlapping square blocks.

Meshy’s key could not be put in this session’s `.env.local`: the session’s own guard refused a command that carried it. The environment’s older key holds one credit.

## Decision

The hall stays 32 m long and is made wide instead (32 m, 1,024 m²). It is a basilica’s plan: a nave down the spine, a colonnade either side, and behind each an aisle of three alcoves open to the nave, built in the station’s scene inside the one room (partitions, columns and a dais each, with solids for the walker), so all six dioramas are seen from the nave and the frame is one room’s. The crossing, the north 8 m of the hall, is where the wings open: the rotunda east, the instrument room west. The timeline runs down the nave and turns east at the crossing into the rotunda, so the rotunda is the end of the timeline though the screen is the end of the nave.

The rotunda is a square room dressed round by its scene (a ring of twelve columns, a ring beam, a dome), not a `round` room.

The models are the repository’s where it has them (the dish, the rack, the cabinet, the case, the lectern, the sofa, the galaxy’s astromech) and otherwise found: eight of Poly Haven’s (CC0) and five from Sketchfab (one CC0, four CC BY, credited), each fetched ahead in three cuts by `scripts/home-experience-models.mjs`. Nothing was made on Meshy and none of the lane’s 900 credits was spent.

## Consequences

- The walk from the ship to the screen is what it was, and nothing stands within 4 m of the spine (`experience/tour.test.js` holds both).
- The whole museum is in one frame from the nave: 178 draw calls and 476,000 triangles at most on mid (194 and 581,000 from the rotunda looking back into it), against half its row’s 250 and 750,000 ([the counts](../superpowers/evidence/home-experience/README.md)). A room’s standing pieces are merged into three meshes to keep it there.
- The alcoves are not rooms, so the light’s lane grades the nave as one room, and a thing to do at an alcove is a spot in the hall.
- The light’s lane landed while this was open and keeps its first showing here (the nave dark, a spot on each case). The lamps this scene hangs over the daises are drawn, not lights, so in the dark nave the models under them glow a little in their own colours (`experience/kit.js`’s `lifted`) until part two aims real spots at them.
- The found models are real things (a scanned turbine engine, a museum’s spectrometer), which suits a museum, but they are not one hand: a Meshy pass for a matched set is left open in the hand-off.
- Four models are CC BY, so their credit must stay in `public/games/credits.json`.

## Revisit when

The inside’s builder draws a round room’s wall along its segments; or Meshy’s key reaches a session and a matched set of dioramas is wanted; or the nave’s frame nears half its row once the visitors and the light are in it.
