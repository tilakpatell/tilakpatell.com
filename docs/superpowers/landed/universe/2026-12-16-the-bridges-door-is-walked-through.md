# The bridge’s door is walked through

**The bridge’s door is walked through** (2026-12-16, `claude/destroyer-one-walk`). The owner: “make sure the inside is walkable not like we click a button and it takes us there”. Each room of the Star Destroyer tour was its own scene, reached by a prompt and a loading notice. The rooms now stand in one frame, the hull’s own (`src/runtime/imperial/shipWalk.js`, on `shipPlan.js`’s places): a walker pressed on the bridge’s aft door comes out in the passage at the same place across the ship, on the same heading, and back the same way.

- `tour.js` keeps the rooms that stand built and asks `lib/rooms/stream.js`’s `plan` on each arrival: the room a doorway away is built half a second after the one entered has drawn, with no notice, and a room out of reach is freed. The rooms are not redrawn or moved: each is built by its own builder, as made.
- A walked doorway has no prompt. The passage’s aft lift, the hatches and the fighter’s berth keep theirs until their joins are built.
- `node scripts/imperial-walk-check.mjs` walks it in a browser by the W key. On Low, in software: the passage stood built before the door was reached; no loading notice in either direction; the heading turned 0 rad; the walker came out 3.3 m on in the hull (0.85 m of walk to the door, 2.4 m of door frame in the step, `gap`); both rooms stood built at the door.

Not seen on a real GPU. The step through a shut door, and the rest of the ship’s joins, are in `left/universe/the-destroyer-walked-as-one-ship.md`.
