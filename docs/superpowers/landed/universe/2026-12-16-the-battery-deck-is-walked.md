# The battery deck is walked

**The battery deck is walked** (2026-12-16, `claude/destroyer-batteryway`, stacked on #3111). The gunnery room's aft hatch opened straight into the lift car. The battery deck now has its passage, built the same way as the flight deck's (`landed/universe/2026-12-16-the-flight-deck-is-walked.md`).

- The passage is the owner's own 36.5 m passage (`corridor.js`), placed whole a third time (`batteryway`, `BATTERY_WAY`). It has its own end plates (BATTERY B2 forward, DECK LIFT B1 aft) and no side hatches. It stands door to door behind the gunnery room (`shipPlan.js`'s `ROOMS.batteryway`). The lift's battery deck stop is at its aft door (`liftCar.js`'s `DECKS`: battery → `batteryway`).
- The gunnery room's aft hatch (the site's own room) is two halves now. Each is a small kit of its own built into its own group (`gunnery.js`'s `HATCH_AFT`, its plane at 6.56). They slide 0.75 m each into the wall, and each room is drawn through the hatch from the other (`shipWalk.js`'s `gunnery-aft`). The hatch's way out takes no prompt; walked, it is crossed.
- The ship's plan shows the battery deck's two rooms.

Tests: the imperial suite (37 files, 281 tests): the join, the room in the hull and apart from the others, the lift's stops and the plan's rows.

`node scripts/imperial-walk-check.mjs --quality low`, software GL, whole, now with a battery leg. From flight control the walker goes back into the car, rides to the battery deck ("E Ride to the battery deck", no notice, the passage and the gunnery room built on arrival), and steps out into the passage. The hatch is crossed into the gunnery room and back in 12 and 9 frames, 1.6 and 1.4 m in the hull, with no turn. The open hatch is pictured from each side, the room beyond drawn through it. "The ship is walked", no failures. Not seen on a real GPU.
