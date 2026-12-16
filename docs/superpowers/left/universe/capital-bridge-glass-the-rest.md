# The fight from the bridge: the rest

2026-12-16, after `src/runtime/imperial/capital/bridgeGlass.js`.

- The world and the sun beyond the glass do not come round with the helm: the tour sets what lies outside every step (`setOutside`), and the bridge reads it once, as the room is built (its sky’s uniforms and its key’s direction). The deck lane’s room is to read `outsideNow()` in its own `update`.
- The bridge’s camera sees 4,000 m and the enemy’s line stands 5,200 m off: from the helm the fighters, the ship’s own bolts and the hits on her plating are in sight, and the enemy’s ships are not until they close or the room’s far plane is moved out (with a depth that still holds at the glass: its near plane is 0.06 m).
- Not looked at: the fight through the glass in a frame (the one Low frame taken had nothing ahead), the bolts’ lights on the room, and a blast’s quad in a turned group.
- The helm’s line of text at the foot and the attacks’ buttons crowd the bridge’s own views at 1,280 px: they go when the deck lane’s consoles print `readout(ship)` and take the orders.
- The gunnery station moves into its room when #2804 (a draft that night) is on `main` and `deckStations.js` lists it; the stations become places walked to in the one continuous interior the owner has asked the deck lane for.
- The deck lane’s own outside group, `spaceOf(room)` (bow.js, owed by #2862: the hull’s frame, hidden from the room’s mirror and occlusion by the room itself): when it is on `main`, `bridgeGlass.js` hangs its group in that one, with no offset of its own and no entry in `air.hide`.
- The tour’s part of the map moves to its own page (docs/architecture/destroyer-tour.md, owed by #2866): the capital folder’s entry goes with it.
- The stations’ places come from the ship’s one plan in the hull’s frame (shipPlan.js, owed by #2866: the bridge, a gunnery in turret stack port-1, the hangar over the ventral bay, flight control, a tower lift) in place of `deck.js`’s table, and are walked or ridden to.
- The tour’s three station buttons (Command, Gunnery, Hangar, in its top row) go: the owner’s word, through the orchestrator, is that boarding must not be “we click a button and it takes us there” with an “ugly box UI”. They stay only until the lifts exist, and are taken out in the same pull request that makes the last station reachable on foot.
