# The training room is walked into

**The training room is walked into** (2026-12-16, `claude/destroyer-hatches`, stacked on #3086). Until now the passage's port hatch (C6) took a prompt and the training room was loaded as a room of no place in the ship (`shipPlan.js`'s `UNPLACED`).

- The training room has its place: beside the passage, 4.5 m aft of its middle, turned 3π/8 so the door in its angled wall looks along the hull's +x onto the hatch, its walls then square to the hull, its door wall against the passage's port wall, on the passage's deck (`shipPlan.js`'s `ROOMS.training` and its `turn`; `shipWalk.js`'s `toHull` and `toRoom` turn a room by it).
- The hatch is a door of the walk (`shipWalk.js`'s `JOINS`, `training-hatch`): its two leaves slide 0.8 m fore and aft along the wall, its code plate with the aft one (`corridor.js`'s `HATCH`); the training room's door (`TRAINING_DOOR`, its plane 8.31 m out along 3π/8) has no leaves of its own.
- Doors may stand in any wall at any angle (`deckDoor.js`: a side is either across its room's length, or `{ mid, dir, edge }`; `through` maps a point and turns a heading from one room to the far one), so the walker comes out the same place in the hull, his heading turned with the room, and each room is drawn through the doorway from the other at its true angle (`doorView.js`).
- The training room is built ahead from the bridge and the passage (two doors from the bridge, by `lib/rooms/stream.js`'s plan).

`node scripts/imperial-walk-check.mjs --quality low --skip-lift`, software GL: the passage to the training room through the hatch on W and back, with no notice; from the passage the open hatch shows the training room's ring and console lined up with the hatch's frame, and the first frame inside matches it; from inside, its doorway shows the passage's far wall. The starboard hatch (the command deck) still takes its prompt. Not seen on a real GPU.
