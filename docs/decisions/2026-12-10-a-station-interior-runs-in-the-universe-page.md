# A station’s interior runs inside the universe page, as a landing does

## Context

The docks design’s first question for the owner ([the design](../superpowers/specs/2026-12-09-docks-stations-and-far-space-design.md), “Questions for the owner”, 1): does a generated station’s interior run inside the universe page, as a landing on a planet does, or as a world of its own with its own address, as the Death Star does? The design recommends the first: the map stays warm and nothing reloads. The owner answered the design’s other questions on 2026-12-09 (the hand-off, `docs/superpowers/HANDOFF-docks.md`) but not this one, and lane 3c of the plan (`docs/superpowers/plans/2026-12-10-docks-lane-3.md`) needed an answer to be built.

What was known when it was built:

- A landing already runs inside the page: `footScene.js` draws the ground in the map’s own scene, and the map is kept and stepped as before.
- A station has no address of its own: it is generated from its sector’s seed (`expanse/gen/stations.js`), and the map knows where you parked, what you carry and who is about. A page of its own would have to be handed all of that and hand it back.
- A world of its own boots its own scene and runtime: the Death Star’s takes seconds before you can walk. A dock’s lift lasts two to four seconds.

## Decision

The interior is drawn by the universe page’s own scene, at the origin and in metres (`places/dockScene.js`). The map is hidden while you are in (the lift, the rooms, the rise): nothing of it is drawn, though its clocks run on as they do on a landing, and the ship is lent from it to the lift and the pad. Nothing is lit anew: the scene’s own key, fill and ambient are set for indoors while you are in, so no material is compiled again. This follows the design’s recommendation while the owner’s answer is still open.

## Consequences

- Docking needs no reload, no new address and no hand-off of the ship, the hold or the purse: you come back out where you were.
- The universe page’s scene carries the interior’s code. It is loaded only once you park by a station (`createLazy`), so a flight that never docks doesn’t download it.
- The interior shares the page’s renderer, post pass and quality level, so it is held to the same budget row. Inside, it draws within half of that row (`scripts/dock-check.mjs`).
- An interior can’t be linked to or opened from outside the map, and other pilots online don’t see inside a dock (the design leaves that for later).

## Revisit when

The owner answers the design’s first question the other way, or an interior grows to need what only a world of its own gives: its own address, a story that runs without the map, or a size the map’s page can’t hold within its budget.
