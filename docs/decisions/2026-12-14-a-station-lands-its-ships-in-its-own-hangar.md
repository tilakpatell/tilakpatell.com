# A station with a berth lands its ships in its own hangar

## Context

The owner, of the converted Projects station (2026-12-14): “Get rid of the plane and make it so our ship can fly and land or crash and land and the animations are perfect but it needs this realistic design.” The plane is the reference’s own ship on pad 01; the design is its hangar.

The map is not drawn at a ship’s size. A home station is some 18 map units across its radius and its bay’s tunnel about 7.8 units wide, which at the walk’s 0.027 units a metre is 290 m; a ship is ten. So a landing was played in a tunnel that size, doors shut on it, and a lift took it to rooms drawn in metres somewhere else ([a bay takes a ship by its speed](2026-12-12-a-home-bay-takes-a-ship-by-its-speed.md), [its lift goes up into its station](2026-12-13-a-home-bays-lift-goes-up-into-its-station.md)). The reference’s hangar is 44 by 60 m under a 16 m roof, its door 32 by 12 m: a room a few ships long, and the room you then walk.

Three ways were weighed. The hangar grown to fill the tunnel makes the ship a toy in it. The hangar drawn in the map’s scene at the map’s scale needs every lamp rescaled, its cubes and mirror moved with the bay, the map’s own sun in place of its own, and a depth buffer that holds millimetres at 0.027 of a unit. The third: the map’s space carried into the station’s own, in metres, from the door’s field on.

## Decision

A home station may have a `berth` (`home/station/plan.js`’s `BERTH` for Projects): where its door is, in metres, and how each way in stops. For such a station the dock works the run in out for that door (`places/hangarRun.js`’s `hangarMouth`), the ship coming up to it slowing (`dockRun.js`’s glide) to the speed its way in crosses a door at; from the field on, through a blink, the landing is drawn in the station’s own space, the ship and the cameras carried there by one turn, one move and one scale (`stageOf`). It stops on the deck you walk, as hard as it came (`bayEntry.js`’s own sums, given the hangar’s measures), and `arrived` is `inside`: no doors, no lift. Boarding is the launch, out through the door, and the map takes the ship back once it is past the field.

## Consequences

- The gentle landing sets down on pad 01; a fast one skids past it; a crash slams, slews and slides toward the back wall and lies there listing and smoking, and you step out beside it. Filmed in software GL at High ([the pictures](../superpowers/evidence/home-stations/README.md)).
- The ship waits at the field for the inside, slowed to a stop, where a lift’s lamps used to count: a slow machine sees it hold at the door.
- Outside, the map still draws the old bay, so the blink is from a tunnel 290 m across to a door 32 m across. The reference’s hull as the bay on the map is what is left.
- While the landing is drawn, the scene still lights and exposes for space: `scene.js` reads the dock’s `hides()`, and was another pull request’s to edit. The dock offers `indoors()` for it.
- What stands on the line of a skid (a cone) is slid through. A launch squares a ship that lay askew behind a cut. Back from the station’s page, the launch is from the map’s bay, as before.
- The glide and the carry are tested in Node (`places/hangarRun.test.js`); neither is proved in Lean yet.

## Revisit when

The bay on the map is the station’s own hull; `scene.js` is free to read `indoors()`; a second station has a berth; or the owner wants the doors and the lift back.
