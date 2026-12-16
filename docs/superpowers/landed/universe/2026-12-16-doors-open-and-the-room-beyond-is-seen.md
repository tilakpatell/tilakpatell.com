# Doors open, and the room beyond is seen

**Doors open, and the room beyond is seen** (2026-12-16, `claude/destroyer-doors`, stacked on #3066). Until now the walker went through the bridge's aft door with its leaves shut, its frame passed in one step, and nothing of the passage could be seen from the bridge, or of the bridge from the passage.

- One doorway, one door: the bridge's leaves (`bridge.js`'s `ENTRANCE`, its plane at 9.09) and the passage's forward leaves (`corridor.js`'s `CORRIDOR_DOOR`, at −17.99) are built apart from each room's batches, nothing else of either room changed, and slide open together into their pockets (1.5 m and 1.2 m) for the one walked within 2.4 m of the door's middle, over 0.8 s, eased at both ends; they shut once he has gone (`src/runtime/imperial/deckDoor.js`, tested).
- While the door stands open its own floor is walked up to the plane, and the walker crosses there (`shipWalk.js`'s `JOINS` carry each side's `plane`), arriving 5 cm inside the far plane: no jump.
- The room beyond is drawn through the opening (`doorView.js`): its scene from the same eye moved to the same place in it, with what stands on the near side of its door cut by a clipping plane, at a share of the frame's pixels by level (1, 0.75, 0.6, 0.5), shown by a pane at the near room's door plane that reads that picture at its own pixel, so it lines up from any place and goes on through the near room's occlusion, air, bloom and film.
- The passage's aft pair is the lift car's door and slides with `car.open()`.

`node scripts/imperial-walk-check.mjs --quality low --skip-lift`, software GL: the bridge to the passage and back on W, each in under 20 frames with no notice, 1.6 to 1.9 m in the hull and no turn; from 1.7 m inside the passage the door opened and the bridge was drawn through it, lined up with the passage's door frame, the crew at the glass and in the pits seen through it. Not seen on a real GPU.
