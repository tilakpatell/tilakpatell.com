# The flight deck is walked

**The flight deck is walked** (2026-12-16, `claude/destroyer-flightway`, stacked on #3100). Until now the hangar's aft airlock was a shut wall that the lift car's door opened straight into. The flight deck now has a passage of its own between the hangar and the deck's lift.

- The passage is the owner's own 36.5 m passage (`corridor.js`), placed whole a second time as his hand-off asks, never stretched (`flightway`, `FLIGHT_WAY`). It has its own end plates (HANGAR BAY 17 forward, DECK LIFT F1 aft), its own door joins, and no side hatches (no hatch signs to light). The passage behind the bridge is `COMMAND_WAY`, unchanged.
- It stands door to door behind the hangar (`shipPlan.js`'s `ROOMS.flightway`, 0.66 m between the two door planes). The lift's flight deck stop is at its aft door (`liftCar.js`'s `DECKS`: flight → `flightway`).
- The hangar's aft airlock leaves are built apart from the room's batches and slide 1.4 m into the jambs (`hangar.js`'s `AIRLOCK`, its plane at 31.36). Each room is drawn through the doorway from the other (`shipWalk.js`'s `hangar-aft`). Nothing else of the hangar changed.
- A room's lift door (`lift-<deck>`) follows the car's door at its deck. The hangar's aft prompt now names the passage; walked, it has none.
- The bridge to the hangar is now 137 s door to door for Piett (the passage's 36.5 m walked at 1.4 m/s), up from 112. The flight deck to flight control is the lift's shortest ride: 9.4 m up and 30 m forward, 6.2 s.

`node scripts/imperial-walk-check.mjs --quality low`, software GL, whole: the ride to the flight deck (57 s, no notice; the passage and the hangar built on arrival), out into the passage, through the airlock into the hangar and back (12 and 10 frames, 1.5 to 1.6 m in the hull, no turn), the open airlock pictured from each side with the room beyond drawn through it, back into the car, and up to flight control. "The ship is walked", no failures. Not seen on a real GPU.
