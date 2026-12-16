# The Home station is the owner’s concourse, on the built kit, its bay grown out of its mouth

## Context

The owner built his own Home station beside Projects (branch `claude/hangar-source`, `hangar-source/app/js/stations/home*.js`, at `7cff4296` with his shared runner) and asked for every hangar to be his (2026-12-14: “This is for all of the different hangars.”). His runner now shares a shell, furniture and painters between stations; the site’s Projects port had his first station’s calls written into its stage. His Home bay is drawn round a twelve-metre fighter (40 by 28 m under 14, a mouth 32 by 11), and the owner ruled that a station’s bay is built for a ship its true size, as Projects’ is: 72 by 104 m under 24, a mouth 50 by 16, pad 01 of 21 m and two of 9 m ([the decision](2026-12-14-a-ship-in-a-hangar-is-its-true-size.md)).

Projects’ bay kept the wall the station joins on and the mouth’s wall where his stood, and grew sideways and back. Home’s bay has its mouth and the wall the station joins on facing each other across the room, so one of them has to move. Keeping his mouth moves every other room 76 m back from where he put it; keeping his back wall keeps every room behind it where he put it.

## Decision

- His shared runner is the kit’s: `src/lib/three/built/shell.js`, `props.js`, `surfacesHome.js` and the library’s `std`, `plain`, `phys` and `roomSet`, his names and sums, as of `7cff4296` (upper decks, a bay of several pads, the departures board). The stage (`home/station/stage.js`) takes a station module, his contract; Projects’ files moved under `home/station/projects/` in that shape and draw as before.
- Home is his station, converted onto it (`home/station/home/`), replacing the spine’s concourse. Its bay keeps his back wall, where the lobby leaves, at z 0: the mouth moves out to z −104 and the side walls 16 m each way, nothing in the bay scaled; the pads stand as far from the mouth as Projects’ do. The dock stands it turned half round with no move, so the rooms behind the bay are where he put them and at negative z, as the spine’s are.
- Every word is read from `src/data/` and `universes.js` (never his `content.js`); his panels open the dock’s cards (`homeWords.js`’s slots); the screen room shows the dock’s own screen, the page itself, where his slides of it played.
- The concourse keeps its regulars and its four things to do, at his console, his bar and his tables, and its live board where his hung.

## Consequences

- A person, a door and a freighter are in proportion in Home’s bay as in Projects’; the walk from the ship to the lobby is 22 m longer at the shortest, from pad 01 to the back wall.
- The spine’s concourse (its CC0 furniture, the orrery hung on the map’s bearings, the dome’s sky, the light lane’s rows for it) is gone; the course console’s sheet still gives the map’s bearings. Its scene file, `home/homeScene.js`, is his station’s now.
- Experience, Résumé, Contact and the Terminal (on the same branch) start at the recipe’s step 4: the shell, the props and the stage’s module are in place, with `rigAt`, `walkMask` and `floorY` for their decks and round rooms.
- The map draws Home’s own hull where its Meshy bay hung (`universe/homeHull.js`), as Projects’.

## Revisit when

The owner says which wall of his Home bay he would rather keep; the ships’ own table lands; or a station with more than one deck needs the dock’s walker to read `floorY`.
